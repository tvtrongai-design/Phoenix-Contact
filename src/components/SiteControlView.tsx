import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Camera,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Crosshair,
  FileCheck2,
  FileText,
  HardHat,
  ImagePlus,
  Layers,
  ListChecks,
  MapPin,
  Minus,
  MousePointerClick,
  Plus,
  Search,
  SlidersHorizontal,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DISCIPLINE_LABELS, PROJECT_INFO, ZONE_TRADES } from '../data/pxcProjectData';
import {
  ActiveTab,
  Discipline,
  FloorZone,
  PinnedSitePhoto,
  ProjectState,
  SitePhoto,
  SitePhotoVariant,
  ZoneTradeKey,
} from '../types';
import {
  formatDayToDate,
  formatDayToFullDate,
  getPlannedProgressForTask,
} from '../utils/format';
import {
  getPinnedPhotos,
  getRfisForZone,
  getTasksForZone,
  getZonePhotoCountMap,
  getZoneRfiSummaryMap,
  getZoneTaskSummaryMap,
  isWholeFloorTask,
  svgToMeters,
} from '../utils/siteSync';
import { A02FloorplanSvg } from './A02FloorplanSvg';
import {
  PLACEHOLDER_VARIANT_LABELS,
  SitePhotoCard,
  SitePhotoPlaceholderVisual,
  compressSitePhotoFile,
} from './SitePhotoCard';

interface SiteControlViewProps {
  state: ProjectState;
  readOnly?: boolean;
  canEditMaster?: boolean;
  onUpdateZoneTrade: (zoneId: string, trade: ZoneTradeKey, value: number) => void;
  onUpdateZoneNotes: (zoneId: string, siteNotes: string) => void;
  onUpdateTaskProgress?: (taskId: string, progress: number) => void;
  onQuickAttachZonePhoto: (zoneName: string, photo: Omit<SitePhoto, 'id'>) => void;
  onRemovePhotoFromLog: (logId: string, photoId: string) => void;
  onNavigate: (tab: ActiveTab) => void;
  onOpenPdfPage: (page: number) => void;
}

const QUICK_STEPS = [0, 25, 50, 75, 100];

