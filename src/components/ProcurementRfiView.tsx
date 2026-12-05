import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  FileSpreadsheet,
  Package,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { DISCIPLINE_LABELS, PROCUREMENT_STATUS_META } from '../data/pxcProjectData';
import {
  Discipline,
  ProcurementItem,
  ProcurementStatus,
  ProjectState,
  RfiIssue,
  RfiSeverity,
  RfiStatus,
} from '../types';
import { formatDayToDate, formatDayToFullDate } from '../utils/format';
import {
  ParsedExcelBundle,
  exportProcurementAndRfiExcel,
  parseProcurementAndRfiExcel,
} from '../utils/procurementRfiExcel';
import { CalendarDatePicker } from './CalendarDatePicker';

interface ProcurementRfiViewProps {
  state: ProjectState;
  canEditMaster?: boolean;
  readOnly?: boolean;
  onUpdateProcurementStatus: (id: string, status: ProcurementStatus) => void;
  onAddProcurementItem: (item: Omit<ProcurementItem, 'id'>) => void;
  onUpdateRfiStatus: (id: string, status: RfiStatus) => void;
  onAddRfi: (rfi: Omit<RfiIssue, 'id'>) => void;
  onImportExcelData?: (payload: {
    procurementItems: Omit<ProcurementItem, 'id'>[];
    rfiIssues: Omit<RfiIssue, 'id'>[];
    mode: 'merge' | 'replace';
  }) => void;
  onOpenPdfPage: (page: number) => void;
}

const PROC_FLOW: ProcurementStatus[] = [
  'bidding',
  'submittal',
  'po_issued',
  'manufacturing',
  'delivered',
  'installed',
];

