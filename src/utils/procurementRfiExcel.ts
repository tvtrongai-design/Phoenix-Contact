import * as XLSX from 'xlsx';
import { DISCIPLINE_LABELS, PROCUREMENT_STATUS_META } from '../data/pxcProjectData';
import {
  Discipline,
  ProcurementItem,
  ProcurementStatus,
  RfiIssue,
  RfiSeverity,
  RfiStatus,
} from '../types';
import { formatDayToFullDate, isoDateToDayNumber } from './format';

const SHEET_PROCUREMENT = 'Vat_Tu_LongLead';
const SHEET_RFI = 'RFI_Ky_Thuat';

const RFI_SEVERITY_LABELS: Record<RfiSeverity, string> = {
  critical: 'Khẩn cấp',
  high: 'Cao',
  medium: 'Trung bình',
};

const RFI_STATUS_LABELS: Record<RfiStatus, string> = {
  open: 'Đang mở',
  pending_approval: 'Chờ CĐT/BQL duyệt',
  resolved: 'Đã chốt xử lý',
};

export function exportProcurementAndRfiExcel(
  procurementItems: ProcurementItem[],
  rfiIssues: RfiIssue[],
  projectStartDate: string
): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Vật tư Long-Lead
  const procRows = procurementItems.map((item) => ({
    'Mã vật tư': item.code,
    'Tên vật tư / Thiết bị': item.name,
    'Tham chiếu SDW': item.specRef,
    'Bộ môn': DISCIPLINE_LABELS[item.discipline] ?? item.discipline,
    'Nhà cung cấp': item.vendor,
    'Lead-time (ngày)': item.leadTimeDays,
    'Hạn đặt PO (DD/MM/YYYY)': formatDayToFullDate(projectStartDate, item.orderDeadlineDay),
    'Ngày giao mục tiêu (DD/MM/YYYY)': formatDayToFullDate(
      projectStartDate,
      item.deliveryTargetDay
    ),
    'Trạng thái': PROCUREMENT_STATUS_META[item.status]?.label ?? item.status,
    'Ghi chú kỹ thuật / CO-CQ': item.notes,
  }));

  const wsProc = XLSX.utils.json_to_sheet(procRows);
  wsProc['!cols'] = [
    { wch: 12 },
    { wch: 42 },
    { wch: 16 },
    { wch: 24 },
    { wch: 30 },
    { wch: 16 },
    { wch: 22 },
    { wch: 26 },
    { wch: 26 },
    { wch: 45 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProc, SHEET_PROCUREMENT);

  // Sheet 2: RFI Kỹ thuật & Điểm nghẽn
  const rfiRows = rfiIssues.map((rfi) => ({
    'Mã RFI': rfi.code,
    'Nội dung vướng mắc': rfi.title,
    'Bộ môn': DISCIPLINE_LABELS[rfi.discipline] ?? rfi.discipline,
    'Bản vẽ gốc': rfi.drawingRef,
    'Trang PDF': rfi.pdfPage ?? '',
    'Mức độ': RFI_SEVERITY_LABELS[rfi.severity] ?? rfi.severity,
    'Ngày phát sinh (DD/MM/YYYY)': formatDayToFullDate(projectStartDate, rfi.raisedDay),
    'Hạn xử lý (DD/MM/YYYY)': formatDayToFullDate(projectStartDate, rfi.dueDay),
    'Đầu mối xử lý': rfi.owner,
    'Tác động tiến độ': rfi.impact,
    'Hướng xử lý': rfi.resolution,
    'Trạng thái': RFI_STATUS_LABELS[rfi.status] ?? rfi.status,
  }));

  const wsRfi = XLSX.utils.json_to_sheet(rfiRows);
  wsRfi['!cols'] = [
    { wch: 12 },
    { wch: 44 },
    { wch: 22 },
    { wch: 22 },
    { wch: 10 },
    { wch: 14 },
    { wch: 24 },
    { wch: 22 },
    { wch: 26 },
    { wch: 42 },
    { wch: 42 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRfi, SHEET_RFI);

  const todayTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `PXC_VatTu_va_RFI_${todayTag}.xlsx`);
}

