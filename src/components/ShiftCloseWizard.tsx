import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCheck2,
  HardHat,
  ImagePlus,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PROJECT_INFO, PROJECT_PHASES, ZONE_TRADES } from '../data/pxcProjectData';
import {
  ActiveTab,
  IssuedDailyReport,
  ProjectState,
  SiteDailyLog,
  SitePhoto,
  ZoneTradeKey,
} from '../types';
import { formatDayToDate, formatDayToFullDate, getPlannedProgressForTask } from '../utils/format';
import { exportReportSummaryPng } from '../utils/reportCanvasExport';
import { getZonePhotoCountMap } from '../utils/siteSync';
import { SitePhotoCard, compressSitePhotoFile } from './SitePhotoCard';

interface ShiftCloseWizardProps {
  state: ProjectState;
  readOnly?: boolean;
  onUpdateZoneTrade: (zoneId: string, trade: ZoneTradeKey, value: number) => void;
  onQuickAttachZonePhoto: (zoneName: string, photo: Omit<SitePhoto, 'id'>) => void;
  onRemovePhotoFromLog: (logId: string, photoId: string) => void;
  onCommitShiftClose: (
    logPayload: Omit<SiteDailyLog, 'id'>,
    reportsToIssue: Omit<IssuedDailyReport, 'id'>[]
  ) => void;
  onNavigate: (tab: ActiveTab) => void;
}

const SUMMARY_TAG_SNIPPETS = [
  'Lắp khung xương & vách cách âm Tca',
  'Đi máng cáp Điện/ELV & ống chờ âm trần',
  'Thử áp hệ thống ống nước & Sprinkler PCCC',
  'Đóng trần thạch cao & kiểm tra nghiệm thu ẩn dấu',
  'Chuẩn bị mặt bằng & tiếp địa sàn ESD F04',
  'Tập kết vật tư & thiết bị tại kho Tầng 6',
];

