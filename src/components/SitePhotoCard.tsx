import React from 'react';
import { Camera, Maximize2, Trash2 } from 'lucide-react';
import { SitePhoto, SitePhotoVariant } from '../types';

export const PLACEHOLDER_VARIANT_LABELS: Record<SitePhotoVariant, string> = {
  partition: 'Khung vách thạch cao / Tca',
  mep: 'Máng cáp & Trunking M&E',
  hvac: 'Ống gió ACMV & Quạt hút',
  esd_floor: 'Mặt bằng sàn ESD F04',
  demolition: 'Phá dỡ & Định vị tim trục',
};

export interface SitePhotoWatermark {
  zoneLabel: string;
  dateLabel: string;
  commander?: string;
}

/**
 * Compresses a browser image File to a lightweight JPEG data URL
 * and optionally stamps an engineering field watermark bar at the bottom.
 */
export function compressSitePhotoFile(
  file: File,
  watermark?: SitePhotoWatermark
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'));
      img.onload = () => {
        const maxSide = 960;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.round((height * maxSide) / width);
            width = maxSide;
          } else {
            width = Math.round((width * maxSide) / height);
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        if (watermark && width >= 240) {
          const barH = Math.max(24, Math.round(height * 0.065));
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.fillRect(0, height - barH, width, barH);

          // Accent stripe
          ctx.fillStyle = '#0098A1';
          ctx.fillRect(0, height - barH, 4, barH);

          const fontSize = Math.max(10, Math.round(barH * 0.44));
          ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          ctx.textBaseline = 'middle';
          const textY = height - barH / 2;

          ctx.fillStyle = '#F8FAFC';
          ctx.textAlign = 'left';
          ctx.fillText(`PXC-6F · ${watermark.zoneLabel}`, 12, textY);

          ctx.fillStyle = '#CBD5E1';
          ctx.textAlign = 'right';
          const rightStamp = `${watermark.dateLabel} · CHT ${watermark.commander ?? 'Trần Anh Phương'}`;
          ctx.fillText(rightStamp, width - 10, textY);
        }

        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface PlaceholderSvgProps {
  variant: SitePhotoVariant;
  zone: string;
  capturedAt: string;
  large?: boolean;
}

export const SitePhotoPlaceholderVisual: React.FC<PlaceholderSvgProps> = ({
  variant,
  zone,
  capturedAt,
  large = false,
}) => {
  return (
    <svg
      viewBox="0 0 320 200"
      className="h-full w-full bg-[#EEF2F6] object-cover"
      aria-label={`Ảnh hiện trạng placeholder: ${PLACEHOLDER_VARIANT_LABELS[variant]}`}
    >
      {/* Subtle architectural perspective grid */}
      <defs>
        <pattern id={`grid-${variant}`} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#DCE3EC" strokeWidth="0.7" />
        </pattern>
      </defs>
      <rect width="320" height="200" fill={`url(#grid-${variant})`} />

      {/* Floor horizon & slab lines */}
      <polygon points="0,152 320,152 320,200 0,200" fill="#E2E8F0" />
      <line x1="0" y1="152" x2="320" y2="152" stroke="#94A3B8" strokeWidth="1" />
      <line x1="0" y1="36" x2="320" y2="36" stroke="#CBD5E1" strokeWidth="1" strokeDasharray="4 3" />

      {/* Variant-specific site scene */}
      {variant === 'partition' && (
        <g stroke="#334155" fill="none">
          <rect x="44" y="36" width="232" height="116" strokeWidth="1.4" fill="#F8FAFC" fillOpacity="0.65" />
          {[76, 108, 140, 172, 204, 236].map((x) => (
            <line key={x} x1={x} y1="36" x2={x} y2="152" stroke="#64748B" strokeWidth="1.2" />
          ))}
          <rect x="140" y="36" width="96" height="116" fill="#0098A1" fillOpacity="0.12" stroke="#007780" strokeWidth="1.4" />
          <line x1="44" y1="94" x2="276" y2="94" stroke="#94A3B8" strokeWidth="0.9" strokeDasharray="3 3" />
          <text x="188" y="99" textAnchor="middle" className="fill-[#007780] font-mono text-[9px] font-semibold">
            VÁCH Tca · BÔNG KHOÁNG
          </text>
        </g>
      )}

      {variant === 'mep' && (
        <g>
          {/* Ceiling cable trays */}
          <rect x="28" y="48" width="264" height="14" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
          <rect x="28" y="68" width="264" height="10" fill="#E6F6F7" stroke="#0098A1" strokeWidth="1.2" />
          {[56, 112, 168, 224, 268].map((x) => (
            <line key={x} x1={x} y1="20" x2={x} y2="78" stroke="#64748B" strokeWidth="1" />
          ))}
          {/* Floor trunking trenches */}
          <polygon points="75,152 105,152 60,198 15,198" fill="#0098A1" fillOpacity="0.22" stroke="#007780" strokeWidth="1.2" />
          <polygon points="215,152 240,152 285,198 245,198" fill="#475569" fillOpacity="0.18" stroke="#334155" strokeWidth="1.2" />
          <text x="160" y="122" textAnchor="middle" className="fill-slate-600 font-mono text-[9px] font-semibold">
            CABLE TRAY + TRUNKING 150×30
          </text>
        </g>
      )}

      {variant === 'hvac' && (
        <g>
          <rect x="30" y="52" width="180" height="28" fill="#E2E8F0" stroke="#334155" strokeWidth="1.3" />
          <line x1="30" y1="52" x2="210" y2="80" stroke="#94A3B8" strokeWidth="0.9" />
          <line x1="210" y1="52" x2="30" y2="80" stroke="#94A3B8" strokeWidth="0.9" />
          <circle cx="248" cy="66" r="20" fill="#E6F6F7" stroke="#007780" strokeWidth="1.5" />
          <circle cx="248" cy="66" r="7" fill="#0098A1" fillOpacity="0.3" stroke="#007780" strokeWidth="1" />
          <rect x="92" y="102" width="110" height="36" fill="#FFFFFF" stroke="#475569" strokeWidth="1.2" />
          <line x1="104" y1="126" x2="190" y2="126" stroke="#0098A1" strokeWidth="1.5" />
          <text x="147" y="118" textAnchor="middle" className="fill-slate-700 font-mono text-[9px] font-semibold">
            IDU / EAF-6F
          </text>
        </g>
      )}

      {variant === 'esd_floor' && (
        <g>
          {/* Copper grounding grid in perspective */}
          <polygon points="36,152 284,152 310,196 10,196" fill="#CCFBF1" fillOpacity="0.45" stroke="#007780" strokeWidth="1.2" />
          {[96, 160, 224].map((x) => (
            <line key={x} x1={x} y1="152" x2={x + (x - 160) * 0.28} y2="196" stroke="#D97706" strokeWidth="1.4" />
          ))}
          <line x1="23" y1="174" x2="297" y2="174" stroke="#D97706" strokeWidth="1.4" />
          <rect x="108" y="64" width="104" height="58" fill="#FFFFFF" stroke="#0098A1" strokeWidth="1.2" />
          <text x="160" y="90" textAnchor="middle" className="fill-[#007780] font-mono text-[10px] font-semibold">
            SÀN ESD F04
          </text>
          <text x="160" y="105" textAnchor="middle" className="fill-slate-500 font-mono text-[8px]">
            TIẾP ĐỊA BĂNG ĐỒNG EPA
          </text>
        </g>
      )}

      {variant === 'demolition' && (
        <g>
          {/* Laser layout lines */}
          <line x1="160" y1="36" x2="160" y2="196" stroke="#DC2626" strokeWidth="1.1" strokeDasharray="5 3" />
          <line x1="20" y1="112" x2="300" y2="112" stroke="#DC2626" strokeWidth="1.1" strokeDasharray="5 3" />
          <circle cx="160" cy="112" r="14" fill="none" stroke="#DC2626" strokeWidth="1.2" />
          <rect x="46" y="70" width="44" height="82" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
          <rect x="230" y="70" width="44" height="82" fill="#CBD5E1" stroke="#475569" strokeWidth="1.2" />
          <text x="160" y="142" textAnchor="middle" className="fill-slate-700 font-mono text-[9px] font-semibold">
            ĐỊNH VỊ TIM TRỤC TẦNG 6
          </text>
        </g>
      )}

      {/* Viewfinder corner brackets */}
      <g stroke="#0F172A" strokeWidth="1.2" strokeOpacity="0.45" fill="none">
        <path d="M 12 22 L 12 12 L 22 12" />
        <path d="M 298 12 L 308 12 L 308 22" />
        <path d="M 12 178 L 12 188 L 22 188" />
        <path d="M 298 188 L 308 188 L 308 178" />
      </g>

      {/* Top metadata stamp */}
      <text
        x="18"
        y="25"
        className="fill-slate-600 font-mono text-[8.5px] font-semibold"
      >
        PXC-6F · {zone.toUpperCase()}
      </text>
      <text
        x="302"
        y="25"
        textAnchor="end"
        className="fill-slate-500 font-mono text-[8.5px]"
      >
        {capturedAt}
      </text>

      {large && (
        <text
          x="160"
          y="186"
          textAnchor="middle"
          className="fill-slate-500 font-mono text-[8px]"
        >
          ẢNH MINH HỌA HIỆN TRẠNG (PLACEHOLDER) · CÓ THỂ THAY BẰNG ẢNH CHỤP THỰC TẾ
        </text>
      )}
    </svg>
  );
};

interface SitePhotoCardProps {
  photo: SitePhoto;
  onPreview: (photo: SitePhoto) => void;
  onRemove?: (photoId: string) => void;
}

export const SitePhotoCard: React.FC<SitePhotoCardProps> = ({
  photo,
  onPreview,
  onRemove,
}) => {
  return (
    <div className="group relative flex flex-col overflow-hidden border border-slate-200 bg-white">
      <button
        type="button"
        onClick={() => onPreview(photo)}
        className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 text-left focus:outline-none"
      >
        {photo.url ? (
          <img
            src={photo.url}
            alt={photo.caption}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <SitePhotoPlaceholderVisual
            variant={photo.placeholderVariant ?? 'partition'}
            zone={photo.zone}
            capturedAt={photo.capturedAt}
          />
        )}

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-900/0 transition-colors group-hover:bg-slate-900/20">
          <span className="flex h-7 w-7 items-center justify-center bg-white/95 text-slate-800 opacity-0 transition-opacity group-hover:opacity-100">
            <Maximize2 className="h-3.5 w-3.5" />
          </span>
        </div>
      </button>

      <div className="flex items-start justify-between gap-2 border-t border-slate-100 px-2.5 py-2">
        <div className="min-w-0">
          <div className="truncate text-[11px] font-medium text-slate-800" title={photo.caption}>
            {photo.caption}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-slate-400">
            <Camera className="h-2.5 w-2.5 shrink-0" />
            <span className="truncate">{photo.zone}</span>
            <span>·</span>
            <span>{photo.isPlaceholder ? 'Placeholder' : photo.capturedAt}</span>
          </div>
        </div>

        {onRemove && (
          <button
            type="button"
            onClick={() => onRemove(photo.id)}
            className="shrink-0 p-1 text-slate-400 hover:text-red-600"
            title="Xóa ảnh đính kèm"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
