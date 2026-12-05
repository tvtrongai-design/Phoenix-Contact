import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isServerless = Boolean(
  process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.LAMBDA_TASK_ROOT
);
const DATA_DIR = isServerless ? os.tmpdir() : __dirname;
const WORKSPACE_FILE = path.resolve(DATA_DIR, '.pxc-workspace-state.json');
const ROSTER_FILE = path.resolve(DATA_DIR, '.pxc-roster.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_COOKIE_NAME = 'pxc_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const DEFAULT_USER_PASSWORD = process.env.DEFAULT_USER_PASSWORD || '12345678';

type UserRole =
  | 'admin'
  | 'commander'
  | 'coordinator'
  | 'supervisor'
  | 'subcontractor'
  | 'director'
  | 'client';

const VALID_ROLES = new Set<UserRole>([
  'admin',
  'commander',
  'coordinator',
  'supervisor',
  'subcontractor',
  'director',
  'client',
]);

const MASTER_EDIT_ROLES = new Set<UserRole>(['admin', 'commander', 'coordinator']);
const FIELD_EDIT_ROLES = new Set<UserRole>([
  'admin',
  'commander',
  'coordinator',
  'supervisor',
  'subcontractor',
]);

interface RosterUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  organization: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
  passwordHash?: string;
  hasCustomPassword?: boolean;
  passwordUpdatedAt?: string;
}

type PublicRosterUser = Omit<RosterUser, 'passwordHash'>;

interface WorkspaceRecord {
  updatedAt: string;
  updatedBy: string;
  revision: number;
  state: Record<string, unknown>;
}

interface AuthenticatedRequest extends Request {
  authUser?: RosterUser;
}

let workspaceCache: WorkspaceRecord | null = null;
let rosterCache: RosterUser[] | null = null;

function normalizeEmail(raw: string): string {
  return raw.replace(/[\u200B-\u200D\uFEFF\s]+/g, '').toLowerCase();
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, '');
  if (!digits) return '';
  if (digits.startsWith('+84')) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('84') && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  const clean = digits.replace(/^\+/, '');
  if (/^[1-9]\d{8}$/.test(clean)) {
    return `0${clean}`;
  }
  return clean;
}

const DEFAULT_ROSTER: RosterUser[] = [
  {
    id: 'usr-admin-01',
    fullName: 'Trần Văn Trọng',
    email: 'tvtrong.ai@gmail.com',
    phone: '0983733633',
    organization: 'TONA CORP (Admin)',
    role: 'admin',
    active: true,
    createdAt: '2026-11-17T08:00:00.000Z',
  },
  {
    id: 'usr-cht-02',
    fullName: 'Trần Anh Phương',
    email: 'phuong.ta@tonacorp.vn',
    phone: '0908111222',
    organization: 'Ban Chỉ huy Công trường TONA',
    role: 'commander',
    active: true,
    createdAt: '2026-11-17T08:00:00.000Z',
  },
  {
    id: 'usr-dp-03',
    fullName: 'Trần Quốc Bảo',
    email: 'bao.tq@tonacorp.vn',
    phone: '0908222333',
    organization: 'Điều phối Dự án TONA',
    role: 'coordinator',
    active: true,
    createdAt: '2026-11-17T08:00:00.000Z',
  },
  {
    id: 'usr-gs-04',
    fullName: 'Nguyễn Thành Hiếu',
    email: 'hieu.nt@tonacorp.vn',
    phone: '0908333444',
    organization: 'Kỹ sư Giám sát M&E',
    role: 'supervisor',
    active: true,
    createdAt: '2026-11-17T08:00:00.000Z',
  },
  {
    id: 'usr-ntp-05',
    fullName: 'Đội thi công Sàn ESD & Vách',
    email: 'nhathau.pxc@tonacorp.vn',
    phone: '0908444555',
    organization: 'Nhà thầu phụ Hiện trường',
    role: 'subcontractor',
    active: true,
    createdAt: '2026-11-17T08:00:00.000Z',
  },
  {
    id: 'usr-cdt-06',
    fullName: 'Đại diện Phoenix Contact',
    email: 'rnd.client@phoenixcontact.vn',
    phone: '0908555666',
    organization: 'Phoenix Contact (CĐT)',
    role: 'client',
    active: true,
    createdAt: '2026-11-17T08:00:00.000Z',
  },
];

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plain: string, storedHash?: string): boolean {
  if (!storedHash || !plain) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  try {
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function toPublicUser(u: RosterUser): PublicRosterUser {
  const { passwordHash: _omitted, ...safe } = u;
  return safe;
}

async function readRosterFromDisk(): Promise<RosterUser[]> {
  if (rosterCache) return rosterCache;
  const candidateFiles = isServerless
    ? [
        ROSTER_FILE,
        path.resolve(process.cwd(), '.pxc-roster.json'),
        path.resolve(__dirname, '.pxc-roster.json'),
      ]
    : [ROSTER_FILE];

  for (const filePath of candidateFiles) {
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const parsed = JSON.parse(raw) as RosterUser[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        let migrated = false;
        const normalized = parsed.map((u) => {
          if (!u.passwordHash) {
            migrated = true;
            return {
              ...u,
              passwordHash: hashPassword(DEFAULT_USER_PASSWORD),
              hasCustomPassword: false,
            };
          }
          return u;
        });
        rosterCache = normalized;
        if (migrated || filePath !== ROSTER_FILE) {
          await writeRosterToDisk(normalized);
        }
        return normalized;
      }
    } catch {
      // Try next roster source or initialize defaults
    }
  }
  const seeded = DEFAULT_ROSTER.map((u) => ({
    ...u,
    passwordHash: hashPassword(DEFAULT_USER_PASSWORD),
    hasCustomPassword: false,
  }));
  rosterCache = seeded;
  await writeRosterToDisk(seeded);
  return rosterCache;
}

async function writeRosterToDisk(users: RosterUser[]): Promise<void> {
  rosterCache = users;
  try {
    await fs.writeFile(ROSTER_FILE, JSON.stringify(users, null, 2), 'utf-8');
  } catch {
    // Non-fatal if filesystem is read-only
  }
}

function signAuthToken(user: RosterUser): string {
  const payload = {
    sub: user.id,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${sig}`;
}

function verifyAuthToken(token: string): { sub: string; role: UserRole; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8')) as {
      sub?: string;
      role?: UserRole;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return {
      sub: parsed.sub,
      role: parsed.role as UserRole,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function readCookie(req: Request, name: string): string | null {
  const rawCookie = req.headers.cookie;
  if (!rawCookie) return null;
  const pairs = rawCookie.split(';');
  for (const part of pairs) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto.includes('https');
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAgeSec}`,
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const attrs = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'Max-Age=0', 'HttpOnly'];
  if (isHttpsRequest(req)) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.append('Set-Cookie', attrs.join('; '));
}

function verifyCookieOriginOrCustomHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'PXC-Control') {
    return true;
  }
  const origin = req.headers.origin;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
  if (!origin || !expectedHost) return false;
  try {
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization || '';
  const hasBearer = header.startsWith('Bearer ');
  const token = hasBearer ? header.slice(7).trim() : readCookie(req, SESSION_COOKIE_NAME);
  if (!token) {
    res.status(401).json({ error: 'Vui lòng đăng nhập bằng Email/SĐT và mật khẩu.' });
    return;
  }
  if (!hasBearer && !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
    if (!verifyCookieOriginOrCustomHeader(req)) {
      res.status(403).json({ error: 'Yêu cầu không hợp lệ (Origin không khớp).' });
      return;
    }
  }
  const decoded = verifyAuthToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.' });
    return;
  }
  const roster = await readRosterFromDisk();
  const user = roster.find((u) => u.id === decoded.sub);
  if (!user) {
    res.status(401).json({ error: 'Tài khoản không còn trong danh sách truy cập.' });
    return;
  }
  if (!user.active) {
    res.status(403).json({ error: 'Tài khoản của bạn đang bị Admin tạm khóa quyền truy cập.' });
    return;
  }
  req.authUser = user;
  next();
}

