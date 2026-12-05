import React from 'react';
import { Check, ChevronLeft, ChevronRight, FileText, X } from 'lucide-react';
import { DISCIPLINE_LABELS, PDF_SOURCE_URL, PROJECT_INFO, SDW_STATUS_META } from '../data/pxcProjectData';
import { SdwDrawing, SdwStatus } from '../types';
import { formatDayToDate } from '../utils/format';

interface PdfDrawingDrawerProps {
  isOpen: boolean;
  page: number;
  drawing?: SdwDrawing | null;
  projectStartDate: string;
  canEditMaster?: boolean;
  onClose: () => void;
  onPageChange: (page: number) => void;
  onUpdateDrawingStatus?: (id: string, status: SdwStatus) => void;
  onToggleChecklist?: (id: string, index: number) => void;
  onAnalyzeInAi?: () => void;
}

const STATUS_OPTIONS: SdwStatus[] = [
  'drafting',
  'internal_review',
  'submitted',
  'revise',
  'approved',
];

export const PdfDrawingDrawer: React.FC<PdfDrawingDrawerProps> = ({
  isOpen,
  page,
  drawing,
  projectStartDate,
  canEditMaster = true,
  onClose,
  onPageChange,
  onUpdateDrawingStatus,
  onToggleChecklist,
  onAnalyzeInAi,
}) => {
  if (!isOpen) return null;

  const clampedPage = Math.max(1, Math.min(PROJECT_INFO.totalPdfPages, page));
  const iframeSrc = `${PDF_SOURCE_URL}#page=${clampedPage}&view=FitH`;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-6xl flex-col border-l border-slate-200 bg-white">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 px-3.5 py-3 sm:gap-4 sm:px-5 sm:py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
            <FileText className="h-4 w-4 shrink-0 text-[#0098A1]" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 sm:text-sm">
                <span className="shrink-0 font-mono text-[#007780]">
                  {drawing ? drawing.code : `Hồ sơ PXC`}
                </span>
                <span className="text-slate-300">·</span>
                <span className="truncate">
                  {drawing ? drawing.title : 'Bộ bản vẽ 37 trang — Phoenix Contact R&D'}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 sm:text-xs">
                <span>Trang {clampedPage}/{PROJECT_INFO.totalPdfPages}</span>
                {drawing && (
                  <>
                    <span>·</span>
                    <span>{DISCIPLINE_LABELS[drawing.discipline]}</span>
                    <span className="hidden sm:inline">·</span>
                    <span className="hidden font-mono sm:inline">{drawing.revision}</span>
                    <span className="hidden sm:inline">·</span>
                    <span className="hidden sm:inline">
                      Hạn duyệt: N{drawing.targetDay} ({formatDayToDate(projectStartDate, drawing.targetDay)})
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto sm:justify-end">
            {onAnalyzeInAi && (
              <button
                type="button"
                onClick={onAnalyzeInAi}
                className="inline-flex h-9 items-center gap-1.5 border border-[#0098A1] bg-[#E6F6F7] px-2.5 text-xs font-semibold text-[#006B72] hover:bg-[#d7f0f2] sm:h-8 sm:px-3"
              >
                <span className="sm:hidden">Hỏi AI</span>
                <span className="hidden sm:inline">Phân tích &amp; Hỏi đáp AI</span>
              </button>
            )}
            <div className="flex items-center border border-slate-200 bg-slate-50">
              <button
                type="button"
                onClick={() => onPageChange(clampedPage - 1)}
                disabled={clampedPage <= 1}
                className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 sm:h-8 sm:w-8"
                title="Trang trước"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="border-x border-slate-200 px-2 font-mono text-xs tabular-nums text-slate-700 sm:px-2.5">
                {clampedPage}/{PROJECT_INFO.totalPdfPages}
              </span>
              <button
                type="button"
                onClick={() => onPageChange(clampedPage + 1)}
                disabled={clampedPage >= PROJECT_INFO.totalPdfPages}
                className="flex h-9 w-9 items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 sm:h-8 sm:w-8"
                title="Trang sau"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:h-8 sm:w-8"
              aria-label="Đóng trình xem bản vẽ"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body: PDF + Optional SDW Side Inspector */}
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="relative min-h-[300px] flex-1 bg-slate-100 sm:min-h-[380px]">
            <iframe
              key={clampedPage}
              src={iframeSrc}
              title={`Bản vẽ PXC Trang ${clampedPage}`}
              className="h-full w-full border-0"
            />
          </div>

          {drawing && (
            <aside className="max-h-[45vh] w-full shrink-0 overflow-y-auto border-t border-slate-200 bg-white p-4 sm:p-5 lg:max-h-none lg:w-80 lg:border-l lg:border-t-0">
              <div className="space-y-5">
                <div>
                  <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Trạng thái duyệt SDW
                  </h4>
                  <div className="mt-2 grid grid-cols-1 gap-1.5">
                    {STATUS_OPTIONS.map((st) => {
                      const meta = SDW_STATUS_META[st];
                      const active = drawing.status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={!canEditMaster}
                          onClick={() => onUpdateDrawingStatus?.(drawing.id, st)}
                          className={`flex items-center justify-between border px-3 py-2 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-75 ${
                            active
                              ? 'border-[#0098A1] bg-[#E6F6F7] text-[#006B72]'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                          {active && <Check className="h-3.5 w-3.5 text-[#0098A1]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Thông tin kỹ thuật
                  </h4>
                  <dl className="mt-2.5 space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Thể hiện</dt>
                      <dd className="font-medium text-slate-900">{drawing.designer}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Kiểm tra / Chủ trì</dt>
                      <dd className="font-medium text-slate-900">{drawing.checker}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Khu vực áp dụng</dt>
                      <dd className="text-right font-medium text-slate-900">
                        {drawing.linkedZones.join(', ')}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Ghi chú phối hợp (Combine)
                  </h4>
                  <p className="mt-2 text-xs leading-relaxed text-slate-700">{drawing.notes}</p>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Checklist kiểm tra trước phát hành
                  </h4>
                  <div className="mt-2.5 space-y-2">
                    {drawing.checklist.map((item, idx) => (
                      <label
                        key={`${drawing.id}-chk-${idx}`}
                        className={`flex items-start gap-2.5 text-xs text-slate-700 ${
                          canEditMaster ? 'cursor-pointer' : 'cursor-not-allowed opacity-80'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!canEditMaster}
                          checked={item.done}
                          onChange={() => onToggleChecklist?.(drawing.id, idx)}
                          className="mt-0.5 h-3.5 w-3.5 accent-[#0098A1]"
                        />
                        <span className={item.done ? 'text-slate-400 line-through' : ''}>
                          {item.label}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};
