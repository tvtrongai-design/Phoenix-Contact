import React, { useMemo, useState } from 'react';
import { Eye, Plus, Search, X } from 'lucide-react';
import { DISCIPLINE_LABELS, SDW_STATUS_META } from '../data/pxcProjectData';
import { ProjectState, SdwDrawing, SdwStatus } from '../types';
import { formatDayToDate } from '../utils/format';

interface SdwRegisterViewProps {
  state: ProjectState;
  canEditMaster?: boolean;
  onOpenDrawing: (drawing: SdwDrawing) => void;
  onUpdateStatus: (id: string, status: SdwStatus) => void;
  onAddDrawing: (drawing: Omit<SdwDrawing, 'id'>) => void;
}

const SDW_DISCIPLINES: Array<SdwDrawing['discipline'] | 'ALL'> = [
  'ALL',
  'ARCH',
  'ACMV',
  'ELEC',
  'ELV',
  'PS_FF',
];

const STATUS_FLOW: SdwStatus[] = [
  'drafting',
  'internal_review',
  'submitted',
  'revise',
  'approved',
];

export const SdwRegisterView: React.FC<SdwRegisterViewProps> = ({
  state,
  canEditMaster = true,
  onOpenDrawing,
  onUpdateStatus,
  onAddDrawing,
}) => {
  const [disciplineFilter, setDisciplineFilter] = useState<SdwDrawing['discipline'] | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<SdwStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  const [form, setForm] = useState({
    code: 'A-07.01',
    title: '',
    discipline: 'ARCH' as SdwDrawing['discipline'],
    pdfPage: 1,
    revision: 'Rev 00',
    designer: 'Nguyễn Tấn Thạnh',
    checker: 'Trần Quốc Bảo',
    targetDay: 18,
    linkedZones: 'Open ESD Lab',
    notes: '',
  });

  const statsByDiscipline = useMemo(() => {
    const list: Array<SdwDrawing['discipline']> = ['ARCH', 'ACMV', 'ELEC', 'ELV', 'PS_FF'];
    return list.map((disc) => {
      const rows = state.sdwDrawings.filter((d) => d.discipline === disc);
      const approved = rows.filter((d) => d.status === 'approved').length;
      const revise = rows.filter((d) => d.status === 'revise').length;
      return { disc, total: rows.length, approved, revise };
    });
  }, [state.sdwDrawings]);

  const filteredDrawings = useMemo(() => {
    return state.sdwDrawings.filter((d) => {
      if (disciplineFilter !== 'ALL' && d.discipline !== disciplineFilter) return false;
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !d.code.toLowerCase().includes(q) &&
          !d.title.toLowerCase().includes(q) &&
          !d.designer.toLowerCase().includes(q) &&
          !d.notes.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [state.sdwDrawings, disciplineFilter, statusFilter, search]);

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.title.trim()) return;
    onAddDrawing({
      code: form.code.trim(),
      title: form.title.trim(),
      discipline: form.discipline,
      pdfPage: Math.max(1, Math.min(37, form.pdfPage)),
      revision: form.revision.trim() || 'Rev 00',
      status: 'drafting',
      designer: form.designer.trim(),
      checker: form.checker.trim(),
      targetDay: form.targetDay,
      linkedZones: form.linkedZones
        .split(',')
        .map((z) => z.trim())
        .filter(Boolean),
      notes: form.notes.trim() || 'Bản vẽ triển khai chi tiết SDW bổ sung.',
      checklist: [
        { label: 'Kiểm tra kích thước & cao độ thực tế', done: false },
        { label: 'Combine xung đột Kiến trúc – M&E', done: false },
      ],
    });
    setForm({ ...form, title: '', notes: '' });
    setShowAddModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Discipline Approval Summary Strip */}
      <section className="grid grid-cols-2 divide-y divide-slate-200 border border-slate-200 bg-white sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        {statsByDiscipline.map((item) => {
          const pct = item.total > 0 ? Math.round((item.approved / item.total) * 100) : 0;
          const active = disciplineFilter === item.disc;
          return (
            <button
              key={item.disc}
              type="button"
              onClick={() => setDisciplineFilter(active ? 'ALL' : item.disc)}
              className={`p-4 text-left transition-colors ${
                active ? 'bg-[#E6F6F7]/70' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">{DISCIPLINE_LABELS[item.disc]}</span>
                <span className="font-mono text-slate-400">{pct}%</span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 font-mono">
                <span className="text-lg font-semibold tabular-nums text-slate-900">
                  {item.approved}/{item.total}
                </span>
                {item.revise > 0 && (
                  <span className="text-[11px] font-medium text-red-700">
                    {item.revise} sửa
                  </span>
                )}
              </div>
              <div className="mt-2 h-1 w-full bg-slate-100">
                <div className="h-full bg-[#0098A1]" style={{ width: `${pct}%` }} />
              </div>
            </button>
          );
        })}
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-3.5 py-3 sm:px-5">
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã bản vẽ (A-04, DB-LA...)"
              className="h-10 w-full border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0098A1] focus:outline-none sm:h-8 sm:w-64"
            />
          </div>

          <select
            value={disciplineFilter}
            onChange={(e) =>
              setDisciplineFilter(e.target.value as SdwDrawing['discipline'] | 'ALL')
            }
            className="h-10 flex-1 border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#0098A1] focus:outline-none sm:h-8 sm:flex-none"
          >
            {SDW_DISCIPLINES.map((d) => (
              <option key={d} value={d}>
                {d === 'ALL' ? 'Tất cả 5 bộ môn' : DISCIPLINE_LABELS[d]}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SdwStatus | 'ALL')}
            className="h-10 flex-1 border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#0098A1] focus:outline-none sm:h-8 sm:flex-none"
          >
            <option value="ALL">Mọi trạng thái duyệt</option>
            {STATUS_FLOW.map((st) => (
              <option key={st} value={st}>
                {SDW_STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>

        {canEditMaster && (
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780] sm:h-8 sm:w-auto"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm bản vẽ SDW
          </button>
        )}
      </div>

      {/* Mobile Touch Cards (< md) */}
      <div className="divide-y divide-slate-200 border border-slate-200 bg-white md:hidden">
        {filteredDrawings.map((drw) => {
          const stMeta = SDW_STATUS_META[drw.status];
          const isOverdue = drw.status !== 'approved' && drw.targetDay < state.currentDay;

          return (
            <div key={drw.id} className="space-y-2.5 p-3.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    <span className="font-bold text-[#007780]">{drw.code}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">{DISCIPLINE_LABELS[drw.discipline]}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">{drw.revision}</span>
                  </div>
                  <div className="mt-1 font-semibold text-slate-900">{drw.title}</div>
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] ${
                    isOverdue ? 'font-semibold text-red-700' : 'text-slate-500'
                  }`}
                >
                  N{drw.targetDay}
                </span>
              </div>

              {drw.notes && (
                <p className="text-[11px] leading-relaxed text-slate-600">{drw.notes}</p>
              )}

              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>
                  Thể hiện: <strong className="text-slate-700">{drw.designer}</strong>
                </span>
                <span>KT: {drw.checker}</span>
              </div>

              <div className="flex items-center gap-2 pt-1">
                {canEditMaster ? (
                  <select
                    value={drw.status}
                    onChange={(e) => onUpdateStatus(drw.id, e.target.value as SdwStatus)}
                    className={`h-10 min-w-0 flex-1 border border-slate-200 bg-white px-2.5 text-xs font-medium focus:border-[#0098A1] focus:outline-none ${stMeta.colorClass}`}
                  >
                    {STATUS_FLOW.map((st) => (
                      <option key={st} value={st} className="text-slate-800">
                        {SDW_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div
                    className={`flex h-10 min-w-0 flex-1 items-center gap-1.5 border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium ${stMeta.colorClass}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${stMeta.dotClass}`} />
                    <span className="truncate">{stMeta.label}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onOpenDrawing(drw)}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-medium text-slate-800 hover:border-[#0098A1] hover:text-[#007780]"
                >
                  <Eye className="h-3.5 w-3.5 text-[#0098A1]" />
                  PDF Tr.{drw.pdfPage}
                </button>
              </div>
            </div>
          );
        })}

        {filteredDrawings.length === 0 && (
          <div className="p-8 text-center text-xs text-slate-500">
            Không có bản vẽ SDW nào khớp điều kiện tìm kiếm.
          </div>
        )}
      </div>

      {/* High-Density SDW Register Grid (>= md) */}
      <div className="hidden overflow-x-auto border border-slate-200 bg-white md:block">
        <table className="w-full min-w-[980px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              <th className="px-4 py-3">Mã hiệu</th>
              <th className="px-4 py-3">Tên bản vẽ Shop Drawing &amp; Ghi chú Combine</th>
              <th className="px-4 py-3">Bộ môn</th>
              <th className="px-4 py-3">Thể hiện / Duyệt</th>
              <th className="px-4 py-3 text-right">Rev · Hạn</th>
              <th className="px-4 py-3">Trạng thái phê duyệt</th>
              <th className="px-4 py-3 text-right">Hồ sơ PDF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredDrawings.map((drw) => {
              const stMeta = SDW_STATUS_META[drw.status];
              const isOverdue = drw.status !== 'approved' && drw.targetDay < state.currentDay;

              return (
                <tr key={drw.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3 align-top font-mono font-semibold text-[#007780]">
                    {drw.code}
                  </td>
                  <td className="max-w-md px-4 py-3 align-top">
                    <div className="font-medium text-slate-900">{drw.title}</div>
                    <div className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                      {drw.notes}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top text-slate-600">
                    {DISCIPLINE_LABELS[drw.discipline]}
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="text-slate-800">{drw.designer}</div>
                    <div className="text-[11px] text-slate-400">KT: {drw.checker}</div>
                  </td>
                  <td className="px-4 py-3 align-top text-right font-mono tabular-nums">
                    <div className="font-medium text-slate-800">{drw.revision}</div>
                    <div
                      className={`text-[11px] ${
                        isOverdue ? 'font-semibold text-red-700' : 'text-slate-400'
                      }`}
                    >
                      Hạn N{drw.targetDay} ({formatDayToDate(state.projectStartDate, drw.targetDay)})
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    {canEditMaster ? (
                      <select
                        value={drw.status}
                        onChange={(e) => onUpdateStatus(drw.id, e.target.value as SdwStatus)}
                        className={`h-7 border border-slate-200 bg-white px-2 text-xs font-medium focus:border-[#0098A1] focus:outline-none ${stMeta.colorClass}`}
                      >
                        {STATUS_FLOW.map((st) => (
                          <option key={st} value={st} className="text-slate-800">
                            {SDW_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span
                        className={`inline-flex h-7 items-center gap-1.5 border border-slate-200 bg-slate-50 px-2 text-xs font-medium ${stMeta.colorClass}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${stMeta.dotClass}`} />
                        {stMeta.label}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top text-right">
                    <button
                      type="button"
                      onClick={() => onOpenDrawing(drw)}
                      className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 hover:border-[#0098A1] hover:text-[#007780]"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#0098A1]" />
                      Tr.{drw.pdfPage}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {filteredDrawings.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500">
            Không có bản vẽ SDW nào khớp điều kiện tìm kiếm.
          </div>
        )}
      </div>

      {/* Add SDW Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleSubmitNew}
            className="w-full max-w-lg border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Bổ sung bản vẽ Shop Drawing (SDW) chi tiết
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3.5 p-5 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Mã bản vẽ</label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Bộ môn</label>
                  <select
                    value={form.discipline}
                    onChange={(e) =>
                      setForm({ ...form, discipline: e.target.value as SdwDrawing['discipline'] })
                    }
                    className="mt-1 h-8 w-full border border-slate-200 px-2"
                  >
                    {(['ARCH', 'ACMV', 'ELEC', 'ELV', 'PS_FF'] as const).map((d) => (
                      <option key={d} value={d}>
                        {DISCIPLINE_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Trang PDF (1–37)</label>
                  <input
                    type="number"
                    min={1}
                    max={37}
                    value={form.pdfPage}
                    onChange={(e) => setForm({ ...form, pdfPage: Number(e.target.value) })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Tiêu đề bản vẽ</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="VD: Chi tiết thi công tiếp địa sàn ESD F04 khu Open Lab..."
                  className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Người thể hiện</label>
                  <input
                    type="text"
                    value={form.designer}
                    onChange={(e) => setForm({ ...form, designer: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Chủ trì kiểm tra</label>
                  <input
                    type="text"
                    value={form.checker}
                    onChange={(e) => setForm({ ...form, checker: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Hạn duyệt (Ngày)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={form.targetDay}
                    onChange={(e) => setForm({ ...form, targetDay: Number(e.target.value) })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">Ghi chú kỹ thuật / Combine</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="mt-1 w-full border border-slate-200 p-2.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-8 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-8 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780]"
              >
                Thêm vào danh mục
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