export const ShiftCloseWizard: React.FC<ShiftCloseWizardProps> = ({
  state,
  readOnly = false,
  onUpdateZoneTrade,
  onQuickAttachZonePhoto,
  onRemovePhotoFromLog,
  onCommitShiftClose,
  onNavigate,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const existingDayLog = state.dailyLogs.find((l) => l.dayNumber === state.currentDay);

  const [manpowerArch, setManpowerArch] = useState<number>(existingDayLog?.manpowerArch ?? 14);
  const [manpowerMe, setManpowerMe] = useState<number>(existingDayLog?.manpowerMe ?? 12);
  const [weather, setWeather] = useState<string>(existingDayLog?.weather ?? 'Nắng ráo');
  const [safetyStatus, setSafetyStatus] = useState<'An toàn' | 'Cần lưu ý'>(
    existingDayLog?.safetyStatus ?? 'An toàn'
  );
  const [supervisor, setSupervisor] = useState<string>(
    existingDayLog?.supervisor ?? 'Trần Anh Phương'
  );
  const [shiftSummary, setShiftSummary] = useState<string>(
    existingDayLog?.summary ??
      'Tiếp tục triển khai đồng bộ khung vách cách âm Tca, đi tuyến máng cáp M&E âm trần và kiểm tra cao độ sàn khu Lab ESD.'
  );
  const [tomorrowPlan, setTomorrowPlan] = useState<string>(
    '• Đẩy mạnh lắp đặt M&E âm trần & vách Tca tại Open ESD Lab (Z01) và EMC Lab (Z02).\n• Tổ chức nghiệm thu ẩn dấu trước khi đóng trần tại Open Office & Meeting Room.\n• Theo sát tiến độ gia công kính EI60 (FD-01) và kính cong GD-05.'
  );
  const [blockersNote, setBlockersNote] = useState<string>(() => {
    const openCritical = state.rfiIssues
      .filter((r) => r.status !== 'resolved')
      .slice(0, 2)
      .map((r) => `• [${r.code}] ${r.title}`)
      .join('\n');
    return (
      openCritical ||
      '• Không phát sinh điểm nghẽn khẩn cấp; tiếp tục bám sát mốc bàn giao 15/01/2027.'
    );
  });

  const [uploadZoneId, setUploadZoneId] = useState<string>('z-01');
  const [isUploading, setIsUploading] = useState(false);
  const [publishedSuccess, setPublishedSuccess] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const todayFullDate = formatDayToFullDate(state.projectStartDate, state.currentDay);
  const handoverFullDate = formatDayToFullDate(state.projectStartDate, state.durationDays);
  const daysRemaining = Math.max(0, state.durationDays - state.currentDay);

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
      return { phase, actualPct: Math.round(actualPct), plannedPct: Math.round(plannedPct) };
    });

    const overallActualPct = Math.round(
      phaseStats.reduce((s, ps) => s + (ps.actualPct * ps.phase.weightPct) / 100, 0)
    );
    const overallPlannedPct = Math.round(
      phaseStats.reduce((s, ps) => s + (ps.plannedPct * ps.phase.weightPct) / 100, 0)
    );
    const totalArea = state.zones.reduce((s, z) => s + z.areaM2, 0) || 1;
    const areaWeightedPct = Math.round(
      state.zones.reduce((s, z) => s + z.progress * z.areaM2, 0) / totalArea
    );
    return { overallActualPct, overallPlannedPct, areaWeightedPct };
  }, [state.tasks, state.zones, state.currentDay]);

  const zonePhotoMap = useMemo(
    () => getZonePhotoCountMap(state.zones, state.dailyLogs),
    [state.zones, state.dailyLogs]
  );

  const todayPhotos = useMemo(() => {
    const dayLog = state.dailyLogs.find((l) => l.dayNumber === state.currentDay);
    if (dayLog && (dayLog.photos?.length ?? 0) > 0) {
      return (dayLog.photos ?? []).map((ph) => ({ logId: dayLog.id, photo: ph }));
    }
    return state.dailyLogs.flatMap((l) =>
      (l.photos ?? []).map((ph) => ({ logId: l.id, photo: ph }))
    );
  }, [state.dailyLogs, state.currentDay]);

  const activeZones = useMemo(
    () =>
      [...state.zones]
        .filter((z) => z.progress < 100)
        .sort((a, b) => b.areaM2 - a.areaM2),
    [state.zones]
  );

  const handleUploadShiftPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || readOnly) return;
    const z = state.zones.find((item) => item.id === uploadZoneId) ?? state.zones[0];
    setIsUploading(true);
    try {
      const nowTime = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const url = await compressSitePhotoFile(file, {
        zoneLabel: `${z.code} ${z.name}`,
        dateLabel: `${todayFullDate} ${nowTime}`,
        commander: supervisor,
      });
      onQuickAttachZonePhoto(z.name, {
        url,
        caption: `Chốt ca 17h00 ${z.name} (${z.code}) · Tiến độ ${z.progress}%`,
        zone: z.name,
        capturedAt: `${todayFullDate} ${nowTime}`,
        isPlaceholder: false,
      });
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleCompleteShiftClose = () => {
    if (readOnly) return;
    const nowTime = new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const issuedAt = `${todayFullDate} ${nowTime}`;
    const totalManpower = manpowerArch + manpowerMe;
    const activeZonesLine = state.zones
      .filter((z) => z.progress > 0 && z.progress < 100)
      .slice(0, 4)
      .map((z) => `${z.name} (${z.progress}%)`)
      .join(', ');

    const fullSummary = `${shiftSummary.trim()}\n• Tiến độ các khu vực chính: ${activeZonesLine}.`;

    const logPayload: Omit<SiteDailyLog, 'id'> = {
      dayNumber: state.currentDay,
      dateLabel: todayFullDate,
      weather,
      manpowerArch,
      manpowerMe,
      summary: shiftSummary.trim(),
      safetyStatus,
      supervisor: supervisor.trim() || 'Trần Anh Phương',
      photos: existingDayLog?.photos ?? [],
    };

    const reportsToIssue: Omit<IssuedDailyReport, 'id'>[] = [
      {
        dayNumber: state.currentDay,
        dateLabel: todayFullDate,
        audience: 'bgd',
        language: 'vi',
        author: `${supervisor} (Chỉ huy trưởng)`,
        recipient: 'Ban Giám đốc · Công ty CP Đầu tư TONA (TONA CORP)',
        overallActualPct: metrics.overallActualPct,
        overallPlannedPct: metrics.overallPlannedPct,
        areaWeightedPct: metrics.areaWeightedPct,
        manpowerTotal: totalManpower,
        todaySummary: fullSummary,
        tomorrowPlan,
        blockersNote,
        photoCount: todayPhotos.length,
        issuedAt,
      },
      {
        dayNumber: state.currentDay,
        dateLabel: todayFullDate,
        audience: 'phoenix',
        language: 'vi',
        author: `${supervisor} (Chỉ huy trưởng)`,
        recipient: 'R&D Project Team · Công ty TNHH Phoenix Contact',
        overallActualPct: metrics.overallActualPct,
        overallPlannedPct: metrics.overallPlannedPct,
        areaWeightedPct: metrics.areaWeightedPct,
        manpowerTotal: totalManpower,
        todaySummary: fullSummary,
        tomorrowPlan,
        blockersNote,
        photoCount: todayPhotos.length,
        issuedAt,
      },
    ];

    onCommitShiftClose(logPayload, reportsToIssue);
    setPublishedSuccess(true);
  };

  const handleExportQuickZaloPng = async (aud: 'bgd' | 'phoenix') => {
    setIsExportingPng(true);
    try {
      const sdwApproved = state.sdwDrawings.filter((d) => d.status === 'approved').length;
      const openRfiCount = state.rfiIssues.filter((r) => r.status !== 'resolved').length;
      await exportReportSummaryPng(
        {
          audienceLabel:
            aud === 'bgd'
              ? 'BÁO CÁO CHỐT CA 17H00 · BAN GIÁM ĐỐC TONA CORP'
              : 'BÁO CÁO TIẾN ĐỘ NGÀY · CÔNG TY PHOENIX CONTACT',
          projectTitle: `${PROJECT_INFO.name} (6F OneHub Saigon)`,
          siteAddress: PROJECT_INFO.site,
          reportDay: state.currentDay,
          reportDateFull: todayFullDate,
          handoverDateFull: handoverFullDate,
          daysRemaining,
          authorName: `${supervisor} (Chỉ huy trưởng)`,
          recipient:
            aud === 'bgd' ? 'Ban Giám đốc TONA CORP' : 'Công ty TNHH Phoenix Contact',
          overallActualPct: metrics.overallActualPct,
          overallPlannedPct: metrics.overallPlannedPct,
          areaWeightedPct: metrics.areaWeightedPct,
          manpowerArch,
          manpowerMe,
          safetyStatus,
          sdwApproved,
          sdwTotal: state.sdwDrawings.length,
          openRfiCount,
          todaySummary: shiftSummary,
          tomorrowPlan,
          blockersNote,
          zones: state.zones,
          photos: todayPhotos.map((p) => p.photo),
        },
        `PXC_Zalo_${aud === 'bgd' ? 'BGD' : 'Phoenix'}_Ngay${state.currentDay}.png`
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & 3-Step Indicator */}
      <section className="border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-[#007780] uppercase">
              <ClipboardCheck className="h-4 w-4" />
              Luồng Chốt Ca 17h00 · Ngày {state.currentDay}/60 ({todayFullDate})
            </div>
            <h2 className="mt-1 text-base font-semibold text-slate-900">
              Cập nhật Cuối ngày &amp; Phát hành Song song Báo cáo BGĐ + Phoenix Contact
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Hoàn tất trong 3 bước gọn nhẹ · Mục tiêu bàn giao:{' '}
              <strong className="font-mono text-[#007780]">{handoverFullDate}</strong> (Còn{' '}
              {daysRemaining} ngày)
            </p>
          </div>

          <div className="grid w-full grid-cols-3 gap-1.5 text-xs sm:flex sm:w-auto sm:items-center sm:gap-2">
            {[
              { num: 1, title: '1. Quân số & HSE', short: '1. Quân số' },
              { num: 2, title: '2. Khu vực & Ảnh', short: '2. Khu vực' },
              { num: 3, title: '3. Chốt & Phát hành', short: '3. Chốt ca' },
            ].map((item) => {
              const active = step === item.num;
              const done = step > item.num || publishedSuccess;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => setStep(item.num as 1 | 2 | 3)}
                  className={`min-h-[40px] px-2 py-2 text-center font-medium transition-colors sm:min-h-0 sm:px-3 ${
                    active
                      ? 'bg-[#0098A1] text-white'
                      : done
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <span className="sm:hidden">{item.short}</span>
                  <span className="hidden sm:inline">{item.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {readOnly && (
        <div className="border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          Bạn đang ở chế độ Chỉ xem ({PROJECT_INFO.client} / Ban Giám đốc). Chuyển sang vai trò{' '}
          <strong>Chỉ huy trưởng</strong> hoặc <strong>Kỹ sư hiện trường</strong> để thao tác Chốt ca 17h00.
        </div>
      )}

      {/* STEP 1: Manpower, HSE & Shift Summary */}
      {step === 1 && (
        <section className="border border-slate-200 bg-white p-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
            <div>
              <label className="block font-medium text-slate-700">Nhân lực Kiến trúc (KT)</label>
              <input
                type="number"
                min={0}
                disabled={readOnly}
                value={manpowerArch}
                onChange={(e) => setManpowerArch(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full border border-slate-200 px-3 font-mono text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">Nhân lực Cơ điện (M&amp;E)</label>
              <input
                type="number"
                min={0}
                disabled={readOnly}
                value={manpowerMe}
                onChange={(e) => setManpowerMe(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full border border-slate-200 px-3 font-mono text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">Tổng quân số hôm nay</label>
              <div className="mt-1 flex h-9 items-center gap-2 border border-slate-200 bg-slate-50 px-3 font-mono text-sm font-bold text-[#007780]">
                <HardHat className="h-4 w-4" />
                {manpowerArch + manpowerMe} nhân sự
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700">An toàn lao động (HSE)</label>
              <select
                disabled={readOnly}
                value={safetyStatus}
                onChange={(e) =>
                  setSafetyStatus(e.target.value as 'An toàn' | 'Cần lưu ý')
                }
                className="mt-1 h-9 w-full border border-slate-200 bg-white px-3 font-medium"
              >
                <option value="An toàn">An toàn (Không sự cố)</option>
                <option value="Cần lưu ý">Cần lưu ý / Nhắc nhở PPE</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700">Chỉ huy trưởng trực ca</label>
              <input
                type="text"
                disabled={readOnly}
                value={supervisor}
                onChange={(e) => setSupervisor(e.target.value)}
                className="mt-1 h-9 w-full border border-slate-200 px-3"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700">Điều kiện thời tiết / BQL</label>
              <input
                type="text"
                disabled={readOnly}
                value={weather}
                onChange={(e) => setWeather(e.target.value)}
                className="mt-1 h-9 w-full border border-slate-200 px-3"
              />
            </div>
            <div className="lg:col-span-3">
              <label className="block font-medium text-slate-700">
                Chèn nhanh nội dung công tác trọng tâm hôm nay
              </label>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {SUMMARY_TAG_SNIPPETS.map((snippet) => (
                  <button
                    key={snippet}
                    type="button"
                    disabled={readOnly}
                    onClick={() =>
                      setShiftSummary((prev) =>
                        prev.trim() ? `${prev.trim()}; ${snippet.toLowerCase()}` : snippet
                      )
                    }
                    className="border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-[#0098A1] hover:text-[#007780] disabled:opacity-50"
                  >
                    + {snippet}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-medium text-slate-700">
              Nội dung tổng kết công tác thi công Ngày {state.currentDay}
            </label>
            <textarea
              rows={3}
              disabled={readOnly}
              value={shiftSummary}
              onChange={(e) => setShiftSummary(e.target.value)}
              className="mt-1 w-full border border-slate-200 p-3 text-xs leading-relaxed focus:border-[#0098A1] focus:outline-none"
            />
          </div>

          <div className="flex justify-end border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] sm:h-9 sm:min-h-0 sm:w-auto"
            >
              Tiếp tục Bước 2: Khu vực &amp; Ảnh hiện trường
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 2: Active Zones Quick Progress + Photo Capture */}
      {step === 2 && (
        <section className="space-y-5 border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Bước 2: Chấm nhanh các Khu vực thi công &amp; Chụp ảnh bổ sung
              </h3>
              <p className="text-xs text-slate-500">
                Tiến độ trung bình toàn tầng hiện tại:{' '}
                <strong className="font-mono text-[#007780]">{metrics.areaWeightedPct}%</strong> ·
                Ảnh hiện có: <strong className="font-mono">{todayPhotos.length} ảnh</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                disabled={readOnly}
                value={uploadZoneId}
                onChange={(e) => setUploadZoneId(e.target.value)}
                className="h-9 border border-slate-200 bg-white px-2.5"
              >
                {state.zones.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code} · {z.name} ({zonePhotoMap[z.id] ?? 0} ảnh)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={readOnly || isUploading}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780] disabled:opacity-50"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {isUploading ? 'Đang đóng dấu & lưu...' : 'Chụp / Tải ảnh phòng này'}
              </button>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleUploadShiftPhoto}
                className="hidden"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {activeZones.slice(0, 9).map((zone) => {
              const photosCount = zonePhotoMap[zone.id] ?? 0;
              return (
                <div key={zone.id} className="border border-slate-200 bg-slate-50/50 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-[#007780]">{zone.code}</span>{' '}
                      <span className="font-semibold text-slate-900">{zone.name}</span>
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {zone.progress}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-slate-500">
                    <span>{zone.areaM2} m²</span>
                    <span className={photosCount === 0 ? 'text-amber-700 font-semibold' : ''}>
                      {photosCount === 0 ? 'Chưa có ảnh' : `${photosCount} ảnh`}
                    </span>
                  </div>

                  {/* Quick 4 key active trades */}
                  <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-1">
                    {(['partition', 'mepRough', 'ceiling', 'flooring'] as ZoneTradeKey[]).map(
                      (tk) => {
                        const meta = ZONE_TRADES.find((t) => t.key === tk)!;
                        const val = zone.tradeProgress[tk] ?? 0;
                        return (
                          <button
                            key={tk}
                            type="button"
                            disabled={readOnly}
                            onClick={() =>
                              onUpdateZoneTrade(
                                zone.id,
                                tk,
                                val >= 100 ? 0 : Math.min(100, val + 25)
                              )
                            }
                            className="min-h-[48px] border border-slate-200 bg-white px-2 py-1.5 text-center hover:border-[#0098A1] disabled:opacity-60 sm:min-h-0 sm:py-1"
                            title="Chạm để tăng +25%"
                          >
                            <div className="text-[10px] text-slate-500">{meta.shortLabel}</div>
                            <div className="font-mono text-xs font-bold text-[#007780] sm:text-[11px]">
                              {val}%
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {todayPhotos.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Camera className="h-3.5 w-3.5 text-[#0098A1]" />
                Ảnh sẽ đính kèm vào Báo cáo Chốt ca ({todayPhotos.length})
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {todayPhotos.slice(0, 4).map(({ logId, photo }) => (
                  <SitePhotoCard
                    key={photo.id}
                    photo={photo}
                    onPreview={() => {}}
                    onRemove={
                      readOnly ? undefined : (pid) => onRemovePhotoFromLog(logId, pid)
                    }
                  />
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 sm:h-9 sm:min-h-0 sm:w-auto"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại Bước 1
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] sm:h-9 sm:min-h-0 sm:w-auto"
            >
              Tiếp tục Bước 3: Phát hành Báo cáo
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* STEP 3: Review Tomorrow Plan, Commit & Instant Zalo PNG Export */}
      {step === 3 && (
        <section className="space-y-5 border border-slate-200 bg-white p-5">
          <div className="grid grid-cols-2 divide-x divide-slate-200 border border-slate-200 bg-slate-50 sm:grid-cols-4">
            <div className="p-3">
              <div className="text-[11px] text-slate-500">Tiến độ WBS 60 ngày</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                {metrics.overallActualPct}%
              </div>
              <div className="font-mono text-[11px] text-slate-500">
                KH {metrics.overallPlannedPct}%
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">Mặt bằng 16 khu A-02</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#007780]">
                {metrics.areaWeightedPct}%
              </div>
              <div className="font-mono text-[11px] text-slate-500">{PROJECT_INFO.netAreaM2}m²</div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">Nhân lực &amp; An toàn</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                {manpowerArch + manpowerMe}
              </div>
              <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <ShieldCheck className="h-3 w-3" />
                {safetyStatus}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">Ảnh &amp; Hạn bàn giao</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                {todayPhotos.length} ảnh
              </div>
              <div className="font-mono text-[11px] text-[#007780]">
                {formatDayToDate(state.projectStartDate, 60)} ({handoverFullDate})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
            <div>
              <label className="block font-medium text-slate-700">
                Kế hoạch triển khai ngày mai (Ngày {Math.min(60, state.currentDay + 1)})
              </label>
              <textarea
                rows={4}
                disabled={readOnly}
                value={tomorrowPlan}
                onChange={(e) => setTomorrowPlan(e.target.value)}
                className="mt-1 w-full border border-slate-200 p-2.5 leading-relaxed focus:border-[#0098A1] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">
                Điểm nghẽn / Đề xuất cần BGĐ &amp; Phoenix Contact xác nhận
              </label>
              <textarea
                rows={4}
                disabled={readOnly}
                value={blockersNote}
                onChange={(e) => setBlockersNote(e.target.value)}
                className="mt-1 w-full border border-slate-200 p-2.5 leading-relaxed focus:border-[#0098A1] focus:outline-none"
              />
            </div>
          </div>

          {publishedSuccess && (
            <div className="border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Đã chốt ca Ngày {state.currentDay} và lưu song song 2 bản Báo cáo (Ban Giám đốc
                  TONA &amp; Phoenix Contact) vào Lịch sử phát hành!
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isExportingPng}
                    onClick={() => handleExportQuickZaloPng('bgd')}
                    className="inline-flex h-8 items-center gap-1.5 border border-slate-800 bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Ảnh Zalo BGĐ (.PNG)
                  </button>
                  <button
                    type="button"
                    disabled={isExportingPng}
                    onClick={() => handleExportQuickZaloPng('phoenix')}
                    className="inline-flex h-8 items-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white hover:bg-[#007780]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Ảnh Zalo Phoenix (.PNG)
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('daily_report')}
                    className="inline-flex h-8 items-center gap-1.5 border border-emerald-300 bg-white px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" />
                    Mở Report Studio
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-slate-200 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 sm:h-9 sm:min-h-0 sm:w-auto"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại Bước 2
            </button>

            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                disabled={isExportingPng}
                onClick={() => handleExportQuickZaloPng('phoenix')}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:h-9 sm:min-h-0 sm:w-auto"
              >
                <Download className="h-3.5 w-3.5 text-[#0098A1]" />
                {isExportingPng ? 'Đang xuất PNG...' : 'Tải nhanh Ảnh Zalo (.PNG)'}
              </button>

              <button
                type="button"
                disabled={readOnly}
                onClick={handleCompleteShiftClose}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#0098A1] px-4 text-xs font-semibold text-white hover:bg-[#007780] disabled:opacity-50 sm:h-9 sm:min-h-0 sm:w-auto"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Chốt Ca 17h00 &amp; Phát hành 2 Báo cáo
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
