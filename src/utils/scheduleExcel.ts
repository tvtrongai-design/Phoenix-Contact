import * as XLSX from 'xlsx';
import { DISCIPLINE_LABELS, PROJECT_PHASES } from '../data/pxcProjectData';
import {
  AuthorizedUser,
  Discipline,
  MilestoneStatus,
  ProjectMilestone,
  ProjectPhaseId,
  SiteDailyLog,
  TaskStatus,
  UserRole,
  WbsTask,
} from '../types';
import { ROLE_META } from './authSession';
import { formatDayToFullDate, isoDateToDayNumber } from './format';

const SHEET_WBS = 'Ke_Hoach_WBS';
const SHEET_MILESTONES = 'Cot_Moc_Trong_Yeu';
const SHEET_LOGS = 'Nhat_Ky_Cong_Truong';
const SHEET_ROSTER = 'Danh_Sach_Nhan_Su';

const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  not_started: 'Chưa bắt đầu',
  in_progress: 'Đang thực hiện',
  delayed: 'Chậm tiến độ',
  completed: 'Hoàn thành',
};

const MILESTONE_STATUS_LABELS: Record<MilestoneStatus, string> = {
  upcoming: 'Theo kế hoạch',
  at_risk: 'Có rủi ro',
  achieved: 'Đã đạt',
  overdue: 'Quá hạn',
};

function normalizeHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');
}

function getField(row: Record<string, unknown>, candidates: string[]): unknown {
  const map = new Map<string, unknown>();
  for (const [k, v] of Object.entries(row)) {
    map.set(normalizeHeader(k), v);
  }
  for (const cand of candidates) {
    const norm = normalizeHeader(cand);
    if (map.has(norm)) return map.get(norm);
  }
  for (const [normKey, val] of map.entries()) {
    for (const cand of candidates) {
      const norm = normalizeHeader(cand);
      if (norm && normKey.includes(norm)) return val;
    }
  }
  return undefined;
}

function parseExcelOrTextDateToDay(
  raw: unknown,
  projectStartDate: string,
  fallbackDay: number
): number {
  if (raw === null || raw === undefined || raw === '') return fallbackDay;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const yyyy = raw.getFullYear();
    const mm = String(raw.getMonth() + 1).padStart(2, '0');
    const dd = String(raw.getDate()).padStart(2, '0');
    return isoDateToDayNumber(projectStartDate, `${yyyy}-${mm}-${dd}`);
  }

  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw > 30000 && raw < 80000) {
      const utcMs = Math.round((raw - 25569) * 86_400_000);
      const d = new Date(utcMs);
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      return isoDateToDayNumber(projectStartDate, `${yyyy}-${mm}-${dd}`);
    }
    return Math.max(1, Math.min(60, Math.round(raw)));
  }

  const text = String(raw).trim();
  if (!text) return fallbackDay;

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text);
  if (isoMatch) {
    const iso = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
    return isoDateToDayNumber(projectStartDate, iso);
  }

  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(text);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    const yyyyRaw = dmyMatch[3];
    const yyyy = yyyyRaw.length === 2 ? `20${yyyyRaw}` : yyyyRaw;
    return isoDateToDayNumber(projectStartDate, `${yyyy}-${mm}-${dd}`);
  }

  const dmMatch = /^(\d{1,2})[/-](\d{1,2})$/.exec(text);
  if (dmMatch) {
    const dd = dmMatch[1].padStart(2, '0');
    const mmNum = Number(dmMatch[2]);
    const mm = String(mmNum).padStart(2, '0');
    const startYear = Number(projectStartDate.slice(0, 4)) || 2026;
    const yyyy = mmNum <= 3 ? startYear + 1 : startYear;
    return isoDateToDayNumber(projectStartDate, `${yyyy}-${mm}-${dd}`);
  }

  const dayNumMatch = /(?:ngay|n)?\s*(\d{1,3})/i.exec(text);
  if (dayNumMatch) {
    const num = Number(dayNumMatch[1]);
    if (Number.isFinite(num) && num >= 1) return Math.min(60, num);
  }

  return fallbackDay;
}

