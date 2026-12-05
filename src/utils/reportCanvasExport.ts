import { FloorZone, SitePhoto } from '../types';

export interface ReportSnapshotImageParams {
  audienceLabel: string;
  projectTitle: string;
  siteAddress: string;
  reportDay: number;
  reportDateFull: string;
  handoverDateFull: string;
  daysRemaining: number;
  authorName: string;
  recipient: string;
  overallActualPct: number;
  overallPlannedPct: number;
  areaWeightedPct: number;
  manpowerArch: number;
  manpowerMe: number;
  safetyStatus: string;
  sdwApproved: number;
  sdwTotal: number;
  openRfiCount: number;
  todaySummary: string;
  tomorrowPlan: string;
  blockersNote: string;
  zones: FloorZone[];
  photos: SitePhoto[];
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const paragraphs = text
    .split('\n')
    .map((p) => p.trim())
    .filter(Boolean);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
        if (lines.length >= maxLines) break;
      } else {
        current = test;
      }
    }
    if (lines.length >= maxLines) break;
    if (current) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  return lines.slice(0, maxLines);
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Generates a crisp 1200px-wide PNG one-pager optimized for instant Zalo / Mobile Executive sharing.
 */
export async function exportReportSummaryPng(
  params: ReportSnapshotImageParams,
  filename: string
): Promise<void> {
  const width = 1200;
  const realPhotos = params.photos.filter((p) => Boolean(p.url)).slice(0, 4);
  const hasPhotos = params.photos.length > 0;
  const height = hasPhotos ? 1680 : 1320;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, width, height);

  // Outer card
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(28, 28, width - 56, height - 56);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, width - 56, height - 56);

  // Header band
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(28, 28, width - 56, 126);
  ctx.fillStyle = '#0098A1';
  ctx.fillRect(28, 150, width - 56, 6);

  ctx.fillStyle = '#5EEAD4';
  ctx.font = '700 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(params.audienceLabel.toUpperCase(), 56, 62);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(params.projectTitle, 56, 98);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '400 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${params.siteAddress}  ·  Kính gửi: ${params.recipient}`, 56, 128);

  // Right header badge
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`NGÀY ${params.reportDay}/60 · ${params.reportDateFull}`, width - 56, 74);

  ctx.fillStyle = '#5EEAD4';
  ctx.font = '600 15px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `Bàn giao: ${params.handoverDateFull} (Còn ${params.daysRemaining} ngày)`,
    width - 56,
    104
  );

  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Người lập: ${params.authorName}`, width - 56, 130);
  ctx.textAlign = 'left';

  // 4 KPI Boxes
  const kpiY = 180;
  const kpiW = (width - 112 - 36) / 4;
  const delta = params.overallActualPct - params.overallPlannedPct;
  const kpis = [
    {
      label: 'TIẾN ĐỘ 60 NGÀY',
      value: `${params.overallActualPct}%`,
      sub: `KH ${params.overallPlannedPct}% (${delta >= 0 ? `+${delta}%` : `${delta}%`})`,
      accent: '#0F172A',
    },
    {
      label: 'MẶT BẰNG 16 KHU (A-02)',
      value: `${params.areaWeightedPct}%`,
      sub: 'Đồng bộ 8 công tác / 761.5 m²',
      accent: '#007780',
    },
    {
      label: 'QUÂN SỐ & HSE',
      value: `${params.manpowerArch + params.manpowerMe} NS`,
      sub: `${params.manpowerArch} KT · ${params.manpowerMe} M&E · ${params.safetyStatus}`,
      accent: '#15803D',
    },
    {
      label: 'HỒ SƠ SDW & RFI',
      value: `${params.sdwApproved}/${params.sdwTotal}`,
      sub: `${params.openRfiCount} RFI đang theo dõi`,
      accent: params.openRfiCount > 0 ? '#B91C1C' : '#0F172A',
    },
  ];

  kpis.forEach((k, idx) => {
    const x = 56 + idx * (kpiW + 12);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(x, kpiY, kpiW, 108);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, kpiY, kpiW, 108);

    ctx.fillStyle = '#64748B';
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.label, x + 16, kpiY + 28);

    ctx.fillStyle = k.accent;
    ctx.font = '700 32px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(k.value, x + 16, kpiY + 68);

    ctx.fillStyle = '#475569';
    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(k.sub, x + 16, kpiY + 94);
  });

  // Two Columns: Left (Today + Tomorrow + Blockers), Right (Top 10 Zones Progress)
  const bodyY = 314;
  const leftW = 630;
  const rightX = 56 + leftW + 24;
  const rightW = width - 56 - rightX;

  const drawTextPanel = (
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    body: string,
    bgColor: string,
    borderColor: string
  ) => {
    ctx.fillStyle = bgColor;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = '#007780';
    ctx.font = '700 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(title, x + 16, y + 26);

    ctx.fillStyle = '#1E293B';
    ctx.font = '400 15px system-ui, -apple-system, sans-serif';
    const lines = wrapLines(ctx, body, w - 32, Math.floor((h - 46) / 22));
    lines.forEach((line, i) => {
      ctx.fillText(line, x + 16, y + 54 + i * 22);
    });
  };

  drawTextPanel(
    56,
    bodyY,
    leftW,
    220,
    '1. CÔNG TÁC THI CÔNG ĐÃ THỰC HIỆN HÔM NAY',
    params.todaySummary,
    '#FFFFFF',
    '#CBD5E1'
  );
  drawTextPanel(
    56,
    bodyY + 236,
    leftW,
    185,
    '2. KẾ HOẠCH TRIỂN KHAI NGÀY TIẾP THEO',
    params.tomorrowPlan,
    '#FFFFFF',
    '#CBD5E1'
  );
  drawTextPanel(
    56,
    bodyY + 437,
    leftW,
    170,
    '3. ĐIỂM NGHẼN & ĐỀ XUẤT PHỐI HỢP',
    params.blockersNote,
    '#FFFBEB',
    '#FDE68A'
  );

  // Right column: Top 11 Zones Progress
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(rightX, bodyY, rightW, 607);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(rightX, bodyY, rightW, 607);

  ctx.fillStyle = '#007780';
  ctx.font = '700 14px system-ui, -apple-system, sans-serif';
  ctx.fillText('4. TIẾN ĐỘ KHU VỰC TRỌNG ĐIỂM (A-02)', rightX + 16, bodyY + 26);

  const sortedZones = [...params.zones]
    .sort((a, b) => b.areaM2 - a.areaM2)
    .slice(0, 12);
  sortedZones.forEach((z, idx) => {
    const rowY = bodyY + 52 + idx * 45;
    ctx.fillStyle = '#0F172A';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${z.code} ${z.name}`, rightX + 16, rowY + 12);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#007780';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`${z.progress}%`, rightX + rightW - 16, rowY + 12);
    ctx.textAlign = 'left';

    // Bar
    const barW = rightW - 32;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(rightX + 16, rowY + 20, barW, 10);
    ctx.fillStyle = z.progress >= 75 ? '#059669' : z.progress >= 40 ? '#0098A1' : '#D97706';
    ctx.fillRect(rightX + 16, rowY + 20, Math.round((barW * z.progress) / 100), 10);
  });

  // Photos Row at Bottom if any
  if (hasPhotos) {
    const photoSecY = 948;
    ctx.fillStyle = '#007780';
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `5. HÌNH ẢNH HIỆN TRẠNG CÔNG TRƯỜNG (${params.photos.slice(0, 4).length} ẢNH TIÊU BIỂU)`,
      56,
      photoSecY + 16
    );

    const cards = params.photos.slice(0, 4);
    const cardW = (width - 112 - 36) / 4;
    const loadedImgs = await Promise.all(
      realPhotos.map((p) => (p.url ? loadImageElement(p.url) : Promise.resolve(null)))
    );

    cards.forEach((ph, idx) => {
      const cx = 56 + idx * (cardW + 12);
      const cy = photoSecY + 32;
      const cardH = 310;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx, cy, cardW, cardH);
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(cx, cy, cardW, cardH);

      const imgAreaH = 210;
      const realIdx = realPhotos.findIndex((rp) => rp.id === ph.id);
      const imgEl = realIdx >= 0 ? loadedImgs[realIdx] : null;

      if (imgEl) {
        // Cover crop draw
        const scale = Math.max(cardW / imgEl.width, imgAreaH / imgEl.height);
        const sw = cardW / scale;
        const sh = imgAreaH / scale;
        const sx = (imgEl.width - sw) / 2;
        const sy = (imgEl.height - sh) / 2;
        ctx.drawImage(imgEl, sx, sy, sw, sh, cx, cy, cardW, imgAreaH);
      } else {
        ctx.fillStyle = '#EEF2F6';
        ctx.fillRect(cx, cy, cardW, imgAreaH);
        ctx.strokeStyle = '#0098A1';
        ctx.strokeRect(cx + 14, cy + 28, cardW - 28, imgAreaH - 56);
        ctx.fillStyle = '#007780';
        ctx.textAlign = 'center';
        ctx.font = '700 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(ph.zone.toUpperCase(), cx + cardW / 2, cy + 98);
        ctx.fillStyle = '#64748B';
        ctx.font = '400 12px system-ui, -apple-system, sans-serif';
        ctx.fillText('Ảnh hiện trạng công trường', cx + cardW / 2, cy + 124);
        ctx.textAlign = 'left';
      }

      ctx.fillStyle = '#0F172A';
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      const capLines = wrapLines(ctx, ph.caption, cardW - 20, 2);
      capLines.forEach((l, li) => {
        ctx.fillText(l, cx + 10, cy + imgAreaH + 24 + li * 18);
      });

      ctx.fillStyle = '#64748B';
      ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(`${ph.zone} · ${ph.capturedAt}`, cx + 10, cy + cardH - 16);
    });
  }

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '500 13px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Công ty CP Đầu tư TONA (TONA CORP) · PXC Control — Trung tâm R&D Phoenix Contact',
    56,
    height - 48
  );

  // Trigger download
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
