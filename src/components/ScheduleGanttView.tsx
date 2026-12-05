import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Flag,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DISCIPLINE_LABELS, PROJECT_PHASES } from '../data/pxcProjectData';
import {
  Discipline,
  MilestoneStatus,
  ProjectMilestone,
  ProjectPhaseId,
  ProjectState,
  SiteDailyLog,
  SitePhoto,
  SitePhotoVariant,
  WbsTask,
} from '../types';
import { formatDayToDate, getPlannedProgressForTask } from '../utils/format';
import {
  ParsedScheduleExcelBundle,
  exportScheduleAndLogsExcel,
  parseScheduleAndLogsExcel,
} from '../utils/scheduleExcel';
import {
  PLACEHOLDER_VARIANT_LABELS,
  SitePhotoCard,
  SitePhotoPlaceholderVisual,
  compressSitePhotoFile,
} from './SitePhotoCard';

interface ScheduleGanttViewProps {
  state: ProjectState;
  canEditMaster?: boolean;
  readOnly?: boolean;
  onUpdateTaskProgress: (taskId: string, progress: number) => void;
  onAddTask: (task: Omit<WbsTask, 'id'>) => void;
  onUpdateMilestoneStatus: (milestoneId: string, status: MilestoneStatus) => void;
  onAddDailyLog: (log: Omit<SiteDailyLog, 'id'>) => void;
  onAddPhotoToLog: (logId: string, photo: SitePhoto) => void;
  onRemovePhotoFromLog: (logId: string, photoId: string) => void;
  onImportScheduleExcel?: (payload: {
    tasks: Omit<WbsTask, 'id'>[];
    milestones: Omit<ProjectMilestone, 'id'>[];
    dailyLogs: Omit<SiteDailyLog, 'id'>[];
    mode: 'merge' | 'replace';
  }) => void;
}

const WEEKS = [
  { label: 'Tuần 1', start: 1, end: 7 },
  { label: 'Tuần 2', start: 8, end: 15 },
  { label: 'Tuần 3', start: 16, end: 22 },
  { label: 'Tuần 4', start: 23, end: 30 },
  { label: 'Tuần 5', start: 31, end: 37 },
  { label: 'Tuần 6', start: 38, end: 45 },
  { label: 'Tuần 7', start: 46, end: 52 },
  { label: 'Tuần 8', start: 53, end: 60 },
];