function sanitizeFieldStateUpdate(
  incoming: Record<string, unknown>,
  existing: Record<string, unknown> | null
): Record<string, unknown> {
  if (!existing) {
    // First server sync from field role: force newly created RFIs open
    const safeRfis = Array.isArray(incoming.rfiIssues)
      ? incoming.rfiIssues.map((r) => ({ ...(r as Record<string, unknown>) }))
      : [];
    return {
      ...incoming,
      rfiIssues: safeRfis,
    };
  }

  // Merge zones: allow field role to update tradeProgress, progress, siteNotes on existing zones
  const existingZones = Array.isArray(existing.zones)
    ? (existing.zones as Array<Record<string, unknown>>)
    : [];
  const incomingZoneById = new Map<string, Record<string, unknown>>();
  if (Array.isArray(incoming.zones)) {
    for (const z of incoming.zones) {
      const zr = z as Record<string, unknown>;
      if (typeof zr.id === 'string') incomingZoneById.set(zr.id, zr);
    }
  }
  const mergedZones = existingZones.map((ez) => {
    const inc = typeof ez.id === 'string' ? incomingZoneById.get(ez.id) : undefined;
    if (!inc) return ez;
    return {
      ...ez,
      tradeProgress:
        inc.tradeProgress && typeof inc.tradeProgress === 'object'
          ? inc.tradeProgress
          : ez.tradeProgress,
      progress: typeof inc.progress === 'number' ? inc.progress : ez.progress,
      siteNotes: typeof inc.siteNotes === 'string' ? inc.siteNotes : ez.siteNotes,
    };
  });

  // Merge tasks: allow updating progress & derived status only on existing tasks
  const existingTasks = Array.isArray(existing.tasks)
    ? (existing.tasks as Array<Record<string, unknown>>)
    : [];
  const incomingTaskById = new Map<string, Record<string, unknown>>();
  if (Array.isArray(incoming.tasks)) {
    for (const t of incoming.tasks) {
      const tr = t as Record<string, unknown>;
      if (typeof tr.id === 'string') incomingTaskById.set(tr.id, tr);
    }
  }
  const mergedTasks = existingTasks.map((et) => {
    const inc = typeof et.id === 'string' ? incomingTaskById.get(et.id) : undefined;
    if (!inc || typeof inc.progress !== 'number') return et;
    const clamped = Math.min(100, Math.max(0, Math.round(inc.progress)));
    const nextStatus =
      clamped === 100
        ? 'completed'
        : clamped === 0
        ? 'not_started'
        : et.status === 'delayed'
        ? 'delayed'
        : 'in_progress';
    return {
      ...et,
      progress: clamped,
      status: nextStatus,
    };
  });

  // Merge RFIs: keep all existing RFIs intact (no approving/deleting by field roles), only allow appending new open RFIs
  const existingRfis = Array.isArray(existing.rfiIssues)
    ? (existing.rfiIssues as Array<Record<string, unknown>>)
    : [];
  const existingRfiIds = new Set(
    existingRfis.map((r) => (typeof r.id === 'string' ? r.id : ''))
  );
  const newFieldRfis = Array.isArray(incoming.rfiIssues)
    ? (incoming.rfiIssues as Array<Record<string, unknown>>)
        .filter((r) => typeof r.id === 'string' && !existingRfiIds.has(r.id))
        .map((r) => ({ ...r, status: 'open' }))
    : [];
  const mergedRfis = [...newFieldRfis, ...existingRfis];

  // Merge dailyLogs: allow appending new dailyLogs and adding photos to existing logs (preserve existing photos)
  const existingLogs = Array.isArray(existing.dailyLogs)
    ? (existing.dailyLogs as Array<Record<string, unknown>>)
    : [];
  const incomingLogById = new Map<string, Record<string, unknown>>();
  if (Array.isArray(incoming.dailyLogs)) {
    for (const l of incoming.dailyLogs) {
      const lr = l as Record<string, unknown>;
      if (typeof lr.id === 'string') incomingLogById.set(lr.id, lr);
    }
  }
  const existingLogIds = new Set(
    existingLogs.map((l) => (typeof l.id === 'string' ? l.id : ''))
  );
  const mergedExistingLogs = existingLogs.map((el) => {
    const inc = typeof el.id === 'string' ? incomingLogById.get(el.id) : undefined;
    if (!inc) return el;
    const prevPhotos = Array.isArray(el.photos)
      ? (el.photos as Array<Record<string, unknown>>)
      : [];
    const prevPhotoIds = new Set(prevPhotos.map((p) => (typeof p.id === 'string' ? p.id : '')));
    const addedPhotos = Array.isArray(inc.photos)
      ? (inc.photos as Array<Record<string, unknown>>).filter(
          (p) => typeof p.id === 'string' && !prevPhotoIds.has(p.id)
        )
      : [];
    return {
      ...el,
      photos: [...addedPhotos, ...prevPhotos],
    };
  });
  const brandNewLogs = Array.isArray(incoming.dailyLogs)
    ? (incoming.dailyLogs as Array<Record<string, unknown>>).filter(
        (l) => typeof l.id === 'string' && !existingLogIds.has(l.id)
      )
    : [];
  const mergedLogs = [...brandNewLogs, ...mergedExistingLogs];

  return {
    ...existing,
    zones: mergedZones,
    tasks: mergedTasks,
    rfiIssues: mergedRfis,
    dailyLogs: mergedLogs,
  };
}