export const ProcurementRfiView: React.FC<ProcurementRfiViewProps> = ({
  state,
  canEditMaster = true,
  readOnly = false,
  onUpdateProcurementStatus,
  onAddProcurementItem,
  onUpdateRfiStatus,
  onAddRfi,
  onImportExcelData,
  onOpenPdfPage,
}) => {
  const [subTab, setSubTab] = useState<'procurement' | 'rfi'>('procurement');
  const [showAddProc, setShowAddProc] = useState(false);
  const [showAddRfi, setShowAddRfi] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    bundle: ParsedExcelBundle;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const [procForm, setProcForm] = useState({
    code: `MAT-${String(state.procurementItems.length + 1).padStart(2, '0')}`,
    name: '',
    specRef: 'A-06.02',
    discipline: 'ARCH' as ProcurementItem['discipline'],
    vendor: '',
    leadTimeDays: 14,
    orderDeadlineDay: state.currentDay + 2,
    deliveryTargetDay: state.currentDay + 16,
    notes: '',
  });

  const [rfiForm, setRfiForm] = useState({
    code: `RFI-${String(state.rfiIssues.length + 1).padStart(2, '0')}`,
    title: '',
    discipline: 'ELEC' as Discipline,
    drawingRef: 'PXC-ME-E-101',
    pdfPage: 21,
    severity: 'high' as RfiSeverity,
    dueDay: state.currentDay + 4,
    owner: 'Nguyễn Thành Hiếu',
    impact: '',
    resolution: '',
  });

  const handleCreateProc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!procForm.name.trim()) return;
    onAddProcurementItem({
      code: procForm.code.trim(),
      name: procForm.name.trim(),
      specRef: procForm.specRef.trim(),
      discipline: procForm.discipline,
      vendor: procForm.vendor.trim() || 'Đang chào giá',
      leadTimeDays: procForm.leadTimeDays,
      orderDeadlineDay: procForm.orderDeadlineDay,
      deliveryTargetDay: procForm.deliveryTargetDay,
      status: 'bidding',
      notes: procForm.notes.trim(),
    });
    setProcForm({ ...procForm, name: '', vendor: '', notes: '' });
    setShowAddProc(false);
  };

  const handleCreateRfi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rfiForm.title.trim()) return;
    onAddRfi({
      code: rfiForm.code.trim(),
      title: rfiForm.title.trim(),
      discipline: rfiForm.discipline,
      drawingRef: rfiForm.drawingRef.trim(),
      pdfPage: rfiForm.pdfPage || undefined,
      severity: rfiForm.severity,
      status: 'open',
      raisedDay: state.currentDay,
      dueDay: rfiForm.dueDay,
      owner: rfiForm.owner.trim(),
      impact: rfiForm.impact.trim(),
      resolution: rfiForm.resolution.trim() || 'Đang tổng hợp phương án kỹ thuật trình duyệt.',
    });
    setRfiForm({ ...rfiForm, title: '', impact: '', resolution: '' });
    setShowAddRfi(false);
  };

  const deliveredCount = state.procurementItems.filter((p) =>
    ['delivered', 'installed'].includes(p.status)
  ).length;
  const orderedCount = state.procurementItems.filter((p) =>
    ['po_issued', 'manufacturing', 'delivered', 'installed'].includes(p.status)
  ).length;
  const openRfiCount = state.rfiIssues.filter((r) => r.status !== 'resolved').length;

  const handleExportExcel = () => {
    exportProcurementAndRfiExcel(
      state.procurementItems,
      state.rfiIssues,
      state.projectStartDate
    );
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const bundle = await parseProcurementAndRfiExcel(
        file,
        state.projectStartDate,
        state.currentDay
      );
      if (bundle.procurementItems.length === 0 && bundle.rfiIssues.length === 0) {
        setImportError(
          'Không tìm thấy dữ liệu hợp lệ trong file Excel. Hãy xuất thử file mẫu bằng nút "Xuất Excel" để giữ đúng tên sheet (Vat_Tu_LongLead / RFI_Ky_Thuat) và tiêu đề cột.'
        );
        return;
      }
      setImportMode('merge');
      setPendingImport({ fileName: file.name, bundle });
    } catch {
      setImportError('Không đọc được tệp Excel (.xlsx / .xls / .csv). Vui lòng kiểm tra lại định dạng tệp.');
    }
  };

  const importSummary = useMemo(() => {
    if (!pendingImport) return null;
    const existingProcCodes = new Set(
      state.procurementItems.map((p) => p.code.trim().toLowerCase())
    );
    const existingRfiCodes = new Set(state.rfiIssues.map((r) => r.code.trim().toLowerCase()));

    const procUpdate = pendingImport.bundle.procurementItems.filter((p) =>
      existingProcCodes.has(p.code.trim().toLowerCase())
    ).length;
    const procNew = pendingImport.bundle.procurementItems.length - procUpdate;

    const rfiUpdate = pendingImport.bundle.rfiIssues.filter((r) =>
      existingRfiCodes.has(r.code.trim().toLowerCase())
    ).length;
    const rfiNew = pendingImport.bundle.rfiIssues.length - rfiUpdate;

    return { procUpdate, procNew, rfiUpdate, rfiNew };
  }, [pendingImport, state.procurementItems, state.rfiIssues]);

  const handleConfirmImport = () => {
    if (!pendingImport || !onImportExcelData) return;
    onImportExcelData({
      procurementItems: pendingImport.bundle.procurementItems,
      rfiIssues: pendingImport.bundle.rfiIssues,
      mode: importMode,
    });
    setPendingImport(null);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar & Segmented Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
        <div className="grid w-full grid-cols-2 gap-1 border border-slate-200 bg-slate-50 p-0.5 text-xs sm:flex sm:w-auto sm:items-center">
          <button
            type="button"
            onClick={() => setSubTab('procurement')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 px-2.5 py-1.5 font-medium transition-colors sm:min-h-0 sm:px-3 ${
              subTab === 'procurement'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="h-3.5 w-3.5 shrink-0 text-[#0098A1]" />
            <span className="truncate sm:hidden">
              Long-Lead ({deliveredCount}/{state.procurementItems.length})
            </span>
            <span className="hidden sm:inline">
              Vật tư Long-Lead về công trường ({orderedCount}/{state.procurementItems.length} đã đặt · {deliveredCount} đã về)
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('rfi')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 px-2.5 py-1.5 font-medium transition-colors sm:min-h-0 sm:px-3 ${
              subTab === 'rfi'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span className="truncate sm:hidden">RFI ({openRfiCount} mở)</span>
            <span className="hidden sm:inline">
              RFI Kỹ thuật &amp; Điểm nghẽn ({openRfiCount} đang mở)
            </span>
          </button>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:h-8 sm:flex-none"
            title="Xuất cả 2 bảng Vật tư Long-Lead & RFI ra 1 file Excel (.xlsx)"
          >
            <Download className="h-3.5 w-3.5 text-[#0098A1]" />
            <span>Xuất Excel</span>
          </button>

          {canEditMaster && !readOnly && onImportExcelData && (
            <>
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 border border-[#0098A1] bg-[#E6F6F7] px-3 text-xs font-semibold text-[#006B72] hover:bg-[#d7f0f2] sm:h-8 sm:flex-none"
                title="Nhập hoặc cập nhật Vật tư & RFI từ file Excel (.xlsx)"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Nhập Excel</span>
              </button>
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                onChange={handleExcelFileSelected}
                className="hidden"
              />
            </>
          )}

          {subTab === 'procurement' && canEditMaster && !readOnly && (
            <button
              type="button"
              onClick={() => setShowAddProc(true)}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780] sm:h-8 sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm vật tư cần theo dõi
            </button>
          )}

          {subTab === 'rfi' && !readOnly && (
            <button
              type="button"
              onClick={() => setShowAddRfi(true)}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780] sm:h-8 sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5" />
              Tạo RFI Kỹ thuật
            </button>
          )}
        </div>
      </div>

      {!canEditMaster && !readOnly && (
        <div className="border border-sky-200 bg-sky-50 px-4 py-2 text-xs text-sky-900">
          Vai trò hiện tại được phép <strong>gửi RFI kỹ thuật &amp; báo cáo vướng mắc mới</strong>. Chỉ{' '}
          <strong>Chỉ huy trưởng</strong> hoặc <strong>Điều phối dự án</strong> mới có quyền chỉnh sửa vật tư Long-Lead, nhập Excel và chốt duyệt trạng thái RFI.
        </div>
      )}

      {importError && (
        <div className="flex items-center justify-between gap-3 border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
          <span>{importError}</span>
          <button
            type="button"
            onClick={() => setImportError(null)}
            className="shrink-0 font-semibold hover:underline"
          >
            Đóng
          </button>
        </div>
      )}

      {/* TAB 1: LONG-LEAD PROCUREMENT */}
      {subTab === 'procurement' && (
        <>
          <div className="divide-y divide-slate-200 border border-slate-200 bg-white md:hidden">
            {state.procurementItems.map((item) => {
              const stMeta = PROCUREMENT_STATUS_META[item.status];
              const notOrderedYet = item.status === 'bidding' || item.status === 'submittal';
              const orderRisk = notOrderedYet && item.orderDeadlineDay <= state.currentDay;

              return (
                <div key={item.id} className="space-y-2 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="font-bold text-[#007780]">{item.code}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">{item.specRef}</span>
                      </div>
                      <div className="mt-1 font-semibold text-slate-900">{item.name}</div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-slate-500">
                      {item.leadTimeDays}d
                    </span>
                  </div>

                  {item.notes && (
                    <p className="text-[11px] leading-relaxed text-slate-600">{item.notes}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-600">NCC: {item.vendor}</span>
                    <span className={`font-mono ${orderRisk ? 'font-semibold text-red-700' : 'text-slate-500'}`}>
                      Đặt ≤ {formatDayToDate(state.projectStartDate, item.orderDeadlineDay)} (N{item.orderDeadlineDay}) · Giao {formatDayToDate(state.projectStartDate, item.deliveryTargetDay)} (N{item.deliveryTargetDay})
                    </span>
                  </div>

                  <select
                    value={item.status}
                    disabled={!canEditMaster || readOnly}
                    onChange={(e) =>
                      onUpdateProcurementStatus(item.id, e.target.value as ProcurementStatus)
                    }
                    title={
                      !canEditMaster || readOnly
                        ? 'Chỉ Chỉ huy trưởng / Điều phối được cập nhật trạng thái vật tư'
                        : undefined
                    }
                    className={`h-10 w-full border border-slate-200 bg-white px-2.5 text-xs font-medium focus:border-[#0098A1] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 ${stMeta.colorClass}`}
                  >
                    {PROC_FLOW.map((st) => (
                      <option key={st} value={st} className="text-slate-800">
                        {PROCUREMENT_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto border border-slate-200 bg-white md:block">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <th className="px-4 py-3">Mã</th>
                  <th className="px-4 py-3">Vật tư / Thiết bị đặc thù &amp; Tham chiếu SDW</th>
                  <th className="px-4 py-3">Nhà cung cấp / Đơn vị gia công</th>
                  <th className="px-4 py-3 text-right">Lead-time</th>
                  <th className="px-4 py-3 text-right">Hạn đặt · Dự kiến tập kết</th>
                  <th className="px-4 py-3">Trạng thái cung ứng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.procurementItems.map((item) => {
                  const stMeta = PROCUREMENT_STATUS_META[item.status];
                  const notOrderedYet = item.status === 'bidding' || item.status === 'submittal';
                  const orderRisk = notOrderedYet && item.orderDeadlineDay <= state.currentDay;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top font-mono font-semibold text-[#007780]">
                        {item.code}
                      </td>
                      <td className="max-w-sm px-4 py-3 align-top">
                        <div className="font-medium text-slate-900">{item.name}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          <span className="font-mono text-slate-600">{item.specRef}</span> ·{' '}
                          {item.notes}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-slate-700">{item.vendor}</td>
                      <td className="px-4 py-3 align-top text-right font-mono tabular-nums text-slate-700">
                        {item.leadTimeDays} ngày
                      </td>
                      <td className="px-4 py-3 align-top text-right font-mono tabular-nums">
                        <div className={orderRisk ? 'font-semibold text-red-700' : 'text-slate-700'}>
                          Đặt ≤ {formatDayToDate(state.projectStartDate, item.orderDeadlineDay)} (N
                          {item.orderDeadlineDay})
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Giao {formatDayToFullDate(state.projectStartDate, item.deliveryTargetDay)}{' '}
                          (N{item.deliveryTargetDay})
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <select
                          value={item.status}
                          disabled={!canEditMaster || readOnly}
                          onChange={(e) =>
                            onUpdateProcurementStatus(
                              item.id,
                              e.target.value as ProcurementStatus
                            )
                          }
                          title={
                            !canEditMaster || readOnly
                              ? 'Chỉ Chỉ huy trưởng / Điều phối được cập nhật trạng thái vật tư'
                              : undefined
                          }
                          className={`h-7 border border-slate-200 bg-white px-2 text-xs font-medium focus:border-[#0098A1] focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 ${stMeta.colorClass}`}
                        >
                          {PROC_FLOW.map((st) => (
                            <option key={st} value={st} className="text-slate-800">
                              {PROCUREMENT_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: TECHNICAL RFI & SITE ISSUES */}
      {subTab === 'rfi' && (
        <>
          <div className="divide-y divide-slate-200 border border-slate-200 bg-white md:hidden">
            {state.rfiIssues.map((rfi) => {
              const isOverdue = rfi.status !== 'resolved' && rfi.dueDay < state.currentDay;
              const sevText =
                rfi.severity === 'critical'
                  ? 'Khẩn cấp'
                  : rfi.severity === 'high'
                  ? 'Cao'
                  : 'Trung bình';
              const sevColor =
                rfi.severity === 'critical'
                  ? 'text-red-700 font-semibold'
                  : rfi.severity === 'high'
                  ? 'text-amber-700 font-medium'
                  : 'text-sky-700';

              return (
                <div key={rfi.id} className="space-y-2 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-mono font-bold text-slate-900">{rfi.code}</span>
                        <span className="text-slate-300">·</span>
                        <span className={sevColor}>{sevText}</span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500">{rfi.drawingRef}</span>
                      </div>
                      <div className="mt-1 font-semibold text-slate-900">{rfi.title}</div>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-[11px] ${
                        isOverdue ? 'font-semibold text-red-700' : 'text-slate-500'
                      }`}
                    >
                      Hạn {formatDayToDate(state.projectStartDate, rfi.dueDay)} (N{rfi.dueDay})
                    </span>
                  </div>

                  {rfi.impact && (
                    <div className="text-[11px] text-red-700/90">Tác động: {rfi.impact}</div>
                  )}
                  <div className="text-[11px] text-slate-600">
                    Xử lý: {rfi.resolution} · Đầu mối: <strong className="text-slate-800">{rfi.owner}</strong>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <select
                      value={rfi.status}
                      disabled={!canEditMaster || readOnly}
                      onChange={(e) => onUpdateRfiStatus(rfi.id, e.target.value as RfiStatus)}
                      title={
                        !canEditMaster || readOnly
                          ? 'Chỉ Chỉ huy trưởng / Điều phối được duyệt trạng thái RFI'
                          : undefined
                      }
                      className={`h-10 min-w-0 flex-1 border border-slate-200 bg-white px-2.5 text-xs font-medium disabled:cursor-not-allowed disabled:bg-slate-50 ${
                        rfi.status === 'resolved'
                          ? 'text-emerald-700'
                          : rfi.status === 'pending_approval'
                          ? 'text-amber-700'
                          : 'text-red-700'
                      }`}
                    >
                      <option value="open" className="text-slate-800">
                        Đang mở
                      </option>
                      <option value="pending_approval" className="text-slate-800">
                        Chờ CĐT/BQL duyệt
                      </option>
                      <option value="resolved" className="text-slate-800">
                        Đã chốt xử lý
                      </option>
                    </select>
                    {rfi.pdfPage && (
                      <button
                        type="button"
                        onClick={() => onOpenPdfPage(rfi.pdfPage!)}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-medium text-[#007780]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Tr.{rfi.pdfPage}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto border border-slate-200 bg-white md:block">
            <table className="w-full min-w-[960px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <th className="px-4 py-3">Mã RFI</th>
                  <th className="px-4 py-3">Nội dung vướng mắc &amp; Giải pháp đề xuất</th>
                  <th className="px-4 py-3">Bản vẽ gốc</th>
                  <th className="px-4 py-3">Mức độ</th>
                  <th className="px-4 py-3 text-right">Hạn xử lý</th>
                  <th className="px-4 py-3">Đầu mối</th>
                  <th className="px-4 py-3">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.rfiIssues.map((rfi) => {
                  const isOverdue = rfi.status !== 'resolved' && rfi.dueDay < state.currentDay;
                  const sevText =
                    rfi.severity === 'critical'
                      ? 'Khẩn cấp'
                      : rfi.severity === 'high'
                      ? 'Cao'
                      : 'Trung bình';
                  const sevColor =
                    rfi.severity === 'critical'
                      ? 'text-red-700 font-semibold'
                      : rfi.severity === 'high'
                      ? 'text-amber-700 font-medium'
                      : 'text-sky-700';

                  return (
                    <tr key={rfi.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top font-mono font-semibold text-slate-800">
                        {rfi.code}
                      </td>
                      <td className="max-w-md px-4 py-3 align-top">
                        <div className="font-medium text-slate-900">{rfi.title}</div>
                        <div className="mt-1 text-[11px] text-red-700/90">
                          Tác động: {rfi.impact}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-600">
                          Hướng xử lý: {rfi.resolution}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono text-[11px] text-slate-700">{rfi.drawingRef}</div>
                        {rfi.pdfPage && (
                          <button
                            type="button"
                            onClick={() => onOpenPdfPage(rfi.pdfPage!)}
                            className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#007780] hover:underline"
                          >
                            <Eye className="h-3 w-3" />
                            Xem Tr.{rfi.pdfPage}
                          </button>
                        )}
                      </td>
                      <td className={`px-4 py-3 align-top ${sevColor}`}>{sevText}</td>
                      <td className="px-4 py-3 align-top text-right font-mono tabular-nums">
                        <div className={isOverdue ? 'font-semibold text-red-700' : 'text-slate-800'}>
                          Ngày {rfi.dueDay}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {formatDayToDate(state.projectStartDate, rfi.dueDay)}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top text-slate-700">{rfi.owner}</td>
                      <td className="px-4 py-3 align-top">
                        <select
                          value={rfi.status}
                          disabled={!canEditMaster || readOnly}
                          onChange={(e) =>
                            onUpdateRfiStatus(rfi.id, e.target.value as RfiStatus)
                          }
                          title={
                            !canEditMaster || readOnly
                              ? 'Chỉ Chỉ huy trưởng / Điều phối được duyệt trạng thái RFI'
                              : undefined
                          }
                          className={`h-7 border border-slate-200 bg-white px-2 text-xs font-medium disabled:cursor-not-allowed disabled:bg-slate-50 ${
                            rfi.status === 'resolved'
                              ? 'text-emerald-700'
                              : rfi.status === 'pending_approval'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          <option value="open" className="text-slate-800">
                            Đang mở
                          </option>
                          <option value="pending_approval" className="text-slate-800">
                            Chờ CĐT/BQL duyệt
                          </option>
                          <option value="resolved" className="text-slate-800">
                            Đã chốt xử lý
                          </option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Modal Add Procurement */}
      {showAddProc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4">
          <form
            onSubmit={handleCreateProc}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Thêm vật tư / Gói thầu Long-Lead
              </h3>
              <button
                type="button"
                onClick={() => setShowAddProc(false)}
                className="flex h-8 w-8 items-center justify-center text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3.5 p-4 text-xs sm:p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-medium text-slate-700">Mã vật tư</label>
                  <input
                    type="text"
                    required
                    value={procForm.code}
                    onChange={(e) => setProcForm({ ...procForm, code: e.target.value })}
                    className="mt-1 h-10 w-full border border-slate-200 px-2.5 font-mono sm:h-8"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Bộ môn</label>
                  <select
                    value={procForm.discipline}
                    onChange={(e) =>
                      setProcForm({
                        ...procForm,
                        discipline: e.target.value as ProcurementItem['discipline'],
                      })
                    }
                    className="mt-1 h-10 w-full border border-slate-200 px-2 sm:h-8"
                  >
                    {(['ARCH', 'ACMV', 'ELEC', 'ELV', 'PS_FF'] as const).map((d) => (
                      <option key={d} value={d}>
                        {DISCIPLINE_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Tham chiếu SDW</label>
                  <input
                    type="text"
                    value={procForm.specRef}
                    onChange={(e) => setProcForm({ ...procForm, specRef: e.target.value })}
                    className="mt-1 h-10 w-full border border-slate-200 px-2.5 font-mono sm:h-8"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Tên vật tư / thiết bị</label>
                <input
                  type="text"
                  required
                  value={procForm.name}
                  onChange={(e) => setProcForm({ ...procForm, name: e.target.value })}
                  placeholder="VD: Bơm thoát nước tự động Pantry KP-DN32 & Bể tách mỡ inox..."
                  className="mt-1 h-10 w-full border border-slate-200 px-2.5 sm:h-8"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Nhà cung cấp / Đơn vị gia công</label>
                <input
                  type="text"
                  value={procForm.vendor}
                  onChange={(e) => setProcForm({ ...procForm, vendor: e.target.value })}
                  className="mt-1 h-10 w-full border border-slate-200 px-2.5 sm:h-8"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block font-medium text-slate-700">Lead-time (ngày)</label>
                  <input
                    type="number"
                    min={1}
                    value={procForm.leadTimeDays}
                    onChange={(e) => {
                      const nextLead = Math.max(1, Number(e.target.value) || 1);
                      setProcForm({
                        ...procForm,
                        leadTimeDays: nextLead,
                        deliveryTargetDay: procForm.orderDeadlineDay + nextLead,
                      });
                    }}
                    className="mt-1 h-10 w-full border border-slate-200 px-2.5 font-mono sm:h-8"
                  />
                </div>
                <CalendarDatePicker
                  label="Hạn đặt PO"
                  projectStartDate={state.projectStartDate}
                  currentDay={state.currentDay}
                  dayNumber={procForm.orderDeadlineDay}
                  onChangeDayNumber={(nextOrderDay) =>
                    setProcForm({
                      ...procForm,
                      orderDeadlineDay: nextOrderDay,
                      deliveryTargetDay: Math.max(
                        nextOrderDay + procForm.leadTimeDays,
                        nextOrderDay + 1
                      ),
                    })
                  }
                />
                <CalendarDatePicker
                  label="Ngày giao mục tiêu"
                  projectStartDate={state.projectStartDate}
                  currentDay={state.currentDay}
                  dayNumber={procForm.deliveryTargetDay}
                  minDayNumber={procForm.orderDeadlineDay}
                  onChangeDayNumber={(nextDeliveryDay) =>
                    setProcForm({
                      ...procForm,
                      deliveryTargetDay: nextDeliveryDay,
                      leadTimeDays: Math.max(1, nextDeliveryDay - procForm.orderDeadlineDay),
                    })
                  }
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Ghi chú kỹ thuật / CO-CQ</label>
                <textarea
                  rows={2}
                  value={procForm.notes}
                  onChange={(e) => setProcForm({ ...procForm, notes: e.target.value })}
                  className="mt-1 w-full border border-slate-200 p-2.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => setShowAddProc(false)}
                className="h-10 border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 sm:h-8 sm:px-3"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-10 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] sm:h-8"
              >
                Lưu vật tư
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Add RFI */}
      {showAddRfi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleCreateRfi}
            className="w-full max-w-lg border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Tạo Yêu cầu Làm rõ Kỹ thuật (RFI)
              </h3>
              <button
                type="button"
                onClick={() => setShowAddRfi(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3.5 p-5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Mã RFI</label>
                  <input
                    type="text"
                    required
                    value={rfiForm.code}
                    onChange={(e) => setRfiForm({ ...rfiForm, code: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Bộ môn</label>
                  <select
                    value={rfiForm.discipline}
                    onChange={(e) =>
                      setRfiForm({ ...rfiForm, discipline: e.target.value as Discipline })
                    }
                    className="mt-1 h-8 w-full border border-slate-200 px-2"
                  >
                    {(Object.keys(DISCIPLINE_LABELS) as Discipline[]).map((d) => (
                      <option key={d} value={d}>
                        {DISCIPLINE_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Mức độ</label>
                  <select
                    value={rfiForm.severity}
                    onChange={(e) =>
                      setRfiForm({ ...rfiForm, severity: e.target.value as RfiSeverity })
                    }
                    className="mt-1 h-8 w-full border border-slate-200 px-2"
                  >
                    <option value="critical">Khẩn cấp</option>
                    <option value="high">Cao</option>
                    <option value="medium">Trung bình</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Nội dung vướng mắc kỹ thuật</label>
                <input
                  type="text"
                  required
                  value={rfiForm.title}
                  onChange={(e) => setRfiForm({ ...rfiForm, title: e.target.value })}
                  placeholder="Mô tả ngắn gọn điểm xung đột hoặc nội dung cần CĐT/BQL xác nhận..."
                  className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Bản vẽ liên quan</label>
                  <input
                    type="text"
                    value={rfiForm.drawingRef}
                    onChange={(e) => setRfiForm({ ...rfiForm, drawingRef: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Trang PDF</label>
                  <input
                    type="number"
                    min={1}
                    max={37}
                    value={rfiForm.pdfPage}
                    onChange={(e) => setRfiForm({ ...rfiForm, pdfPage: Number(e.target.value) })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <CalendarDatePicker
                  label="Hạn xử lý (Lịch)"
                  projectStartDate={state.projectStartDate}
                  currentDay={state.currentDay}
                  dayNumber={rfiForm.dueDay}
                  onChangeDayNumber={(nextDueDay) => setRfiForm({ ...rfiForm, dueDay: nextDueDay })}
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Đầu mối xử lý</label>
                <input
                  type="text"
                  value={rfiForm.owner}
                  onChange={(e) => setRfiForm({ ...rfiForm, owner: e.target.value })}
                  className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Tác động đến tiến độ &amp; kỹ thuật</label>
                <input
                  type="text"
                  value={rfiForm.impact}
                  onChange={(e) => setRfiForm({ ...rfiForm, impact: e.target.value })}
                  className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Đề xuất giải pháp</label>
                <textarea
                  rows={2}
                  value={rfiForm.resolution}
                  onChange={(e) => setRfiForm({ ...rfiForm, resolution: e.target.value })}
                  className="mt-1 w-full border border-slate-200 p-2.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowAddRfi(false)}
                className="h-8 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-8 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780]"
              >
                Lưu RFI
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Modal Confirm Excel Import */}
      {pendingImport && importSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-[#0098A1]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Xác nhận Nhập dữ liệu Vật tư &amp; RFI từ Excel
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="flex h-8 w-8 items-center justify-center text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4 text-xs sm:p-5">
              <div className="border border-slate-200 bg-slate-50 p-3">
                <div className="font-mono text-[11px] font-semibold text-slate-800">
                  Tệp đã đọc: {pendingImport.fileName}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Các sheet: {pendingImport.bundle.sheetNames.join(', ')}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="border border-slate-200 p-3">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    Vật tư Long-Lead
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-[#007780]">
                    {pendingImport.bundle.procurementItems.length} dòng
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    {importSummary.procUpdate} cập nhật theo mã · {importSummary.procNew} thêm mới
                  </div>
                </div>

                <div className="border border-slate-200 p-3">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase">
                    RFI Kỹ thuật &amp; Điểm nghẽn
                  </div>
                  <div className="mt-1 font-mono text-lg font-bold text-amber-700">
                    {pendingImport.bundle.rfiIssues.length} dòng
                  </div>
                  <div className="mt-1 text-[11px] text-slate-600">
                    {importSummary.rfiUpdate} cập nhật theo mã · {importSummary.rfiNew} thêm mới
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-slate-800">Chế độ áp dụng dữ liệu:</div>
                <label className="flex cursor-pointer items-start gap-2.5 border border-slate-200 p-2.5 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="excelImportMode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                    className="mt-0.5 accent-[#0098A1]"
                  />
                  <div>
                    <div className="font-semibold text-slate-900">
                      Cập nhật &amp; Bổ sung theo Mã (Khuyên dùng)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Giữ nguyên các mục hiện có không nằm trong file Excel; cập nhật các dòng trùng Mã vật tư / Mã RFI và thêm mới các dòng mới.
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 border border-slate-200 p-2.5 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="excelImportMode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="mt-0.5 accent-[#0098A1]"
                  />
                  <div>
                    <div className="font-semibold text-slate-900">
                      Thay thế toàn bộ bằng danh sách từ Excel
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Ghi đè danh sách của từng bảng có dữ liệu trong file Excel bằng đúng các dòng vừa nhập.
                    </div>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="h-10 border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 sm:h-8 sm:px-3"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="h-10 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] sm:h-8"
              >
                Xác nhận nhập vào phần mềm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