function normalizePhaseId(raw: unknown): ProjectPhaseId {
  const s = normalizeHeader(String(raw || ''));
  if (!s) return 'construction';
  if (s === 'sdw' || s.includes('gd01') || s.includes('thietke') || s.includes('phaply')) {
    return 'sdw';
  }
  if (
    s === 'procurement' ||
    s.includes('gd02') ||
    s.includes('dauthau') ||
    s.includes('muasam')
  ) {
    return 'procurement';
  }
  if (
    s === 'commissioning' ||
    s.includes('gd04') ||
    s.includes('tc') ||
    s.includes('nghiemthu') ||
    s.includes('bangiao')
  ) {
    return 'commissioning';
  }
  return 'construction';
}

function normalizeDiscipline(raw: unknown): Discipline {
  const s = normalizeHeader(String(raw || ''));
  if (!s) return 'ARCH';
  if (s === 'pm' || s.includes('quanly') || s.includes('phaply')) return 'PM';
  if (s === 'acmv' || s.includes('dhkk') || s.includes('dieuhoa') || s.includes('thonggio')) {
    return 'ACMV';
  }
  if (s === 'elv' || s.includes('diennhe') || s.includes('baochay')) return 'ELV';
  if (s === 'elec' || s.includes('hedien') || s.includes('hethongdien') || s.includes('chieusang')) {
    return 'ELEC';
  }
  if (s === 'psff' || s.includes('pccc') || s.includes('capthoat')) return 'PS_FF';
  return 'ARCH';
}

function normalizeTaskStatus(raw: unknown, progress: number): TaskStatus {
  const s = normalizeHeader(String(raw || ''));
  if (progress >= 100 || s === 'completed' || s.includes('hoanthanh') || s.includes('xong')) {
    return 'completed';
  }
  if (s === 'delayed' || s.includes('cham') || s.includes('tre')) return 'delayed';
  if (progress === 0 || s === 'notstarted' || s.includes('chuabatdau')) return 'not_started';
  return 'in_progress';
}

function normalizeMilestoneStatus(raw: unknown): MilestoneStatus {
  const s = normalizeHeader(String(raw || ''));
  if (s === 'achieved' || s.includes('dadat') || s.includes('xong')) return 'achieved';
  if (s === 'overdue' || s.includes('quahan') || s.includes('tre')) return 'overdue';
  if (s === 'atrisk' || s.includes('ruiro')) return 'at_risk';
  return 'upcoming';
}

function normalizeBoolean(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw > 0;
  const s = normalizeHeader(String(raw || ''));
  return s === 'co' || s === 'yes' || s === 'true' || s === '1' || s === 'x' || s.includes('gang');
}