function normalizeHeader(h: string): string {
  return String(h || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');
}

function getField(
  row: Record<string, unknown>,
  candidates: string[]
): unknown {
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
    // Excel serial date (typically > 30000 for years >= 1982)
    if (raw > 30000 && raw < 80000) {
      const utcMs = Math.round((raw - 25569) * 86_400_000);
      const d = new Date(utcMs);
      const yyyy = d.getUTCFullYear();
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(d.getUTCDate()).padStart(2, '0');
      return isoDateToDayNumber(projectStartDate, `${yyyy}-${mm}-${dd}`);
    }
    return Math.max(1, Math.round(raw));
  }

  const text = String(raw).trim();
  if (!text) return fallbackDay;

  // Match YYYY-MM-DD
  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text);
  if (isoMatch) {
    const iso = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
    return isoDateToDayNumber(projectStartDate, iso);
  }

  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/.exec(text);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    const yyyyRaw = dmyMatch[3];
    const yyyy = yyyyRaw.length === 2 ? `20${yyyyRaw}` : yyyyRaw;
    return isoDateToDayNumber(projectStartDate, `${yyyy}-${mm}-${dd}`);
  }

  // Match DD/MM
  const dmMatch = /^(\d{1,2})[/-](\d{1,2})$/.exec(text);
  if (dmMatch) {
    const dd = dmMatch[1].padStart(2, '0');
    const mmNum = Number(dmMatch[2]);
    const mm = String(mmNum).padStart(2, '0');
    const startYear = Number(projectStartDate.slice(0, 4)) || 2026;
    const yyyy = mmNum <= 3 ? startYear + 1 : startYear;
    return isoDateToDayNumber(projectStartDate, `${yyyy}-${mm}-${dd}`);
  }

  // Match N20 or Ngày 20 or pure number
  const dayNumMatch = /(?:ngay|n)?\s*(\d{1,3})/i.exec(text);
  if (dayNumMatch) {
    const num = Number(dayNumMatch[1]);
    if (Number.isFinite(num) && num >= 1) return num;
  }

  return fallbackDay;
}

function normalizeDiscipline(raw: unknown, allowPm = false): Discipline {
  const s = normalizeHeader(String(raw || ''));
  if (!s) return 'ARCH';
  if (s === 'arch' || s.includes('kientruc') || s.includes('hoanthien')) return 'ARCH';
  if (s === 'acmv' || s.includes('dieuhoa') || s.includes('hvac') || s.includes('thonggio')) {
    return 'ACMV';
  }
  if (s === 'elv' || s.includes('diennhe') || s.includes('mang')) return 'ELV';
  if (s === 'elec' || s.includes('dien') || s.includes('chieusang')) return 'ELEC';
  if (s === 'psff' || s.includes('pccc') || s.includes('capthoat')) return 'PS_FF';
  if (allowPm && (s === 'pm' || s.includes('quanly'))) return 'PM';
  return 'ARCH';
}

function normalizeProcurementStatus(raw: unknown): ProcurementStatus {
  const s = normalizeHeader(String(raw || ''));
  if (!s) return 'bidding';
  if (s === 'installed' || s.includes('lapdat')) return 'installed';
  if (s === 'delivered' || s.includes('tapket') || s.includes('dave')) return 'delivered';
  if (s === 'manufacturing' || s.includes('sanxuat') || s.includes('giacong')) {
    return 'manufacturing';
  }
  if (s === 'poissued' || s.includes('dadat') || s.includes('po')) return 'po_issued';
  if (s === 'submittal' || s.includes('trinhmau') || s.includes('catalog')) return 'submittal';
  return 'bidding';
}

function normalizeRfiSeverity(raw: unknown): RfiSeverity {
  const s = normalizeHeader(String(raw || ''));
  if (s === 'critical' || s.includes('khancap')) return 'critical';
  if (s === 'high' || s === 'cao') return 'high';
  return 'medium';
}

function normalizeRfiStatus(raw: unknown): RfiStatus {
  const s = normalizeHeader(String(raw || ''));
  if (s === 'resolved' || s.includes('dachot') || s.includes('dong') || s.includes('xong')) {
    return 'resolved';
  }
  if (s === 'pendingapproval' || s.includes('cho') || s.includes('duyet')) {
    return 'pending_approval';
  }
  return 'open';
}

export interface ParsedExcelBundle {
  procurementItems: Omit<ProcurementItem, 'id'>[];
  rfiIssues: Omit<RfiIssue, 'id'>[];
  sheetNames: string[];
}