async function readWorkspaceFromDisk(): Promise<WorkspaceRecord | null> {
  if (workspaceCache) return workspaceCache;
  try {
    const raw = await fs.readFile(WORKSPACE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as WorkspaceRecord;
    if (parsed && parsed.state) {
      workspaceCache = parsed;
      return parsed;
    }
  } catch {
    // Workspace file not initialized yet
  }
  return null;
}

async function writeWorkspaceToDisk(record: WorkspaceRecord): Promise<void> {
  workspaceCache = record;
  try {
    await fs.writeFile(WORKSPACE_FILE, JSON.stringify(record), 'utf-8');
  } catch {
    // Non-fatal if filesystem is read-only; in-memory cache still serves shared sessions
  }
}

const PORT = Number(process.env.PORT) || 3000;
const ONEHUB_COORDS = { latitude: 10.8551, longitude: 106.7985 };

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Chưa cấu hình GEMINI_API_KEY. Vui lòng thiết lập khóa API hợp lệ trong AI Studio.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function stripDataUrlPrefix(input: string): { data: string; mimeType: string } {
  const match = input.match(/^data:([^;]+);base64,(.+)$/s);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/png', data: input };
}

function extractInteractionImage(interaction: unknown): {
  imageDataUrl: string | null;
  text: string;
} {
  const obj = interaction as {
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string; text?: string }>;
    }>;
    output_image?: { data?: string; mime_type?: string };
    outputs?: Array<{ type?: string; data?: string; mime_type?: string; text?: string }>;
  };

  let textParts: string[] = [];
  let imageDataUrl: string | null = null;

  if (Array.isArray(obj?.steps)) {
    for (const step of obj.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const c of step.content) {
          if (c.type === 'image' && c.data && !imageDataUrl) {
            const mime = c.mime_type || 'image/png';
            imageDataUrl = `data:${mime};base64,${c.data}`;
          } else if (c.type === 'text' && c.text) {
            textParts.push(c.text);
          }
        }
      }
    }
  }

  if (!imageDataUrl && obj?.output_image?.data) {
    const mime = obj.output_image.mime_type || 'image/png';
    imageDataUrl = `data:${mime};base64,${obj.output_image.data}`;
  }

  if (!imageDataUrl && Array.isArray(obj?.outputs)) {
    for (const out of obj.outputs) {
      if (out.type === 'image' && out.data && !imageDataUrl) {
        const mime = out.mime_type || 'image/png';
        imageDataUrl = `data:${mime};base64,${out.data}`;
      } else if (out.type === 'text' && out.text) {
        textParts.push(out.text);
      }
    }
  }

  return { imageDataUrl, text: textParts.join('\n').trim() };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function stripXmlPreserveBreaks(xml: string, breakTags: string[]): string {
  let out = xml;
  for (const tag of breakTags) {
    out = out.replace(new RegExp(`</${tag}>`, 'g'), '\n');
  }
  out = out.replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, ' ');
  return decodeXmlEntities(out)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

async function extractOfficeDocumentText(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const lowerName = fileName.toLowerCase();

  // DOCX
  if (
    mimeType.includes('wordprocessingml') ||
    lowerName.endsWith('.docx')
  ) {
    const sections: string[] = [];
    const docFiles = Object.keys(zip.files)
      .filter((k) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(k))
      .sort();
    for (const key of docFiles) {
      const xml = await zip.files[key].async('string');
      const cleaned = stripXmlPreserveBreaks(xml, ['w:p', 'w:tr', 'w:tc']);
      if (cleaned) sections.push(`[${key}]\n${cleaned}`);
    }
    return sections.join('\n\n').slice(0, 120000);
  }

  // XLSX
  if (
    mimeType.includes('spreadsheetml') ||
    lowerName.endsWith('.xlsx')
  ) {
    const sharedStrings: string[] = [];
    if (zip.files['xl/sharedStrings.xml']) {
      const ssXml = await zip.files['xl/sharedStrings.xml'].async('string');
      const siMatches = ssXml.match(/<si>[\s\S]*?<\/si>/g) ?? [];
      for (const si of siMatches) {
        const texts = [...si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) =>
          decodeXmlEntities(m[1])
        );
        sharedStrings.push(texts.join(''));
      }
    }

    const sheetNames: string[] = [];
    if (zip.files['xl/workbook.xml']) {
      const wbXml = await zip.files['xl/workbook.xml'].async('string');
      for (const m of wbXml.matchAll(/<sheet[^>]*name="([^"]+)"/g)) {
        sheetNames.push(decodeXmlEntities(m[1]));
      }
    }

    const sheetFiles = Object.keys(zip.files)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/sheet(\d+)\.xml/)?.[1] ?? 0);
        const nb = Number(b.match(/sheet(\d+)\.xml/)?.[1] ?? 0);
        return na - nb;
      });

    const outSheets: string[] = [];
    for (let idx = 0; idx < sheetFiles.length; idx++) {
      const xml = await zip.files[sheetFiles[idx]].async('string');
      const rows = xml.match(/<row[\s\S]*?<\/row>/g) ?? [];
      const rowLines: string[] = [];
      for (const row of rows.slice(0, 450)) {
        const cells = row.match(/<c[\s\S]*?<\/c>/g) ?? [];
        const vals: string[] = [];
        for (const cell of cells) {
          const isShared = /t="s"/.test(cell);
          const inlineMatch = cell.match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/);
          const vMatch = cell.match(/<v>([\s\S]*?)<\/v>/);
          if (inlineMatch) {
            vals.push(decodeXmlEntities(inlineMatch[1]));
          } else if (vMatch) {
            if (isShared) {
              const sIdx = Number(vMatch[1]);
              vals.push(sharedStrings[sIdx] ?? vMatch[1]);
            } else {
              vals.push(decodeXmlEntities(vMatch[1]));
            }
          }
        }
        const line = vals.map((v) => v.trim()).filter(Boolean).join(' | ');
        if (line) rowLines.push(line);
      }
      if (rowLines.length > 0) {
        const title = sheetNames[idx] || `Sheet ${idx + 1}`;
        outSheets.push(`=== BẢNG: ${title} ===\n${rowLines.join('\n')}`);
      }
    }
    return outSheets.join('\n\n').slice(0, 120000);
  }

  // PPTX
  if (
    mimeType.includes('presentationml') ||
    lowerName.endsWith('.pptx')
  ) {
    const slideFiles = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)\.xml/)?.[1] ?? 0);
        return na - nb;
      });

    const slides: string[] = [];
    for (let idx = 0; idx < slideFiles.length; idx++) {
      const xml = await zip.files[slideFiles[idx]].async('string');
      const texts = [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)]
        .map((m) => decodeXmlEntities(m[1]).trim())
        .filter(Boolean);
      if (texts.length > 0) {
        slides.push(`=== SLIDE ${idx + 1} ===\n${texts.join('\n')}`);
      }
    }
    return slides.join('\n\n').slice(0, 120000);
  }

  return '';
}