export function exportScheduleAndLogsExcel(
  tasks: WbsTask[],
  milestones: ProjectMilestone[],
  dailyLogs: SiteDailyLog[],
  projectStartDate: string
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: WBS Schedule
  const wbsRows = tasks.map((t) => {
    const phase = PROJECT_PHASES.find((p) => p.id === t.phaseId);
    const endDay = t.startDay + t.durationDays - 1;
    return {
      'Mã WBS': t.wbsCode,
      'Giai đoạn': phase ? `${phase.code} · ${phase.shortName}` : t.phaseId,
      'Tên công việc': t.name,
      'Bộ môn': DISCIPLINE_LABELS[t.discipline] ?? t.discipline,
      'Khu vực': t.zone,
      'Phụ trách': t.owner,
      'Ngày bắt đầu (DD/MM/YYYY)': formatDayToFullDate(projectStartDate, t.startDay),
      'Ngày kết thúc (DD/MM/YYYY)': formatDayToFullDate(projectStartDate, endDay),
      'Thời lượng (ngày)': t.durationDays,
      'Đường găng': t.isCritical ? 'Có' : 'Không',
      'Tiến độ (%)': t.progress,
      'Trạng thái': TASK_STATUS_LABELS[t.status] ?? t.status,
      'Phụ thuộc WBS': t.dependency ?? '',
      'Ghi chú': t.notes ?? '',
    };
  });
  const wsWbs = XLSX.utils.json_to_sheet(wbsRows);
  wsWbs['!cols'] = [
    { wch: 10 },
    { wch: 24 },
    { wch: 46 },
    { wch: 24 },
    { wch: 26 },
    { wch: 20 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 12 },
    { wch: 13 },
    { wch: 16 },
    { wch: 14 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsWbs, SHEET_WBS);

  // Sheet 2: Milestones
  const msRows = milestones.map((m) => {
    const phase = PROJECT_PHASES.find((p) => p.id === m.phaseId);
    return {
      'Mã mốc': m.code,
      'Giai đoạn': phase ? `${phase.code} · ${phase.shortName}` : m.phaseId,
      'Tên cột mốc': m.title,
      'Cổng phê duyệt': m.approvalGate,
      'Sản phẩm bàn giao': m.deliverable,
      'Ngày mục tiêu (DD/MM/YYYY)': formatDayToFullDate(projectStartDate, m.targetDay),
      'Phụ trách': m.owner,
      'Trạng thái': MILESTONE_STATUS_LABELS[m.status] ?? m.status,
    };
  });
  const wsMs = XLSX.utils.json_to_sheet(msRows);
  wsMs['!cols'] = [
    { wch: 10 },
    { wch: 24 },
    { wch: 42 },
    { wch: 24 },
    { wch: 42 },
    { wch: 22 },
    { wch: 22 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMs, SHEET_MILESTONES);

  // Sheet 3: Daily Site Logs
  const logRows = dailyLogs.map((l) => ({
    'Ngày thứ (1-60)': l.dayNumber,
    'Ngày lịch (DD/MM/YYYY)': l.dateLabel,
    'Nhân sự Kiến trúc': l.manpowerArch,
    'Nhân sự M&E': l.manpowerMe,
    'An toàn HSE': l.safetyStatus,
    'Giám sát': l.supervisor,
    'Nội dung công việc & vướng mắc': l.summary,
  }));
  const wsLogs = XLSX.utils.json_to_sheet(logRows);
  wsLogs['!cols'] = [
    { wch: 14 },
    { wch: 20 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 22 },
    { wch: 56 },
  ];
  XLSX.utils.book_append_sheet(wb, wsLogs, SHEET_LOGS);

  const todayTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `PXC_KeHoach_60Ngay_NhatKy_${todayTag}.xlsx`);
}

export interface ParsedScheduleExcelBundle {
  tasks: Omit<WbsTask, 'id'>[];
  milestones: Omit<ProjectMilestone, 'id'>[];
  dailyLogs: Omit<SiteDailyLog, 'id'>[];
  sheetNames: string[];
}

export async function parseScheduleAndLogsExcel(
  file: File,
  projectStartDate: string,
  currentDay: number
): Promise<ParsedScheduleExcelBundle> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  const tasks: Omit<WbsTask, 'id'>[] = [];
  const milestones: Omit<ProjectMilestone, 'id'>[] = [];
  const dailyLogs: Omit<SiteDailyLog, 'id'>[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    if (rows.length === 0) continue;

    const firstKeys = Object.keys(rows[0]).map(normalizeHeader);
    const normSheet = normalizeHeader(sheetName);

    const looksLikeWbs =
      normSheet.includes('wbs') ||
      normSheet.includes('kehoach') ||
      normSheet.includes('gantt') ||
      firstKeys.some((k) => k.includes('mawbs') || k.includes('tencongviec'));

    const looksLikeMilestones =
      normSheet.includes('cotmoc') ||
      normSheet.includes('milestone') ||
      firstKeys.some((k) => k.includes('mamoc') || k.includes('tencotmoc'));

    const looksLikeLogs =
      normSheet.includes('nhatky') ||
      normSheet.includes('log') ||
      firstKeys.some((k) => k.includes('nhansukientruc') || k.includes('ngaythu'));

    if (looksLikeWbs) {
      rows.forEach((row, idx) => {
        const wbsCode = String(getField(row, ['Mã WBS', 'wbsCode', 'Mã']) ?? '').trim();
        const name = String(getField(row, ['Tên công việc', 'Hạng mục', 'name']) ?? '').trim();
        if (!wbsCode && !name) return;

        const startDay = parseExcelOrTextDateToDay(
          getField(row, ['Ngày bắt đầu', 'startDay', 'Bắt đầu']),
          projectStartDate,
          currentDay
        );
        const rawEnd = getField(row, ['Ngày kết thúc', 'endDay', 'Kết thúc']);
        const rawDur = Number(getField(row, ['Thời lượng', 'Số ngày', 'durationDays']));
        let durationDays = 5;
        if (Number.isFinite(rawDur) && rawDur >= 1) {
          durationDays = Math.min(60, Math.round(rawDur));
        } else if (rawEnd !== undefined && rawEnd !== '') {
          const endDay = parseExcelOrTextDateToDay(rawEnd, projectStartDate, startDay + 4);
          durationDays = Math.max(1, endDay - startDay + 1);
        }

        const rawProg = Number(getField(row, ['Tiến độ', 'Tiến độ (%)', 'progress']));
        const progress = Number.isFinite(rawProg)
          ? Math.min(100, Math.max(0, Math.round(rawProg)))
          : 0;

        const status = normalizeTaskStatus(getField(row, ['Trạng thái', 'status']), progress);
        const dep = String(getField(row, ['Phụ thuộc', 'dependency']) ?? '').trim();
        const notes = String(getField(row, ['Ghi chú', 'notes']) ?? '').trim();

        tasks.push({
          wbsCode: wbsCode || `3.${idx + 1}`,
          phaseId: normalizePhaseId(getField(row, ['Giai đoạn', 'phaseId'])),
          name: name || `Hạng mục ${wbsCode}`,
          discipline: normalizeDiscipline(getField(row, ['Bộ môn', 'discipline'])),
          startDay,
          durationDays,
          progress,
          status,
          isCritical: normalizeBoolean(getField(row, ['Đường găng', 'isCritical'])),
          owner: String(getField(row, ['Phụ trách', 'owner']) ?? 'Trần Anh Phương').trim(),
          zone: String(getField(row, ['Khu vực', 'zone']) ?? 'Toàn tầng 6').trim(),
          ...(dep ? { dependency: dep } : {}),
          ...(notes ? { notes } : {}),
        });
      });
    } else if (looksLikeMilestones) {
      rows.forEach((row, idx) => {
        const code = String(getField(row, ['Mã mốc', 'code']) ?? '').trim();
        const title = String(getField(row, ['Tên cột mốc', 'title']) ?? '').trim();
        if (!code && !title) return;

        const targetDay = parseExcelOrTextDateToDay(
          getField(row, ['Ngày mục tiêu', 'Mục tiêu', 'targetDay']),
          projectStartDate,
          currentDay
        );

        milestones.push({
          code: code || `M${idx + 1}`,
          phaseId: normalizePhaseId(getField(row, ['Giai đoạn', 'phaseId'])),
          title: title || code,
          targetDay,
          owner: String(getField(row, ['Phụ trách', 'owner']) ?? 'Trần Anh Phương').trim(),
          approvalGate: String(
            getField(row, ['Cổng phê duyệt', 'approvalGate']) ?? 'Phoenix Contact (CĐT)'
          ).trim(),
          deliverable: String(
            getField(row, ['Sản phẩm bàn giao', 'deliverable']) ?? ''
          ).trim(),
          status: normalizeMilestoneStatus(getField(row, ['Trạng thái', 'status'])),
        });
      });
    } else if (looksLikeLogs) {
      rows.forEach((row) => {
        const summary = String(
          getField(row, ['Nội dung công việc', 'Nội dung', 'summary']) ?? ''
        ).trim();
        if (!summary) return;

        const rawDay = getField(row, ['Ngày thứ', 'dayNumber']);
        const rawDate = getField(row, ['Ngày lịch', 'dateLabel']);
        const dayNumber =
          rawDay !== undefined && rawDay !== ''
            ? parseExcelOrTextDateToDay(rawDay, projectStartDate, currentDay)
            : parseExcelOrTextDateToDay(rawDate, projectStartDate, currentDay);

        const arch = Number(getField(row, ['Nhân sự Kiến trúc', 'manpowerArch']));
        const me = Number(getField(row, ['Nhân sự M&E', 'manpowerMe']));
        const hseRaw = String(getField(row, ['An toàn HSE', 'safetyStatus']) ?? '').toLowerCase();

        dailyLogs.push({
          dayNumber,
          dateLabel: formatDayToFullDate(projectStartDate, dayNumber),
          weather: 'Trong nhà (Tầng 6)',
          manpowerArch: Number.isFinite(arch) && arch >= 0 ? Math.round(arch) : 14,
          manpowerMe: Number.isFinite(me) && me >= 0 ? Math.round(me) : 12,
          summary,
          safetyStatus: hseRaw.includes('lưu ý') || hseRaw.includes('chú ý') ? 'Cần lưu ý' : 'An toàn',
          supervisor: String(getField(row, ['Giám sát', 'supervisor']) ?? 'Trần Anh Phương').trim(),
        });
      });
    }
  }

  return {
    tasks,
    milestones,
    dailyLogs,
    sheetNames: wb.SheetNames,
  };
}

