import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileSearch,
  FileText,
  HardHat,
  Layers,
  MapPin,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PROJECT_INFO, PROJECT_PHASES } from '../data/pxcProjectData';
import { ActiveTab, FloorZone, PinnedSitePhoto, ProjectPhaseId, ProjectState } from '../types';
import { A02FloorplanSvg } from './A02FloorplanSvg';
import { SitePhotoPlaceholderVisual } from './SitePhotoCard';
import {
  formatDayToDate,
  formatDayToFullDate,
  getPlannedProgressForTask,
} from '../utils/format';
import { getPinnedPhotos, getZonePhotoCountMap, getZoneRfiSummaryMap } from '../utils/siteSync';

interface OverviewDashboardProps {
  state: ProjectState;
  readOnly?: boolean;
  onNavigate: (tab: ActiveTab) => void;
  onOpenPdfPage: (page: number) => void;
  onUpdateZoneProgress: (zoneId: string, progress: number) => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  state,
  readOnly = false,
  onNavigate,
  onOpenPdfPage,
  onUpdateZoneProgress,
}) => {
  const [selectedZoneId, setSelectedZoneId] = useState<string>(state.zones[0]?.id ?? 'z-01');
  const [hoveredZoneId, setHoveredZoneId] = useState<string | null>(null);
  const [selectedPin, setSelectedPin] = useState<PinnedSitePhoto | null>(null);
  const [isMapZoomed, setIsMapZoomed] = useState(false);

  const selectedZone: FloorZone | undefined =
    state.zones.find((z) => z.id === selectedZoneId) ?? state.zones[0];

  const zoneRfiMap = useMemo(
    () => getZoneRfiSummaryMap(state.zones, state.rfiIssues),
    [state.zones, state.rfiIssues]
  );
  const zonePhotoMap = useMemo(
    () => getZonePhotoCountMap(state.zones, state.dailyLogs),
    [state.zones, state.dailyLogs]
  );
  const pinnedPhotos = useMemo(
    () => getPinnedPhotos(state.dailyLogs, state.zones),
    [state.dailyLogs, state.zones]
  );

  // Aggregate Field & Execution KPIs (Zero Cost/Budget)
  const metrics = useMemo(() => {
    const phaseStats = PROJECT_PHASES.map((phase) => {
      const pTasks = state.tasks.filter((t) => t.phaseId === phase.id);
      const totalDur = pTasks.reduce((s, t) => s + t.durationDays, 0) || 1;
      const actualPct =
        pTasks.reduce((s, t) => s + t.progress * t.durationDays, 0) / totalDur;
      const plannedPct =
        pTasks.reduce(
          (s, t) =>
            s +
            getPlannedProgressForTask(t.startDay, t.durationDays, state.currentDay) *
              t.durationDays,
          0
        ) / totalDur;

      const phaseMilestones = state.milestones.filter((m) => m.phaseId === phase.id);
      const achievedMs = phaseMilestones.filter((m) => m.status === 'achieved').length;

      return {
        phase,
        actualPct: Math.round(actualPct),
        plannedPct: Math.round(plannedPct),
        taskCount: pTasks.length,
        milestoneTotal: phaseMilestones.length,
        milestoneAchieved: achievedMs,
      };
    });

    const overallActual = Math.round(
      phaseStats.reduce((s, ps) => s + (ps.actualPct * ps.phase.weightPct) / 100, 0)
    );
    const overallPlanned = Math.round(
      phaseStats.reduce((s, ps) => s + (ps.plannedPct * ps.phase.weightPct) / 100, 0)
    );

    const totalArea = state.zones.reduce((s, z) => s + z.areaM2, 0) || 1;
    const areaWeightedProgress = Math.round(
      state.zones.reduce((s, z) => s + z.progress * z.areaM2, 0) / totalArea
    );
    const activeZonesCount = state.zones.filter((z) => z.progress > 0 && z.progress < 100).length;
    const completedZonesCount = state.zones.filter((z) => z.progress >= 90).length;

    const latestLog =
      state.dailyLogs.find((l) => l.dayNumber === state.currentDay) ?? state.dailyLogs[0];
    const totalPhotos = state.dailyLogs.reduce((s, l) => s + (l.photos?.length ?? 0), 0);
    const latestManpower = latestLog ? latestLog.manpowerArch + latestLog.manpowerMe : 0;

    const sdwApproved = state.sdwDrawings.filter((d) => d.status === 'approved').length;
    const sdwRevise = state.sdwDrawings.filter((d) => d.status === 'revise').length;
    const openRfis = state.rfiIssues.filter((r) => r.status !== 'resolved');
    const criticalRfis = openRfis.filter((r) => r.severity === 'critical');

    return {
      phaseStats,
      overallActual,
      overallPlanned,
      totalArea,
      areaWeightedProgress,
      activeZonesCount,
      completedZonesCount,
      latestLog,
      totalPhotos,
      latestManpower,
      sdwApproved,
      sdwTotal: state.sdwDrawings.length,
      sdwRevise,
      openRfis,
      criticalRfis,
    };
  }, [state]);

  // 12 Key Zones sorted by area / priority for visual progress bar chart
  const topZones = useMemo(() => {
    return [...state.zones].sort((a, b) => b.areaM2 - a.areaM2).slice(0, 12);
  }, [state.zones]);

  // 8-Week S-Curve Data Points (Day 0, 7, 15, 22, 30, 38, 45, 52, 60 -> 15/01/2027)
  const sCurvePoints = useMemo(() => {
    const checkpoints = [0, 7, 15, 22, 30, 38, 45, 52, 60];
    return checkpoints.map((day) => {
      const plannedPct =
        day === 0
          ? 0
          : Math.round(
              PROJECT_PHASES.reduce((sum, phase) => {
                const pTasks = state.tasks.filter((t) => t.phaseId === phase.id);
                const totalDur = pTasks.reduce((s, t) => s + t.durationDays, 0) || 1;
                const pPlan =
                  pTasks.reduce(
                    (s, t) =>
                      s +
                      getPlannedProgressForTask(t.startDay, t.durationDays, day) *
                        t.durationDays,
                    0
                  ) / totalDur;
                return sum + (pPlan * phase.weightPct) / 100;
              }, 0)
            );

      let actualPct: number | null = null;
      if (day === 0) {
        actualPct = 0;
      } else if (day <= state.currentDay) {
        const ratio = day / Math.max(1, state.currentDay);
        actualPct = Math.round(metrics.overallActual * Math.pow(ratio, 1.05));
      }

      return {
        day,
        label: day === 0 ? 'N0' : `N${day}`,
        plannedPct,
        actualPct,
      };
    });
  }, [state.tasks, state.currentDay, metrics.overallActual]);

  const scheduleDelta = metrics.overallActual - metrics.overallPlanned;
  const daysRemaining = Math.max(0, state.durationDays - state.currentDay);
  const handoverDateLabel = formatDayToFullDate(state.projectStartDate, state.durationDays);

  const getPhaseBarColor = (phaseId: ProjectPhaseId) => {
    switch (phaseId) {
      case 'sdw':
        return 'bg-sky-600';
      case 'procurement':
        return 'bg-amber-600';
      case 'construction':
        return 'bg-[#0098A1]';
      case 'commissioning':
        return 'bg-emerald-600';
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Field & Handover KPI Strip (4 Flat Single-Elevation Cells) */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {/* KPI 1: Tiến độ tổng thể & Đếm ngược bàn giao 15/01/2027 */}
        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tiến độ Thi công (60 ngày)</span>
            <span className="font-mono text-slate-700">
              Ngày {state.currentDay}/{state.durationDays}
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {metrics.overallActual}%
            </span>
            <span
              className={`font-mono text-xs font-medium tabular-nums ${
                scheduleDelta >= 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {scheduleDelta >= 0 ? `+${scheduleDelta}%` : `${scheduleDelta}%`} vs KH ({metrics.overallPlanned}%)
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100">
            <div
              className="h-full bg-[#0098A1] transition-all"
              style={{ width: `${Math.min(100, metrics.overallActual)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Còn <span className="font-mono font-semibold text-slate-800">{daysRemaining} ngày</span> tới bàn giao{' '}
            <span className="font-mono font-semibold text-[#007780]">{handoverDateLabel}</span>
          </p>
        </div>

        {/* KPI 2: Tiến độ Mặt bằng 16 Khu vực (761.5 m²) */}
        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Mặt bằng 16 Khu vực (A-02)</span>
            <button
              type="button"
              onClick={() => onNavigate('site_control')}
              className="text-xs font-medium text-[#007780] hover:underline"
            >
              Cập nhật từng phòng
            </button>
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {metrics.areaWeightedProgress}%
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              ({PROJECT_INFO.netAreaM2} m²)
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full bg-slate-100">
            <div
              className="h-full bg-slate-800 transition-all"
              style={{ width: `${Math.min(100, metrics.areaWeightedProgress)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Đang triển khai:{' '}
            <span className="font-mono font-medium text-slate-800">
              {metrics.activeZonesCount}/16 khu vực
            </span>{' '}
            · Sẵn sàng T&amp;C:{' '}
            <span className="font-mono font-medium text-emerald-700">
              {metrics.completedZonesCount}
            </span>
          </p>
        </div>

        {/* KPI 3: Nhật ký, Nhân lực & Ảnh Hiện trường -> Xuất Report BGĐ & Phoenix */}
        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Hiện trường &amp; Báo cáo Ngày</span>
            <button
              type="button"
              onClick={() => onNavigate('daily_report')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#007780] hover:underline"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Report BGĐ &amp; Phoenix
            </button>
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {metrics.latestManpower}
            </span>
            <span className="text-xs text-slate-600">
              nhân sự ({metrics.latestLog?.manpowerArch ?? 0} KT · {metrics.latestLog?.manpowerMe ?? 0} M&amp;E)
            </span>
          </div>
          <div className="mt-3 flex items-center gap-3 text-xs text-slate-700">
            <span className="inline-flex items-center gap-1 font-medium">
              <Camera className="h-3.5 w-3.5 text-[#0098A1]" />
              {metrics.totalPhotos} ảnh hiện trạng
            </span>
            <span className="text-slate-300">·</span>
            <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
              <HardHat className="h-3.5 w-3.5" />
              {metrics.latestLog?.safetyStatus ?? 'An toàn'}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Cập nhật gần nhất:{' '}
            <span className="font-mono font-medium text-slate-800">
              {metrics.latestLog?.dateLabel ?? formatDayToFullDate(state.projectStartDate, state.currentDay)}
            </span>{' '}
            ({state.dailyLogs.length} nhật ký)
          </p>
        </div>

        {/* KPI 4: Hồ sơ SDW & RFI Kỹ thuật trọng yếu */}
        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Hồ sơ SDW &amp; Vướng mắc RFI</span>
            <button
              type="button"
              onClick={() => onNavigate('procurement')}
              className="text-xs font-medium text-[#007780] hover:underline"
            >
              Xử lý RFI
            </button>
          </div>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {metrics.sdwApproved}
              <span className="text-base font-normal text-slate-400">/{metrics.sdwTotal}</span>
            </span>
            <span className="font-mono text-xs font-medium text-emerald-700">SDW đã duyệt</span>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-xs font-semibold text-red-700">
              {metrics.openRfis.length} RFI mở
            </span>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-700">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
            <span className="truncate font-medium">
              DB-LA 47kW (75.6A) vượt MCB 63A → nâng 80A
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Cần sửa SDW:{' '}
            <span className="font-mono font-medium text-red-700">{metrics.sdwRevise} bản vẽ</span>{' '}
            · Cột mốc đạt:{' '}
            <span className="font-mono font-medium text-slate-800">
              {state.milestones.filter((m) => m.status === 'achieved').length}/
              {state.milestones.length}
            </span>
          </p>
        </div>
      </section>

      {/* Rapid Field Operations Strip */}
      <section className="grid grid-cols-2 divide-x divide-y divide-slate-200 border border-slate-200 bg-white lg:grid-cols-4 lg:divide-y-0">
        <button
          type="button"
          onClick={() => onNavigate('site_control')}
          className="flex items-center justify-between px-4 py-3 text-left text-xs transition-colors hover:bg-slate-50"
        >
          <div>
            <div className="font-semibold text-slate-900">Ghim ảnh &amp; Chấm công tác</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {pinnedPhotos.length} vị trí ảnh trên mặt bằng A-02
            </div>
          </div>
          <Camera className="h-4 w-4 shrink-0 text-[#0098A1]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('shift_close')}
          className="flex items-center justify-between px-4 py-3 text-left text-xs transition-colors hover:bg-slate-50"
        >
          <div>
            <div className="font-semibold text-slate-900">Chốt ca 17h00 (3 bước)</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Khóa số liệu &amp; xuất Báo cáo ngày
            </div>
          </div>
          <ClipboardCheck className="h-4 w-4 shrink-0 text-[#0098A1]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('design_3d')}
          className="flex items-center justify-between px-4 py-3 text-left text-xs transition-colors hover:bg-slate-50"
        >
          <div>
            <div className="font-semibold text-slate-900">Mô hình 3D &amp; Studio AI</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Xem ghim ảnh 3D · Diễn họa Render/Video
            </div>
          </div>
          <Box className="h-4 w-4 shrink-0 text-[#0098A1]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('docs_ai')}
          className="flex items-center justify-between px-4 py-3 text-left text-xs transition-colors hover:bg-slate-50"
        >
          <div>
            <div className="font-semibold text-slate-900">Phân tích Tài liệu AI</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Đọc PDF, Word, Excel BOQ &amp; Hỏi đáp
            </div>
          </div>
          <FileSearch className="h-4 w-4 shrink-0 text-[#0098A1]" />
        </button>
      </section>

      {/* 2. Dual Field Charts: Top 12 Zone Progress & 60-Day Schedule S-Curve */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Chart A: Tiến độ Thi công 12 Khu vực Trọng điểm (A-02) */}
        <div className="flex flex-col border border-slate-200 bg-white xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Tiến độ Thi công 12 Khu vực Trọng điểm (A-02)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Tổng hợp từ 8 công tác hiện trường (Thô, Vách Tca, M&amp;E âm, Trần, Sàn ESD, Kính, Nội thất, T&amp;C)
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 bg-[#0098A1]" />
                % Hoàn thành
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-0.5 bg-amber-600" />
                Mục tiêu ({metrics.overallPlanned}%)
              </span>
            </div>
          </div>

          <div className="flex-1 p-3.5 sm:p-5">
            <div className="space-y-3">
              {topZones.map((zone) => {
                const isHovered = hoveredZoneId === zone.id;
                const barColor =
                  zone.progress >= 75
                    ? 'bg-emerald-600'
                    : zone.progress >= 45
                    ? 'bg-[#0098A1]'
                    : zone.progress >= 25
                    ? 'bg-amber-500'
                    : 'bg-slate-500';

                return (
                  <div
                    key={zone.id}
                    onMouseEnter={() => setHoveredZoneId(zone.id)}
                    onMouseLeave={() => setHoveredZoneId(null)}
                    onClick={() => setSelectedZoneId(zone.id)}
                    className={`grid cursor-pointer grid-cols-12 items-center gap-x-2 gap-y-1.5 px-2 py-1.5 transition-colors sm:gap-3 sm:py-1 ${
                      isHovered || selectedZone?.id === zone.id ? 'bg-slate-50' : ''
                    }`}
                  >
                    <div className="col-span-8 min-w-0 sm:col-span-5">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-mono font-semibold text-[#007780]">{zone.code}</span>
                        <span className="truncate font-medium text-slate-800" title={zone.name}>
                          {zone.name}
                        </span>
                      </div>
                    </div>

                    <div className="col-span-4 flex items-center justify-end gap-2 font-mono text-xs tabular-nums sm:order-3 sm:col-span-2">
                      <span className="text-[11px] text-slate-400">{zone.areaM2}m²</span>
                      <span className="font-semibold text-slate-900">{zone.progress}%</span>
                    </div>

                    <div className="col-span-12 sm:order-2 sm:col-span-5">
                      <div className="relative h-2.5 w-full bg-slate-100">
                        <div
                          className={`h-full transition-all ${barColor}`}
                          style={{ width: `${Math.min(100, zone.progress)}%` }}
                        />
                        <div
                          className="absolute inset-y-0 w-0.5 bg-amber-600"
                          style={{ left: `${Math.min(99, metrics.overallPlanned)}%` }}
                          title={`Mục tiêu lũy kế ngày ${state.currentDay}: ${metrics.overallPlanned}%`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-slate-600">
                <span>
                  Tổng diện tích:{' '}
                  <strong className="font-mono text-slate-900">{PROJECT_INFO.netAreaM2} m²</strong>
                </span>
                <span>·</span>
                <span>
                  Bàn giao cuối cùng:{' '}
                  <strong className="font-mono text-[#007780]">{handoverDateLabel}</strong>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('site_control')}
                  className="inline-flex items-center gap-1 font-medium text-[#007780] hover:underline"
                >
                  Cập nhật 16 phòng &amp; đính kèm ảnh
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Chart B: Đường cong S — Tiến độ Thi công 60 ngày tới 15/01/2027 */}
        <div className="flex flex-col border border-slate-200 bg-white xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Đường cong S · Tiến độ Thi công 60 ngày
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Khởi công {formatDayToFullDate(state.projectStartDate, 1)} → Bàn giao {handoverDateLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('daily_report')}
              className="inline-flex items-center gap-1.5 border border-[#0098A1] bg-[#E6F6F7] px-2.5 py-1 text-xs font-semibold text-[#006B72] hover:bg-[#d4f0f2]"
            >
              <FileCheck2 className="h-3.5 w-3.5" />
              Xuất Report ngày
            </button>
          </div>

          <div className="flex flex-1 flex-col justify-between p-5">
            <svg viewBox="0 0 460 230" className="w-full overflow-visible">
              {/* Grid lines */}
              {[0, 25, 50, 75, 100].map((val) => {
                const y = 195 - (val / 100) * 165;
                return (
                  <g key={val}>
                    <line
                      x1={42}
                      y1={y}
                      x2={445}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={val === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={36}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {val}%
                    </text>
                  </g>
                );
              })}

              {/* Phase background subtle bands */}
              <rect x={42} y={30} width={(14 / 60) * 403} height={165} fill="#0284C7" opacity={0.04} />
              <rect
                x={42 + (14 / 60) * 403}
                y={30}
                width={(36 / 60) * 403}
                height={165}
                fill="#0098A1"
                opacity={0.04}
              />
              <rect
                x={42 + (50 / 60) * 403}
                y={30}
                width={(10 / 60) * 403}
                height={165}
                fill="#16A34A"
                opacity={0.05}
              />

              {/* Today Marker */}
              {(() => {
                const tx = 42 + (state.currentDay / 60) * 403;
                return (
                  <g>
                    <line
                      x1={tx}
                      y1={24}
                      x2={tx}
                      y2={195}
                      stroke="#D97706"
                      strokeWidth={1.25}
                      strokeDasharray="4 3"
                    />
                    <text
                      x={tx}
                      y={18}
                      textAnchor="middle"
                      className="fill-amber-700 font-mono text-[10px] font-semibold"
                    >
                      Hôm nay (N{state.currentDay})
                    </text>
                  </g>
                );
              })()}

              {/* Planned polyline */}
              <polyline
                fill="none"
                stroke="#64748B"
                strokeWidth={2}
                strokeDasharray="5 4"
                points={sCurvePoints
                  .map((pt) => {
                    const x = 42 + (pt.day / 60) * 403;
                    const y = 195 - Math.min(1, pt.plannedPct / 100) * 165;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />

              {/* Actual polyline up to currentDay */}
              {(() => {
                const actualPts = sCurvePoints
                  .filter((p) => p.actualPct !== null)
                  .map((pt) => {
                    const x = 42 + (pt.day / 60) * 403;
                    return { x, y: 195 - Math.min(1, (pt.actualPct ?? 0) / 100) * 165 };
                  });
                const cx = 42 + (state.currentDay / 60) * 403;
                const cy = 195 - Math.min(1, metrics.overallActual / 100) * 165;
                const fullPts = [...actualPts, { x: cx, y: cy }];

                return (
                  <>
                    <polyline
                      fill="none"
                      stroke="#0098A1"
                      strokeWidth={2.5}
                      points={fullPts.map((p) => `${p.x},${p.y}`).join(' ')}
                    />
                    <circle cx={cx} cy={cy} r={4} fill="#0098A1" stroke="#FFFFFF" strokeWidth={1.5} />
                  </>
                );
              })()}

              {/* X-axis labels */}
              {[0, 15, 30, 45, 60].map((d) => {
                const x = 42 + (d / 60) * 403;
                const label =
                  d === 0
                    ? formatDayToDate(state.projectStartDate, 1)
                    : d === 60
                    ? formatDayToDate(state.projectStartDate, 60)
                    : `N${d} (${formatDayToDate(state.projectStartDate, d)})`;
                return (
                  <text
                    key={d}
                    x={x}
                    y={212}
                    textAnchor={d === 0 ? 'start' : d === 60 ? 'end' : 'middle'}
                    className="fill-slate-500 font-mono text-[9.5px]"
                  >
                    {label}
                  </text>
                );
              })}
            </svg>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs">
              <div className="flex items-center gap-4 text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-slate-500" />
                  Kế hoạch (Baseline)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-4 bg-[#0098A1]" />
                  Thực tế công trường
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="inline-flex items-center gap-1 font-medium text-[#007780] hover:underline"
              >
                Mở Gantt &amp; Nhật ký ngày
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Master Plan by 4 Core Phases + Key Milestone Gates */}
      <section className="border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Kế hoạch 4 Giai đoạn &amp; Cột mốc trọng yếu (Milestones) — Mục tiêu 15/01/2027
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kiểm soát gối đầu giữa Thiết kế SDW, Đấu thầu/Mua sắm, Thi công lắp đặt và T&amp;C Bàn giao
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500">
            Khởi công: {formatDayToFullDate(state.projectStartDate, 1)} · Bàn giao:{' '}
            <strong className="text-[#007780]">{handoverDateLabel}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-2 md:divide-y-0 lg:grid-cols-4 lg:divide-x">
          {metrics.phaseStats.map(({ phase, actualPct, plannedPct, milestoneAchieved, milestoneTotal }) => {
            const phaseMilestones = state.milestones.filter((m) => m.phaseId === phase.id);
            return (
              <div key={phase.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[#007780]">{phase.code}</span>
                    <span className="font-mono text-slate-500">
                      N{phase.startDay} → N{phase.endDay} · {phase.weightPct}%
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900">{phase.name}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{phase.objective}</p>

                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600">Tiến độ thực tế</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {actualPct}%{' '}
                        <span className="font-normal text-slate-400">(KH {plannedPct}%)</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full bg-slate-100">
                      <div
                        className={`h-full ${getPhaseBarColor(phase.id)}`}
                        style={{ width: `${Math.min(100, actualPct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                      <span>Cột mốc cổng duyệt</span>
                      <span className="font-mono text-slate-600">
                        {milestoneAchieved}/{milestoneTotal}
                      </span>
                    </div>
                    {phaseMilestones.map((ms) => {
                      const statusColor =
                        ms.status === 'achieved'
                          ? 'text-emerald-700'
                          : ms.status === 'overdue'
                          ? 'text-red-700'
                          : ms.status === 'at_risk'
                          ? 'text-amber-700'
                          : 'text-slate-600';
                      return (
                        <div key={ms.id} className="flex items-start gap-2 text-xs">
                          <span className={`mt-0.5 font-mono text-[11px] font-semibold ${statusColor}`}>
                            {ms.code}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="line-clamp-2 font-medium text-slate-800">{ms.title}</div>
                            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
                              <span>
                                Hạn N{ms.targetDay} ({formatDayToDate(state.projectStartDate, ms.targetDay)})
                              </span>
                              <span>·</span>
                              <span className={statusColor}>
                                {ms.status === 'achieved'
                                  ? 'Đã đạt'
                                  : ms.status === 'overdue'
                                  ? 'Quá hạn'
                                  : ms.status === 'at_risk'
                                  ? 'Cảnh báo'
                                  : 'Kế hoạch'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Interactive 16-Zone Floorplan Schematic (761.5 m²) + Priority Watchlist */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="border border-slate-200 bg-white xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-[#0098A1]" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Sơ đồ Mặt bằng Tầng 6 OneHub (16 Khu · {PROJECT_INFO.netAreaM2} m²)
                </h2>
                <p className="text-xs text-slate-500">
                  Chạm từng phòng để kiểm tra cao độ trần, vật liệu sàn và cập nhật tiến độ
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMapZoomed((v) => !v)}
                className={`inline-flex h-9 items-center gap-1 border px-2.5 text-xs font-medium md:hidden ${
                  isMapZoomed
                    ? 'border-[#0098A1] bg-[#E6F6F7] text-[#006B72]'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {isMapZoomed ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5 text-[#0098A1]" />}
                {isMapZoomed ? 'Thu 1×' : 'Phóng 1.8×'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('site_control')}
                className="inline-flex h-9 items-center gap-1.5 bg-[#0098A1] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#007780] sm:h-auto"
              >
                <HardHat className="h-3.5 w-3.5" />
                Cập nhật Công trường
              </button>
              <button
                type="button"
                onClick={() => onNavigate('design_3d')}
                className="inline-flex h-9 items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:h-auto"
              >
                <Box className="h-3.5 w-3.5 text-[#0098A1]" />
                3D
              </button>
              <button
                type="button"
                onClick={() => onOpenPdfPage(5)}
                className="inline-flex h-9 items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:h-auto"
              >
                <FileText className="h-3.5 w-3.5 text-[#0098A1]" />
                A-02
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="bg-slate-50/70 p-3 sm:p-4 lg:col-span-8">
              <div className={isMapZoomed ? 'overflow-auto touch-pan-x touch-pan-y pb-2' : ''}>
                <div className={isMapZoomed ? 'min-w-[680px]' : 'w-full'}>
                  <A02FloorplanSvg
                    zones={state.zones}
                    selectedZoneId={selectedZone?.id ?? ''}
                    onSelectZone={setSelectedZoneId}
                    colorMode="category"
                    rfiMap={zoneRfiMap}
                    photoMap={zonePhotoMap}
                    pinnedPhotos={pinnedPhotos}
                    selectedPhotoId={selectedPin?.photo.id ?? null}
                    onSelectPhotoPin={(pin) => {
                      setSelectedPin(pin);
                      if (pin.resolvedZoneId) setSelectedZoneId(pin.resolvedZoneId);
                    }}
                  />
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 border border-teal-400 bg-[#E6FFFA]" />
                  Phòng Lab ESD / EMC (318,5 m²)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 border border-sky-300 bg-[#EFF6FF]" />
                  Phòng Họp &amp; Quản lý (120 m²)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 border border-slate-300 bg-[#F8FAFC]" />
                  Văn phòng &amp; Sảnh (345 m²)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 border border-amber-300 bg-[#FFFBEB]" />
                  Kỹ thuật / Pantry / Kho (67,3 m²)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#059669]" />
                  Ghim ảnh thực tế ({pinnedPhotos.length})
                </span>
              </div>
            </div>

            {selectedZone && (
              <div className="flex flex-col justify-between border-t border-slate-200 p-5 lg:col-span-4 lg:border-l lg:border-t-0">
                <div className="space-y-3.5">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-[#007780]">
                        {selectedZone.code}
                      </span>
                      <span className="font-mono text-slate-500">
                        {selectedZone.areaM2} m² · CH {selectedZone.ceilingHeightMm}mm
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">
                      {selectedZone.name}
                    </h3>
                  </div>

                  <div className="space-y-2 border-y border-slate-100 py-3 text-xs">
                    <div>
                      <span className="text-slate-500">Hoàn thiện sàn:</span>
                      <p className="mt-0.5 font-medium text-slate-800">{selectedZone.floorFinish}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Trần &amp; Chiếu sáng:</span>
                      <p className="mt-0.5 font-medium text-slate-800">{selectedZone.ceilingFinish}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Hạng mục đặc thù:</span>
                      <p className="mt-0.5 leading-relaxed text-slate-700">
                        {selectedZone.keyElements}
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">Tiến độ thi công khu vực</span>
                      <span className="font-mono font-semibold text-[#007780]">
                        {selectedZone.progress}%
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-5 gap-1.5 sm:gap-1">
                      {[0, 25, 50, 75, 100].map((step) => (
                        <button
                          key={step}
                          type="button"
                          disabled={readOnly}
                          onClick={() => !readOnly && onUpdateZoneProgress(selectedZone.id, step)}
                          className={`h-10 font-mono text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-60 sm:h-7 ${
                            selectedZone.progress === step
                              ? 'bg-[#0098A1] text-white'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {step}%
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-slate-400" />
                    Liên kết {selectedZone.sdwCount} bản vẽ SDW
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('sdw')}
                    className="font-medium text-[#007780] hover:underline"
                  >
                    Xem SDW
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Critical RFIs & Upcoming Site Actions */}
        <div className="flex flex-col border border-slate-200 bg-white xl:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Vấn đề trọng yếu &amp; Điểm nghẽn kỹ thuật
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Ưu tiên giải quyết để giữ hạn bàn giao 15/01/2027
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('procurement')}
              className="text-xs font-medium text-[#007780] hover:underline"
            >
              Tất cả ({state.rfiIssues.length})
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {state.rfiIssues
              .filter((r) => r.status !== 'resolved')
              .slice(0, 5)
              .map((rfi) => {
                const isOverdue = rfi.dueDay < state.currentDay;
                return (
                  <div key={rfi.id} className="px-5 py-3.5 hover:bg-slate-50/70">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            rfi.severity === 'critical'
                              ? 'bg-red-600'
                              : rfi.severity === 'high'
                              ? 'bg-amber-500'
                              : 'bg-sky-500'
                          }`}
                        />
                        <span className="font-mono font-semibold text-slate-700">
                          {rfi.code}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono text-slate-500">{rfi.drawingRef}</span>
                      </div>
                      <span
                        className={`font-mono text-[11px] font-medium ${
                          isOverdue ? 'text-red-700' : 'text-slate-500'
                        }`}
                      >
                        Hạn N{rfi.dueDay} ({formatDayToDate(state.projectStartDate, rfi.dueDay)})
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium leading-snug text-slate-900">
                      {rfi.title}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Phụ trách: {rfi.owner}</span>
                      {rfi.pdfPage && (
                        <button
                          type="button"
                          onClick={() => onOpenPdfPage(rfi.pdfPage!)}
                          className="font-medium text-[#007780] hover:underline"
                        >
                          Mở Tr.{rfi.pdfPage}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

            {state.rfiIssues.filter((r) => r.status !== 'resolved').length === 0 && (
              <div className="flex flex-col items-center justify-center p-8 text-center">
                <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                <p className="mt-2 text-sm font-medium text-slate-800">
                  Không còn RFI mở tồn đọng
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Toàn bộ vướng mắc kỹ thuật đã được xử lý.
                </p>
              </div>
            )}
          </div>

          <div className="mt-auto border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                Tổng thầu: {PROJECT_INFO.contractor}
              </span>
              <span className="font-mono text-slate-500">{PROJECT_INFO.gridDims}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Pinned Site Photo Modal when user clicks a map pin from Overview */}
      {selectedPin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
          onClick={() => setSelectedPin(null)}
        >
          <div
            className="w-full max-w-2xl border border-slate-200 bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900">
                  {selectedPin.photo.caption}
                </div>
                <div className="font-mono text-xs text-slate-500">
                  {selectedPin.resolvedZoneCode ?? 'A-02'} · {selectedPin.resolvedZoneName} · Tọa độ (
                  {selectedPin.meterX}m, {selectedPin.meterZ}m) · {selectedPin.photo.capturedAt}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPin(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-[16/10] w-full bg-slate-100">
              {selectedPin.photo.url ? (
                <img
                  src={selectedPin.photo.url}
                  alt={selectedPin.photo.caption}
                  className="h-full w-full object-contain"
                />
              ) : (
                <SitePhotoPlaceholderVisual
                  variant={selectedPin.photo.placeholderVariant ?? 'partition'}
                  zone={selectedPin.resolvedZoneName}
                  capturedAt={selectedPin.photo.capturedAt}
                  large
                />
              )}
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3 text-xs">
              <span className="text-slate-500">Nhật ký Ngày {selectedPin.dayNumber}</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedPin(null);
                  onNavigate('site_control');
                }}
                className="inline-flex h-8 items-center gap-1.5 bg-[#0098A1] px-3.5 font-medium text-white hover:bg-[#007780]"
              >
                <Camera className="h-3.5 w-3.5" />
                Mở Mặt bằng cập nhật ảnh vị trí này
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
