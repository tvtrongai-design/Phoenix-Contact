export function formatBillionVnd(amount: number, decimals = 2): string {
  const billions = amount / 1_000_000_000;
  return `${billions.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} tỷ`;
}

export function formatMillionVnd(amount: number, decimals = 0): string {
  const millions = amount / 1_000_000;
  return `${millions.toLocaleString('vi-VN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} tr`;
}

export function formatExactVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} ₫`;
}

function parseIsoLocalParts(isoDate: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]) - 1,
    day: Number(m[3]),
  };
}

export function dayNumberToIsoDate(startDateIso: string, dayNumber: number): string {
  const parts = parseIsoLocalParts(startDateIso);
  if (!parts) return startDateIso;
  const utc = Date.UTC(parts.year, parts.month, parts.day + Math.max(0, dayNumber - 1));
  const d = new Date(utc);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function isoDateToDayNumber(startDateIso: string, targetIso: string): number {
  const start = parseIsoLocalParts(startDateIso);
  const target = parseIsoLocalParts(targetIso);
  if (!start || !target) return 1;
  const startMs = Date.UTC(start.year, start.month, start.day);
  const targetMs = Date.UTC(target.year, target.month, target.day);
  return Math.max(1, Math.round((targetMs - startMs) / 86_400_000) + 1);
}

export function formatDayToDate(startDateIso: string, dayNumber: number): string {
  const parts = parseIsoLocalParts(startDateIso);
  if (!parts) return `N${dayNumber}`;
  const d = new Date(Date.UTC(parts.year, parts.month, parts.day + Math.max(0, dayNumber - 1)));
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export function formatDayToFullDate(startDateIso: string, dayNumber: number): string {
  const parts = parseIsoLocalParts(startDateIso);
  if (!parts) return `Ngày ${dayNumber}`;
  const d = new Date(Date.UTC(parts.year, parts.month, parts.day + Math.max(0, dayNumber - 1)));
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function getPlannedProgressForTask(
  startDay: number,
  durationDays: number,
  currentDay: number
): number {
  if (currentDay < startDay) return 0;
  const endDay = startDay + durationDays - 1;
  if (currentDay >= endDay) return 100;
  return Math.round(((currentDay - startDay + 1) / durationDays) * 100);
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