export async function parseProcurementAndRfiExcel(
  file: File,
  projectStartDate: string,
  currentDay: number
): Promise<ParsedExcelBundle> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  const procurementItems: Omit<ProcurementItem, 'id'>[] = [];
  const rfiIssues: Omit<RfiIssue, 'id'>[] = [];

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    if (rows.length === 0) continue;

    const firstRowKeys = Object.keys(rows[0]).map(normalizeHeader);
    const normSheet = normalizeHeader(sheetName);

    const looksLikeProc =
      normSheet.includes('vattu') ||
      normSheet.includes('proc') ||
      normSheet.includes('longlead') ||
      firstRowKeys.some(
        (k) => k.includes('mavattu') || k.includes('nhacungcap') || k.includes('handatpo')
      );

    const looksLikeRfi =
      normSheet.includes('rfi') ||
      firstRowKeys.some(
        (k) => k.includes('marfi') || k.includes('vuongmac') || k.includes('tacdong')
      );

    if (looksLikeProc) {
      rows.forEach((row, idx) => {
        const name = String(
          getField(row, ['Tên vật tư', 'Tên vật tư / Thiết bị', 'name']) ?? ''
        ).trim();
        const code = String(getField(row, ['Mã vật tư', 'Mã', 'code']) ?? '').trim();
        if (!name && !code) return;

        const orderDeadlineDay = parseExcelOrTextDateToDay(
          getField(row, ['Hạn đặt PO', 'Hạn đặt', 'orderDeadlineDay']),
          projectStartDate,
          currentDay + 2
        );
        const deliveryTargetDay = parseExcelOrTextDateToDay(
          getField(row, ['Ngày giao mục tiêu', 'Ngày giao', 'deliveryTargetDay']),
          projectStartDate,
          orderDeadlineDay + 14
        );
        const rawLead = Number(
          getField(row, ['Lead-time', 'Lead-time (ngày)', 'leadTimeDays'])
        );
        const leadTimeDays =
          Number.isFinite(rawLead) && rawLead >= 1
            ? Math.round(rawLead)
            : Math.max(1, deliveryTargetDay - orderDeadlineDay);

        const disc = normalizeDiscipline(getField(row, ['Bộ môn', 'discipline']), false);
        procurementItems.push({
          code: code || `MAT-IMP-${idx + 1}`,
          name: name || code,
          specRef: String(getField(row, ['Tham chiếu SDW', 'SDW', 'specRef']) ?? 'A-06.02').trim(),
          discipline: disc === 'PM' ? 'ARCH' : disc,
          vendor: String(getField(row, ['Nhà cung cấp', 'NCC', 'vendor']) ?? 'Đang chào giá').trim(),
          leadTimeDays,
          orderDeadlineDay,
          deliveryTargetDay: Math.max(orderDeadlineDay, deliveryTargetDay),
          status: normalizeProcurementStatus(getField(row, ['Trạng thái', 'status'])),
          notes: String(getField(row, ['Ghi chú kỹ thuật', 'Ghi chú', 'notes']) ?? '').trim(),
        });
      });
    } else if (looksLikeRfi) {
      rows.forEach((row, idx) => {
        const title = String(
          getField(row, ['Nội dung vướng mắc', 'Nội dung', 'title']) ?? ''
        ).trim();
        const code = String(getField(row, ['Mã RFI', 'Mã', 'code']) ?? '').trim();
        if (!title && !code) return;

        const raisedDay = parseExcelOrTextDateToDay(
          getField(row, ['Ngày phát sinh', 'raisedDay']),
          projectStartDate,
          currentDay
        );
        const dueDay = parseExcelOrTextDateToDay(
          getField(row, ['Hạn xử lý', 'dueDay']),
          projectStartDate,
          currentDay + 4
        );
        const rawPdfPage = Number(getField(row, ['Trang PDF', 'pdfPage']));

        rfiIssues.push({
          code: code || `RFI-IMP-${idx + 1}`,
          title: title || code,
          discipline: normalizeDiscipline(getField(row, ['Bộ môn', 'discipline']), true),
          drawingRef: String(
            getField(row, ['Bản vẽ gốc', 'Bản vẽ', 'drawingRef']) ?? 'PXC-SDW'
          ).trim(),
          pdfPage:
            Number.isFinite(rawPdfPage) && rawPdfPage >= 1 ? Math.round(rawPdfPage) : undefined,
          severity: normalizeRfiSeverity(getField(row, ['Mức độ', 'severity'])),
          status: normalizeRfiStatus(getField(row, ['Trạng thái', 'status'])),
          raisedDay,
          dueDay,
          owner: String(
            getField(row, ['Đầu mối xử lý', 'Đầu mối', 'owner']) ?? 'Trần Anh Phương'
          ).trim(),
          impact: String(
            getField(row, ['Tác động tiến độ', 'Tác động', 'impact']) ?? ''
          ).trim(),
          resolution: String(
            getField(row, ['Hướng xử lý', 'Giải pháp', 'resolution']) ??
              'Đang tổng hợp phương án kỹ thuật trình duyệt.'
          ).trim(),
        });
      });
    }
  }

  return {
    procurementItems,
    rfiIssues,
    sheetNames: wb.SheetNames,
  };
}
