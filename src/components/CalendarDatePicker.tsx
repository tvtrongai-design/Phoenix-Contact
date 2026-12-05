import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  dayNumberToIsoDate,
  formatDayToFullDate,
  isoDateToDayNumber,
} from '../utils/format';

interface CalendarDatePickerProps {
  label: string;
  projectStartDate: string;
  currentDay: number;
  dayNumber: number;
  onChangeDayNumber: (nextDay: number) => void;
  minDayNumber?: number;
}

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const MONTH_NAMES = [
  'Tháng 01',
  'Tháng 02',
  'Tháng 03',
  'Tháng 04',
  'Tháng 05',
  'Tháng 06',
  'Tháng 07',
  'Tháng 08',
  'Tháng 09',
  'Tháng 10',
  'Tháng 11',
  'Tháng 12',
];

function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
  }
  return {
    year: Number(m[1]),
    month: Number(m[2]) - 1,
    day: Number(m[3]),
  };
}

function toIsoString(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month, day));
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const CalendarDatePicker: React.FC<CalendarDatePickerProps> = ({
  label,
  projectStartDate,
  currentDay,
  dayNumber,
  onChangeDayNumber,
  minDayNumber = 1,
}) => {
  const [open, setOpen] = useState(false);

  const selectedIso = useMemo(
    () => dayNumberToIsoDate(projectStartDate, dayNumber),
    [projectStartDate, dayNumber]
  );

  const todayIso = useMemo(
    () => dayNumberToIsoDate(projectStartDate, currentDay),
    [projectStartDate, currentDay]
  );

  const handoverIso = useMemo(
    () => dayNumberToIsoDate(projectStartDate, 60),
    [projectStartDate]
  );

  const minIso = useMemo(
    () => dayNumberToIsoDate(projectStartDate, minDayNumber),
    [projectStartDate, minDayNumber]
  );

  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const p = parseIsoParts(selectedIso);
    return { year: p.year, month: p.month };
  });

  useEffect(() => {
    if (!open) return;
    const p = parseIsoParts(selectedIso);
    setViewMonth({ year: p.year, month: p.month });
  }, [open, selectedIso]);

  const calendarCells = useMemo(() => {
    const firstUtc = new Date(Date.UTC(viewMonth.year, viewMonth.month, 1));
    const daysInMonth = new Date(Date.UTC(viewMonth.year, viewMonth.month + 1, 0)).getUTCDate();
    // Monday-first weekday index: Mon=0 .. Sun=6
    const startWeekday = (firstUtc.getUTCDay() + 6) % 7;

    const cells: Array<{
      iso: string;
      dayOfMonth: number;
      isCurrentMonth: boolean;
    }> = [];

    // Leading days from previous month
    const prevMonthDays = new Date(Date.UTC(viewMonth.year, viewMonth.month, 0)).getUTCDate();
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const iso = toIsoString(viewMonth.year, viewMonth.month - 1, d);
      cells.push({ iso, dayOfMonth: d, isCurrentMonth: false });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoString(viewMonth.year, viewMonth.month, d);
      cells.push({ iso, dayOfMonth: d, isCurrentMonth: true });
    }

    // Trailing days to complete 6 rows (42 cells) or clean 5 rows
    const remainder = cells.length % 7;
    const trailing = remainder === 0 ? 0 : 7 - remainder;
    for (let d = 1; d <= trailing; d++) {
      const iso = toIsoString(viewMonth.year, viewMonth.month + 1, d);
      cells.push({ iso, dayOfMonth: d, isCurrentMonth: false });
    }

    return cells;
  }, [viewMonth]);

  const handlePrevMonth = () => {
    setViewMonth((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setViewMonth((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  };

  const handleSelectIso = (iso: string) => {
    const nextDay = Math.max(minDayNumber, isoDateToDayNumber(projectStartDate, iso));
    onChangeDayNumber(nextDay);
    setOpen(false);
  };

  return (
    <div>
      <label className="block font-medium text-slate-700">{label}</label>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 flex h-10 w-full items-center justify-between gap-2 border border-slate-200 bg-white px-2.5 text-left font-mono text-xs text-slate-900 hover:border-[#0098A1] focus:border-[#0098A1] focus:outline-none sm:h-8"
      >
        <span className="truncate font-semibold">{formatDayToFullDate(projectStartDate, dayNumber)}</span>
        <span className="flex shrink-0 items-center gap-1 text-[10px] font-medium text-[#007780]">
          <span>N{dayNumber}</span>
          <CalendarDays className="h-3.5 w-3.5 text-[#0098A1]" />
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/35 p-3"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-[330px] border border-slate-300 bg-white shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div>
                <div className="text-[11px] font-semibold text-[#007780] uppercase">{label}</div>
                <div className="font-mono text-xs font-bold text-slate-900">
                  Đang chọn: {formatDayToFullDate(projectStartDate, dayNumber)} (Ngày {dayNumber}/60)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 items-center justify-center text-slate-400 hover:text-slate-700"
                aria-label="Đóng bảng chọn ngày"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Month Switcher */}
            <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="flex h-8 w-8 items-center justify-center border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                aria-label="Tháng trước"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-semibold text-slate-900">
                {MONTH_NAMES[viewMonth.month]} / {viewMonth.year}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="flex h-8 w-8 items-center justify-center border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                aria-label="Tháng sau"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/70 px-2 py-1.5 text-center text-[10px] font-semibold text-slate-500">
              {WEEKDAY_HEADERS.map((wd) => (
                <div key={wd}>{wd}</div>
              ))}
            </div>

            {/* Day Grid to Tick/Pick */}
            <div className="grid grid-cols-7 gap-1 p-2">
              {calendarCells.map((cell) => {
                const isDisabled = cell.iso < minIso;
                const isSelected = cell.iso === selectedIso;
                const isToday = cell.iso === todayIso;
                const isHandover = cell.iso === handoverIso;
                const mappedDay = isoDateToDayNumber(projectStartDate, cell.iso);
                const inProjectWindow = cell.iso >= projectStartDate && cell.iso <= handoverIso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleSelectIso(cell.iso)}
                    title={
                      inProjectWindow
                        ? `${cell.dayOfMonth}/${viewMonth.month + 1} · Ngày ${mappedDay}/60`
                        : cell.iso
                    }
                    className={`relative flex h-10 flex-col items-center justify-center border text-xs transition-colors ${
                      isSelected
                        ? 'border-[#0098A1] bg-[#0098A1] font-bold text-white'
                        : isDisabled
                        ? 'cursor-not-allowed border-transparent bg-slate-50/50 text-slate-300'
                        : isToday
                        ? 'border-amber-400 bg-amber-50 font-semibold text-amber-900 hover:bg-amber-100'
                        : isHandover
                        ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-900 hover:bg-emerald-100'
                        : cell.isCurrentMonth
                        ? 'border-slate-200 bg-white text-slate-800 hover:border-[#0098A1] hover:bg-[#E6F6F7]/40'
                        : 'border-transparent bg-white text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <span className="leading-none">{cell.dayOfMonth}</span>
                    {isSelected ? (
                      <Check className="mt-0.5 h-2.5 w-2.5 text-white" />
                    ) : inProjectWindow && !isDisabled ? (
                      <span
                        className={`mt-0.5 font-mono text-[8px] leading-none ${
                          isToday
                            ? 'text-amber-700'
                            : isHandover
                            ? 'text-emerald-700'
                            : 'text-slate-400'
                        }`}
                      >
                        N{mappedDay}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Quick Shortcuts Footer */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200 bg-slate-50 px-3 py-2 text-[11px]">
              <button
                type="button"
                onClick={() => handleSelectIso(todayIso)}
                className="border border-amber-300 bg-amber-50 px-2 py-1 font-medium text-amber-800 hover:bg-amber-100"
              >
                Hôm nay (N{currentDay})
              </button>
              <button
                type="button"
                onClick={() => handleSelectIso(handoverIso)}
                className="border border-emerald-300 bg-emerald-50 px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-100"
              >
                Bàn giao (15/01/27)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