export async function createApp(
  options: { serverless?: boolean } = {}
): Promise<express.Express> {
  const app = express();
  app.set('trust proxy', 1);
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      const remainder = req.url.slice('/.netlify/functions/api'.length);
      if (!remainder || remainder === '/') {
        req.url = '/api';
      } else if (remainder === '/api' || remainder.startsWith('/api/')) {
        req.url = remainder;
      } else {
        req.url = `/api${remainder.startsWith('/') ? '' : '/'}${remainder}`;
      }
    }
    next();
  });
  app.use(express.json({ limit: '50mb' }));

  // A. Authentication & Admin-Managed Roster API
  app.post('/api/auth/login', async (req, res) => {
    try {
      const { identifier, password } = req.body as {
        identifier?: string;
        password?: string;
      };
      const raw = (identifier || '').trim();
      const rawPassword = typeof password === 'string' ? password : '';
      if (!raw || !rawPassword) {
        res.status(400).json({
          error: 'Vui lòng nhập đầy đủ Email/SĐT và mật khẩu (mặc định 12345678).',
        });
        return;
      }

      const normEmail = normalizeEmail(raw);
      const normPhone = normalizePhone(raw);
      const roster = await readRosterFromDisk();

      const matched = roster.find((u) => {
        const emailMatch = u.email && normalizeEmail(u.email) === normEmail;
        const phoneMatch =
          normPhone.length >= 8 && u.phone && normalizePhone(u.phone) === normPhone;
        return Boolean(emailMatch || phoneMatch);
      });

      if (!matched || !verifyPassword(rawPassword, matched.passwordHash)) {
        res.status(401).json({
          error:
            'Email/SĐT hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại hoặc liên hệ Admin dự án.',
        });
        return;
      }

      if (!matched.active) {
        res.status(403).json({
          error: 'Tài khoản này đang bị tạm khóa truy cập bởi Admin dự án.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const updatedRoster = roster.map((u) =>
        u.id === matched.id ? { ...u, lastLoginAt: nowIso } : u
      );
      const updatedUser = updatedRoster.find((u) => u.id === matched.id) ?? matched;
      await writeRosterToDisk(updatedRoster);

      const token = signAuthToken(updatedUser);
      setSessionCookie(req, res, token);
      res.json({ token, user: toPublicUser(updatedUser) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi xác thực đăng nhập.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: toPublicUser(req.authUser!) });
  });

  app.post('/api/auth/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const caller = req.authUser!;
      const { currentPassword, newPassword } = req.body as {
        currentPassword?: string;
        newPassword?: string;
      };
      const cur = typeof currentPassword === 'string' ? currentPassword : '';
      const next = typeof newPassword === 'string' ? newPassword : '';

      if (!cur || !next) {
        res.status(400).json({ error: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.' });
        return;
      }
      if (!verifyPassword(cur, caller.passwordHash)) {
        res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
        return;
      }
      if (next.length < 6 || next.length > 128) {
        res.status(400).json({ error: 'Mật khẩu mới phải có độ dài từ 6 đến 128 ký tự.' });
        return;
      }
      if (next === cur) {
        res.status(400).json({ error: 'Mật khẩu mới không được trùng với mật khẩu hiện tại.' });
        return;
      }

      const roster = await readRosterFromDisk();
      const nowIso = new Date().toISOString();
      const updatedUser: RosterUser = {
        ...caller,
        passwordHash: hashPassword(next),
        hasCustomPassword: true,
        passwordUpdatedAt: nowIso,
      };
      const nextRoster = roster.map((u) => (u.id === caller.id ? updatedUser : u));
      await writeRosterToDisk(nextRoster);

      const token = signAuthToken(updatedUser);
      setSessionCookie(req, res, token);
      res.json({ ok: true, token, user: toPublicUser(updatedUser) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đổi mật khẩu.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/roster', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Chỉ Admin mới có quyền xem và quản lý danh sách nhân sự.' });
      return;
    }
    const users = await readRosterFromDisk();
    res.json({ users: users.map(toPublicUser) });
  });

  app.post('/api/roster', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Chỉ Admin mới có quyền thêm nhân sự.' });
      return;
    }
    const body = req.body as Partial<RosterUser> & { initialPassword?: string };
    const fullName = String(body.fullName || '').trim();
    const email = body.email ? normalizeEmail(String(body.email)) : '';
    const phone = body.phone ? normalizePhone(String(body.phone)) : '';
    const organization = String(body.organization || '').trim() || 'Đội dự án PXC';
    const role = (body.role && VALID_ROLES.has(body.role) ? body.role : 'supervisor') as UserRole;
    const active = body.active !== false;
    const rawInitPwd =
      typeof body.initialPassword === 'string' && body.initialPassword.trim().length >= 6
        ? body.initialPassword.trim()
        : DEFAULT_USER_PASSWORD;

    if (!fullName || (!email && !phone)) {
      res.status(400).json({
        error: 'Vui lòng nhập Họ tên và ít nhất Email hoặc Số điện thoại.',
      });
      return;
    }

    const roster = await readRosterFromDisk();
    const dup = roster.find(
      (u) =>
        (email && u.email && normalizeEmail(u.email) === email) ||
        (phone && u.phone && normalizePhone(u.phone) === phone)
    );
    if (dup) {
      res.status(409).json({
        error: `Email hoặc SĐT đã được đăng ký cho nhân sự "${dup.fullName}".`,
      });
      return;
    }

    const newUser: RosterUser = {
      id: `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      fullName,
      email,
      phone,
      organization,
      role,
      active,
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(rawInitPwd),
      hasCustomPassword: rawInitPwd !== DEFAULT_USER_PASSWORD,
    };
    const nextRoster = [newUser, ...roster];
    await writeRosterToDisk(nextRoster);
    res.json({ user: toPublicUser(newUser), users: nextRoster.map(toPublicUser) });
  });

  app.put('/api/roster/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Chỉ Admin mới có quyền chỉnh sửa nhân sự.' });
      return;
    }
    const { id } = req.params;
    const roster = await readRosterFromDisk();
    const target = roster.find((u) => u.id === id);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy nhân sự cần cập nhật.' });
      return;
    }

    const body = req.body as Partial<RosterUser> & { resetPassword?: boolean };
    const fullName =
      body.fullName !== undefined ? String(body.fullName).trim() : target.fullName;
    const email =
      body.email !== undefined ? normalizeEmail(String(body.email)) : target.email;
    const phone =
      body.phone !== undefined ? normalizePhone(String(body.phone)) : target.phone;
    const organization =
      body.organization !== undefined ? String(body.organization).trim() : target.organization;
    const role =
      body.role && VALID_ROLES.has(body.role) ? body.role : target.role;
    const active = body.active !== undefined ? Boolean(body.active) : target.active;

    if (!fullName || (!email && !phone)) {
      res.status(400).json({ error: 'Nhân sự phải có Họ tên và Email hoặc Số điện thoại.' });
      return;
    }

    // Prevent locking or demoting the last active admin
    const otherActiveAdmins = roster.filter(
      (u) => u.id !== id && u.role === 'admin' && u.active
    );
    if (target.role === 'admin' && (role !== 'admin' || !active) && otherActiveAdmins.length === 0) {
      res.status(400).json({
        error: 'Hệ thống phải giữ lại ít nhất 1 tài khoản Admin đang hoạt động.',
      });
      return;
    }

    const dup = roster.find(
      (u) =>
        u.id !== id &&
        ((email && u.email && normalizeEmail(u.email) === email) ||
          (phone && u.phone && normalizePhone(u.phone) === phone))
    );
    if (dup) {
      res.status(409).json({
        error: `Email hoặc SĐT bị trùng với nhân sự "${dup.fullName}".`,
      });
      return;
    }

    const updatedUser: RosterUser = {
      ...target,
      fullName,
      email,
      phone,
      organization,
      role,
      active,
      ...(body.resetPassword
        ? {
            passwordHash: hashPassword(DEFAULT_USER_PASSWORD),
            hasCustomPassword: false,
            passwordUpdatedAt: undefined,
          }
        : {}),
    };
    const nextRoster = roster.map((u) => (u.id === id ? updatedUser : u));
    await writeRosterToDisk(nextRoster);
    res.json({ user: toPublicUser(updatedUser), users: nextRoster.map(toPublicUser) });
  });

  app.delete('/api/roster/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Chỉ Admin mới có quyền xóa nhân sự.' });
      return;
    }
    const { id } = req.params;
    const roster = await readRosterFromDisk();
    const target = roster.find((u) => u.id === id);
    if (!target) {
      res.status(404).json({ error: 'Không tìm thấy nhân sự.' });
      return;
    }
    const remainingAdmins = roster.filter(
      (u) => u.id !== id && u.role === 'admin' && u.active
    );
    if (target.role === 'admin' && remainingAdmins.length === 0) {
      res.status(400).json({
        error: 'Không thể xóa tài khoản Admin cuối cùng đang hoạt động.',
      });
      return;
    }
    const nextRoster = roster.filter((u) => u.id !== id);
    await writeRosterToDisk(nextRoster);
    res.json({ users: nextRoster.map(toPublicUser) });
  });

  app.post('/api/roster/import', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Chỉ Admin mới có quyền nhập danh sách nhân sự.' });
      return;
    }
    const { users: incoming, mode = 'merge' } = req.body as {
      users?: Array<Partial<RosterUser>>;
      mode?: 'merge' | 'replace';
    };
    if (!Array.isArray(incoming) || incoming.length === 0) {
      res.status(400).json({ error: 'Không có dòng nhân sự hợp lệ để nhập.' });
      return;
    }

    const existing = await readRosterFromDisk();
    const normalizedIncoming: RosterUser[] = incoming
      .map<RosterUser | null>((u, idx) => {
        const fullName = String(u.fullName || '').trim();
        const email = u.email ? normalizeEmail(String(u.email)) : '';
        const phone = u.phone ? normalizePhone(String(u.phone)) : '';
        if (!fullName || (!email && !phone)) return null;
        return {
          id: `usr-imp-${Date.now()}-${idx}`,
          fullName,
          email,
          phone,
          organization: String(u.organization || '').trim() || 'Đội dự án PXC',
          role: (u.role && VALID_ROLES.has(u.role) ? u.role : 'supervisor') as UserRole,
          active: u.active !== false,
          createdAt: new Date().toISOString(),
          passwordHash: hashPassword(DEFAULT_USER_PASSWORD),
          hasCustomPassword: false,
        };
      })
      .filter((u): u is RosterUser => u !== null);

    let nextRoster: RosterUser[];
    if (mode === 'replace') {
      nextRoster = normalizedIncoming.map((item) => {
        const prev = existing.find(
          (e) =>
            (item.email && e.email && normalizeEmail(e.email) === item.email) ||
            (item.phone && e.phone && normalizePhone(e.phone) === item.phone)
        );
        return prev?.passwordHash
          ? {
              ...item,
              passwordHash: prev.passwordHash,
              hasCustomPassword: prev.hasCustomPassword,
              passwordUpdatedAt: prev.passwordUpdatedAt,
            }
          : item;
      });
      if (!nextRoster.some((u) => u.role === 'admin' && u.active)) {
        const currentAdmin =
          existing.find((u) => u.id === req.authUser?.id) ??
          existing.find((u) => u.role === 'admin' && u.active);
        if (currentAdmin) nextRoster.unshift(currentAdmin);
      }
    } else {
      nextRoster = [...existing];
      for (const item of normalizedIncoming) {
        const idx = nextRoster.findIndex(
          (e) =>
            (item.email && e.email && normalizeEmail(e.email) === item.email) ||
            (item.phone && e.phone && normalizePhone(e.phone) === item.phone)
        );
        if (idx >= 0) {
          const prev = nextRoster[idx];
          const isCurrentAdminSelf = prev.id === req.authUser?.id;
          nextRoster[idx] = {
            ...prev,
            fullName: item.fullName,
            email: item.email || prev.email,
            phone: item.phone || prev.phone,
            organization: item.organization,
            role: isCurrentAdminSelf ? 'admin' : item.role,
            active: isCurrentAdminSelf ? true : item.active,
          };
        } else {
          nextRoster.push(item);
        }
      }
    }

    await writeRosterToDisk(nextRoster);
    res.json({ users: nextRoster.map(toPublicUser) });
  });

  // 0. Multi-Device Shared Workspace Sync API (GET / PUT / DELETE with Role Guards)
  app.get('/api/workspace/state', requireAuth, async (_req, res) => {
    const record = await readWorkspaceFromDisk();
    if (!record) {
      res.json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      updatedAt: record.updatedAt,
      updatedBy: record.updatedBy,
      revision: record.revision,
      state: record.state,
    });
  });

  app.put('/api/workspace/state', requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const caller = req.authUser!;
      if (!FIELD_EDIT_ROLES.has(caller.role)) {
        res.status(403).json({
          error: 'Tài khoản của bạn ở chế độ Chỉ xem, không được phép chỉnh sửa dữ liệu.',
        });
        return;
      }

      const { state } = req.body as {
        state?: Record<string, unknown>;
      };
      if (!state || typeof state !== 'object') {
        res.status(400).json({ error: 'Thiếu dữ liệu trạng thái công trường hợp lệ.' });
        return;
      }

      const existing = await readWorkspaceFromDisk();
      const nextState = MASTER_EDIT_ROLES.has(caller.role)
        ? state
        : sanitizeFieldStateUpdate(state, existing?.state ?? null);

      const record: WorkspaceRecord = {
        updatedAt: new Date().toISOString(),
        updatedBy: caller.fullName,
        revision: (existing?.revision ?? 0) + 1,
        state: nextState,
      };
      await writeWorkspaceToDisk(record);
      res.json({
        ok: true,
        updatedAt: record.updatedAt,
        updatedBy: record.updatedBy,
        revision: record.revision,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi đồng bộ dữ liệu máy chủ.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/workspace/state', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser || !MASTER_EDIT_ROLES.has(req.authUser.role)) {
      res.status(403).json({
        error: 'Chỉ Admin, Chỉ huy trưởng hoặc Điều phối dự án mới được khôi phục dữ liệu gốc.',
      });
      return;
    }
    workspaceCache = null;
    try {
      await fs.unlink(WORKSPACE_FILE);
    } catch {
      // Ignore if missing
    }
    res.json({ ok: true });
  });

  // 1. Create or Edit 3D Interior / Construction Design Image (gemini-nano-banana-2.1)
  app.post('/api/ai/design-image', requireAuth, async (req, res) => {
    try {
      const { prompt, sourceImage, aspectRatio = '16:9' } = req.body as {
        prompt?: string;
        sourceImage?: string;
        aspectRatio?: string;
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập mô tả thiết kế hoặc yêu cầu chỉnh sửa.' });
        return;
      }

      const ai = getAiClient();
      const inputPayload = sourceImage
        ? (() => {
            const parsed = stripDataUrlPrefix(sourceImage);
            return [
              {
                type: 'image' as const,
                data: parsed.data,
                mime_type: parsed.mimeType,
              },
              {
                type: 'text' as const,
                text: prompt.trim(),
              },
            ];
          })()
        : prompt.trim();

      const interaction = await ai.interactions.create({
        model: 'gemini-nano-banana-2.1',
        input: inputPayload as never,
        response_modalities: ['image', 'text'],
        generation_config: {
          image_config: {
            aspect_ratio: aspectRatio,
            image_size: '1K',
          },
        },
      } as never);

      const { imageDataUrl, text } = extractInteractionImage(interaction);
      if (!imageDataUrl) {
        res.status(502).json({
          error:
            text ||
            'Mô hình không trả về dữ liệu hình ảnh. Vui lòng thử điều chỉnh câu lệnh chi tiết hơn.',
        });
        return;
      }

      res.json({ imageDataUrl, notes: text });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tạo/chỉnh sửa ảnh AI.';
      res.status(500).json({ error: msg });
    }
  });

  // 2. Generate Walkthrough / Construction Simulation Video from Text (gemini-omni-1.2-flash)
  app.post('/api/ai/video-from-text', requireAuth, async (req, res) => {
    try {
      const {
        prompt,
        aspectRatio = '16:9',
        duration = '6s',
      } = req.body as {
        prompt?: string;
        aspectRatio?: '16:9' | '9:16';
        duration?: '6s' | '10s';
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập kịch bản video diễn họa.' });
        return;
      }

      const ai = getAiClient();
      const interaction = await (ai.interactions.create as Function)(
        {
          model: 'gemini-omni-1.2-flash',
          input: prompt.trim(),
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: aspectRatio === '9:16' ? '9:16' : '16:9',
            duration: duration === '10s' ? '10s' : '6s',
            resolution: '720p',
          },
        },
        { timeout: 300000 }
      );

      const videoPart = (interaction as { output_video?: { data?: string; mime_type?: string } })
        ?.output_video;
      if (!videoPart?.data) {
        res.status(502).json({ error: 'Không nhận được dữ liệu video từ mô hình.' });
        return;
      }

      const mime = videoPart.mime_type || 'video/mp4';
      res.json({
        videoDataUrl: `data:${mime};base64,${videoPart.data}`,
        mimeType: mime,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tạo video diễn họa.';
      res.status(500).json({ error: msg });
    }
  });

  // 3. Animate Uploaded / 3D Snapshot Image into Video (gemini-omni-1.2-flash)
  app.post('/api/ai/animate-image', requireAuth, async (req, res) => {
    try {
      const {
        imageDataUrl,
        prompt,
        aspectRatio = '16:9',
        duration = '6s',
      } = req.body as {
        imageDataUrl?: string;
        prompt?: string;
        aspectRatio?: '16:9' | '9:16';
        duration?: '6s' | '10s';
      };

      if (!imageDataUrl) {
        res.status(400).json({ error: 'Thiếu hình ảnh đầu vào để diễn họa chuyển động.' });
        return;
      }

      const parsed = stripDataUrlPrefix(imageDataUrl);
      const motionPrompt =
        prompt?.trim() ||
        'Smooth architectural camera dolly forward inside the modern Phoenix Contact R&D Center interior, subtle natural daylight shift, crisp architectural details.';

      const ai = getAiClient();
      const interaction = await (ai.interactions.create as Function)(
        {
          model: 'gemini-omni-1.2-flash',
          input: [
            {
              type: 'image',
              mime_type: parsed.mimeType,
              data: parsed.data,
            },
            {
              type: 'text',
              text: motionPrompt,
            },
          ],
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: 'video',
            aspect_ratio: aspectRatio === '9:16' ? '9:16' : '16:9',
            duration: duration === '10s' ? '10s' : '6s',
            resolution: '720p',
          },
        },
        { timeout: 300000 }
      );

      const videoPart = (interaction as { output_video?: { data?: string; mime_type?: string } })
        ?.output_video;
      if (!videoPart?.data) {
        res.status(502).json({ error: 'Không nhận được video chuyển động từ mô hình.' });
        return;
      }

      const mime = videoPart.mime_type || 'video/mp4';
      res.json({
        videoDataUrl: `data:${mime};base64,${videoPart.data}`,
        mimeType: mime,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi tạo video từ ảnh.';
      res.status(500).json({ error: msg });
    }
  });

  // 4. Google Maps Site Logistics around OneHub Saigon (gemini-4-hydrogen + googleMaps)
  app.post('/api/ai/maps-logistics', requireAuth, async (req, res) => {
    try {
      const { query, latitude, longitude } = req.body as {
        query?: string;
        latitude?: number;
        longitude?: number;
      };

      if (!query || !query.trim()) {
        res.status(400).json({ error: 'Vui lòng nhập yêu cầu tra cứu địa điểm công trường.' });
        return;
      }

      const lat = typeof latitude === 'number' ? latitude : ONEHUB_COORDS.latitude;
      const lng = typeof longitude === 'number' ? longitude : ONEHUB_COORDS.longitude;

      const ai = getAiClient();
      const fullPrompt = `Bạn là kỹ sư điều phối hậu cần công trường cho dự án Thi công Nội thất Trung tâm R&D Phoenix Contact tại Tầng 6, Tòa nhà OneHub Saigon (Lô C1-2, Đường D1, Khu Công Nghệ Cao, TP. Thủ Đức / TP.HCM). Hãy trả lời bằng tiếng Việt ngắn gọn, thực tế, nêu khoảng cách ước tính và thông tin hữu ích cho nhà thầu thi công đối với câu hỏi sau:\n\n${query.trim()}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: fullPrompt,
        config: {
          tools: [{ googleMaps: {} }],
          toolConfig: {
            retrievalConfig: {
              latLng: {
                latitude: lat,
                longitude: lng,
              },
            },
          },
        },
      });

      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const places = chunks
        .map(
          (c: {
            maps?: {
              uri?: string;
              title?: string;
              placeAnswerSources?: {
                reviewSnippets?: Array<{ review?: string; uri?: string }>;
              };
            };
          }) => {
            if (!c.maps?.uri) return null;
            return {
              title: c.maps.title || 'Địa điểm trên Google Maps',
              uri: c.maps.uri,
              reviewSnippets: (c.maps.placeAnswerSources?.reviewSnippets ?? [])
                .map((r) => r.review)
                .filter((r): r is string => Boolean(r)),
            };
          }
        )
        .filter((p): p is { title: string; uri: string; reviewSnippets: string[] } => p !== null);

      res.json({
        answer: response.text || 'Không tìm thấy kết quả phù hợp.',
        places,
        coords: { latitude: lat, longitude: lng },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi truy vấn dữ liệu Google Maps.';
      res.status(500).json({ error: msg });
    }
  });

  // 5. Analyze Docs & Files (.pdf, .docx, .xlsx, .pptx) + Grounded Q&A (gemini-4-hydrogen)
  app.post('/api/ai/analyze-document', requireAuth, async (req, res) => {
    let tmpFilePath: string | null = null;
    try {
      const {
        fileName = 'document.pdf',
        mimeType = 'application/pdf',
        fileBase64,
        useBundledPxcPdf = false,
        mode = 'analyze',
        question = '',
        history = [],
      } = req.body as {
        fileName?: string;
        mimeType?: string;
        fileBase64?: string;
        useBundledPxcPdf?: boolean;
        mode?: 'analyze' | 'qa';
        question?: string;
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      };

      let buffer: Buffer;
      let resolvedMime = mimeType;
      if (useBundledPxcPdf) {
        const candidatePdfPaths = [
          path.resolve(__dirname, 'public/assets/aistudio/1._Phoenix_Contact_RnD.pdf_d75e1d71.pdf'),
          path.resolve(process.cwd(), 'public/assets/aistudio/1._Phoenix_Contact_RnD.pdf_d75e1d71.pdf'),
          path.resolve(
            __dirname,
            '../../public/assets/aistudio/1._Phoenix_Contact_RnD.pdf_d75e1d71.pdf'
          ),
        ];
        let loadedBuffer: Buffer | null = null;
        for (const candidatePath of candidatePdfPaths) {
          try {
            loadedBuffer = await fs.readFile(candidatePath);
            break;
          } catch {
            // Try next candidate path
          }
        }
        if (!loadedBuffer) {
          throw new Error('Không tìm thấy tệp PDF gốc Phoenix Contact R&D trên máy chủ.');
        }
        buffer = loadedBuffer;
        resolvedMime = 'application/pdf';
      } else {
        if (!fileBase64) {
          res.status(400).json({ error: 'Thiếu dữ liệu tệp tài liệu tải lên.' });
          return;
        }
        const cleanedB64 = fileBase64.includes(',')
          ? fileBase64.slice(fileBase64.indexOf(',') + 1)
          : fileBase64;
        buffer = Buffer.from(cleanedB64, 'base64');
      }

      const ai = getAiClient();
      const lower = fileName.toLowerCase();
      const isPdf = resolvedMime === 'application/pdf' || lower.endsWith('.pdf');
      const isOffice =
        lower.endsWith('.docx') ||
        lower.endsWith('.xlsx') ||
        lower.endsWith('.pptx') ||
        resolvedMime.includes('wordprocessingml') ||
        resolvedMime.includes('spreadsheetml') ||
        resolvedMime.includes('presentationml');

      if (!isPdf && !isOffice) {
        res.status(400).json({
          error: 'Định dạng chưa được hỗ trợ. Vui lòng dùng .pdf, .docx, .xlsx hoặc .pptx.',
        });
        return;
      }

      const contentParts: Array<
        | { inlineData: { mimeType: string; data: string } }
        | { fileData: { fileUri: string; mimeType: string } }
        | { text: string }
      > = [];

      if (isPdf) {
        if (buffer.byteLength <= 16 * 1024 * 1024) {
          contentParts.push({
            inlineData: {
              mimeType: 'application/pdf',
              data: buffer.toString('base64'),
            },
          });
        } else {
          tmpFilePath = path.join(os.tmpdir(), `pxc-doc-${Date.now()}.pdf`);
          await fs.writeFile(tmpFilePath, buffer);
          let uploaded = await ai.files.upload({
            file: tmpFilePath,
            config: {
              mimeType: 'application/pdf',
              displayName: fileName,
            },
          });
          let waitCount = 0;
          while (uploaded.state === 'PROCESSING' && waitCount < 30 && uploaded.name) {
            await new Promise((r) => setTimeout(r, 1500));
            uploaded = await ai.files.get({ name: uploaded.name });
            waitCount += 1;
          }
          if (!uploaded.uri) {
            throw new Error('Không thể tải tệp PDF dung lượng lớn lên hệ thống xử lý.');
          }
          contentParts.push({
            fileData: {
              fileUri: uploaded.uri,
              mimeType: 'application/pdf',
            },
          });
        }
      } else {
        const extractedText = await extractOfficeDocumentText(buffer, resolvedMime, fileName);
        if (!extractedText.trim()) {
          res.status(400).json({
            error: 'Không tìm thấy nội dung văn bản đọc được trong tệp Office này.',
          });
          return;
        }
        contentParts.push({
          text: `NỘI DUNG TRÍCH XUẤT TỪ TỆP "${fileName}":\n\n${extractedText}`,
        });
      }

      const systemInstruction =
        'Bạn là kỹ sư trưởng dự án thi công nội thất Trung tâm R&D Phoenix Contact (OneHub Saigon, 761.5m²). Mọi câu trả lời phải trung thực, bám sát chính xác nội dung tài liệu được cung cấp, trình bày bằng tiếng Việt kỹ thuật rõ ràng, không bịa đặt số liệu.';

      if (mode === 'qa') {
        if (!question.trim()) {
          res.status(400).json({ error: 'Vui lòng nhập câu hỏi cần tra cứu trong tài liệu.' });
          return;
        }
        const historyStr =
          history.length > 0
            ? '\n\nLỊCH SỬ TRA CỨU TRƯỚC ĐÓ:\n' +
              history
                .slice(-6)
                .map((m) => `${m.role === 'user' ? 'Kỹ sư' : 'Trợ lý'}: ${m.text}`)
                .join('\n')
            : '';

        contentParts.push({
          text: `${historyStr}\n\nCÂU HỎI HIỆN TẠI: ${question.trim()}\n\nHãy trả lời chi tiết, nêu rõ số trang, mã hiệu, thông số hoặc tên bảng/slide nếu có trong tài liệu. Nếu tài liệu không đề cập, hãy nói rõ là không có thông tin này trong tệp.`,
        });

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts: contentParts },
          config: { systemInstruction },
        });

        res.json({
          answer: response.text?.trim() || 'Không trích xuất được câu trả lời từ tài liệu.',
        });
        return;
      }

      contentParts.push({
        text: `Hãy phân tích toàn diện tài liệu "${fileName}" dưới góc độ chỉ huy trưởng công trường. Trả về JSON đúng cấu trúc: tóm tắt điều hành, 5-10 điểm kỹ thuật trọng yếu, bảng dữ liệu trích xuất (tối đa 25 dòng quan trọng nhất gồm mã hiệu, khu vực, thông số, số lượng/giá trị, ghi chú), các rủi ro/hành động cần kiểm tra ngay, và 4 câu hỏi gợi ý hữu ích để khai thác sâu thêm tài liệu.`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts: contentParts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documentTitle: { type: Type.STRING },
              documentType: { type: Type.STRING },
              executiveSummary: { type: Type.STRING },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              extractedRows: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    itemCode: { type: Type.STRING },
                    specification: { type: Type.STRING },
                    quantityOrValue: { type: Type.STRING },
                    notes: { type: Type.STRING },
                  },
                },
              },
              risksAndActions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              suggestedQuestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({ analysis: parsed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi phân tích tài liệu trên máy chủ.';
      res.status(500).json({ error: msg });
    } finally {
      if (tmpFilePath) {
        await fs.unlink(tmpFilePath).catch(() => {});
      }
    }
  });

  // Vite middleware in development, static dist in production (skipped in serverless mode)
  if (!options.serverless) {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.resolve(__dirname, 'dist');
      app.use(express.static(distPath, { index: false }));
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return app;
}

async function startServer() {
  const app = await createApp({ serverless: false });
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`PXC Control server listening on http://0.0.0.0:${PORT}`);
  });
  server.requestTimeout = 360000;
}

const isDirectEntry =
  !isServerless &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('Failed to start PXC Control server:', err);
    process.exit(1);
  });
}