export const SiteControlView: React.FC<SiteControlViewProps> = ({
  state,
  readOnly = false,
  canEditMaster = true,
  onUpdateZoneTrade,
  onUpdateZoneNotes,
  onUpdateTaskProgress,
  onQuickAttachZonePhoto,
  onRemovePhotoFromLog,
  onNavigate,
  onOpenPdfPage,
}) => {
  const [selectedZoneId, setSelectedZoneId] = useState<string>(state.zones[0]?.id ?? 'z-12');
  const [mapColorMode, setMapColorMode] = useState<'progress' | 'category'>('progress');
  const [isMapZoomed, setIsMapZoomed] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'trades' | 'photos' | 'links'>('trades');
  const [pinPlacementMode, setPinPlacementMode] = useState(false);
  const [pinFilter, setPinFilter] = useState<'all' | 'real' | 'today'>('all');
  const [draftPin, setDraftPin] = useState<{
    x: number;
    y: number;
    meterX: number;
    meterZ: number;
    zoneId?: string;
  } | null>(null);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [selectedTradeKey, setSelectedTradeKey] = useState<ZoneTradeKey | ''>('');

  const [taskZoneFilter, setTaskZoneFilter] = useState<'follow_a02' | 'all' | string>('follow_a02');
  const [includeWholeFloorTasks, setIncludeWholeFloorTasks] = useState(false);
  const [taskDisciplineFilter, setTaskDisciplineFilter] = useState<'all' | Discipline>('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState<
    'all' | 'pending' | 'in_progress' | 'critical' | 'completed'
  >('all');
  const [taskSearch, setTaskSearch] = useState('');

  const [matrixZoneScope, setMatrixZoneScope] = useState<'all' | 'selected'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FloorZone['category']>('all');
  const [fieldChip, setFieldChip] = useState<'all' | 'active' | 'has_rfi' | 'missing_photo'>('all');
  const [search, setSearch] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [stampWatermark, setStampWatermark] = useState(true);
  const [placeholderVariant, setPlaceholderVariant] = useState<SitePhotoVariant>('partition');
  const [isUploading, setIsUploading] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ logId: string; photo: SitePhoto } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);
  const worklistRef = useRef<HTMLElement | null>(null);

  const selectedZone = useMemo(
    () => state.zones.find((z) => z.id === selectedZoneId) ?? state.zones[0],
    [state.zones, selectedZoneId]
  );

  const zoneRfiMap = useMemo(
    () => getZoneRfiSummaryMap(state.zones, state.rfiIssues),
    [state.zones, state.rfiIssues]
  );

  const zonePhotoMap = useMemo(
    () => getZonePhotoCountMap(state.zones, state.dailyLogs),
    [state.zones, state.dailyLogs]
  );

  const allPinnedPhotos = useMemo(
    () => getPinnedPhotos(state.dailyLogs, state.zones),
    [state.dailyLogs, state.zones]
  );

  const visiblePinnedPhotos = useMemo(() => {
    return allPinnedPhotos.filter((pin) => {
      if (pinFilter === 'real') return !pin.photo.isPlaceholder && Boolean(pin.photo.url);
      if (pinFilter === 'today') return pin.dayNumber === state.currentDay;
      return true;
    });
  }, [allPinnedPhotos, pinFilter, state.currentDay]);

  const activeSelectedPin = useMemo(
    () => allPinnedPhotos.find((p) => p.photo.id === selectedPhotoId) ?? null,
    [allPinnedPhotos, selectedPhotoId]
  );

  const selectedZoneOpenRfis = useMemo(() => {
    if (!selectedZone) return [];
    const openOnly = state.rfiIssues.filter((r) => r.status !== 'resolved');
    return getRfisForZone(selectedZone, openOnly);
  }, [selectedZone, state.rfiIssues]);

  const stats = useMemo(() => {
    const totalArea = state.zones.reduce((s, z) => s + z.areaM2, 0) || 1;
    const weightedPct = Math.round(
      state.zones.reduce((s, z) => s + z.progress * z.areaM2, 0) / totalArea
    );
    const tradeAverages = ZONE_TRADES.map((tr) => ({
      ...tr,
      avgPct: Math.round(
        state.zones.reduce((s, z) => s + (z.tradeProgress[tr.key] ?? 0) * z.areaM2, 0) / totalArea
      ),
    }));
    const latestLog =
      state.dailyLogs.find((l) => l.dayNumber === state.currentDay) ?? state.dailyLogs[0];
    const allPhotos = state.dailyLogs.flatMap((log) =>
      (log.photos ?? []).map((photo) => ({
        logId: log.id,
        dayNumber: log.dayNumber,
        dateLabel: log.dateLabel,
        photo,
      }))
    );
    const realPhotoCount = allPhotos.filter(
      ({ photo }) => !photo.isPlaceholder && Boolean(photo.url)
    ).length;
    return {
      totalArea,
      weightedPct,
      tradeAverages,
      latestLog,
      allPhotos,
      realPhotoCount,
    };
  }, [state.zones, state.dailyLogs, state.currentDay]);

  const selectedZonePinnedPhotos = useMemo(() => {
    if (!selectedZone) return [];
    return allPinnedPhotos.filter((pin) => pin.resolvedZoneId === selectedZone.id);
  }, [allPinnedPhotos, selectedZone]);

  const zoneTaskSummaryMap = useMemo(
    () => getZoneTaskSummaryMap(state.zones, state.tasks),
    [state.zones, state.tasks]
  );

  const activeTaskZone = useMemo(() => {
    if (taskZoneFilter === 'all') return null;
    if (taskZoneFilter === 'follow_a02') return selectedZone ?? null;
    return state.zones.find((z) => z.id === taskZoneFilter) ?? selectedZone ?? null;
  }, [taskZoneFilter, selectedZone, state.zones]);

  const wholeFloorTaskCount = useMemo(
    () => state.tasks.filter((t) => isWholeFloorTask(t)).length,
    [state.tasks]
  );

  const filteredZoneTasks = useMemo(() => {
    const baseTasks = activeTaskZone
      ? getTasksForZone(activeTaskZone, state.tasks, includeWholeFloorTasks)
      : [...state.tasks].sort((a, b) => a.startDay - b.startDay);

    return baseTasks.filter((task) => {
      if (taskDisciplineFilter !== 'all' && task.discipline !== taskDisciplineFilter) return false;
      if (taskStatusFilter === 'pending' && task.progress >= 100) return false;
      if (
        taskStatusFilter === 'in_progress' &&
        (task.progress === 0 || task.progress >= 100)
      ) {
        return false;
      }
      if (taskStatusFilter === 'critical' && !task.isCritical) return false;
      if (taskStatusFilter === 'completed' && task.progress < 100) return false;
      if (taskSearch.trim()) {
        const q = taskSearch.toLowerCase();
        const hay = `${task.wbsCode} ${task.name} ${task.zone} ${task.owner} ${task.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeTaskZone,
    state.tasks,
    includeWholeFloorTasks,
    taskDisciplineFilter,
    taskStatusFilter,
    taskSearch,
  ]);

  const zoneTaskMetrics = useMemo(() => {
    const total = filteredZoneTasks.length;
    const avgPct = total
      ? Math.round(filteredZoneTasks.reduce((sum, t) => sum + t.progress, 0) / total)
      : 0;
    const criticalCount = filteredZoneTasks.filter((t) => t.isCritical).length;
    const completedCount = filteredZoneTasks.filter((t) => t.progress === 100).length;
    const behindCount = filteredZoneTasks.filter((t) => {
      const planned = getPlannedProgressForTask(t.startDay, t.durationDays, state.currentDay);
      return t.progress < planned && t.status !== 'completed';
    }).length;
    return { total, avgPct, criticalCount, completedCount, behindCount };
  }, [filteredZoneTasks, state.currentDay]);

  const filteredZones = useMemo(() => {
    return state.zones.filter((z) => {
      if (matrixZoneScope === 'selected' && selectedZone && z.id !== selectedZone.id) {
        return false;
      }
      if (categoryFilter !== 'all' && z.category !== categoryFilter) return false;
      if (fieldChip === 'active' && (z.progress === 0 || z.progress >= 100)) return false;
      if (fieldChip === 'has_rfi' && !(zoneRfiMap[z.id]?.total > 0)) return false;
      if (fieldChip === 'missing_photo' && (zonePhotoMap[z.id] ?? 0) > 0) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!z.name.toLowerCase().includes(q) && !z.code.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [
    state.zones,
    matrixZoneScope,
    selectedZone,
    categoryFilter,
    fieldChip,
    search,
    zoneRfiMap,
    zonePhotoMap,
  ]);

  const handleSelectZoneAndScroll = (zoneId: string) => {
    setSelectedZoneId(zoneId);
    if (window.innerWidth < 1024) {
      inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleStepZone = (delta: number) => {
    const idx = state.zones.findIndex((z) => z.id === selectedZone?.id);
    if (idx < 0) return;
    const nextIdx = (idx + delta + state.zones.length) % state.zones.length;
    setSelectedZoneId(state.zones[nextIdx].id);
  };

  const handlePlacePinOnMap = (svgX: number, svgY: number, matchedZone?: FloorZone) => {
    const { meterX, meterZ } = svgToMeters(svgX, svgY);
    if (matchedZone) {
      setSelectedZoneId(matchedZone.id);
    }
    setDraftPin({
      x: svgX,
      y: svgY,
      meterX,
      meterZ,
      zoneId: matchedZone?.id ?? selectedZone?.id,
    });
    setSelectedPhotoId(null);
    setInspectorTab('photos');
  };

  const handleSelectPhotoPin = (pin: PinnedSitePhoto) => {
    setSelectedPhotoId(pin.photo.id);
    if (pin.resolvedZoneId) {
      setSelectedZoneId(pin.resolvedZoneId);
    }
    setDraftPin({
      x: pin.pinX,
      y: pin.pinY,
      meterX: pin.meterX,
      meterZ: pin.meterZ,
      zoneId: pin.resolvedZoneId,
    });
    setInspectorTab('photos');
  };

  const handleUpdatePhotoAtExactSpot = (pin: PinnedSitePhoto) => {
    if (pin.resolvedZoneId) {
      setSelectedZoneId(pin.resolvedZoneId);
    }
    setDraftPin({
      x: pin.pinX,
      y: pin.pinY,
      meterX: pin.meterX,
      meterZ: pin.meterZ,
      zoneId: pin.resolvedZoneId,
    });
    setSelectedTradeKey(pin.photo.tradeKey ?? '');
    setInspectorTab('photos');
    fileInputRef.current?.click();
  };

  const handleBulkFinishRough = (zone: FloorZone) => {
    onUpdateZoneTrade(zone.id, 'demolition', 100);
    onUpdateZoneTrade(zone.id, 'partition', 100);
    onUpdateZoneTrade(zone.id, 'mepRough', 100);
  };

  const handleBulkCompleteZone = (zone: FloorZone) => {
    ZONE_TRADES.forEach((tr) => {
      onUpdateZoneTrade(zone.id, tr.key, 100);
    });
  };

  const resolveActivePinCoordinates = (zone: FloorZone) => {
    if (draftPin) {
      return {
        pinX: draftPin.x,
        pinY: draftPin.y,
        meterX: draftPin.meterX,
        meterZ: draftPin.meterZ,
      };
    }
    const cx = Math.round(zone.labelAnchor?.x ?? zone.rect.x + zone.rect.w / 2);
    const cy = Math.round(zone.labelAnchor?.y ?? zone.rect.y + zone.rect.h / 2);
    const { meterX, meterZ } = svgToMeters(cx, cy);
    return { pinX: cx, pinY: cy, meterX, meterZ };
  };

  const handleUploadZonePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedZone) return;
    setIsUploading(true);
    try {
      const todayLabel = formatDayToFullDate(state.projectStartDate, state.currentDay);
      const nowTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const coords = resolveActivePinCoordinates(selectedZone);
      const tradeObj = selectedTradeKey
        ? ZONE_TRADES.find((t) => t.key === selectedTradeKey)
        : undefined;

      const compressedUrl = await compressSitePhotoFile(
        file,
        stampWatermark
          ? {
              zoneLabel: `${selectedZone.code} (${coords.meterX}m,${coords.meterZ}m)`,
              dateLabel: `${todayLabel} ${nowTime}`,
              commander: 'Trần Anh Phương',
            }
          : undefined
      );

      onQuickAttachZonePhoto(selectedZone.name, {
        url: compressedUrl,
        caption:
          photoCaption.trim() ||
          `Hiện trạng ${selectedZone.name}${tradeObj ? ` · ${tradeObj.shortLabel}` : ''} (${coords.meterX}m, ${coords.meterZ}m)`,
        zone: selectedZone.name,
        zoneId: selectedZone.id,
        pinX: coords.pinX,
        pinY: coords.pinY,
        meterX: coords.meterX,
        meterZ: coords.meterZ,
        tradeKey: selectedTradeKey || undefined,
        capturedAt: `${todayLabel} ${nowTime}`,
        isPlaceholder: false,
      });
      setPhotoCaption('');
      setDraftPin(null);
      setPinPlacementMode(false);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleAttachPlaceholderPhoto = () => {
    if (!selectedZone) return;
    const todayLabel = formatDayToFullDate(state.projectStartDate, state.currentDay);
    const coords = resolveActivePinCoordinates(selectedZone);
    onQuickAttachZonePhoto(selectedZone.name, {
      caption:
        photoCaption.trim() ||
        `${PLACEHOLDER_VARIANT_LABELS[placeholderVariant]} — ${selectedZone.name} (${coords.meterX}m, ${coords.meterZ}m)`,
      zone: selectedZone.name,
      zoneId: selectedZone.id,
      pinX: coords.pinX,
      pinY: coords.pinY,
      meterX: coords.meterX,
      meterZ: coords.meterZ,
      tradeKey: selectedTradeKey || undefined,
      capturedAt: `${todayLabel} · N${state.currentDay}`,
      isPlaceholder: true,
      placeholderVariant,
    });
    setPhotoCaption('');
    setDraftPin(null);
    setPinPlacementMode(false);
  };

  return (
    <div className="space-y-6">
      {/* 1. Compact Field Summary Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Tiến độ mặt bằng (Đồng bộ WBS)</span>
            <span className="font-mono font-semibold text-slate-700">{PROJECT_INFO.netAreaM2} m²</span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {stats.weightedPct}%
            </span>
            <span className="text-xs text-slate-500">trên 16 khu vực</span>
          </div>
          <div className="mt-2.5 h-1.5 w-full bg-slate-100">
            <div className="h-full bg-[#0098A1]" style={{ width: `${stats.weightedPct}%` }} />
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Quân số công trường (Ngày {state.currentDay})</span>
            <HardHat className="h-3.5 w-3.5 text-[#0098A1]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {stats.latestLog ? stats.latestLog.manpowerArch + stats.latestLog.manpowerMe : 0}
            </span>
            <span className="text-xs text-slate-600">
              ({stats.latestLog?.manpowerArch ?? 0} KT · {stats.latestLog?.manpowerMe ?? 0} M&amp;E)
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            Hạn bàn giao:{' '}
            <strong className="font-mono text-[#007780]">
              {formatDayToFullDate(state.projectStartDate, state.durationDays)}
            </strong>{' '}
            · HSE:{' '}
            <strong className="text-emerald-700">{stats.latestLog?.safetyStatus ?? 'An toàn'}</strong>
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ghim Ảnh Vị trí (A-02)</span>
            <MapPin className="h-3.5 w-3.5 text-emerald-600" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {allPinnedPhotos.length}
            </span>
            <span className="text-xs text-slate-500">
              ghim ({stats.realPhotoCount} ảnh thực tế)
            </span>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                setPinPlacementMode(true);
                setInspectorTab('photos');
              }}
              className="mt-2 text-[11px] font-semibold text-[#007780] hover:underline"
            >
              + Ghim ảnh thực tế lên mặt bằng →
            </button>
          )}
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Xuất Báo cáo &amp; Hồ sơ 3D</span>
            <FileCheck2 className="h-3.5 w-3.5 text-[#0098A1]" />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('daily_report')}
              className="inline-flex h-8 items-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780]"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Report BGĐ &amp; Phoenix
            </button>
            <button
              type="button"
              onClick={() => onNavigate('design_3d')}
              className="inline-flex h-8 items-center gap-1.5 border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Box className="h-3.5 w-3.5 text-[#0098A1]" />
              3D
            </button>
            <button
              type="button"
              onClick={() => onOpenPdfPage(5)}
              className="inline-flex h-8 items-center gap-1.5 border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileText className="h-3.5 w-3.5" />
              A-02
            </button>
          </div>
        </div>
      </section>

      {/* 2. Interactive A-02 Floorplan (with Coordinate Photo Pins) + Tabbed Rapid Inspector */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="flex flex-col border border-slate-200 bg-white xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-3 sm:px-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Mặt bằng A-02 Tương tác — Tiến độ &amp; Ghim Ảnh (X,Y)
              </h2>
              <p className="text-xs text-slate-500">
                {pinPlacementMode
                  ? 'Đang bật chế độ Ghim Ảnh: chạm bất kỳ điểm nào trên bản vẽ A-02 để đặt tọa độ chụp ảnh thực tế'
                  : 'Chạm vào phòng để cập nhật nhanh, hoặc chạm vào ghim số để xem và cập nhật ảnh tại vị trí đó'}
              </p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {/* Primary Interaction Mode Toggle */}
              <div className="flex border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPinPlacementMode(false)}
                  className={`inline-flex min-h-[36px] items-center gap-1 px-2.5 py-1 font-medium sm:min-h-0 ${
                    !pinPlacementMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <MousePointerClick className="h-3.5 w-3.5 text-[#0098A1]" />
                  Chọn Phòng
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setPinPlacementMode(true);
                      setInspectorTab('photos');
                    }}
                    className={`inline-flex min-h-[36px] items-center gap-1 px-2.5 py-1 font-medium sm:min-h-0 ${
                      pinPlacementMode ? 'bg-[#0098A1] text-white' : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    Ghim Ảnh (X,Y)
                  </button>
                )}
              </div>

              {/* Color Mode Toggle */}
              <div className="flex border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMapColorMode('progress')}
                  className={`min-h-[36px] px-2.5 py-1 font-medium sm:min-h-0 sm:px-2 ${
                    mapColorMode === 'progress' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Tiến độ %
                </button>
                <button
                  type="button"
                  onClick={() => setMapColorMode('category')}
                  className={`min-h-[36px] px-2.5 py-1 font-medium sm:min-h-0 sm:px-2 ${
                    mapColorMode === 'category' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Công năng
                </button>
              </div>

              {/* Mobile Floorplan 1.8x Touch-Zoom Toggle */}
              <button
                type="button"
                onClick={() => setIsMapZoomed((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1 border px-2.5 text-xs font-medium md:hidden ${
                  isMapZoomed
                    ? 'border-[#0098A1] bg-[#E6F6F7] text-[#006B72]'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {isMapZoomed ? (
                  <>
                    <ZoomOut className="h-3.5 w-3.5" />
                    Thu 1×
                  </>
                ) : (
                  <>
                    <ZoomIn className="h-3.5 w-3.5 text-[#0098A1]" />
                    Phóng 1.8×
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Pin Filter & Status Sub-bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2 text-[11px] sm:px-5">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `Tất cả ghim (${allPinnedPhotos.length})` },
                { id: 'real', label: `Ảnh thực tế (${stats.realPhotoCount})` },
                { id: 'today', label: `Ngày N${state.currentDay}` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPinFilter(opt.id as typeof pinFilter)}
                  className={`min-h-[32px] border px-2.5 py-1 font-medium sm:min-h-0 sm:px-2 sm:py-0.5 ${
                    pinFilter === opt.id
                      ? 'border-[#0098A1] bg-[#E6F6F7] text-[#006B72]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-slate-600">
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#059669]" />
                Ảnh thực tế
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#0284C7]" />
                Mẫu minh họa
              </span>
            </div>
          </div>

          <div className="bg-slate-50/60 p-3 sm:p-4">
            <div className={isMapZoomed ? 'overflow-auto touch-pan-x touch-pan-y pb-2' : ''}>
              <div className={isMapZoomed ? 'min-w-[680px]' : 'w-full'}>
                <A02FloorplanSvg
                  zones={state.zones}
                  selectedZoneId={selectedZone?.id ?? ''}
                  onSelectZone={handleSelectZoneAndScroll}
                  colorMode={mapColorMode}
                  rfiMap={zoneRfiMap}
                  photoMap={zonePhotoMap}
                  pinnedPhotos={visiblePinnedPhotos}
                  selectedPhotoId={selectedPhotoId}
                  onSelectPhotoPin={handleSelectPhotoPin}
                  pinPlacementMode={pinPlacementMode}
                  draftPin={draftPin ? { x: draftPin.x, y: draftPin.y } : null}
                  onPlacePin={handlePlacePinOnMap}
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
              {mapColorMode === 'progress' ? (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 border border-red-300 bg-[#FEE2E2]" />
                    &lt; 35% (Làm thô)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 border border-amber-300 bg-[#FEF3C7]" />
                    35–59% (M&amp;E/Trần)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 border border-teal-400 bg-[#CCFBF1]" />
                    60–89% (Hoàn thiện)
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 border border-emerald-400 bg-[#D1FAE5]" />
                    ≥ 90% (T&amp;C)
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 border border-teal-400 bg-[#E6FFFA]" />
                    Lab ESD / EMC
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 border border-sky-300 bg-[#EFF6FF]" />
                    Phòng Họp &amp; Quản lý
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 border border-slate-300 bg-[#F8FAFC]" />
                    Văn phòng &amp; Sảnh
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 border border-amber-300 bg-[#FFFBEB]" />
                    Kỹ thuật / Pantry / Kho
                  </span>
                </div>
              )}

              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1">
                  <span className="inline-flex h-4 items-center bg-red-600 px-1 font-mono text-[9px] font-bold text-white">
                    !1
                  </span>
                  RFI mở
                </span>
              </div>
            </div>
          </div>

          {/* Inline Selected Pinned Photo Card directly under map */}
          {activeSelectedPin && (
            <div className="border-t border-slate-200 bg-white px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-4">
                <div
                  onClick={() =>
                    setLightboxPhoto({
                      logId: activeSelectedPin.logId,
                      photo: activeSelectedPin.photo,
                    })
                  }
                  className="h-20 w-32 shrink-0 cursor-pointer overflow-hidden border border-slate-200 bg-slate-100"
                >
                  {activeSelectedPin.photo.url ? (
                    <img
                      src={activeSelectedPin.photo.url}
                      alt={activeSelectedPin.photo.caption}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <SitePhotoPlaceholderVisual
                      variant={activeSelectedPin.photo.placeholderVariant ?? 'partition'}
                      zone={activeSelectedPin.resolvedZoneName}
                      capturedAt={activeSelectedPin.photo.capturedAt}
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#007780]">
                    <span className="font-semibold">
                      {activeSelectedPin.resolvedZoneCode ?? 'A-02'} · {activeSelectedPin.resolvedZoneName}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span>
                      Tọa độ X={activeSelectedPin.meterX}m, Z={activeSelectedPin.meterZ}m
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500">{activeSelectedPin.photo.capturedAt}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 font-medium text-slate-900">
                    {activeSelectedPin.photo.caption}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleUpdatePhotoAtExactSpot(activeSelectedPin)}
                        className="inline-flex h-7 items-center gap-1.5 bg-[#0098A1] px-2.5 text-[11px] font-medium text-white hover:bg-[#007780]"
                      >
                        <Camera className="h-3 w-3" />
                        Cập nhật ảnh mới tại vị trí (X,Y) này
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxPhoto({
                          logId: activeSelectedPin.logId,
                          photo: activeSelectedPin.photo,
                        })
                      }
                      className="inline-flex h-7 items-center border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Xem ảnh lớn
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPhotoId(null)}
                      className="h-7 px-2 text-[11px] text-slate-500 hover:text-slate-800"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Compact Zero-Scroll Tabbed Field Inspector */}
        {selectedZone && (
          <div
            ref={inspectorRef}
            className="flex flex-col border border-slate-200 bg-white xl:col-span-5"
          >
            {/* Room Switcher Header */}
            <div className="border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleStepZone(-1)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 sm:h-8 sm:w-7"
                    title="Khu vực trước"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <select
                    value={selectedZone.id}
                    onChange={(e) => setSelectedZoneId(e.target.value)}
                    className="h-10 min-w-0 flex-1 border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-900 focus:border-[#0098A1] focus:outline-none sm:h-8"
                  >
                    {state.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.code} · {z.name} ({z.areaM2}m² · {z.progress}%)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleStepZone(1)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 sm:h-8 sm:w-7"
                    title="Khu vực tiếp theo"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
                <span className="font-mono text-xl font-semibold tabular-nums text-[#007780]">
                  {selectedZone.progress}%
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  {selectedZone.boundsM.w}m × {selectedZone.boundsM.d}m · CH{' '}
                  {selectedZone.ceilingHeightMm}mm · {selectedZone.floorFinish}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTaskZoneFilter('follow_a02');
                    worklistRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#007780] hover:underline"
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  {zoneTaskSummaryMap[selectedZone.id]?.directTotal ?? 0} công việc WBS →
                </button>
              </div>
            </div>

            {/* 3-Tab Switcher inside Inspector */}
            <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 text-xs">
              <button
                type="button"
                onClick={() => setInspectorTab('trades')}
                className={`flex min-h-[44px] items-center justify-center gap-1 border-b-2 px-1 py-2 font-medium sm:gap-1.5 sm:py-2.5 ${
                  inspectorTab === 'trades'
                    ? 'border-[#0098A1] bg-white text-[#006B72]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">8 Công tác</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('photos')}
                className={`flex min-h-[44px] items-center justify-center gap-1 border-b-2 px-1 py-2 font-medium sm:gap-1.5 sm:py-2.5 ${
                  inspectorTab === 'photos'
                    ? 'border-[#0098A1] bg-white text-[#006B72]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Camera className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Ghim ({selectedZonePinnedPhotos.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('links')}
                className={`flex min-h-[44px] items-center justify-center gap-1 border-b-2 px-1 py-2 font-medium sm:gap-1.5 sm:py-2.5 ${
                  inspectorTab === 'links'
                    ? 'border-[#0098A1] bg-white text-[#006B72]'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">RFI ({selectedZoneOpenRfis.length}) &amp; 3D</span>
              </button>
            </div>

            {/* Tab Body */}
            <div className="flex-1 p-3.5 text-xs sm:p-4">
              {inspectorTab === 'trades' && (
                <div className="space-y-3">
                  {!readOnly && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleBulkFinishRough(selectedZone)}
                        className="inline-flex h-9 items-center gap-1 border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 sm:h-7"
                      >
                        <CheckSquare className="h-3 w-3 text-[#0098A1]" />
                        Xong Thô &amp; M&amp;E âm
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkCompleteZone(selectedZone)}
                        className="inline-flex h-9 items-center gap-1 border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 sm:h-7"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Hoàn tất 100% phòng
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    {ZONE_TRADES.map((tr) => {
                      const val = selectedZone.tradeProgress[tr.key] ?? 0;
                      return (
                        <div
                          key={tr.key}
                          className="border border-slate-100 bg-slate-50/50 px-2.5 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium text-slate-800" title={tr.label}>
                              {tr.label}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={readOnly}
                                onClick={() =>
                                  !readOnly &&
                                  onUpdateZoneTrade(selectedZone.id, tr.key, Math.max(0, val - 5))
                                }
                                className="flex h-9 w-9 items-center justify-center border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 sm:h-6 sm:w-6"
                                title="Giảm 5%"
                              >
                                <Minus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                              </button>
                              <span className="w-10 text-center font-mono text-xs font-bold tabular-nums text-[#007780]">
                                {val}%
                              </span>
                              <button
                                type="button"
                                disabled={readOnly}
                                onClick={() =>
                                  !readOnly &&
                                  onUpdateZoneTrade(selectedZone.id, tr.key, Math.min(100, val + 5))
                                }
                                className="flex h-9 w-9 items-center justify-center border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 sm:h-6 sm:w-6"
                                title="Tăng 5%"
                              >
                                <Plus className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-2 grid grid-cols-5 gap-1.5 sm:mt-1.5 sm:gap-1">
                            {QUICK_STEPS.map((step) => {
                              const isCurrent = val === step;
                              return (
                                <button
                                  key={step}
                                  type="button"
                                  disabled={readOnly}
                                  onClick={() =>
                                    !readOnly && onUpdateZoneTrade(selectedZone.id, tr.key, step)
                                  }
                                  className={`h-10 font-mono text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:h-7 ${
                                    isCurrent
                                      ? step === 100
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-[#0098A1] text-white'
                                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  {step}%
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700">
                      Ghi chú nghiệm thu / vướng mắc tại {selectedZone.code}
                    </label>
                    <textarea
                      rows={2}
                      disabled={readOnly}
                      value={selectedZone.siteNotes ?? ''}
                      onChange={(e) => onUpdateZoneNotes(selectedZone.id, e.target.value)}
                      placeholder="VD: Chờ nghiệm thu ẩn dấu trần trước khi đóng thạch cao..."
                      className="mt-1 w-full border border-slate-200 p-2 text-xs text-slate-800 focus:border-[#0098A1] focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>
              )}

              {inspectorTab === 'photos' && (
                <div className="space-y-3.5">
                  {!readOnly && (
                    <>
                      {/* Pin Coordinate Banner */}
                      <div className="border border-slate-200 bg-slate-50 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                            <MapPin className="h-3.5 w-3.5 text-[#0098A1]" />
                            {draftPin
                              ? `Tọa độ ghim đã chọn: X=${draftPin.meterX}m · Z=${draftPin.meterZ}m`
                              : `Tâm khu vực ${selectedZone.code} (${selectedZone.name})`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPinPlacementMode((v) => !v)}
                            className={`px-2 py-0.5 text-[11px] font-medium ${
                              pinPlacementMode
                                ? 'bg-red-600 text-white'
                                : 'border border-[#0098A1] bg-white text-[#007780] hover:bg-[#E6F6F7]'
                            }`}
                          >
                            {pinPlacementMode ? 'Đang chọn điểm trên A-02...' : 'Chạm mặt bằng đổi vị trí'}
                          </button>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Nhấn &ldquo;Ghim Ảnh (X,Y)&rdquo; rồi chạm trực tiếp lên bản vẽ A-02 bên trái để gắn ảnh đúng góc chụp thi công.
                        </p>
                      </div>

                      <div className="space-y-2 border border-slate-200 bg-white p-3">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select
                            value={selectedTradeKey}
                            onChange={(e) => setSelectedTradeKey(e.target.value as ZoneTradeKey | '')}
                            className="h-8 border border-slate-200 bg-white px-2 text-xs text-slate-700"
                          >
                            <option value="">Tất cả bộ môn tại phòng</option>
                            {ZONE_TRADES.map((tr) => (
                              <option key={tr.key} value={tr.key}>
                                {tr.shortLabel}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            value={photoCaption}
                            onChange={(e) => setPhotoCaption(e.target.value)}
                            placeholder={`Ghi chú vị trí chụp (${selectedZone.code})...`}
                            className="h-8 border border-slate-200 bg-white px-2.5 text-xs focus:border-[#0098A1] focus:outline-none"
                          />
                        </div>

                        <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-700">
                          <input
                            type="checkbox"
                            checked={stampWatermark}
                            onChange={(e) => setStampWatermark(e.target.checked)}
                            className="accent-[#0098A1]"
                          />
                          Đóng dấu tọa độ &amp; ngày giờ góc ảnh:{' '}
                          <span className="font-mono text-[#007780]">
                            {selectedZone.code} · N{state.currentDay} · Trần Anh Phương
                          </span>
                        </label>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isUploading}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780] disabled:opacity-60"
                          >
                            <ImagePlus className="h-3.5 w-3.5" />
                            {isUploading ? 'Đang xử lý ảnh...' : 'Chụp / Tải ảnh thực tế tại ghim'}
                          </button>

                          <select
                            value={placeholderVariant}
                            onChange={(e) => setPlaceholderVariant(e.target.value as SitePhotoVariant)}
                            className="h-9 border border-slate-200 bg-white px-2 text-[11px] text-slate-700"
                          >
                            {(Object.keys(PLACEHOLDER_VARIANT_LABELS) as SitePhotoVariant[]).map((v) => (
                              <option key={v} value={v}>
                                Mẫu: {PLACEHOLDER_VARIANT_LABELS[v]}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={handleAttachPlaceholderPhoto}
                            className="inline-flex h-9 items-center gap-1 border border-slate-300 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                          >
                            + Mẫu
                          </button>
                        </div>

                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleUploadZonePhoto}
                          className="hidden"
                        />
                      </div>
                    </>
                  )}

                  {/* Pinned Photos inside Selected Zone */}
                  <div>
                    <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                      <span>Ảnh đã ghim tại {selectedZone.name}</span>
                      <span className="font-mono text-slate-500">
                        {selectedZonePinnedPhotos.length} ghim
                      </span>
                    </div>

                    {selectedZonePinnedPhotos.length === 0 ? (
                      <div className="border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-[11px] text-slate-500">
                        Chưa có ảnh hiện trường nào tại {selectedZone.name}.
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5">
                        {selectedZonePinnedPhotos.map((pin) => (
                          <div key={pin.photo.id} className="space-y-1">
                            <SitePhotoCard
                              photo={pin.photo}
                              onPreview={(ph) => setLightboxPhoto({ logId: pin.logId, photo: ph })}
                              onRemove={
                                canEditMaster && !readOnly
                                  ? (photoId) => onRemovePhotoFromLog(pin.logId, photoId)
                                  : undefined
                              }
                            />
                            <div className="flex items-center justify-between px-0.5 font-mono text-[10px] text-slate-500">
                              <span>
                                X={pin.meterX}m · Z={pin.meterZ}m
                              </span>
                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdatePhotoAtExactSpot(pin)}
                                  className="font-sans font-semibold text-[#007780] hover:underline"
                                >
                                  Cập nhật ảnh
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {inspectorTab === 'links' && (
                <div className="space-y-4">
                  <div className="border-b border-slate-100 pb-3">
                    <div className="text-slate-500">
                      Sàn: <strong className="text-slate-800">{selectedZone.floorFinish}</strong> · Trần:{' '}
                      <strong className="text-slate-800">{selectedZone.ceilingFinish}</strong>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-700">{selectedZone.keyElements}</p>
                  </div>

                  {selectedZoneOpenRfis.length > 0 ? (
                    <div className="border border-red-200 bg-red-50/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold text-red-800">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {selectedZoneOpenRfis.length} Vướng mắc RFI tại {selectedZone.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('procurement')}
                          className="text-[11px] font-semibold text-red-700 hover:underline"
                        >
                          Xử lý RFI →
                        </button>
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {selectedZoneOpenRfis.map((rfi) => (
                          <div
                            key={rfi.id}
                            className="flex items-start justify-between gap-2 border-t border-red-200/70 pt-1.5 text-[11px]"
                          >
                            <div className="min-w-0">
                              <span className="font-mono font-bold text-red-800">{rfi.code}:</span>{' '}
                              <span className="font-medium text-slate-900">{rfi.title}</span>
                            </div>
                            {rfi.pdfPage && (
                              <button
                                type="button"
                                onClick={() => onOpenPdfPage(rfi.pdfPage!)}
                                className="shrink-0 font-mono font-semibold text-[#007780] hover:underline"
                              >
                                Tr.{rfi.pdfPage}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="border border-emerald-200 bg-emerald-50/60 p-3 text-emerald-800">
                      Khu vực {selectedZone.code} hiện không có RFI mở vướng mắc.
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('design_3d')}
                      className="inline-flex h-9 items-center justify-center gap-1.5 border border-slate-200 bg-slate-50 px-3 font-medium text-slate-800 hover:bg-slate-100"
                    >
                      <Box className="h-3.5 w-3.5 text-[#0098A1]" />
                      Mở Mô hình 3D khu vực
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPdfPage(5)}
                      className="inline-flex h-9 items-center justify-center gap-1.5 border border-slate-200 bg-slate-50 px-3 font-medium text-slate-800 hover:bg-slate-100"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#0098A1]" />
                      Xem Bản vẽ A-02 (Tr.5)
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('sdw')}
                      className="inline-flex h-9 items-center justify-center gap-1.5 border border-slate-200 bg-slate-50 px-3 font-medium text-slate-800 hover:bg-slate-100"
                    >
                      <Layers className="h-3.5 w-3.5 text-[#0098A1]" />
                      Hồ sơ SDW ({selectedZone.sdwCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('daily_report')}
                      className="inline-flex h-9 items-center justify-center gap-1.5 bg-[#0098A1] px-3 font-medium text-white hover:bg-[#007780]"
                    >
                      <FileCheck2 className="h-3.5 w-3.5" />
                      Xuất Report Ngày
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 3. Zone-Focused WBS Task List (Synced to A-02 Floorplan & 60-Day Gantt) */}
      <section ref={worklistRef} className="border border-slate-200 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
          <div className="flex items-start gap-2.5">
            <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-[#0098A1]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Danh sách Công việc theo Khu vực (Mặt bằng A-02)
                </h2>
                {activeTaskZone ? (
                  <span className="border border-[#0098A1]/30 bg-[#E6F6F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#006B72]">
                    {activeTaskZone.code} · {activeTaskZone.name} ({activeTaskZone.progress}%)
                  </span>
                ) : (
                  <span className="border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    Toàn Tầng 6 · 16 Khu vực
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {activeTaskZone
                  ? `Tập trung tiến độ phòng ${activeTaskZone.code} (${activeTaskZone.areaM2}m²). Chọn phòng trên A-02 hoặc danh sách bên cạnh để lọc nhanh.`
                  : 'Đang hiển thị toàn bộ các hạng mục WBS trên Tầng 6 OneHub Saigon.'}
              </p>
            </div>
          </div>

          {/* Filtered Worklist KPI Summary */}
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
            <span className="border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-700">
              {zoneTaskMetrics.total} việc
            </span>
            <span className="border border-teal-200 bg-teal-50 px-2.5 py-1 font-semibold text-[#007780]">
              TB {zoneTaskMetrics.avgPct}%
            </span>
            {zoneTaskMetrics.criticalCount > 0 && (
              <span className="border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-700">
                {zoneTaskMetrics.criticalCount} găng
              </span>
            )}
            {zoneTaskMetrics.behindCount > 0 && (
              <span className="border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
                {zoneTaskMetrics.behindCount} chậm KH
              </span>
            )}
          </div>
        </div>

        {/* Zone, Discipline, Search & Quick Room Strip */}
        <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/70 px-3.5 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Lọc công việc theo khu vực"
              value={taskZoneFilter}
              onChange={(e) => {
                const val = e.target.value;
                setTaskZoneFilter(val);
                if (val !== 'follow_a02' && val !== 'all') {
                  setSelectedZoneId(val);
                }
              }}
              className="h-10 min-w-0 flex-1 border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#0098A1] focus:outline-none sm:h-8 sm:max-w-xs"
            >
              {selectedZone && (
                <option value="follow_a02">
                  Theo phòng đang chọn A-02 ({selectedZone.code} · {selectedZone.name})
                </option>
              )}
              <option value="all">Tất cả khu vực &amp; Toàn tầng 6 ({state.tasks.length} việc)</option>
              <optgroup label="Chọn trực tiếp từng phòng (16 khu vực)">
                {state.zones.map((z) => {
                  const directCount = zoneTaskSummaryMap[z.id]?.directTotal ?? 0;
                  return (
                    <option key={z.id} value={z.id}>
                      {z.code} · {z.name} ({directCount} việc riêng · {z.progress}%)
                    </option>
                  );
                })}
              </optgroup>
            </select>

            {activeTaskZone && (
              <button
                type="button"
                onClick={() => setIncludeWholeFloorTasks((v) => !v)}
                className={`inline-flex h-10 items-center gap-1.5 border px-3 text-xs font-medium transition-colors sm:h-8 ${
                  includeWholeFloorTasks
                    ? 'border-[#0098A1] bg-[#E6F6F7] text-[#006B72]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span>{includeWholeFloorTasks ? '✓ Đang kèm Toàn tầng 6' : '+ Kèm việc Toàn tầng 6'}</span>
                <span className="font-mono text-[11px] opacity-80">({wholeFloorTaskCount})</span>
              </button>
            )}

            <select
              aria-label="Lọc theo bộ môn"
              value={taskDisciplineFilter}
              onChange={(e) => setTaskDisciplineFilter(e.target.value as 'all' | Discipline)}
              className="h-10 border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-[#0098A1] focus:outline-none sm:h-8"
            >
              <option value="all">Tất cả bộ môn</option>
              {(Object.keys(DISCIPLINE_LABELS) as Discipline[]).map((disc) => (
                <option key={disc} value={disc}>
                  {disc} · {DISCIPLINE_LABELS[disc]}
                </option>
              ))}
            </select>

            <div className="relative min-w-0 flex-1 sm:max-w-[220px]">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Tìm mã WBS, tên việc, người..."
                className="h-10 w-full border border-slate-200 bg-white pr-2.5 pl-8 text-xs focus:border-[#0098A1] focus:outline-none sm:h-8"
              />
            </div>
          </div>

          {/* Quick 1-tap Room Pills (synced with A-02 selection) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
            <button
              type="button"
              onClick={() => setTaskZoneFilter('all')}
              className={`shrink-0 border px-2.5 py-1 font-medium transition-colors ${
                taskZoneFilter === 'all'
                  ? 'border-[#0098A1] bg-[#0098A1] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              Toàn tầng ({state.tasks.length})
            </button>
            {state.zones.map((z) => {
              const isActive = activeTaskZone?.id === z.id;
              const summary = zoneTaskSummaryMap[z.id];
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    setSelectedZoneId(z.id);
                    setTaskZoneFilter('follow_a02');
                  }}
                  title={`${z.code} · ${z.name} (${summary?.directTotal ?? 0} việc riêng)`}
                  className={`inline-flex shrink-0 items-center gap-1 border px-2 py-1 font-mono transition-colors ${
                    isActive
                      ? 'border-[#0098A1] bg-[#0098A1] font-semibold text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-[#0098A1] hover:text-[#007780]'
                  }`}
                >
                  <span>{z.code}</span>
                  <span
                    className={`text-[10px] ${
                      isActive
                        ? 'text-teal-100'
                        : (summary?.pendingDirect ?? 0) > 0
                        ? 'text-amber-700'
                        : 'text-slate-400'
                    }`}
                  >
                    ({summary?.directTotal ?? 0})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Status Quick Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {[
              { id: 'all', label: 'Tất cả trạng thái' },
              { id: 'pending', label: 'Chưa xong (<100%)' },
              { id: 'in_progress', label: 'Đang thi công' },
              { id: 'critical', label: 'Đường găng' },
              { id: 'completed', label: 'Hoàn thành (100%)' },
            ].map((st) => {
              const active = taskStatusFilter === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setTaskStatusFilter(st.id as typeof taskStatusFilter)}
                  className={`min-h-[32px] px-2.5 py-1 font-medium transition-colors sm:min-h-0 ${
                    active
                      ? 'bg-slate-800 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Task List Body */}
        {filteredZoneTasks.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            <p className="font-medium text-slate-700">
              {activeTaskZone && !includeWholeFloorTasks
                ? `${activeTaskZone.code} (${activeTaskZone.name}) hiện không có công việc gắn riêng từng phòng phù hợp bộ lọc.`
                : 'Không có công việc nào phù hợp bộ lọc hiện tại.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              {activeTaskZone && !includeWholeFloorTasks && (
                <button
                  type="button"
                  onClick={() => setIncludeWholeFloorTasks(true)}
                  className="inline-flex h-9 items-center gap-1.5 bg-[#0098A1] px-3 font-medium text-white hover:bg-[#007780] sm:h-8"
                >
                  Hiển thị thêm {wholeFloorTaskCount} việc Toàn tầng 6
                </button>
              )}
              {(taskDisciplineFilter !== 'all' ||
                taskStatusFilter !== 'all' ||
                taskSearch.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setTaskDisciplineFilter('all');
                    setTaskStatusFilter('all');
                    setTaskSearch('');
                  }}
                  className="inline-flex h-9 items-center border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 sm:h-8"
                >
                  Đặt lại bộ lọc
                </button>
              )}
              {taskZoneFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setTaskZoneFilter('all')}
                  className="inline-flex h-9 items-center border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 sm:h-8"
                >
                  Xem toàn bộ {state.tasks.length} công việc
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredZoneTasks.map((task) => {
              const endDay = task.startDay + task.durationDays - 1;
              const plannedPct = getPlannedProgressForTask(
                task.startDay,
                task.durationDays,
                state.currentDay
              );
              const isBehind = task.progress < plannedPct && task.status !== 'completed';
              const isWhole = isWholeFloorTask(task);
              const startDateStr = formatDayToDate(state.projectStartDate, task.startDay);
              const endDateStr = formatDayToDate(state.projectStartDate, endDay);

              return (
                <div
                  key={task.id}
                  className="flex flex-col gap-3 px-3.5 py-3.5 transition-colors hover:bg-slate-50/80 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-4"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-slate-800">
                        {task.wbsCode}
                      </span>
                      {task.isCritical && (
                        <span className="bg-red-100 px-1.5 py-0.5 font-semibold text-red-700">
                          Đường găng
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 font-medium ${
                          isWhole
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-[#E6F6F7] text-[#006B72]'
                        }`}
                      >
                        {isWhole ? 'Toàn tầng 6' : `Khu vực: ${task.zone}`}
                      </span>
                      <span className="border border-slate-200 bg-white px-1.5 py-0.5 text-slate-600">
                        {task.discipline} · {DISCIPLINE_LABELS[task.discipline]}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-slate-900 sm:text-sm">
                      {task.name}
                    </div>

                    {task.notes && (
                      <p className="text-[11px] text-amber-800">{task.notes}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                      <span>
                        Phụ trách: <strong className="font-medium text-slate-700">{task.owner}</strong>
                      </span>
                      <span className="font-mono">
                        {startDateStr} → {endDateStr} (N{task.startDay}–N{endDay} ·{' '}
                        {task.durationDays}n)
                      </span>
                      <span className="font-mono">
                        KH N{state.currentDay}:{' '}
                        <strong className={isBehind ? 'text-red-700' : 'text-slate-700'}>
                          {plannedPct}%
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Interactive Progress Controls */}
                  <div className="flex shrink-0 flex-col gap-2 border-t border-slate-100 pt-2.5 lg:w-[310px] lg:border-t-0 lg:pt-0">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] font-medium text-slate-600">
                        {task.progress === 100
                          ? 'Hoàn thành'
                          : isBehind
                          ? `Chậm KH (${task.progress - plannedPct}%)`
                          : task.progress > 0
                          ? 'Đang thi công'
                          : 'Chưa bắt đầu'}
                      </span>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          task.progress === 100
                            ? 'text-emerald-700'
                            : isBehind
                            ? 'text-red-700'
                            : 'text-[#007780]'
                        }`}
                      >
                        {task.progress}%
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={readOnly || !onUpdateTaskProgress || task.progress <= 0}
                        onClick={() =>
                          !readOnly &&
                          onUpdateTaskProgress?.(task.id, Math.max(0, task.progress - 10))
                        }
                        className="flex h-9 w-9 shrink-0 items-center justify-center border border-slate-200 bg-white font-mono text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 sm:h-7 sm:w-8"
                        title="Giảm 10%"
                      >
                        -10
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        disabled={readOnly || !onUpdateTaskProgress}
                        value={task.progress}
                        onChange={(e) =>
                          !readOnly &&
                          onUpdateTaskProgress?.(task.id, Number(e.target.value))
                        }
                        aria-label={`Tiến độ ${task.name}`}
                        className="h-2 min-w-0 flex-1 cursor-pointer accent-[#0098A1] disabled:cursor-not-allowed disabled:opacity-60"
                      />
                      <button
                        type="button"
                        disabled={readOnly || !onUpdateTaskProgress || task.progress >= 100}
                        onClick={() =>
                          !readOnly &&
                          onUpdateTaskProgress?.(task.id, Math.min(100, task.progress + 10))
                        }
                        className="flex h-9 w-9 shrink-0 items-center justify-center border border-slate-200 bg-white font-mono text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40 sm:h-7 sm:w-8"
                        title="Tăng 10%"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        disabled={readOnly || !onUpdateTaskProgress || task.progress === 100}
                        onClick={() => !readOnly && onUpdateTaskProgress?.(task.id, 100)}
                        className={`h-9 shrink-0 px-2 font-mono text-[11px] font-semibold transition-colors disabled:opacity-50 sm:h-7 ${
                          task.progress === 100
                            ? 'bg-emerald-600 text-white'
                            : 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                        title="Đánh dấu hoàn thành 100%"
                      >
                        100%
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Full 16-Zone × 8-Trade Matrix (Desktop Table + Mobile Touch Cards) */}
      <section className="border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 shrink-0 text-[#0098A1]" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Bảng Chấm nhanh 16 Khu vực × 8 Công tác Thi công
              </h2>
              <p className="text-xs text-slate-500">
                Chạm trực tiếp vào từng ô % để tăng +25% theo nhịp hiện trường, tự động đồng bộ sang Gantt &amp; 3D
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 text-xs sm:w-auto">
            {selectedZone && (
              <div className="flex border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setMatrixZoneScope('all')}
                  className={`min-h-[34px] px-2.5 py-1 font-medium sm:min-h-0 sm:px-2 ${
                    matrixZoneScope === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Tất cả (16)
                </button>
                <button
                  type="button"
                  onClick={() => setMatrixZoneScope('selected')}
                  className={`min-h-[34px] px-2.5 py-1 font-medium sm:min-h-0 sm:px-2 ${
                    matrixZoneScope === 'selected'
                      ? 'bg-[#0098A1] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Chỉ {selectedZone.code}
                </button>
              </div>
            )}
            <div className="relative min-w-0 flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm khu vực..."
                className="h-10 w-full border border-slate-200 bg-white pr-2.5 pl-8 text-xs focus:border-[#0098A1] focus:outline-none sm:h-8 sm:w-44"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | FloorZone['category'])}
              className="h-10 border border-slate-200 bg-white px-2.5 text-xs sm:h-8"
            >
              <option value="all">Tất cả công năng</option>
              <option value="lab">Phòng Lab ESD / EMC</option>
              <option value="meeting">Phòng Họp &amp; Quản lý</option>
              <option value="office">Văn phòng &amp; Sảnh</option>
              <option value="support">Kỹ thuật / Pantry / Kho</option>
            </select>
          </div>
        </div>

        {/* Field Quick Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs sm:gap-2 sm:px-5">
          {[
            { id: 'all', label: `Tất cả (${state.zones.length})` },
            { id: 'active', label: 'Đang thi công dở dang' },
            { id: 'has_rfi', label: 'Có RFI mở' },
            { id: 'missing_photo', label: 'Chưa có ảnh' },
          ].map((chip) => {
            const active = fieldChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFieldChip(chip.id as typeof fieldChip)}
                className={`min-h-[34px] px-2.5 py-1 font-medium transition-colors sm:min-h-0 ${
                  active
                    ? 'bg-[#0098A1] text-white'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Mobile Touch Cards (< md) */}
        <div className="divide-y divide-slate-200 md:hidden">
          {filteredZones.map((zone) => {
            const isSelected = zone.id === selectedZone?.id;
            const rfiCount = zoneRfiMap[zone.id]?.total ?? 0;
            const photoCount = zonePhotoMap[zone.id] ?? 0;
            return (
              <div
                key={zone.id}
                onClick={() => handleSelectZoneAndScroll(zone.id)}
                className={`p-3.5 ${isSelected ? 'bg-[#E6F6F7]/50' : 'bg-white'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#007780]">{zone.code}</span>
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {zone.name}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-slate-500">
                      <span>{zone.areaM2}m²</span>
                      {rfiCount > 0 && (
                        <span className="font-semibold text-red-700">· {rfiCount} RFI</span>
                      )}
                      {photoCount > 0 && (
                        <span className="text-slate-700">· {photoCount} ảnh</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedZoneId(zone.id);
                        setInspectorTab('photos');
                        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="inline-flex h-9 items-center gap-1 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-[#007780]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Ghim ảnh
                    </button>
                    <div className="font-mono text-lg font-bold text-[#007780]">{zone.progress}%</div>
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                  {ZONE_TRADES.map((tr) => {
                    const val = zone.tradeProgress[tr.key] ?? 0;
                    return (
                      <button
                        key={tr.key}
                        type="button"
                        disabled={readOnly}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (readOnly) return;
                          const next = val >= 100 ? 0 : Math.min(100, val + 25);
                          onUpdateZoneTrade(zone.id, tr.key, next);
                        }}
                        className={`min-h-[46px] border px-1.5 py-1.5 text-center ${
                          val === 100
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : val >= 50
                            ? 'border-teal-200 bg-teal-50 text-[#007780]'
                            : val > 0
                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                            : 'border-slate-200 bg-slate-50 text-slate-500'
                        }`}
                      >
                        <div className="truncate text-[10px] font-medium">{tr.shortLabel}</div>
                        <div className="font-mono text-xs font-bold">{val}%</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Matrix Table (>= md) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[980px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                <th className="px-4 py-2.5">Khu vực (A-02)</th>
                <th className="px-2 py-2.5 text-right">Diện tích</th>
                {ZONE_TRADES.map((tr) => (
                  <th key={tr.key} className="px-2 py-2.5 text-center">
                    {tr.shortLabel}
                  </th>
                ))}
                <th className="px-3 py-2.5 text-right">Tổng %</th>
                <th className="px-3 py-2.5 text-center">Ảnh vị trí</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredZones.map((zone) => {
                const isSelected = zone.id === selectedZone?.id;
                const rfiCount = zoneRfiMap[zone.id]?.total ?? 0;
                const photoCount = zonePhotoMap[zone.id] ?? 0;
                return (
                  <tr
                    key={zone.id}
                    onClick={() => setSelectedZoneId(zone.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#E6F6F7]/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-[#007780]">{zone.code}</span>
                        <span className="font-medium text-slate-900">{zone.name}</span>
                        {rfiCount > 0 && (
                          <span className="bg-red-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-700">
                            {rfiCount} RFI
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {zone.areaM2}m²
                    </td>
                    {ZONE_TRADES.map((tr) => {
                      const val = zone.tradeProgress[tr.key] ?? 0;
                      const cellStyle =
                        val === 100
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : val >= 50
                          ? 'bg-teal-50 text-[#007780] border-teal-200'
                          : val > 0
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-slate-50 text-slate-400 border-slate-200';

                      return (
                        <td key={tr.key} className="px-1.5 py-2 text-center">
                          <button
                            type="button"
                            disabled={readOnly}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (readOnly) return;
                              const next = val >= 100 ? 0 : Math.min(100, val + 25);
                              onUpdateZoneTrade(zone.id, tr.key, next);
                            }}
                            title={`${zone.name} · ${tr.label}: ${val}%${readOnly ? '' : ' (Nhấp để tăng +25%)'}`}
                            className={`w-12 border py-1 font-mono text-[11px] font-semibold ${cellStyle}`}
                          >
                            {val}%
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-slate-900">
                      {zone.progress}%
                    </td>
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedZoneId(zone.id);
                          setInspectorTab('photos');
                          inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="inline-flex h-7 items-center gap-1 border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:border-[#0098A1] hover:text-[#007780]"
                      >
                        <Camera className="h-3 w-3 text-[#0098A1]" />
                        {photoCount > 0 ? `${photoCount} ảnh` : 'Ghim'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50 font-mono text-[11px] font-semibold text-slate-700">
                <td className="px-4 py-2.5">Trung bình toàn Tầng 6</td>
                <td className="px-2 py-2.5 text-right">{stats.totalArea.toFixed(1)}m²</td>
                {stats.tradeAverages.map((ta) => (
                  <td key={ta.key} className="px-1.5 py-2.5 text-center text-[#007780]">
                    {ta.avgPct}%
                  </td>
                ))}
                <td className="px-3 py-2.5 text-right text-slate-900">{stats.weightedPct}%</td>
                <td className="px-3 py-2.5 text-center">{allPinnedPhotos.length} ghim</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* 4. All Recent Pinned Photos Gallery */}
      {allPinnedPhotos.length > 0 && (
        <section className="border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3">
            <h3 className="text-sm font-semibold text-slate-900">
              Thư viện Ảnh theo Vị trí Mặt bằng A-02 ({allPinnedPhotos.length} ảnh gần nhất)
            </h3>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('daily_report')}
                className="text-xs font-semibold text-[#007780] hover:underline"
              >
                Đưa ảnh vào Báo cáo ngày BGĐ &amp; Phoenix →
              </button>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs font-medium text-slate-600 hover:underline"
              >
                Mở Nhật ký chi tiết
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            {allPinnedPhotos.slice(0, 8).map((pin) => (
              <div key={pin.photo.id} className="space-y-1.5">
                <SitePhotoCard
                  photo={pin.photo}
                  onPreview={(ph) => setLightboxPhoto({ logId: pin.logId, photo: ph })}
                  onRemove={
                    canEditMaster && !readOnly
                      ? (photoId) => onRemovePhotoFromLog(pin.logId, photoId)
                      : undefined
                  }
                />
                <div className="flex items-center justify-between px-0.5 font-mono text-[10px] text-slate-500">
                  <span>
                    {pin.resolvedZoneCode ?? 'A-02'} ({pin.meterX}m, {pin.meterZ}m)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSelectPhotoPin(pin)}
                    className="font-sans font-semibold text-[#007780] hover:underline"
                  >
                    Định vị trên A-02
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Photo Lightbox Modal */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="w-full max-w-3xl border border-slate-200 bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900">
                  {lightboxPhoto.photo.caption}
                </div>
                <div className="font-mono text-xs text-slate-500">
                  {lightboxPhoto.photo.zone}
                  {typeof lightboxPhoto.photo.meterX === 'number' &&
                  typeof lightboxPhoto.photo.meterZ === 'number'
                    ? ` · Tọa độ (${lightboxPhoto.photo.meterX}m, ${lightboxPhoto.photo.meterZ}m)`
                    : ''}{' '}
                  · {lightboxPhoto.photo.capturedAt}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-[16/10] w-full bg-slate-100">
              {lightboxPhoto.photo.url ? (
                <img
                  src={lightboxPhoto.photo.url}
                  alt={lightboxPhoto.photo.caption}
                  className="h-full w-full object-contain"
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
    </div>
  );
};