export const ScheduleGanttView: React.FC<ScheduleGanttViewProps> = ({
  state,
  canEditMaster = true,
  readOnly = false,
  onUpdateTaskProgress,
  onAddTask,
  onUpdateMilestoneStatus,
  onAddDailyLog,
  onAddPhotoToLog,
  onRemovePhotoFromLog,
  onImportScheduleExcel,
}) => {
  const [subView, setSubView] = useState<'gantt' | 'milestones' | 'logs'>('gantt');
  const [phaseFilter, setPhaseFilter] = useState<ProjectPhaseId | 'all'>('all');
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [search, setSearch] = useState('');
  const [showAddTask, setShowAddTask] = useState(false);
  const [showAddLog, setShowAddLog] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    fileName: string;
    bundle: ParsedScheduleExcelBundle;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  // Photo Attachment & Lightbox State
  const [attachTargetLogId, setAttachTargetLogId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    logId: string;
    photo: SitePhoto;
  } | null>(null);
  const [photoForm, setPhotoForm] = useState({
    caption: '',
    zone: 'Open ESD Lab (EPA)',
    variant: 'partition' as SitePhotoVariant,
    uploadedUrl: '' as string,
  });
  const [newLogDraftPhotos, setNewLogDraftPhotos] = useState<SitePhoto[]>([]);
  const attachFileRef = useRef<HTMLInputElement | null>(null);
  const newLogFileRef = useRef<HTMLInputElement | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  // Add Task Form State
  const [newTask, setNewTask] = useState({
    wbsCode: '3.13',
    phaseId: 'construction' as ProjectPhaseId,
    name: '',
    discipline: 'ARCH' as Discipline,
    startDay: state.currentDay,
    durationDays: 5,
    owner: 'Trần Anh Phương',
    zone: 'Toàn tầng 6',
    isCritical: false,
  });

  // Add Daily Log Form State
  const [newLog, setNewLog] = useState({
    dayNumber: state.currentDay,
    manpowerArch: 16,
    manpowerMe: 12,
    summary: '',
    safetyStatus: 'An toàn' as 'An toàn' | 'Cần lưu ý',
    supervisor: 'Trần Anh Phương',
  });

  const filteredTasks = useMemo(() => {
    return state.tasks.filter((t) => {
      if (phaseFilter !== 'all' && t.phaseId !== phaseFilter) return false;
      if (onlyCritical && !t.isCritical) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !t.name.toLowerCase().includes(q) &&
          !t.wbsCode.toLowerCase().includes(q) &&
          !t.owner.toLowerCase().includes(q) &&
          !t.zone.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [state.tasks, phaseFilter, onlyCritical, search]);

  const groupedByPhase = useMemo(() => {
    return PROJECT_PHASES.map((phase) => ({
      phase,
      tasks: filteredTasks.filter((t) => t.phaseId === phase.id),
    })).filter((g) => g.tasks.length > 0);
  }, [filteredTasks]);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.name.trim()) return;
    onAddTask({
      ...newTask,
      progress: 0,
      status: 'not_started',
    });
    setNewTask({ ...newTask, name: '' });
    setShowAddTask(false);
  };

  const handleCreateLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLog.summary.trim()) return;
    onAddDailyLog({
      dayNumber: newLog.dayNumber,
      dateLabel: `${formatDayToDate(state.projectStartDate, newLog.dayNumber)}/2026`,
      weather: 'Trong nhà (Tầng 6)',
      manpowerArch: newLog.manpowerArch,
      manpowerMe: newLog.manpowerMe,
      summary: newLog.summary.trim(),
      safetyStatus: newLog.safetyStatus,
      supervisor: newLog.supervisor,
      photos: newLogDraftPhotos,
    });
    setNewLog({ ...newLog, summary: '' });
    setNewLogDraftPhotos([]);
    setShowAddLog(false);
  };

  const handleAttachFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const targetLog = state.dailyLogs.find((l) => l.id === attachTargetLogId);
      const dayStr = targetLog
        ? targetLog.dateLabel
        : formatDayToDate(state.projectStartDate, state.currentDay);
      const dataUrl = await compressSitePhotoFile(file, {
        zoneLabel: photoForm.zone || 'Tầng 6 OneHub',
        dateLabel: `${dayStr} ${nowTime}`,
        commander: 'Trần Anh Phương',
      });
      setPhotoForm((prev) => ({
        ...prev,
        uploadedUrl: dataUrl,
        caption: prev.caption || file.name.replace(/\.[^.]+$/, ''),
      }));
    } catch {
      // Ignore invalid files
    }
    e.target.value = '';
  };

  const handleNewLogFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const dayStr = formatDayToDate(state.projectStartDate, newLog.dayNumber);
    for (const file of files) {
      try {
        const dataUrl = await compressSitePhotoFile(file, {
          zoneLabel: 'Tầng 6 OneHub',
          dateLabel: `${dayStr} ${nowTime}`,
          commander: newLog.supervisor || 'Trần Anh Phương',
        });
        setNewLogDraftPhotos((prev) => [
          ...prev,
          {
            id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            url: dataUrl,
            caption: file.name.replace(/\.[^.]+$/, ''),
            zone: 'Tầng 6 OneHub',
            capturedAt: `${dayStr} · ${nowTime}`,
            isPlaceholder: false,
          },
        ]);
      } catch {
        // Skip invalid image
      }
    }
    e.target.value = '';
  };

  const handleAddDraftPlaceholder = () => {
    const dayStr = formatDayToDate(state.projectStartDate, newLog.dayNumber);
    const variants: SitePhotoVariant[] = ['partition', 'mep', 'hvac', 'esd_floor', 'demolition'];
    const variant = variants[newLogDraftPhotos.length % variants.length];
    setNewLogDraftPhotos((prev) => [
      ...prev,
      {
        id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        caption: PLACEHOLDER_VARIANT_LABELS[variant],
        zone: 'Open ESD Lab (EPA)',
        capturedAt: `${dayStr} · Hiện trạng`,
        isPlaceholder: true,
        placeholderVariant: variant,
      },
    ]);
  };

  const handleSubmitAttachPhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!attachTargetLogId) return;
    const targetLog = state.dailyLogs.find((l) => l.id === attachTargetLogId);
    const dayStr = targetLog
      ? targetLog.dateLabel.slice(0, 5)
      : formatDayToDate(state.projectStartDate, state.currentDay);
    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    const photo: SitePhoto = {
      id: `ph-${Date.now()}`,
      url: photoForm.uploadedUrl || undefined,
      caption:
        photoForm.caption.trim() || PLACEHOLDER_VARIANT_LABELS[photoForm.variant],
      zone: photoForm.zone,
      capturedAt: `${dayStr} · ${nowTime}`,
      isPlaceholder: !photoForm.uploadedUrl,
      placeholderVariant: photoForm.uploadedUrl ? undefined : photoForm.variant,
    };
    onAddPhotoToLog(attachTargetLogId, photo);
    setAttachTargetLogId(null);
    setPhotoForm({
      caption: '',
      zone: 'Open ESD Lab (EPA)',
      variant: 'partition',
      uploadedUrl: '',
    });
  };

  const cycleMilestoneStatus = (ms: ProjectMilestone) => {
    if (!canEditMaster || readOnly) return;
    const order: MilestoneStatus[] = ['upcoming', 'at_risk', 'achieved', 'overdue'];
    const next = order[(order.indexOf(ms.status) + 1) % order.length];
    onUpdateMilestoneStatus(ms.id, next);
  };

  const handleExportExcel = () => {
    exportScheduleAndLogsExcel(
      state.tasks,
      state.milestones,
      state.dailyLogs,
      state.projectStartDate
    );
  };

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    try {
      const bundle = await parseScheduleAndLogsExcel(
        file,
        state.projectStartDate,
        state.currentDay
      );
      if (
        bundle.tasks.length === 0 &&
        bundle.milestones.length === 0 &&
        bundle.dailyLogs.length === 0
      ) {
        setImportError(
          'Không tìm thấy dữ liệu hợp lệ trong file Excel. Hãy bấm "Xuất Excel" trước để lấy đúng tên sheet (Ke_Hoach_WBS / Cot_Moc_Trong_Yeu / Nhat_Ky_Cong_Truong) và cấu trúc cột chuẩn.'
        );
        return;
      }
      setImportMode('merge');
      setPendingImport({ fileName: file.name, bundle });
    } catch {
      setImportError(
        'Không đọc được tệp Excel (.xlsx / .xls / .csv). Vui lòng kiểm tra lại định dạng tệp.'
      );
    }
  };

  const importSummary = useMemo(() => {
    if (!pendingImport) return null;
    const existingWbs = new Set(state.tasks.map((t) => t.wbsCode.trim().toLowerCase()));
    const existingMs = new Set(state.milestones.map((m) => m.code.trim().toLowerCase()));
    const existingDays = new Set(state.dailyLogs.map((l) => l.dayNumber));

    const taskUpdate = pendingImport.bundle.tasks.filter((t) =>
      existingWbs.has(t.wbsCode.trim().toLowerCase())
    ).length;
    const taskNew = pendingImport.bundle.tasks.length - taskUpdate;

    const msUpdate = pendingImport.bundle.milestones.filter((m) =>
      existingMs.has(m.code.trim().toLowerCase())
    ).length;
    const msNew = pendingImport.bundle.milestones.length - msUpdate;

    const logUpdate = pendingImport.bundle.dailyLogs.filter((l) =>
      existingDays.has(l.dayNumber)
    ).length;
    const logNew = pendingImport.bundle.dailyLogs.length - logUpdate;

    return { taskUpdate, taskNew, msUpdate, msNew, logUpdate, logNew };
  }, [pendingImport, state.tasks, state.milestones, state.dailyLogs]);

  const handleConfirmImport = () => {
    if (!pendingImport || !onImportScheduleExcel) return;
    onImportScheduleExcel({
      tasks: pendingImport.bundle.tasks,
      milestones: pendingImport.bundle.milestones,
      dailyLogs: pendingImport.bundle.dailyLogs,
      mode: importMode,
    });
    setPendingImport(null);
  };

  return (
    <div className="space-y-5">
      {/* Top Sub-Navigation & Toolbar */}
      <div className="flex flex-col justify-between gap-3 border border-slate-200 bg-white px-3.5 py-3 sm:px-5 sm:py-3.5 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="grid w-full grid-cols-3 border border-slate-200 bg-slate-50 p-0.5 text-xs sm:flex sm:w-auto sm:items-center sm:gap-1">
          <button
            type="button"
            onClick={() => setSubView('gantt')}
            className={`min-h-[40px] px-2 py-1.5 text-center font-medium transition-colors sm:min-h-0 sm:px-3 ${
              subView === 'gantt'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Gantt ({state.tasks.length})</span>
            <span className="hidden sm:inline">Biểu đồ Gantt 60 ngày ({state.tasks.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('milestones')}
            className={`flex min-h-[40px] items-center justify-center gap-1 px-2 py-1.5 font-medium transition-colors sm:min-h-0 sm:gap-1.5 sm:px-3 ${
              subView === 'milestones'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Flag className="h-3.5 w-3.5 shrink-0 text-[#0098A1]" />
            <span className="sm:hidden">Cột mốc ({state.milestones.length})</span>
            <span className="hidden sm:inline">Cột mốc trọng yếu ({state.milestones.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('logs')}
            className={`flex min-h-[40px] items-center justify-center gap-1 px-2 py-1.5 font-medium transition-colors sm:min-h-0 sm:gap-1.5 sm:px-3 ${
              subView === 'logs'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span className="sm:hidden">Nhật ký ({state.dailyLogs.length})</span>
            <span className="hidden sm:inline">Nhật ký công trường ({state.dailyLogs.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subView === 'gantt' && (
            <>
              <div className="relative w-full sm:w-auto">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm đầu việc, WBS, phụ trách..."
                  className="h-10 w-full border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0098A1] focus:outline-none sm:h-8 sm:w-52"
                />
              </div>

              <select
                value={phaseFilter}
                onChange={(e) => setPhaseFilter(e.target.value as ProjectPhaseId | 'all')}
                className="h-10 flex-1 border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-[#0098A1] focus:outline-none sm:h-8 sm:flex-none"
              >
                <option value="all">Tất cả 4 giai đoạn</option>
                {PROJECT_PHASES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.shortName}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setOnlyCritical((v) => !v)}
                className={`h-10 border px-3 text-xs font-medium transition-colors sm:h-8 ${
                  onlyCritical
                    ? 'border-red-600 bg-red-50 text-red-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="sm:hidden">Đường găng</span>
                <span className="hidden sm:inline">Chỉ đường găng (Critical)</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:h-8 sm:flex-none"
            title="Xuất 3 sheet Kế hoạch WBS, Cột mốc trọng yếu & Nhật ký công trường ra Excel (.xlsx)"
          >
            <Download className="h-3.5 w-3.5 text-[#0098A1]" />
            <span>Xuất Excel</span>
          </button>

          {canEditMaster && !readOnly && onImportScheduleExcel && (
            <>
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 border border-[#0098A1] bg-[#E6F6F7] px-3 text-xs font-semibold text-[#006B72] hover:bg-[#d7f0f2] sm:h-8 sm:flex-none"
                title="Nhập hoặc cập nhật Kế hoạch WBS, Cột mốc & Nhật ký từ file Excel (.xlsx)"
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

          {subView === 'gantt' && canEditMaster && !readOnly && (
            <button
              type="button"
              onClick={() => setShowAddTask(true)}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780] sm:h-8 sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm hạng mục WBS
            </button>
          )}

          {subView === 'logs' && !readOnly && (
            <button
              type="button"
              onClick={() => setShowAddLog(true)}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780] sm:h-8 sm:w-auto"
            >
              <Plus className="h-3.5 w-3.5" />
              Ghi nhật ký ngày
            </button>
          )}
        </div>
      </div>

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

      {/* VIEW 1: 60-DAY INTERACTIVE GANTT CHART */}
      {subView === 'gantt' && (
        <>
          {/* Mobile Phase-Grouped WBS Touch Cards */}
          <div className="space-y-3 md:hidden">
            {groupedByPhase.map(({ phase, tasks }) => {
              const totalDur = tasks.reduce((s, t) => s + t.durationDays, 0) || 1;
              const phaseActual = Math.round(
                tasks.reduce((s, t) => s + t.progress * t.durationDays, 0) / totalDur
              );

              return (
                <div key={`m-${phase.id}`} className="border border-slate-200 bg-white">
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-[#007780]">{phase.code}</span>{' '}
                      <span className="font-semibold text-slate-900">{phase.shortName}</span>
                    </div>
                    <div className="shrink-0 font-mono text-[11px] font-semibold text-slate-800">
                      N{phase.startDay}–{phase.endDay} · {phaseActual}%
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {tasks.map((task) => {
                      const endDay = task.startDay + task.durationDays - 1;
                      const plannedPct = getPlannedProgressForTask(
                        task.startDay,
                        task.durationDays,
                        state.currentDay
                      );
                      const isBehind = plannedPct - task.progress >= 15;
                      const leftPct = ((task.startDay - 1) / 60) * 100;
                      const widthPct = (task.durationDays / 60) * 100;

                      return (
                        <div key={`m-${task.id}`} className="space-y-2.5 p-3.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11px] font-semibold text-slate-500">
                                  {task.wbsCode}
                                </span>
                                {task.isCritical && (
                                  <span className="bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                                    Găng
                                  </span>
                                )}
                                <span className="font-semibold text-slate-900">{task.name}</span>
                              </div>
                              <div className="mt-1 text-[11px] text-slate-500">
                                {DISCIPLINE_LABELS[task.discipline]} · {task.zone} · {task.owner}
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono tabular-nums">
                              <div
                                className={`text-sm font-bold ${
                                  task.progress === 100
                                    ? 'text-emerald-700'
                                    : isBehind
                                    ? 'text-red-700'
                                    : 'text-[#007780]'
                                }`}
                              >
                                {task.progress}%
                              </div>
                              <div className="text-[10px] text-slate-400">KH {plannedPct}%</div>
                            </div>
                          </div>

                          {/* Mini 60-day timeline track */}
                          <div>
                            <div className="relative h-3 w-full border border-slate-200 bg-slate-50">
                              <div
                                className="pointer-events-none absolute inset-y-0 z-10 w-px bg-amber-500"
                                style={{ left: `${((state.currentDay - 0.5) / 60) * 100}%` }}
                              />
                              <div
                                className={`absolute inset-y-0 ${
                                  task.isCritical ? 'bg-red-100' : 'bg-teal-100'
                                }`}
                                style={{ left: `${leftPct}%`, width: `${Math.max(3, widthPct)}%` }}
                              >
                                <div
                                  className={`h-full ${
                                    task.progress === 100
                                      ? 'bg-emerald-600'
                                      : isBehind
                                      ? 'bg-red-600'
                                      : task.isCritical
                                      ? 'bg-[#0098A1]'
                                      : 'bg-sky-600'
                                  }`}
                                  style={{ width: `${task.progress}%` }}
                                />
                              </div>
                            </div>
                            <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-500">
                              <span>
                                N{task.startDay}–{endDay} ({task.durationDays} ngày)
                              </span>
                              <span>Hôm nay: N{state.currentDay}/60</span>
                            </div>
                          </div>

                          {/* Touch progress controls */}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                onUpdateTaskProgress(task.id, Math.max(0, task.progress - 10))
                              }
                              className="h-9 w-11 shrink-0 border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-slate-700 active:bg-slate-200 disabled:opacity-40"
                            >
                              -10%
                            </button>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              disabled={readOnly}
                              value={task.progress}
                              onChange={(e) =>
                                onUpdateTaskProgress(task.id, Number(e.target.value))
                              }
                              aria-label={`Cập nhật tiến độ ${task.name}`}
                              className="h-7 flex-1 accent-[#0098A1] disabled:opacity-50"
                            />
                            <button
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                onUpdateTaskProgress(task.id, Math.min(100, task.progress + 10))
                              }
                              className="h-9 w-11 shrink-0 border border-slate-200 bg-slate-50 font-mono text-xs font-semibold text-slate-700 active:bg-slate-200 disabled:opacity-40"
                            >
                              +10%
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {groupedByPhase.length === 0 && (
              <div className="border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                Không tìm thấy đầu việc nào khớp bộ lọc hiện tại.
              </div>
            )}
          </div>

          <div className="hidden overflow-x-auto border border-slate-200 bg-white md:block">
            <div className="min-w-[1040px]">
            {/* Gantt Table Header */}
            <div className="grid grid-cols-12 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              <div className="col-span-4 flex items-center justify-between border-r border-slate-200 px-4 py-2.5">
                <span>WBS · Hạng mục công việc</span>
                <span>Phụ trách</span>
              </div>
              <div className="col-span-2 grid grid-cols-2 border-r border-slate-200 px-3 py-2.5 text-right">
                <span>Thời gian</span>
                <span>Thực tế %</span>
              </div>
              <div className="col-span-6 grid grid-cols-8 divide-x divide-slate-200">
                {WEEKS.map((w) => (
                  <div key={w.label} className="py-1.5 text-center">
                    <div className="text-slate-700">{w.label}</div>
                    <div className="font-mono text-[10px] font-normal text-slate-400">
                      N{w.start}–{w.end}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Gantt Body Grouped by Phase */}
            {groupedByPhase.map(({ phase, tasks }) => {
              const totalDur = tasks.reduce((s, t) => s + t.durationDays, 0) || 1;
              const phaseActual = Math.round(
                tasks.reduce((s, t) => s + t.progress * t.durationDays, 0) / totalDur
              );

              return (
                <div key={phase.id} className="border-b border-slate-200 last:border-b-0">
                  {/* Phase Summary Row */}
                  <div className="grid grid-cols-12 items-center bg-slate-50/80 text-xs font-semibold text-slate-800">
                    <div className="col-span-4 flex items-center gap-2 border-r border-slate-200 px-4 py-2">
                      <span className="font-mono text-[#007780]">{phase.code}</span>
                      <span>{phase.name}</span>
                    </div>
                    <div className="col-span-2 flex items-center justify-between border-r border-slate-200 px-3 py-2 font-mono text-[11px]">
                      <span className="text-slate-500">
                        N{phase.startDay}–N{phase.endDay}
                      </span>
                      <span className="text-slate-900">{phaseActual}%</span>
                    </div>
                    <div className="relative col-span-6 h-8">
                      {/* Phase Bracket Bar */}
                      <div
                        className="absolute top-2.5 h-2.5 bg-slate-300/70"
                        style={{
                          left: `${((phase.startDay - 1) / 60) * 100}%`,
                          width: `${((phase.endDay - phase.startDay + 1) / 60) * 100}%`,
                        }}
                      >
                        <div
                          className="h-full bg-slate-700"
                          style={{ width: `${phaseActual}%` }}
                        />
                      </div>
                      {/* Today vertical line */}
                      <div
                        className="pointer-events-none absolute inset-y-0 w-px bg-amber-500"
                        style={{ left: `${((state.currentDay - 0.5) / 60) * 100}%` }}
                      />
                    </div>
                  </div>

                  {/* Tasks in Phase */}
                  <div className="divide-y divide-slate-100">
                    {tasks.map((task) => {
                      const endDay = task.startDay + task.durationDays - 1;
                      const plannedPct = getPlannedProgressForTask(
                        task.startDay,
                        task.durationDays,
                        state.currentDay
                      );
                      const isBehind = plannedPct - task.progress >= 15;
                      const leftPct = ((task.startDay - 1) / 60) * 100;
                      const widthPct = (task.durationDays / 60) * 100;

                      return (
                        <div
                          key={task.id}
                          className="grid grid-cols-12 items-center text-xs hover:bg-slate-50/70"
                        >
                          <div className="col-span-4 flex items-center justify-between gap-2 border-r border-slate-200 px-4 py-2.5">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-[11px] font-medium text-slate-400">
                                  {task.wbsCode}
                                </span>
                                {task.isCritical && (
                                  <span
                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-600"
                                    title="Đường găng (Critical Path)"
                                  />
                                )}
                                <span className="truncate font-medium text-slate-900" title={task.name}>
                                  {task.name}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {DISCIPLINE_LABELS[task.discipline]} · {task.zone}
                              </div>
                            </div>
                            <span className="shrink-0 text-[11px] text-slate-500">
                              {task.owner}
                            </span>
                          </div>

                          <div className="col-span-2 grid grid-cols-2 items-center gap-2 border-r border-slate-200 px-3 py-2.5 font-mono text-[11px] tabular-nums">
                            <div className="text-right text-slate-600">
                              <div>
                                N{task.startDay}–{endDay}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {task.durationDays} ngày
                              </div>
                            </div>
                            <div className="flex flex-col items-end">
                              <span
                                className={`font-semibold ${
                                  task.progress === 100
                                    ? 'text-emerald-700'
                                    : isBehind
                                    ? 'text-red-700'
                                    : 'text-slate-900'
                                }`}
                              >
                                {task.progress}%
                              </span>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                disabled={readOnly}
                                value={task.progress}
                                onChange={(e) =>
                                  onUpdateTaskProgress(task.id, Number(e.target.value))
                                }
                                aria-label={`Cập nhật tiến độ ${task.name}`}
                                className="mt-0.5 h-1 w-16 accent-[#0098A1] disabled:opacity-50"
                              />
                            </div>
                          </div>

                          {/* Gantt Track */}
                          <div className="relative col-span-6 h-11">
                            {/* Week vertical grid lines */}
                            <div className="pointer-events-none absolute inset-0 grid grid-cols-8 divide-x divide-slate-100">
                              {WEEKS.map((w) => (
                                <div key={w.label} />
                              ))}
                            </div>

                            {/* Today marker */}
                            <div
                              className="pointer-events-none absolute inset-y-0 z-10 w-px bg-amber-500"
                              style={{ left: `${((state.currentDay - 0.5) / 60) * 100}%` }}
                            />

                            {/* Task Bar */}
                            <div
                              className={`absolute top-3 h-5 border ${
                                task.isCritical
                                  ? 'border-red-300 bg-red-50'
                                  : 'border-teal-200 bg-teal-50'
                              }`}
                              style={{ left: `${leftPct}%`, width: `${Math.max(1.8, widthPct)}%` }}
                              title={`${task.name} | N${task.startDay}→N${endDay} (${task.progress}% thực tế vs ${plannedPct}% KH)`}
                            >
                              <div
                                className={`h-full transition-all ${
                                  task.progress === 100
                                    ? 'bg-emerald-600'
                                    : isBehind
                                    ? 'bg-red-600'
                                    : task.isCritical
                                    ? 'bg-[#0098A1]'
                                    : 'bg-sky-600'
                                }`}
                                style={{ width: `${task.progress}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {groupedByPhase.length === 0 && (
              <div className="p-10 text-center text-sm text-slate-500">
                Không tìm thấy đầu việc nào khớp bộ lọc hiện tại.
              </div>
            )}
          </div>

          {/* Gantt Legend Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-2.5 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-red-600" />
                Đường găng (Critical Path)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-3 bg-[#0098A1]" />
                Đang thi công đúng KH
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-3 bg-emerald-600" />
                Hoàn thành 100%
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-3 bg-red-600" />
                Chậm tiến độ ≥ 15%
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-px bg-amber-500" />
                Ngày hiện tại (Ngày {state.currentDay}/60)
              </span>
            </div>
            <span className="font-mono text-slate-500">
              Kéo thanh trượt % ở cột Thực tế để cập nhật tức thời
            </span>
          </div>
        </div>
        </>
      )}

      {/* VIEW 2: MILESTONES TABLE */}
      {subView === 'milestones' && (
        <>
          {/* Mobile Milestone Cards */}
          <div className="space-y-2.5 md:hidden">
            {state.milestones.map((ms) => {
              const phase = PROJECT_PHASES.find((p) => p.id === ms.phaseId);
              const statusMeta =
                ms.status === 'achieved'
                  ? { label: 'Đã đạt', color: 'text-emerald-700', dot: 'bg-emerald-600' }
                  : ms.status === 'overdue'
                  ? { label: 'Quá hạn', color: 'text-red-700', dot: 'bg-red-600' }
                  : ms.status === 'at_risk'
                  ? { label: 'Có rủi ro', color: 'text-amber-700', dot: 'bg-amber-500' }
                  : { label: 'Theo kế hoạch', color: 'text-slate-600', dot: 'bg-slate-400' };

              return (
                <div key={`m-${ms.id}`} className="border border-slate-200 bg-white p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#007780]">{ms.code}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">{phase?.shortName}</span>
                      </div>
                      <h4 className="mt-1 font-semibold text-slate-900">{ms.title}</h4>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900">N{ms.targetDay}</div>
                      <div className="text-[10px] text-slate-400">
                        {formatDayToDate(state.projectStartDate, ms.targetDay)}
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                    {ms.deliverable}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <div className="min-w-0 text-[11px] text-slate-600">
                      <div className="truncate">{ms.approvalGate}</div>
                      <div className="text-slate-400">{ms.owner}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!canEditMaster || readOnly}
                      onClick={() => cycleMilestoneStatus(ms)}
                      title={
                        !canEditMaster || readOnly
                          ? 'Chỉ Chỉ huy trưởng / Điều phối được duyệt trạng thái cột mốc'
                          : 'Nhấp để đổi trạng thái cột mốc'
                      }
                      className={`inline-flex h-10 shrink-0 items-center gap-1.5 border border-slate-200 bg-white px-3 text-xs font-medium active:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-75 ${statusMeta.color}`}
                    >
                      <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
                      {statusMeta.label}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto border border-slate-200 bg-white md:block">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                  <th className="px-4 py-3">Mã</th>
                  <th className="px-4 py-3">Giai đoạn</th>
                  <th className="px-4 py-3">Cột mốc &amp; Sản phẩm bàn giao</th>
                  <th className="px-4 py-3">Cổng phê duyệt</th>
                  <th className="px-4 py-3 text-right">Mục tiêu</th>
                  <th className="px-4 py-3">Phụ trách</th>
                  <th className="px-4 py-3 text-right">Trạng thái (Nhấp đổi)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.milestones.map((ms) => {
                  const phase = PROJECT_PHASES.find((p) => p.id === ms.phaseId);
                  const statusMeta =
                    ms.status === 'achieved'
                      ? { label: 'Đã đạt', color: 'text-emerald-700', dot: 'bg-emerald-600' }
                      : ms.status === 'overdue'
                      ? { label: 'Quá hạn', color: 'text-red-700', dot: 'bg-red-600' }
                      : ms.status === 'at_risk'
                      ? { label: 'Có rủi ro', color: 'text-amber-700', dot: 'bg-amber-500' }
                      : { label: 'Theo kế hoạch', color: 'text-slate-600', dot: 'bg-slate-400' };

                  return (
                    <tr key={ms.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-semibold text-[#007780]">{ms.code}</td>
                      <td className="px-4 py-3 text-slate-600">{phase?.shortName}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{ms.title}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">{ms.deliverable}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{ms.approvalGate}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">Ngày {ms.targetDay}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatDayToDate(state.projectStartDate, ms.targetDay)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{ms.owner}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={!canEditMaster || readOnly}
                          onClick={() => cycleMilestoneStatus(ms)}
                          title={
                            !canEditMaster || readOnly
                              ? 'Chỉ Chỉ huy trưởng / Điều phối được duyệt trạng thái cột mốc'
                              : 'Nhấp để đổi trạng thái cột mốc'
                          }
                          className={`inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-75 ${statusMeta.color}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
                          {statusMeta.label}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* VIEW 3: DAILY SITE LOGS WITH SITE PHOTO GALLERY */}
      {subView === 'logs' && (
        <div className="border border-slate-200 bg-white">
          <div className="divide-y divide-slate-200">
            {state.dailyLogs.map((log) => {
              const photos = log.photos ?? [];
              return (
                <div key={log.id} className="grid grid-cols-1 gap-4 px-3.5 py-4 sm:gap-5 sm:px-5 md:grid-cols-12">
                  <div className="md:col-span-3">
                    <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-900">
                      <span>Ngày {log.dayNumber}/60</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">{log.dateLabel}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3 font-mono text-xs text-slate-600">
                      <span>Kiến trúc: {log.manpowerArch} người</span>
                      <span>·</span>
                      <span>M&amp;E: {log.manpowerMe} người</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Giám sát: {log.supervisor} ·{' '}
                      <span
                        className={
                          log.safetyStatus === 'An toàn'
                            ? 'font-medium text-emerald-700'
                            : 'font-medium text-amber-700'
                        }
                      >
                        HSE: {log.safetyStatus}
                      </span>
                    </div>

                    {!readOnly && (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setAttachTargetLogId(log.id);
                            setPhotoForm({
                              caption: '',
                              zone: 'Open ESD Lab (EPA)',
                              variant: 'partition',
                              uploadedUrl: '',
                            });
                          }}
                          className="inline-flex h-9 items-center gap-1.5 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-[#0098A1] hover:text-[#007780] sm:h-7 sm:px-2.5 sm:text-[11px]"
                        >
                          <ImagePlus className="h-3.5 w-3.5 text-[#0098A1]" />
                          Đính kèm ảnh ({photos.length})
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3 md:col-span-9">
                    <p className="text-xs leading-relaxed text-slate-800">{log.summary}</p>

                    {photos.length > 0 ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {photos.map((photo) => (
                          <SitePhotoCard
                            key={photo.id}
                            photo={photo}
                            onPreview={(ph) => setLightboxPhoto({ logId: log.id, photo: ph })}
                            onRemove={
                              canEditMaster && !readOnly
                                ? (photoId) => onRemovePhotoFromLog(log.id, photoId)
                                : undefined
                            }
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-col items-start justify-between gap-2 border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-500 sm:flex-row sm:items-center">
                        <span className="flex items-center gap-2">
                          <Camera className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          Chưa có ảnh hiện trạng đính kèm cho nhật ký ngày này.
                        </span>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => setAttachTargetLogId(log.id)}
                            className="min-h-[36px] font-medium text-[#007780] hover:underline sm:min-h-0"
                          >
                            Thêm ảnh / Placeholder
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Add WBS Task */}
      {showAddTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4">
          <form
            onSubmit={handleCreateTask}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Thêm hạng mục công việc vào kế hoạch 60 ngày
              </h3>
              <button
                type="button"
                onClick={() => setShowAddTask(false)}
                className="flex h-8 w-8 items-center justify-center text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3.5 p-4 text-xs sm:p-5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Mã WBS</label>
                  <input
                    type="text"
                    required
                    value={newTask.wbsCode}
                    onChange={(e) => setNewTask({ ...newTask, wbsCode: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-700">Giai đoạn</label>
                  <select
                    value={newTask.phaseId}
                    onChange={(e) =>
                      setNewTask({ ...newTask, phaseId: e.target.value as ProjectPhaseId })
                    }
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                  >
                    {PROJECT_PHASES.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700">Tên công việc</label>
                <input
                  type="text"
                  required
                  value={newTask.name}
                  onChange={(e) => setNewTask({ ...newTask, name: e.target.value })}
                  placeholder="VD: Kiểm tra nối đất băng đồng khu EMC Lab..."
                  className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Bộ môn</label>
                  <select
                    value={newTask.discipline}
                    onChange={(e) =>
                      setNewTask({ ...newTask, discipline: e.target.value as Discipline })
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
                  <label className="block font-medium text-slate-700">Ngày bắt đầu (1–60)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={newTask.startDay}
                    onChange={(e) => setNewTask({ ...newTask, startDay: Number(e.target.value) })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Số ngày</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={newTask.durationDays}
                    onChange={(e) =>
                      setNewTask({ ...newTask, durationDays: Number(e.target.value) })
                    }
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Phụ trách</label>
                  <input
                    type="text"
                    value={newTask.owner}
                    onChange={(e) => setNewTask({ ...newTask, owner: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Khu vực</label>
                  <input
                    type="text"
                    value={newTask.zone}
                    onChange={(e) => setNewTask({ ...newTask, zone: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 pt-1 text-slate-700">
                <input
                  type="checkbox"
                  checked={newTask.isCritical}
                  onChange={(e) => setNewTask({ ...newTask, isCritical: e.target.checked })}
                  className="accent-red-600"
                />
                Đánh dấu thuộc đường găng (Critical Path)
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowAddTask(false)}
                className="h-8 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex h-8 items-center gap-1.5 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Lưu hạng mục
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Add Site Daily Log */}
      {showAddLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4">
          <form
            onSubmit={handleCreateLog}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Ghi Nhật ký Công trường (Tầng 6 OneHub Saigon)
              </h3>
              <button
                type="button"
                onClick={() => setShowAddLog(false)}
                className="flex h-8 w-8 items-center justify-center text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3.5 p-4 text-xs sm:p-5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Ngày thứ (1–60)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={newLog.dayNumber}
                    onChange={(e) => setNewLog({ ...newLog, dayNumber: Number(e.target.value) })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Nhân lực Kiến trúc</label>
                  <input
                    type="number"
                    min={0}
                    value={newLog.manpowerArch}
                    onChange={(e) =>
                      setNewLog({ ...newLog, manpowerArch: Number(e.target.value) })
                    }
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Nhân lực M&amp;E</label>
                  <input
                    type="number"
                    min={0}
                    value={newLog.manpowerMe}
                    onChange={(e) => setNewLog({ ...newLog, manpowerMe: Number(e.target.value) })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Chỉ huy trưởng / Giám sát</label>
                  <input
                    type="text"
                    value={newLog.supervisor}
                    onChange={(e) => setNewLog({ ...newLog, supervisor: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">An toàn lao động (HSE)</label>
                  <select
                    value={newLog.safetyStatus}
                    onChange={(e) =>
                      setNewLog({
                        ...newLog,
                        safetyStatus: e.target.value as 'An toàn' | 'Cần lưu ý',
                      })
                    }
                    className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                  >
                    <option value="An toàn">An toàn</option>
                    <option value="Cần lưu ý">Cần lưu ý</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700">
                  Nội dung thi công &amp; vướng mắc trong ngày
                </label>
                <textarea
                  rows={3}
                  required
                  value={newLog.summary}
                  onChange={(e) => setNewLog({ ...newLog, summary: e.target.value })}
                  placeholder="Ghi nhận khối lượng thực hiện, nghiệm thu vật tư, yêu cầu tăng ca..."
                  className="mt-1 w-full border border-slate-200 p-2.5"
                />
              </div>

              {/* Photo Attachment Section inside New Daily Log Modal */}
              <div className="border-t border-slate-100 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-medium text-slate-700">
                    Ảnh hiện trạng công trường ({newLogDraftPhotos.length})
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => newLogFileRef.current?.click()}
                      className="inline-flex h-7 items-center gap-1.5 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:border-[#0098A1] hover:text-[#007780]"
                    >
                      <Upload className="h-3 w-3" />
                      Tải ảnh từ máy
                    </button>
                    <button
                      type="button"
                      onClick={handleAddDraftPlaceholder}
                      className="inline-flex h-7 items-center gap-1.5 border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <Camera className="h-3 w-3 text-[#0098A1]" />
                      Chèn ảnh Placeholder
                    </button>
                    <input
                      ref={newLogFileRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleNewLogFileUpload}
                      className="hidden"
                    />
                  </div>
                </div>

                {newLogDraftPhotos.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {newLogDraftPhotos.map((ph) => (
                      <SitePhotoCard
                        key={ph.id}
                        photo={ph}
                        onPreview={(p) => setLightboxPhoto({ logId: '__draft__', photo: p })}
                        onRemove={(id) =>
                          setNewLogDraftPhotos((prev) => prev.filter((item) => item.id !== id))
                        }
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => {
                  setShowAddLog(false);
                  setNewLogDraftPhotos([]);
                }}
                className="h-8 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-8 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780]"
              >
                Lưu nhật ký
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Attach Photo (Upload or Placeholder) to Existing SiteDailyLog */}
      {attachTargetLogId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4">
          <form
            onSubmit={handleSubmitAttachPhoto}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Đính kèm ảnh hiện trạng vào Nhật ký công trường
              </h3>
              <button
                type="button"
                onClick={() => setAttachTargetLogId(null)}
                className="flex h-8 w-8 items-center justify-center text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-4 text-xs sm:p-5">
              {/* Preview Frame */}
              <div className="aspect-[16/10] w-full overflow-hidden border border-slate-200 bg-slate-100">
                {photoForm.uploadedUrl ? (
                  <img
                    src={photoForm.uploadedUrl}
                    alt="Xem trước ảnh tải lên"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <SitePhotoPlaceholderVisual
                    variant={photoForm.variant}
                    zone={photoForm.zone}
                    capturedAt="Xem trước"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => attachFileRef.current?.click()}
                  className="inline-flex h-8 items-center gap-1.5 border border-[#0098A1] bg-[#E6F6F7] px-3 font-medium text-[#006B72] hover:bg-[#d5f0f2]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {photoForm.uploadedUrl ? 'Đổi ảnh từ thiết bị' : 'Tải ảnh chụp thực tế từ máy'}
                </button>
                {photoForm.uploadedUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoForm((prev) => ({ ...prev, uploadedUrl: '' }))}
                    className="text-[11px] font-medium text-slate-500 hover:text-red-700"
                  >
                    Dùng ảnh Placeholder thay thế
                  </button>
                )}
                <input
                  ref={attachFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAttachFileSelect}
                  className="hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700">Khu vực chụp (Tầng 6)</label>
                  <select
                    value={photoForm.zone}
                    onChange={(e) => setPhotoForm({ ...photoForm, zone: e.target.value })}
                    className="mt-1 h-8 w-full border border-slate-200 px-2"
                  >
                    <option value="Toàn tầng 6">Toàn tầng 6</option>
                    {state.zones.map((z) => (
                      <option key={z.id} value={z.name}>
                        {z.code} · {z.name}
                      </option>
                    ))}
                  </select>
                </div>

                {!photoForm.uploadedUrl && (
                  <div>
                    <label className="block font-medium text-slate-700">
                      Loại hình ảnh Placeholder
                    </label>
                    <select
                      value={photoForm.variant}
                      onChange={(e) =>
                        setPhotoForm({
                          ...photoForm,
                          variant: e.target.value as SitePhotoVariant,
                        })
                      }
                      className="mt-1 h-8 w-full border border-slate-200 px-2"
                    >
                      {(Object.keys(PLACEHOLDER_VARIANT_LABELS) as SitePhotoVariant[]).map((v) => (
                        <option key={v} value={v}>
                          {PLACEHOLDER_VARIANT_LABELS[v]}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-700">
                  Mô tả hiện trạng / Ghi chú ảnh
                </label>
                <input
                  type="text"
                  value={photoForm.caption}
                  onChange={(e) => setPhotoForm({ ...photoForm, caption: e.target.value })}
                  placeholder="VD: Kiểm tra độ phẳng nền trước khi dán băng đồng sàn ESD..."
                  className="mt-1 h-8 w-full border border-slate-200 px-2.5"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setAttachTargetLogId(null)}
                className="h-8 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-8 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780]"
              >
                Đính kèm vào nhật ký
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="w-full max-w-3xl border border-slate-200 bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900">
                  {lightboxPhoto.photo.caption}
                </div>
                <div className="mt-0.5 font-mono text-xs text-slate-500">
                  {lightboxPhoto.photo.zone} · {lightboxPhoto.photo.capturedAt}
                  {lightboxPhoto.photo.isPlaceholder ? ' · Ảnh minh họa Placeholder' : ''}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {lightboxPhoto.logId !== '__draft__' && canEditMaster && !readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemovePhotoFromLog(lightboxPhoto.logId, lightboxPhoto.photo.id);
                      setLightboxPhoto(null);
                    }}
                    className="inline-flex h-8 items-center gap-1.5 border border-slate-200 px-2.5 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa ảnh
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  className="flex h-8 w-8 items-center justify-center border border-slate-200 text-slate-600 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="aspect-[16/10] w-full bg-slate-100">
              {lightboxPhoto.photo.url ? (
                <img
                  src={lightboxPhoto.photo.url}
                  alt={lightboxPhoto.photo.caption}
                  className="h-full w-full object-contain bg-slate-950"
                />
              ) : (
                <SitePhotoPlaceholderVisual
                  variant={lightboxPhoto.photo.placeholderVariant ?? 'partition'}
                  zone={lightboxPhoto.photo.zone}
                  capturedAt={lightboxPhoto.photo.capturedAt}
                  large
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Excel Schedule & Logs Import */}
      {pendingImport && importSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-[#0098A1]" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Xác nhận Nhập Kế hoạch 60 ngày &amp; Nhật ký từ Excel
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

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div className="border border-slate-200 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Kế hoạch WBS</div>
                  <div className="mt-1 font-mono text-base font-bold text-[#007780]">
                    {pendingImport.bundle.tasks.length} dòng
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    {importSummary.taskUpdate} cập nhật · {importSummary.taskNew} thêm mới
                  </div>
                </div>
                <div className="border border-slate-200 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Cột mốc</div>
                  <div className="mt-1 font-mono text-base font-bold text-slate-900">
                    {pendingImport.bundle.milestones.length} dòng
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    {importSummary.msUpdate} cập nhật · {importSummary.msNew} thêm mới
                  </div>
                </div>
                <div className="border border-slate-200 p-2.5">
                  <div className="text-[10px] font-semibold text-slate-500 uppercase">Nhật ký</div>
                  <div className="mt-1 font-mono text-base font-bold text-emerald-700">
                    {pendingImport.bundle.dailyLogs.length} ngày
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-500">
                    {importSummary.logUpdate} cập nhật · {importSummary.logNew} thêm mới
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-semibold text-slate-800">Chế độ áp dụng dữ liệu:</div>
                <label className="flex cursor-pointer items-start gap-2.5 border border-slate-200 p-2.5 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="scheduleExcelImportMode"
                    checked={importMode === 'merge'}
                    onChange={() => setImportMode('merge')}
                    className="mt-0.5 accent-[#0098A1]"
                  />
                  <div>
                    <div className="font-semibold text-slate-900">
                      Cập nhật nối tiếp theo Mã WBS / Mã mốc / Ngày (Khuyên dùng)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Giữ nguyên ảnh hiện trường đã đính kèm trong nhật ký và cập nhật các đầu việc trùng mã.
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 border border-slate-200 p-2.5 hover:bg-slate-50">
                  <input
                    type="radio"
                    name="scheduleExcelImportMode"
                    checked={importMode === 'replace'}
                    onChange={() => setImportMode('replace')}
                    className="mt-0.5 accent-[#0098A1]"
                  />
                  <div>
                    <div className="font-semibold text-slate-900">
                      Thay thế danh sách các sheet có trong file Excel
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Thay mới toàn bộ các hạng mục tương ứng với sheet được đọc từ file (vẫn giữ ảnh nhật ký cùng ngày nếu khớp).
                    </div>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="h-9 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 sm:h-8"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                className="inline-flex h-9 items-center gap-1.5 bg-[#0098A1] px-4 text-xs font-semibold text-white hover:bg-[#007780] sm:h-8"
              >
                <Upload className="h-3.5 w-3.5" />
                Áp dụng vào Kế hoạch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