// Excel Export / Import for Admin Personnel Roster
export function exportRosterExcel(users: AuthorizedUser[]): void {
  const wb = XLSX.utils.book_new();
  const rows = users.map((u) => ({
    'Họ và tên': u.fullName,
    Email: u.email,
    'Số điện thoại': u.phone,
    'Đơn vị / Bộ môn': u.organization,
    'Vai trò phân quyền': ROLE_META[u.role]?.label ?? u.role,
    'Mã vai trò': u.role,
    'Trạng thái': u.active ? 'Đang hoạt động' : 'Tạm khóa',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 24 },
    { wch: 28 },
    { wch: 16 },
    { wch: 26 },
    { wch: 28 },
    { wch: 16 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, SHEET_ROSTER);
  const todayTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `PXC_Danh_Sach_Nhan_Su_${todayTag}.xlsx`);
}

function normalizeUserRole(raw: unknown): UserRole {
  const s = normalizeHeader(String(raw || ''));
  if (s === 'admin' || s.includes('quantri')) return 'admin';
  if (s === 'commander' || s.includes('chihuy') || s === 'cht') return 'commander';
  if (s === 'coordinator' || s.includes('dieuphoi')) return 'coordinator';
  if (s === 'subcontractor' || s.includes('nhathau') || s.includes('thauphu')) {
    return 'subcontractor';
  }
  if (s === 'director' || s.includes('giamdoc') || s === 'bgd') return 'director';
  if (s === 'client' || s.includes('khachhang') || s.includes('phoenix') || s === 'cdt') {
    return 'client';
  }
  return 'supervisor';
}

export async function parseRosterExcel(
  file: File
): Promise<Array<Omit<AuthorizedUser, 'id' | 'createdAt'>>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const result: Array<Omit<AuthorizedUser, 'id' | 'createdAt'>> = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    for (const row of rows) {
      const fullName = String(getField(row, ['Họ và tên', 'Họ tên', 'fullName', 'name']) ?? '').trim();
      const email = String(getField(row, ['Email', 'email']) ?? '').trim().toLowerCase();
      const phone = String(getField(row, ['Số điện thoại', 'SĐT', 'Điện thoại', 'phone']) ?? '').trim();
      if (!fullName || (!email && !phone)) continue;

      const roleRaw =
        getField(row, ['Mã vai trò', 'role']) ||
        getField(row, ['Vai trò phân quyền', 'Vai trò']);
      const statusRaw = String(getField(row, ['Trạng thái', 'active']) ?? '').toLowerCase();
      const isLocked = statusRaw.includes('khóa') || statusRaw === 'false' || statusRaw === '0';

      result.push({
        fullName,
        email,
        phone,
        organization: String(
          getField(row, ['Đơn vị', 'Bộ môn', 'organization']) ?? 'Đội dự án PXC'
        ).trim(),
        role: normalizeUserRole(roleRaw),
        active: !isLocked,
      });
    }
  }

  return result;
}
