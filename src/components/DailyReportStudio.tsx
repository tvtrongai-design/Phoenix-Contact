import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Building2,
  Camera,
  Check,
  Copy,
  Download,
  FileCheck2,
  HardHat,
  History,
  Image as ImageIcon,
  RefreshCw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { PROJECT_INFO, PROJECT_PHASES, ZONE_TRADES } from '../data/pxcProjectData';
import {
  IssuedDailyReport,
  ProjectState,
  SitePhoto,
  SitePhotoVariant,
  UserRole,
} from '../types';
import {
  formatDayToDate,
  formatDayToFullDate,
  getPlannedProgressForTask,
  downloadTextFile,
} from '../utils/format';
import { canEditMasterData } from '../utils/authSession';
import { exportReportSummaryPng } from '../utils/reportCanvasExport';
import { SitePhotoPlaceholderVisual } from './SitePhotoCard';

type ReportAudience = 'bgd' | 'phoenix';
type PhoenixLang = 'vi' | 'bilingual';

interface DailyReportStudioProps {
  state: ProjectState;
  userRole?: UserRole;
  onArchiveIssuedReport?: (report: Omit<IssuedDailyReport, 'id'>) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPlaceholderSvgMarkup(
  variant: SitePhotoVariant,
  zone: string,
  capturedAt: string
): string {
  const subtitle =
    variant === 'esd_floor'
      ? 'SÀN ESD F04 · TIẾP ĐỊA BĂNG ĐỒNG EPA'
      : variant === 'mep'
      ? 'MÁNG CÁP & TRUNKING M&E'
      : variant === 'hvac'
      ? 'ỐNG GIÓ ACMV & QUẠT HÚT'
      : variant === 'demolition'
      ? 'ĐỊNH VỊ TIM TRỤC TẦNG 6'
      : 'VÁCH THẠCH CAO CÁCH ÂM Tca';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" style="width:100%;height:150px;background:#eef2f6;display:block;border-bottom:1px solid #e2e8f0">
    <rect width="320" height="180" fill="#eef2f6"/>
    <rect x="16" y="34" width="288" height="114" fill="#ffffff" stroke="#0098a1" stroke-width="1.5"/>
    <text x="20" y="22" font-family="monospace" font-size="10" font-weight="bold" fill="#334155">PXC-6F · ${escapeHtml(zone.toUpperCase())}</text>
    <text x="300" y="22" text-anchor="end" font-family="monospace" font-size="10" fill="#64748b">${escapeHtml(capturedAt)}</text>
    <text x="160" y="94" text-anchor="middle" font-family="monospace" font-size="11" font-weight="bold" fill="#007780">${escapeHtml(subtitle)}</text>
    <text x="160" y="114" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#64748b">Ảnh hiện trạng công trường · TONA CORP</text>
  </svg>`;
}

export const DailyReportStudio: React.FC<DailyReportStudioProps> = ({
  state,
  userRole = 'commander',
  onArchiveIssuedReport,
}) => {
  const [audience, setAudience] = useState<ReportAudience>(() =>
    userRole === 'director' ? 'bgd' : 'phoenix'
  );
  const [phoenixLang, setPhoenixLang] = useState<PhoenixLang>('vi');
  const [reportDay, setReportDay] = useState<number>(state.currentDay);
  const [authorName, setAuthorName] = useState<string>('Trần Anh Phương (Chỉ huy trưởng)');
  const [recipientEmail, setRecipientEmail] = useState<string>(
    userRole === 'director'
      ? 'Ban Giám đốc · Công ty CP Đầu tư TONA (TONA CORP)'
      : 'R&D Project Team · Phoenix Contact Vietnam'
  );
  const [copied, setCopied] = useState(false);
  const [exportingPng, setExportingPng] = useState(false);

  // Sync reportDay when user slides global currentDay
  useEffect(() => {
    setReportDay(state.currentDay);
  }, [state.currentDay]);

  // Enforce Phoenix-only audience when viewing in Client mode
  useEffect(() => {
    if (userRole === 'client' && audience !== 'phoenix') {
      setAudience('phoenix');
      setRecipientEmail('R&D Project Team · Công ty TNHH Phoenix Contact');
    }
  }, [userRole, audience]);

  const matchedLog = useMemo(() => {
    return (
      state.dailyLogs.find((l) => l.dayNumber === reportDay) ??
      state.dailyLogs[0]
    );
  }, [state.dailyLogs, reportDay]);

  // Metrics calculated dynamically for reportDay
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
            getPlannedProgressForTask(t.startDay, t.durationDays, reportDay) * t.durationDays,
          0
        ) / totalDur;
      return {
        phase,
        actualPct: Math.round(actualPct),
        plannedPct: Math.round(plannedPct),
      };
    });

    const overallActual = Math.round(
      phaseStats.reduce((s, ps) => s + (ps.actualPct * ps.phase.weightPct) / 100, 0)
    );
    const overallPlanned = Math.round(
      phaseStats.reduce((s, ps) => s + (ps.plannedPct * ps.phase.weightPct) / 100, 0)
    );

    const totalArea = state.zones.reduce((s, z) => s + z.areaM2, 0) || 1;
    const areaWeightedZonePct = Math.round(
      state.zones.reduce((s, z) => s + z.progress * z.areaM2, 0) / totalArea
    );

    const tradeAverages = ZONE_TRADES.map((tr) => ({
      ...tr,
      avgPct: Math.round(
        state.zones.reduce((s, z) => s + (z.tradeProgress[tr.key] ?? 0) * z.areaM2, 0) / totalArea
      ),
    }));

    const openRfis = state.rfiIssues.filter((r) => r.status !== 'resolved');
    const pendingMaterials = state.procurementItems.filter(
      (p) => p.status !== 'delivered' && p.status !== 'installed'
    );

    return {
      phaseStats,
      overallActual,
      overallPlanned,
      areaWeightedZonePct,
      tradeAverages,
      openRfis,
      pendingMaterials,
    };
  }, [state, reportDay]);

  const allSitePhotos = useMemo(() => {
    const list: Array<{ logDay: number; photo: SitePhoto }> = [];
    state.dailyLogs.forEach((l) => {
      (l.photos ?? []).forEach((ph) => {
        list.push({ logDay: l.dayNumber, photo: ph });
      });
    });
    return list;
  }, [state.dailyLogs]);

  const imageAssets3D = useMemo(
    () =>
      (state.designAssets ?? []).filter(
        (a) => a.kind === 'snapshot_3d' || a.kind === 'ai_render'
      ),
    [state.designAssets]
  );

  // Selected photo IDs (default to latest 4 site photos)
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>(() =>
    allSitePhotos.slice(0, 4).map((item) => item.photo.id)
  );
  const [selectedAssetIds, setSelectedAssetIds] = useState<string[]>(() =>
    imageAssets3D.slice(0, 2).map((a) => a.id)
  );

  // Build clean default editorial narratives based on live data + audience
  const buildDefaults = (aud: ReportAudience) => {
    const activeRooms = state.zones
      .filter((z) => z.progress > 0 && z.progress < 100)
      .sort((a, b) => b.progress - a.progress)
      .slice(0, 4)
      .map((z) => `${z.name} (${z.progress}%)`)
      .join(', ');

    const defaultToday = matchedLog
      ? `${matchedLog.summary}\n• Các khu vực đang thi công chính: ${activeRooms}.`
      : `• Triển khai đồng bộ công tác vách Tca, M&E âm trần và sàn tại Tầng 6: ${activeRooms}.`;

    const defaultTomorrow =
      aud === 'bgd'
        ? `• Tăng cường tổ đội M&E & Vách thạch cao đẩy nhanh đường găng khu Lab ESD (Z-12) & Lab EMC (Z-15).\n• Kiểm tra nghiệm thu ẩn dấu trần trước khi đóng tấm khu Open Office (Z-02) & Meeting Room (Z-04).\n• Theo dõi lịch sản xuất vật tư Long-Lead: Kính EI60 (FD-01), Kính cong R1200 (GD-05) & Sàn ESD F04.`
        : `• Tiếp tục lắp đặt hệ M&E âm trần, vách cách âm Tca tại cụm Phòng Lab & Văn phòng.\n• Chuẩn bị công tác nghiệm thu trung gian phần thô và kiểm tra điều kiện mặt bằng sàn trước khi lắp đặt sàn ESD.\n• Giữ đúng tiến độ kiểm soát bàn giao hoàn thiện ngày 15/01/2027.`;

    const rfiLines = metrics.openRfis
      .slice(0, 3)
      .map((r) => `• [${r.code}] ${r.title} (Hạn N${r.dueDay} · ${formatDayToDate(state.projectStartDate, r.dueDay)})`)
      .join('\n');

    const defaultBlockers =
      aud === 'bgd'
        ? rfiLines || '• Không có điểm nghẽn khẩn cấp phát sinh trong ngày.'
        : `• Kính nhờ Quý Công ty Phoenix Contact & BQL OneHub Saigon sớm xác nhận phương án nâng MCB 80A cho tủ điện phòng Lab DB-LA (RFI-001) và chốt bố trí máy móc tải nặng phòng Lab (RFI-003).\n• Phê duyệt mẫu kính EI60 (FD-01) và sàn ESD F04 để kịp tiến độ sản xuất bàn giao 15/01/2027.`;

    return { defaultToday, defaultTomorrow, defaultBlockers };
  };

  const [todaySummary, setTodaySummary] = useState<string>(() => buildDefaults('phoenix').defaultToday);
  const [tomorrowPlan, setTomorrowPlan] = useState<string>(
    () => buildDefaults('phoenix').defaultTomorrow
  );
  const [blockersNote, setBlockersNote] = useState<string>(
    () => buildDefaults('phoenix').defaultBlockers
  );

  const handleRefreshNarratives = (nextAudience: ReportAudience = audience) => {
    const defs = buildDefaults(nextAudience);
    setTodaySummary(defs.defaultToday);
    setTomorrowPlan(defs.defaultTomorrow);
    setBlockersNote(defs.defaultBlockers);
  };

  const handleSwitchAudience = (nextAud: ReportAudience) => {
    setAudience(nextAud);
    setRecipientEmail(
      nextAud === 'bgd'
        ? 'Ban Giám đốc · Công ty CP Đầu tư TONA (TONA CORP)'
        : 'R&D Project Team · Công ty TNHH Phoenix Contact'
    );
    handleRefreshNarratives(nextAud);
  };

  const togglePhotoSelection = (id: string) => {
    setSelectedPhotoIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const toggleAssetSelection = (id: string) => {
    setSelectedAssetIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const reportDateFull = formatDayToFullDate(state.projectStartDate, reportDay);
  const handoverDateFull = formatDayToFullDate(state.projectStartDate, state.durationDays);
  const daysRemaining = Math.max(0, state.durationDays - reportDay);
  const scheduleDelta = metrics.overallActual - metrics.overallPlanned;
  const manpowerTotal = matchedLog ? matchedLog.manpowerArch + matchedLog.manpowerMe : 0;

  const chosenPhotos = useMemo(
    () => allSitePhotos.filter((item) => selectedPhotoIds.includes(item.photo.id)),
    [allSitePhotos, selectedPhotoIds]
  );

  const chosenAssets3D = useMemo(
    () => imageAssets3D.filter((a) => selectedAssetIds.includes(a.id)),
    [imageAssets3D, selectedAssetIds]
  );

  // Plain-text Email / Zalo builder
  const buildPlainTextReport = () => {
    const isBgd = audience === 'bgd';
    const isBilingual = audience === 'phoenix' && phoenixLang === 'bilingual';

    const title = isBgd
      ? `[BÁO CÁO BGĐ] TIẾN ĐỘ THI CÔNG NGÀY ${reportDay}/60 (${reportDateFull}) — DỰ ÁN R&D PHOENIX CONTACT`
      : isBilingual
      ? `[DAILY PROGRESS REPORT] DAY ${reportDay}/60 (${reportDateFull}) — PHOENIX CONTACT R&D CENTER (6F ONEHUB)`
      : `[BÁO CÁO TIẾN ĐỘ NGÀY ${reportDay}/60 · ${reportDateFull}] DỰ ÁN TRUNG TÂM R&D PHOENIX CONTACT`;

    const zoneTopLines = state.zones
      .filter((z) => z.progress > 0)
      .sort((a, b) => b.progress - a.progress)
      .map((z) => `  - ${z.code} ${z.name} (${z.areaM2}m²): ${z.progress}%${z.siteNotes ? ` — ${z.siteNotes}` : ''}`)
      .join('\n');

    const lines = [
      title,
      `Công trình: ${PROJECT_INFO.site}`,
      `Kính gửi: ${recipientEmail}`,
      `Người lập: ${authorName}`,
      `Mục tiêu bàn giao cuối cùng: ${handoverDateFull} (Còn ${daysRemaining} ngày)`,
      '',
      `1. TỔNG QUAN TIẾN ĐỘ & NHÂN LỰC${isBilingual ? ' / OVERALL PROGRESS & MANPOWER' : ''}:`,
      `  • Tiến độ tổng thể (WBS 60 ngày): ${metrics.overallActual}% (Kế hoạch: ${metrics.overallPlanned}%, Chênh lệch: ${scheduleDelta >= 0 ? `+${scheduleDelta}%` : `${scheduleDelta}%`})`,
      `  • Tiến độ trung bình mặt bằng 16 khu vực (761.5m²): ${metrics.areaWeightedZonePct}%`,
      `  • Nhân lực thi công trong ngày: ${manpowerTotal} nhân sự (${matchedLog?.manpowerArch ?? 0} Kiến trúc + ${matchedLog?.manpowerMe ?? 0} M&E) · An toàn HSE: ${matchedLog?.safetyStatus ?? 'An toàn'}`,
      `  • Hồ sơ bản vẽ SDW đã duyệt: ${state.sdwDrawings.filter((d) => d.status === 'approved').length}/${state.sdwDrawings.length} bản vẽ`,
      '',
      `2. CÔNG TÁC THI CÔNG ĐÃ THỰC HIỆN HÔM NAY${isBilingual ? ' / TODAY WORK COMPLETED' : ''}:`,
      todaySummary,
      '',
      `3. TIẾN ĐỘ CHI TIẾT THEO KHU VỰC (MẶT BẰNG A-02)${isBilingual ? ' / ZONE PROGRESS' : ''}:`,
      zoneTopLines,
      '',
      `4. KẾ HOẠCH TRIỂN KHAI NGÀY MAI${isBilingual ? ' / TOMORROW PLAN' : ''}:`,
      tomorrowPlan,
      '',
      `5. ${isBgd ? 'VƯỚNG MẮC & ĐIỀU PHỐI NỘI BỘ / VẬT TƯ LONG-LEAD' : 'ĐỀ XUẤT PHỐI HỢP / ĐIỂM CẦN CĐT XÁC NHẬN'}${isBilingual ? ' / ACTION ITEMS' : ''}:`,
      blockersNote,
      '',
      `6. HÌNH ẢNH HIỆN TRẠNG ĐÍNH KÈM (${chosenPhotos.length} ảnh công trường${chosenAssets3D.length > 0 ? ` + ${chosenAssets3D.length} ảnh 3D` : ''}):`,
      ...chosenPhotos.map((p, idx) => `  [Ảnh ${idx + 1}] ${p.photo.zone}: ${p.photo.caption}`),
      '',
      `Trân trọng / Best regards,`,
      `${PROJECT_INFO.contractor}`,
    ];
    return lines.join('\n');
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextReport());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  // Export clean standalone print-ready A4 HTML file
  const handleDownloadHtmlReport = () => {
    const isBgd = audience === 'bgd';
    const isBilingual = audience === 'phoenix' && phoenixLang === 'bilingual';
    const docTitle = isBgd
      ? `TONA_BGD_Report_Ngay${reportDay}_${reportDateFull.replace(/\//g, '-')}.html`
      : `Phoenix_Contact_Daily_Report_Day${reportDay}_${reportDateFull.replace(/\//g, '-')}.html`;

    const photoCardsHtml = chosenPhotos
      .map(({ photo }) => {
        const media = photo.url
          ? `<img src="${photo.url}" alt="${escapeHtml(photo.caption)}" style="width:100%;height:150px;object-fit:cover;display:block;border-bottom:1px solid #e2e8f0" />`
          : renderPlaceholderSvgMarkup(
              photo.placeholderVariant ?? 'partition',
              photo.zone,
              photo.capturedAt
            );
        return `<div style="border:1px solid #cbd5e1;background:#fff;break-inside:avoid;">
          ${media}
          <div style="padding:8px 10px;font-size:11px;">
            <div style="font-weight:600;color:#0f172a;">${escapeHtml(photo.caption)}</div>
            <div style="color:#64748b;margin-top:2px;font-family:monospace;font-size:10px;">${escapeHtml(photo.zone)} · ${escapeHtml(photo.capturedAt)}</div>
          </div>
        </div>`;
      })
      .join('');

    const assets3DHtml = chosenAssets3D
      .map(
        (asset) => `<div style="border:1px solid #cbd5e1;background:#fff;break-inside:avoid;">
          <img src="${asset.mediaUrl}" alt="${escapeHtml(asset.title)}" style="width:100%;height:150px;object-fit:cover;display:block;border-bottom:1px solid #e2e8f0" />
          <div style="padding:8px 10px;font-size:11px;">
            <div style="font-weight:600;color:#007780;">[Hồ sơ 3D] ${escapeHtml(asset.title)}</div>
          </div>
        </div>`
      )
      .join('');

    const zoneRowsHtml = state.zones
      .map(
        (z) => `<tr>
          <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-family:monospace;font-weight:600;color:#007780;">${escapeHtml(z.code)}</td>
          <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-weight:500;">${escapeHtml(z.name)}</td>
          <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${z.areaM2}m²</td>
          <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${z.tradeProgress.partition}%</td>
          <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${z.tradeProgress.mepRough}%</td>
          <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${z.tradeProgress.ceiling}%</td>
          <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">${z.tradeProgress.flooring}%</td>
          <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;font-weight:700;color:#0f172a;">${z.progress}%</td>
        </tr>`
      )
      .join('');

    const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(docTitle)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 24px; color: #0f172a; background: #f8fafc; font-size: 12px; line-height: 1.5; }
    .page { max-width: 900px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0098a1; padding-bottom: 14px; margin-bottom: 18px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #cbd5e1; margin-bottom: 18px; }
    .kpi { padding: 10px 12px; border-right: 1px solid #cbd5e1; }
    .kpi:last-child { border-right: none; }
    .section-title { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; color: #007780; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin: 18px 0 10px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px 12px; white-space: pre-line; }
    .photos { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    th { background: #f1f5f9; padding: 6px 8px; border-bottom: 1px solid #cbd5e1; text-align: left; font-size: 10px; text-transform: uppercase; color: #475569; }
    @media print { body { padding: 0; background: #fff; } .page { border: none; padding: 12px; } }
  </style>
</head>
<body>
  <div class="page">
    <div class="header">
      <div>
        <div style="font-size:11px;font-weight:700;color:#0098a1;text-transform:uppercase;letter-spacing:0.06em;">
          ${isBgd ? 'BÁO CÁO ĐIỀU HÀNH BAN GIÁM ĐỐC · TONA CORP' : isBilingual ? 'DAILY SITE PROGRESS REPORT · PHOENIX CONTACT R&D' : 'BÁO CÁO TIẾN ĐỘ THI CÔNG HÀNG NGÀY · GỬI PHOENIX CONTACT'}
        </div>
        <h1 style="margin:4px 0 0;font-size:18px;color:#0f172a;">Dự án Thiết kế &amp; Thi công Nội thất Trung tâm R&amp;D Phoenix Contact</h1>
        <div style="color:#475569;margin-top:2px;">${escapeHtml(PROJECT_INFO.site)}</div>
      </div>
      <div style="text-align:right;font-family:monospace;">
        <div style="font-size:13px;font-weight:700;color:#0f172a;">Ngày ${reportDay}/60 · ${reportDateFull}</div>
        <div style="font-size:11px;color:#007780;font-weight:600;">Bàn giao cuối: ${handoverDateFull} (Còn ${daysRemaining} ngày)</div>
        <div style="font-size:10px;color:#64748b;margin-top:2px;">Người lập: ${escapeHtml(authorName)}</div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div style="font-size:10px;color:#64748b;">TIẾN ĐỘ TỔNG THỂ</div>
        <div style="font-size:20px;font-weight:700;font-family:monospace;color:#0f172a;">${metrics.overallActual}%</div>
        <div style="font-size:10px;color:#475569;">KH: ${metrics.overallPlanned}% (${scheduleDelta >= 0 ? `+${scheduleDelta}%` : `${scheduleDelta}%`})</div>
      </div>
      <div class="kpi">
        <div style="font-size:10px;color:#64748b;">MẶT BẰNG 16 KHU VỰC</div>
        <div style="font-size:20px;font-weight:700;font-family:monospace;color:#007780;">${metrics.areaWeightedZonePct}%</div>
        <div style="font-size:10px;color:#475569;">Tổng ${PROJECT_INFO.netAreaM2} m² (A-02)</div>
      </div>
      <div class="kpi">
        <div style="font-size:10px;color:#64748b;">NHÂN LỰC &amp; AN TOÀN HSE</div>
        <div style="font-size:20px;font-weight:700;font-family:monospace;color:#0f172a;">${manpowerTotal}</div>
        <div style="font-size:10px;color:#15803d;font-weight:600;">${matchedLog?.manpowerArch ?? 0} KT + ${matchedLog?.manpowerMe ?? 0} M&amp;E · ${escapeHtml(matchedLog?.safetyStatus ?? 'An toàn')}</div>
      </div>
      <div class="kpi">
        <div style="font-size:10px;color:#64748b;">HỒ SƠ SDW &amp; RFI</div>
        <div style="font-size:20px;font-weight:700;font-family:monospace;color:#0f172a;">${state.sdwDrawings.filter((d) => d.status === 'approved').length}/${state.sdwDrawings.length}</div>
        <div style="font-size:10px;color:#b91c1c;">${metrics.openRfis.length} RFI đang theo dõi</div>
      </div>
    </div>

    <div class="section-title">1. Công tác thi công đã thực hiện trong ngày ${isBilingual ? '/ Today Completed Work' : ''}</div>
    <div class="box">${escapeHtml(todaySummary)}</div>

    <div class="section-title">2. Kế hoạch triển khai ngày tiếp theo ${isBilingual ? '/ Next Day Plan' : ''}</div>
    <div class="box">${escapeHtml(tomorrowPlan)}</div>

    <div class="section-title">3. ${isBgd ? 'Vướng mắc kỹ thuật &amp; Điều phối Long-Lead' : 'Đề xuất phối hợp &amp; Điểm cần CĐT xác nhận'}</div>
    <div class="box">${escapeHtml(blockersNote)}</div>

    <div class="section-title">4. Bảng Tiến độ Chi tiết 16 Khu vực (Mặt bằng A-02)</div>
    <table>
      <thead>
        <tr>
          <th>Mã</th><th>Khu vực</th><th style="text-align:right;">Diện tích</th><th style="text-align:right;">Vách Tca</th><th style="text-align:right;">M&amp;E âm</th><th style="text-align:right;">Trần</th><th style="text-align:right;">Sàn</th><th style="text-align:right;">Tổng %</th>
        </tr>
      </thead>
      <tbody>${zoneRowsHtml}</tbody>
    </table>

    ${
      chosenPhotos.length > 0 || chosenAssets3D.length > 0
        ? `<div class="section-title">5. Hình ảnh Hiện trạng Công trường &amp; Hồ sơ 3D (${chosenPhotos.length + chosenAssets3D.length} ảnh)</div>
           <div class="photos">${photoCardsHtml}${assets3DHtml}</div>`
        : ''
    }

    <div style="margin-top:24px;padding-top:12px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:11px;color:#64748b;">
      <span>Kính gửi: ${escapeHtml(recipientEmail)}</span>
      <span>Tổng thầu: ${escapeHtml(PROJECT_INFO.contractor)}</span>
    </div>
  </div>
</body>
</html>`;

    downloadTextFile(docTitle, html, 'text/html;charset=utf-8');
  };

  return (
    <div className="space-y-6">
      {/* 1. Top Control Strip: Audience Toggle + Export Actions */}
      <section className="flex flex-col justify-between gap-4 border border-slate-200 bg-white p-3.5 sm:p-5 lg:flex-row lg:flex-wrap lg:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#007780] uppercase">
            <FileCheck2 className="h-4 w-4 shrink-0" />
            Trung tâm Xuất Báo cáo Công trường Hàng ngày
          </div>
          <h2 className="mt-1 text-sm font-semibold text-slate-900 sm:text-base">
            Cập nhật Tiến độ &amp; Ảnh hiện trạng cho Ban Giám đốc (TONA) và Công ty Phoenix Contact
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Mục tiêu bàn giao cuối cùng:{' '}
            <strong className="font-mono text-[#007780]">{handoverDateFull}</strong> · Còn{' '}
            <strong className="font-mono text-slate-800">{daysRemaining} ngày</strong> làm việc
          </p>
        </div>

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {/* Audience Switcher (hidden if Client View) */}
          {userRole !== 'client' && (
            <div className="grid w-full grid-cols-2 border border-slate-200 bg-slate-50 p-0.5 text-xs sm:flex sm:w-auto">
              <button
                type="button"
                onClick={() => handleSwitchAudience('phoenix')}
                className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 px-2.5 py-1.5 font-medium sm:min-h-0 sm:px-3 ${
                  audience === 'phoenix'
                    ? 'bg-[#0098A1] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">Phoenix Contact</span>
                <span className="hidden sm:inline">Gửi Công ty Phoenix Contact</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchAudience('bgd')}
                className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 px-2.5 py-1.5 font-medium sm:min-h-0 sm:px-3 ${
                  audience === 'bgd'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">BGĐ TONA</span>
                <span className="hidden sm:inline">Báo cáo Ban Giám đốc TONA</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={handleCopyReport}
              className="inline-flex h-10 items-center justify-center gap-1.5 border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:h-9"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Đã sao chép!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-500" />
                  Copy Email / Zalo
                </>
              )}
            </button>

            <button
              type="button"
              disabled={exportingPng}
              onClick={async () => {
                setExportingPng(true);
                try {
                  await exportReportSummaryPng(
                    {
                      audienceLabel:
                        audience === 'bgd'
                          ? 'BÁO CÁO BAN GIÁM ĐỐC · TONA CORP'
                          : phoenixLang === 'bilingual'
                          ? 'DAILY PROGRESS REPORT · PHOENIX CONTACT R&D'
                          : 'BÁO CÁO TIẾN ĐỘ NGÀY · PHOENIX CONTACT',
                      projectTitle: `${PROJECT_INFO.name} (6F OneHub Saigon)`,
                      siteAddress: PROJECT_INFO.site,
                      reportDay,
                      reportDateFull,
                      handoverDateFull,
                      daysRemaining,
                      authorName,
                      recipient: recipientEmail,
                      overallActualPct: metrics.overallActual,
                      overallPlannedPct: metrics.overallPlanned,
                      areaWeightedPct: metrics.areaWeightedZonePct,
                      manpowerArch: matchedLog?.manpowerArch ?? 0,
                      manpowerMe: matchedLog?.manpowerMe ?? 0,
                      safetyStatus: matchedLog?.safetyStatus ?? 'An toàn',
                      sdwApproved: state.sdwDrawings.filter((d) => d.status === 'approved').length,
                      sdwTotal: state.sdwDrawings.length,
                      openRfiCount: metrics.openRfis.length,
                      todaySummary,
                      tomorrowPlan,
                      blockersNote,
                      zones: state.zones,
                      photos: chosenPhotos.map((p) => p.photo),
                    },
                    `PXC_Zalo_${audience === 'bgd' ? 'BGD' : 'Phoenix'}_Ngay${reportDay}.png`
                  );
                } finally {
                  setExportingPng(false);
                }
              }}
              className="inline-flex h-10 items-center justify-center gap-1.5 border border-slate-900 bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 sm:h-9"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {exportingPng ? 'Đang tạo PNG...' : 'Ảnh Zalo (.PNG)'}
            </button>

            <button
              type="button"
              onClick={handleDownloadHtmlReport}
              className="inline-flex h-10 items-center justify-center gap-1.5 bg-[#0098A1] px-3.5 text-xs font-medium text-white hover:bg-[#007780] sm:h-9"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="sm:hidden">Tải A4 (PDF)</span>
              <span className="hidden sm:inline">Tải A4 HTML (In PDF)</span>
            </button>

            {onArchiveIssuedReport && canEditMasterData(userRole) && (
              <button
                type="button"
                onClick={() => {
                  const nowTime = new Date().toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  onArchiveIssuedReport({
                    dayNumber: reportDay,
                    dateLabel: reportDateFull,
                    audience,
                    language: audience === 'phoenix' ? phoenixLang : 'vi',
                    author: authorName,
                    recipient: recipientEmail,
                    overallActualPct: metrics.overallActual,
                    overallPlannedPct: metrics.overallPlanned,
                    areaWeightedPct: metrics.areaWeightedZonePct,
                    manpowerTotal,
                    todaySummary,
                    tomorrowPlan,
                    blockersNote,
                    photoCount: chosenPhotos.length + chosenAssets3D.length,
                    issuedAt: `${reportDateFull} ${nowTime}`,
                  });
                }}
                className="inline-flex h-10 items-center justify-center gap-1.5 border border-[#0098A1] bg-[#E6F6F7] px-3 text-xs font-semibold text-[#006B72] hover:bg-[#d4f0f2] sm:h-9"
              >
                <Archive className="h-3.5 w-3.5" />
                Lưu kỳ phát hành
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 2. Split Editor & Live A4 Executive Preview */}
      <section className="grid grid-cols-1 gap-4 sm:gap-6 xl:grid-cols-12">
        {/* Left: Report Editor & Photo Selector */}
        <div className="space-y-4 border border-slate-200 bg-white p-3.5 sm:p-5 xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              1. Tùy chỉnh Nội dung Báo cáo Ngày {reportDay}/60
            </h3>
            <button
              type="button"
              onClick={() => handleRefreshNarratives(audience)}
              className="inline-flex min-h-[36px] items-center gap-1 text-[11px] font-medium text-[#007780] hover:underline sm:min-h-0"
            >
              <RefreshCw className="h-3 w-3" />
              Đồng bộ từ công trường
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div>
              <label className="block font-medium text-slate-700">Ngày báo cáo (1..60)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={reportDay}
                onChange={(e) =>
                  setReportDay(Math.min(60, Math.max(1, Number(e.target.value) || 1)))
                }
                className="mt-1 h-10 w-full border border-slate-200 px-2.5 font-mono sm:h-8"
              />
            </div>

            {audience === 'phoenix' ? (
              <div>
                <label className="block font-medium text-slate-700">Ngôn ngữ bản gửi CĐT</label>
                <select
                  value={phoenixLang}
                  onChange={(e) => setPhoenixLang(e.target.value as PhoenixLang)}
                  className="mt-1 h-10 w-full border border-slate-200 bg-white px-2.5 sm:h-8"
                >
                  <option value="vi">Tiếng Việt chuẩn CĐT</option>
                  <option value="bilingual">Song ngữ Việt – Anh</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-medium text-slate-700">Mốc ngày dương lịch</label>
                <div className="mt-1 flex h-10 items-center border border-slate-200 bg-slate-50 px-2.5 font-mono text-slate-700 sm:h-8">
                  {reportDateFull}
                </div>
              </div>
            )}

            <div>
              <label className="block font-medium text-slate-700">Người lập báo cáo</label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="mt-1 h-10 w-full border border-slate-200 px-2.5 sm:h-8"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700">Đơn vị nhận</label>
              <input
                type="text"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                className="mt-1 h-10 w-full border border-slate-200 px-2.5 sm:h-8"
              />
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700">
                Công tác thi công đã thực hiện trong ngày
              </label>
              <textarea
                rows={4}
                value={todaySummary}
                onChange={(e) => setTodaySummary(e.target.value)}
                className="mt-1 w-full border border-slate-200 p-2.5 leading-relaxed focus:border-[#0098A1] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700">
                Kế hoạch triển khai ngày tiếp theo
              </label>
              <textarea
                rows={3}
                value={tomorrowPlan}
                onChange={(e) => setTomorrowPlan(e.target.value)}
                className="mt-1 w-full border border-slate-200 p-2.5 leading-relaxed focus:border-[#0098A1] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700">
                {audience === 'bgd'
                  ? 'Vướng mắc kỹ thuật / Cảnh báo vật tư Long-Lead (Nội bộ)'
                  : 'Điểm cần Công ty Phoenix Contact / BQL xác nhận'}
              </label>
              <textarea
                rows={3}
                value={blockersNote}
                onChange={(e) => setBlockersNote(e.target.value)}
                className="mt-1 w-full border border-slate-200 p-2.5 leading-relaxed focus:border-[#0098A1] focus:outline-none"
              />
            </div>
          </div>

          {/* Photo Selection Checklist */}
          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Camera className="h-3.5 w-3.5 text-[#0098A1]" />
                Chọn Ảnh hiện trạng công trường đính kèm ({chosenPhotos.length}/{allSitePhotos.length})
              </span>
            </div>

            <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {allSitePhotos.map(({ logDay, photo }) => {
                const checked = selectedPhotoIds.includes(photo.id);
                return (
                  <label
                    key={photo.id}
                    className={`flex cursor-pointer items-start gap-2.5 border p-2 transition-colors ${
                      checked
                        ? 'border-[#0098A1] bg-[#E6F6F7]/50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePhotoSelection(photo.id)}
                      className="mt-0.5 accent-[#0098A1]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900">{photo.caption}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        N{logDay} · {photo.zone} · {photo.isPlaceholder ? 'Minh họa' : 'Ảnh thực tế'}
                      </div>
                    </div>
                  </label>
                );
              })}

              {imageAssets3D.map((asset) => {
                const checked = selectedAssetIds.includes(asset.id);
                return (
                  <label
                    key={asset.id}
                    className={`flex cursor-pointer items-start gap-2.5 border p-2 transition-colors ${
                      checked
                        ? 'border-sky-500 bg-sky-50/50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAssetSelection(asset.id)}
                      className="mt-0.5 accent-sky-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900">
                        [Hồ sơ 3D] {asset.title}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {asset.kind === 'ai_render' ? 'Render AI' : 'Snapshot 3D'}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Live A4 Document Preview */}
        <div className="border border-slate-300 bg-white p-3.5 sm:p-6 xl:col-span-7">
          {/* Document Header */}
          <div className="flex flex-col items-start justify-between gap-3 border-b-2 border-[#0098A1] pb-4 sm:flex-row sm:flex-wrap sm:gap-4">
            <div>
              <div className="font-mono text-[11px] font-bold tracking-wider text-[#007780] uppercase">
                {audience === 'bgd'
                  ? 'BÁO CÁO ĐIỀU HÀNH BAN GIÁM ĐỐC · TONA CORP'
                  : phoenixLang === 'bilingual'
                  ? 'DAILY PROGRESS REPORT · PHOENIX CONTACT R&D CENTER'
                  : 'BÁO CÁO TIẾN ĐỘ THI CÔNG NGÀY · GỬI PHOENIX CONTACT'}
              </div>
              <h3 className="mt-1 text-base font-bold text-slate-900 sm:text-lg">
                {PROJECT_INFO.name} — Tầng 6 OneHub Saigon
              </h3>
              <p className="text-xs text-slate-500">
                Kính gửi: <strong className="text-slate-700">{recipientEmail}</strong> · Người lập:{' '}
                <strong className="text-slate-700">{authorName}</strong>
              </p>
            </div>
            <div className="text-left font-mono text-xs sm:text-right">
              <div className="font-bold text-slate-900">
                Ngày {reportDay}/60 · {reportDateFull}
              </div>
              <div className="mt-0.5 font-semibold text-[#007780]">
                Bàn giao cuối: {handoverDateFull}
              </div>
              <div className="text-[11px] text-slate-500">Còn {daysRemaining} ngày</div>
            </div>
          </div>

          {/* 4-Metric Report Strip */}
          <div className="mt-4 grid grid-cols-2 divide-x divide-y divide-slate-200 border border-slate-200 sm:grid-cols-4 sm:divide-y-0">
            <div className="p-3">
              <div className="text-[11px] text-slate-500">
                Tiến độ 60 ngày {audience === 'phoenix' && phoenixLang === 'bilingual' ? '/ Overall' : ''}
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                {metrics.overallActual}%
              </div>
              <div className="font-mono text-[11px] text-slate-600">
                KH {metrics.overallPlanned}% ({scheduleDelta >= 0 ? `+${scheduleDelta}%` : `${scheduleDelta}%`})
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">Mặt bằng 16 khu (A-02)</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#007780]">
                {metrics.areaWeightedZonePct}%
              </div>
              <div className="font-mono text-[11px] text-slate-600">{PROJECT_INFO.netAreaM2} m²</div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">Quân số &amp; HSE</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-xl font-bold text-slate-900">
                <HardHat className="h-4 w-4 text-[#0098A1]" />
                {manpowerTotal}
              </div>
              <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <ShieldCheck className="h-3 w-3" />
                {matchedLog?.safetyStatus ?? 'An toàn'}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11px] text-slate-500">SDW duyệt &amp; RFI</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                {state.sdwDrawings.filter((d) => d.status === 'approved').length}/
                {state.sdwDrawings.length}
              </div>
              <div className="font-mono text-[11px] text-red-700">
                {metrics.openRfis.length} RFI theo dõi
              </div>
            </div>
          </div>

          {/* Narratives */}
          <div className="mt-5 space-y-4 text-xs">
            <div>
              <h4 className="border-b border-slate-200 pb-1 font-bold text-[#007780] uppercase">
                1. Công tác thi công hôm nay{' '}
                {audience === 'phoenix' && phoenixLang === 'bilingual' ? '/ Today Completed Work' : ''}
              </h4>
              <p className="mt-2 whitespace-pre-line bg-slate-50 p-3 leading-relaxed text-slate-800 border border-slate-200">
                {todaySummary}
              </p>
            </div>

            <div>
              <h4 className="border-b border-slate-200 pb-1 font-bold text-[#007780] uppercase">
                2. Kế hoạch ngày tiếp theo{' '}
                {audience === 'phoenix' && phoenixLang === 'bilingual' ? '/ Tomorrow Plan' : ''}
              </h4>
              <p className="mt-2 whitespace-pre-line bg-slate-50 p-3 leading-relaxed text-slate-800 border border-slate-200">
                {tomorrowPlan}
              </p>
            </div>

            <div>
              <h4 className="border-b border-slate-200 pb-1 font-bold text-[#007780] uppercase">
                3.{' '}
                {audience === 'bgd'
                  ? 'Vướng mắc kỹ thuật & vật tư Long-Lead (Nội bộ)'
                  : 'Điểm cần Phoenix Contact / BQL phối hợp xác nhận'}
              </h4>
              <p className="mt-2 whitespace-pre-line bg-amber-50/60 p-3 leading-relaxed text-slate-800 border border-amber-200">
                {blockersNote}
              </p>
            </div>

            {/* Compact 16-Zone Summary Table */}
            <div>
              <h4 className="border-b border-slate-200 pb-1 font-bold text-[#007780] uppercase">
                4. Tiến độ Chi tiết 16 Khu vực (Mặt bằng A-02)
              </h4>
              <div className="mt-2 overflow-x-auto border border-slate-200">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 uppercase">
                      <th className="px-2.5 py-1.5">Mã</th>
                      <th className="px-2.5 py-1.5">Khu vực</th>
                      <th className="px-2 py-1.5 text-right">DT</th>
                      <th className="px-2 py-1.5 text-right">Vách</th>
                      <th className="px-2 py-1.5 text-right">M&amp;E</th>
                      <th className="px-2 py-1.5 text-right">Trần</th>
                      <th className="px-2 py-1.5 text-right">Sàn</th>
                      <th className="px-2.5 py-1.5 text-right">Tổng %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {state.zones.map((z) => (
                      <tr key={z.id}>
                        <td className="px-2.5 py-1 font-mono font-semibold text-[#007780]">
                          {z.code}
                        </td>
                        <td className="px-2.5 py-1 font-medium text-slate-900">{z.name}</td>
                        <td className="px-2 py-1 text-right font-mono text-slate-500">
                          {z.areaM2}m²
                        </td>
                        <td className="px-2 py-1 text-right font-mono text-slate-600">
                          {z.tradeProgress.partition}%
                        </td>
                        <td className="px-2 py-1 text-right font-mono text-slate-600">
                          {z.tradeProgress.mepRough}%
                        </td>
                        <td className="px-2 py-1 text-right font-mono text-slate-600">
                          {z.tradeProgress.ceiling}%
                        </td>
                        <td className="px-2 py-1 text-right font-mono text-slate-600">
                          {z.tradeProgress.flooring}%
                        </td>
                        <td className="px-2.5 py-1 text-right font-mono font-bold text-slate-900">
                          {z.progress}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selected Photos & 3D Renders */}
            {(chosenPhotos.length > 0 || chosenAssets3D.length > 0) && (
              <div>
                <h4 className="border-b border-slate-200 pb-1 font-bold text-[#007780] uppercase">
                  5. Hình ảnh Hiện trạng Công trường đính kèm ({chosenPhotos.length + chosenAssets3D.length})
                </h4>
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {chosenPhotos.map(({ photo }) => (
                    <div key={photo.id} className="border border-slate-200 bg-white">
                      <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                        {photo.url ? (
                          <img
                            src={photo.url}
                            alt={photo.caption}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <SitePhotoPlaceholderVisual
                            variant={photo.placeholderVariant ?? 'partition'}
                            zone={photo.zone}
                            capturedAt={photo.capturedAt}
                          />
                        )}
                      </div>
                      <div className="border-t border-slate-100 p-2">
                        <div className="text-[11px] font-semibold text-slate-900">
                          {photo.caption}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                          {photo.zone} · {photo.capturedAt}
                        </div>
                      </div>
                    </div>
                  ))}

                  {chosenAssets3D.map((asset) => (
                    <div key={asset.id} className="border border-slate-200 bg-white">
                      <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100">
                        <img
                          src={asset.mediaUrl}
                          alt={asset.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="border-t border-slate-100 p-2">
                        <div className="text-[11px] font-semibold text-[#007780]">
                          [Hồ sơ 3D] {asset.title}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. Issued Report History Archive */}
      <section className="border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 shrink-0 text-[#0098A1]" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Lịch sử các kỳ Báo cáo Đã phát hành (Ban Giám đốc &amp; Phoenix Contact)
              </h3>
              <p className="text-xs text-slate-500">
                Bấm &ldquo;Xem lại&rdquo; để nạp nội dung của kỳ báo cáo trước lên khung xem trước và tải lại file
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-500">
            {(state.issuedReports ?? []).filter((r) =>
              userRole === 'client' ? r.audience === 'phoenix' : true
            ).length}{' '}
            kỳ đã lưu
          </span>
        </div>

        {(state.issuedReports ?? []).filter((r) =>
          userRole === 'client' ? r.audience === 'phoenix' : true
        ).length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Chưa có kỳ báo cáo nào được lưu. Sử dụng <strong>Chốt ca 17h00</strong> hoặc bấm{' '}
            <strong>Lưu kỳ phát hành</strong> ở trên để lưu lại lịch sử từng ngày.
          </div>
        ) : (
          <>
            {/* Mobile History Cards */}
            <div className="divide-y divide-slate-200 md:hidden">
              {(state.issuedReports ?? [])
                .filter((r) => (userRole === 'client' ? r.audience === 'phoenix' : true))
                .map((rep) => (
                  <div key={`m-${rep.id}`} className="space-y-2.5 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900">
                        N{rep.dayNumber} · {rep.dateLabel}
                      </span>
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-semibold ${
                          rep.audience === 'bgd'
                            ? 'bg-slate-900 text-white'
                            : 'bg-[#E6F6F7] text-[#007780]'
                        }`}
                      >
                        {rep.audience === 'bgd' ? 'Ban Giám đốc TONA' : 'Phoenix Contact'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 border border-slate-100 bg-slate-50 p-2 font-mono text-[11px]">
                      <div>
                        <div className="text-slate-400">WBS</div>
                        <div className="font-semibold text-slate-900">
                          {rep.overallActualPct}%{' '}
                          <span className="font-normal text-slate-400">
                            (KH {rep.overallPlannedPct}%)
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">A-02</div>
                        <div className="font-semibold text-[#007780]">{rep.areaWeightedPct}%</div>
                      </div>
                      <div>
                        <div className="text-slate-400">NS / Ảnh</div>
                        <div className="font-semibold text-slate-700">
                          {rep.manpowerTotal} · {rep.photoCount} ảnh
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500">
                        {rep.issuedAt} · {rep.author}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAudience(rep.audience);
                          setReportDay(rep.dayNumber);
                          setAuthorName(rep.author);
                          setRecipientEmail(rep.recipient);
                          setTodaySummary(rep.todaySummary);
                          setTomorrowPlan(rep.tomorrowPlan);
                          setBlockersNote(rep.blockersNote);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex h-9 items-center border border-[#0098A1] bg-[#E6F6F7] px-3 text-xs font-semibold text-[#007780] active:bg-[#d5eff1]"
                      >
                        Xem lại
                      </button>
                    </div>
                  </div>
                ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <th className="px-4 py-2.5">Ngày</th>
                    <th className="px-4 py-2.5">Đối tượng nhận</th>
                    <th className="px-3 py-2.5 text-right">Tiến độ WBS</th>
                    <th className="px-3 py-2.5 text-right">Mặt bằng A-02</th>
                    <th className="px-3 py-2.5 text-right">Quân số</th>
                    <th className="px-3 py-2.5 text-right">Ảnh</th>
                    <th className="px-4 py-2.5">Thời điểm phát hành</th>
                    <th className="px-4 py-2.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(state.issuedReports ?? [])
                    .filter((r) => (userRole === 'client' ? r.audience === 'phoenix' : true))
                    .map((rep) => (
                      <tr key={rep.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                          N{rep.dayNumber} · {rep.dateLabel}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-semibold ${
                              rep.audience === 'bgd'
                                ? 'bg-slate-900 text-white'
                                : 'bg-[#E6F6F7] text-[#007780]'
                            }`}
                          >
                            {rep.audience === 'bgd' ? 'Ban Giám đốc TONA' : 'Phoenix Contact'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-800">
                          {rep.overallActualPct}%{' '}
                          <span className="font-normal text-slate-400">
                            (KH {rep.overallPlannedPct}%)
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#007780]">
                          {rep.areaWeightedPct}%
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-700">
                          {rep.manpowerTotal}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-slate-600">
                          {rep.photoCount}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                          {rep.issuedAt} · {rep.author}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setAudience(rep.audience);
                              setReportDay(rep.dayNumber);
                              setAuthorName(rep.author);
                              setRecipientEmail(rep.recipient);
                              setTodaySummary(rep.todaySummary);
                              setTomorrowPlan(rep.tomorrowPlan);
                              setBlockersNote(rep.blockersNote);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="font-semibold text-[#007780] hover:underline"
                          >
                            Xem lại
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
