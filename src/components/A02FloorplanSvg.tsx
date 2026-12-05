import React, { useRef } from 'react';
import { FLOORPLATE_META } from '../data/pxcProjectData';
import { FloorZone, PinnedSitePhoto } from '../types';
import { findZoneAtSvgPoint, svgToMeters } from '../utils/siteSync';

interface A02FloorplanSvgProps {
  zones: FloorZone[];
  selectedZoneId: string;
  onSelectZone: (zoneId: string) => void;
  colorMode?: 'category' | 'progress';
  rfiMap?: Record<string, { total: number; critical: number }>;
  photoMap?: Record<string, number>;
  pinnedPhotos?: PinnedSitePhoto[];
  selectedPhotoId?: string | null;
  onSelectPhotoPin?: (pin: PinnedSitePhoto) => void;
  pinPlacementMode?: boolean;
  draftPin?: { x: number; y: number } | null;
  onPlacePin?: (svgX: number, svgY: number, zone?: FloorZone) => void;
}

function getZoneFill(zone: FloorZone, isSelected: boolean, colorMode: 'category' | 'progress') {
  if (colorMode === 'progress') {
    if (zone.progress >= 90) return isSelected ? '#A7F3D0' : '#D1FAE5';
    if (zone.progress >= 60) return isSelected ? '#99F6E4' : '#CCFBF1';
    if (zone.progress >= 35) return isSelected ? '#FDE68A' : '#FEF3C7';
    return isSelected ? '#FECACA' : '#FEE2E2';
  }
  switch (zone.category) {
    case 'lab':
      return isSelected ? '#99F6E4' : '#E6FFFA';
    case 'meeting':
      return isSelected ? '#BAE6FD' : '#EFF6FF';
    case 'office':
      return isSelected ? '#CBD5E1' : '#F8FAFC';
    case 'support':
    default:
      return isSelected ? '#FDE68A' : '#FFFBEB';
  }
}

export const A02FloorplanSvg: React.FC<A02FloorplanSvgProps> = ({
  zones,
  selectedZoneId,
  onSelectZone,
  colorMode = 'category',
  rfiMap,
  photoMap,
  pinnedPhotos = [],
  selectedPhotoId = null,
  onSelectPhotoPin,
  pinPlacementMode = false,
  draftPin = null,
  onPlacePin,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { svgOriginX, svgOriginY, svgScalePxPerM, columnX, columnXLabels, columnZ, columnZLabels, coreBlocksM } =
    FLOORPLATE_META;

  const toX = (m: number) => svgOriginX + m * svgScalePxPerM;
  const toY = (m: number) => svgOriginY + m * svgScalePxPerM;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!pinPlacementMode || !onPlacePin || !svgRef.current) return;
    const ctm = svgRef.current.getScreenCTM();
    if (!ctm) return;
    const pt = svgRef.current.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const mapped = pt.matrixTransform(ctm.inverse());
    const clampedX = Math.max(22, Math.min(898, Math.round(mapped.x)));
    const clampedY = Math.max(18, Math.min(582, Math.round(mapped.y)));
    const matchedZone = findZoneAtSvgPoint(zones, clampedX, clampedY);
    onPlacePin(clampedX, clampedY, matchedZone);
  };

  const draftMeters = draftPin ? svgToMeters(draftPin.x, draftPin.y) : null;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 920 612"
      onClick={handleSvgClick}
      className={`h-auto w-full border border-slate-200 bg-white select-none ${
        pinPlacementMode ? 'cursor-crosshair ring-1 ring-[#0098A1]' : ''
      }`}
    >
      {/* Subtle Architectural Grid Lines */}
      {columnX.map((xm, idx) => (
        <g key={columnXLabels[idx]}>
          <line
            x1={toX(xm)}
            y1={12}
            x2={toX(xm)}
            y2={toY(28.2) + 8}
            stroke="#E2E8F0"
            strokeWidth={0.8}
            strokeDasharray="4 4"
          />
          <text
            x={toX(xm)}
            y={11}
            textAnchor="middle"
            className="fill-slate-400 font-mono text-[9px] font-semibold"
          >
            {columnXLabels[idx]}
          </text>
        </g>
      ))}
      {columnZ.map((zm, idx) => (
        <g key={columnZLabels[idx]}>
          <line
            x1={14}
            y1={toY(zm)}
            x2={toX(43.8) + 6}
            y2={toY(zm)}
            stroke="#E2E8F0"
            strokeWidth={0.8}
            strokeDasharray="4 4"
          />
          <text
            x={10}
            y={toY(zm) + 3}
            textAnchor="middle"
            className="fill-slate-400 font-mono text-[9px] font-semibold"
          >
            {columnZLabels[idx]}
          </text>
        </g>
      ))}

      {/* Building Core / Outside Scope Reference Blocks */}
      {coreBlocksM.map((blk) => (
        <g key={blk.id}>
          <rect
            x={toX(blk.x)}
            y={toY(blk.z)}
            width={blk.w * svgScalePxPerM}
            height={blk.d * svgScalePxPerM}
            fill="#F1F5F9"
            stroke="#CBD5E1"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
          <text
            x={toX(blk.x + blk.w / 2)}
            y={toY(blk.z + blk.d / 2)}
            textAnchor="middle"
            className="pointer-events-none fill-slate-400 text-[10px] font-medium"
          >
            {blk.label}
          </text>
        </g>
      ))}

      {/* Render Circulation first so neighboring rooms crisp over shared borders */}
      {[...zones]
        .sort((a, b) => (a.id === 'z-07' ? -1 : b.id === 'z-07' ? 1 : 0))
        .map((zone) => {
          const isSelected = zone.id === selectedZoneId;
          const fill = getZoneFill(zone, isSelected, colorMode);
          const stroke = isSelected ? '#007780' : '#64748B';
          const strokeWidth = isSelected ? 2.4 : 1;
          const cx = zone.labelAnchor?.x ?? zone.rect.x + zone.rect.w / 2;
          const cy = zone.labelAnchor?.y ?? zone.rect.y + zone.rect.h / 2;
          const isNarrow = zone.rect.w < 68 && !zone.svgPath;

          const rfiInfo = rfiMap?.[zone.id];
          const photoCount = photoMap?.[zone.id] ?? 0;
          const badgeAnchorX = zone.id === 'z-07' ? 306 : zone.rect.x + zone.rect.w - 6;
          const badgeAnchorY = zone.id === 'z-07' ? 30 : zone.rect.y + 10;

          return (
            <g
              key={zone.id}
              onClick={() => {
                if (!pinPlacementMode) onSelectZone(zone.id);
              }}
              className={`${
                pinPlacementMode ? 'cursor-crosshair' : 'cursor-pointer hover:opacity-95'
              } transition-opacity`}
            >
              {zone.svgPath ? (
                <path
                  d={zone.svgPath}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                />
              ) : (
                <rect
                  x={zone.rect.x}
                  y={zone.rect.y}
                  width={zone.rect.w}
                  height={zone.rect.h}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                />
              )}

              {/* Subtle progress strip for non-path rectangular rooms */}
              {!zone.svgPath && (
                <rect
                  x={zone.rect.x + 1}
                  y={zone.rect.y + zone.rect.h - 4}
                  width={Math.max(0, ((zone.rect.w - 2) * zone.progress) / 100)}
                  height={3}
                  fill={zone.progress >= 75 ? '#059669' : '#0098A1'}
                />
              )}

              <text
                x={cx}
                y={cy - 4}
                textAnchor="middle"
                className="pointer-events-none fill-slate-900 text-[9.5px] font-semibold"
              >
                {isNarrow ? zone.code : zone.name}
              </text>
              <text
                x={cx}
                y={cy + 9}
                textAnchor="middle"
                className="pointer-events-none fill-slate-600 font-mono text-[8.5px]"
              >
                {zone.areaM2}m² · {zone.progress}%
              </text>

              {/* RFI alert pin directly on the room corner */}
              {rfiInfo && rfiInfo.total > 0 && (
                <g className="pointer-events-none">
                  <rect
                    x={badgeAnchorX - 18}
                    y={badgeAnchorY - 7}
                    width={20}
                    height={13}
                    rx={2}
                    fill={rfiInfo.critical > 0 ? '#DC2626' : '#D97706'}
                  />
                  <text
                    x={badgeAnchorX - 8}
                    y={badgeAnchorY + 2.5}
                    textAnchor="middle"
                    className="fill-white font-mono text-[7.5px] font-bold"
                  >
                    !{rfiInfo.total}
                  </text>
                </g>
              )}

              {/* Field Photo count label (only when no photo pins overlay mode and space permits) */}
              {pinnedPhotos.length === 0 && photoCount > 0 && zone.rect.w >= 45 && (
                <g className="pointer-events-none">
                  <rect
                    x={zone.id === 'z-07' ? 272 : zone.rect.x + 4}
                    y={zone.id === 'z-07' ? 22 : zone.rect.y + 4}
                    width={22}
                    height={12}
                    rx={2}
                    fill="#0F172A"
                    fillOpacity={0.78}
                  />
                  <text
                    x={(zone.id === 'z-07' ? 272 : zone.rect.x + 4) + 11}
                    y={(zone.id === 'z-07' ? 22 : zone.rect.y + 4) + 8.5}
                    textAnchor="middle"
                    className="fill-white font-mono text-[7px] font-semibold"
                  >
                    {photoCount} ảnh
                  </text>
                </g>
              )}
            </g>
          );
        })}

      {/* Architectural Callouts matching Drawing A-02 */}
      {/* Main Entrance EI60 FD-01 */}
      <line
        x1={toX(33.5)}
        y1={toY(9.27)}
        x2={toX(42.5)}
        y2={toY(9.27)}
        stroke="#DC2626"
        strokeWidth={3}
        className="pointer-events-none"
      />
      <text
        x={toX(38.0)}
        y={toY(9.27) + 12}
        textAnchor="middle"
        className="pointer-events-none fill-red-700 font-mono text-[8.5px] font-semibold"
      >
        FD-01 (EI60 Chính)
      </text>

      {/* Folding Wall WD-01 inside Meeting 1 */}
      <line
        x1={toX(37.9)}
        y1={toY(0.1)}
        x2={toX(37.9)}
        y2={toY(5.2)}
        stroke="#0284C7"
        strokeWidth={2}
        strokeDasharray="3 2"
        className="pointer-events-none"
      />
      <text
        x={toX(37.9)}
        y={toY(2.7)}
        textAnchor="middle"
        className="pointer-events-none fill-sky-700 font-mono text-[8px] font-semibold"
      >
        WD-01
      </text>

      {/* Auto Sliding Door GD-07 to Open ESD Lab */}
      <line
        x1={toX(15.2)}
        y1={toY(13.8)}
        x2={toX(18.2)}
        y2={toY(13.8)}
        stroke="#0098A1"
        strokeWidth={3}
        className="pointer-events-none"
      />
      <text
        x={toX(16.7)}
        y={toY(13.8) - 5}
        textAnchor="middle"
        className="pointer-events-none fill-[#007780] font-mono text-[8px] font-semibold"
      >
        GD-07 (ESD Entry)
      </text>

      {/* Curved Glass GD-05 highlight */}
      <text
        x={toX(16.6)}
        y={toY(4.8) + 10}
        textAnchor="middle"
        className="pointer-events-none fill-sky-700 font-mono text-[7.5px] font-semibold"
      >
        GD-05 R1200
      </text>

      {/* EMC Observation Windows GP-04 */}
      <line
        x1={toX(13.65)}
        y1={toY(21.2)}
        x2={toX(13.65)}
        y2={toY(23.2)}
        stroke="#0284C7"
        strokeWidth={2.5}
        className="pointer-events-none"
      />
      <line
        x1={toX(13.65)}
        y1={toY(24.8)}
        x2={toX(13.65)}
        y2={toY(26.8)}
        stroke="#0284C7"
        strokeWidth={2.5}
        className="pointer-events-none"
      />

      {/* Structural Columns along Y1..Y5 x X3, X2, X1 */}
      {columnX.map((xm) =>
        columnZ.map((zm) => {
          if (xm > 25 && zm > 16) return null;
          return (
            <rect
              key={`col-${xm}-${zm}`}
              x={toX(xm) - 4}
              y={toY(zm) - 4}
              width={8}
              height={8}
              fill="#1E293B"
              className="pointer-events-none"
            />
          );
        })
      )}

      {/* Interactive Site Photo Pins Pinned to Exact (X,Y) Coordinates */}
      {pinnedPhotos.map((pin, idx) => {
        const isSelectedPin = pin.photo.id === selectedPhotoId;
        const isRealPhoto = !pin.photo.isPlaceholder && Boolean(pin.photo.url);
        const pinColor = isRealPhoto ? '#059669' : '#0284C7';
        return (
          <g
            key={pin.photo.id}
            transform={`translate(${pin.pinX}, ${pin.pinY})`}
            onClick={(e) => {
              e.stopPropagation();
              onSelectPhotoPin?.(pin);
            }}
            className="cursor-pointer"
          >
            <title>
              {`${pin.resolvedZoneCode ?? ''} ${pin.resolvedZoneName} (${pin.meterX}m, ${pin.meterZ}m) · ${pin.photo.caption}`}
            </title>
            {isSelectedPin && (
              <circle
                cx={0}
                cy={0}
                r={14}
                fill="#0098A1"
                fillOpacity={0.18}
                stroke="#0F172A"
                strokeWidth={1.8}
              />
            )}
            <circle
              cx={0}
              cy={0}
              r={9.5}
              fill={pinColor}
              stroke="#FFFFFF"
              strokeWidth={2}
            />
            <text
              x={0}
              y={3}
              textAnchor="middle"
              className="pointer-events-none fill-white font-mono text-[8.5px] font-bold"
            >
              {idx + 1}
            </text>
          </g>
        );
      })}

      {/* Draft Target Pin when placing a new photo at exact (X,Y) */}
      {draftPin && draftMeters && (
        <g transform={`translate(${draftPin.x}, ${draftPin.y})`} className="pointer-events-none">
          <line x1={-14} y1={0} x2={14} y2={0} stroke="#DC2626" strokeWidth={1.5} />
          <line x1={0} y1={-14} x2={0} y2={14} stroke="#DC2626" strokeWidth={1.5} />
          <circle
            cx={0}
            cy={0}
            r={9}
            fill="#DC2626"
            fillOpacity={0.22}
            stroke="#DC2626"
            strokeWidth={2}
          />
          <rect x={12} y={-10} width={76} height={16} rx={2} fill="#0F172A" />
          <text x={50} y={1} textAnchor="middle" className="fill-white font-mono text-[8px] font-semibold">
            {draftMeters.meterX}m · {draftMeters.meterZ}m
          </text>
        </g>
      )}

      {/* Overall Dimension Caption */}
      <text
        x={toX(21.9)}
        y={603}
        textAnchor="middle"
        className="pointer-events-none fill-slate-500 font-mono text-[9.5px]"
      >
        Mặt bằng Tầng 6 OneHub Saigon · 43.8m × 28.2m (761.5 m²) · Bản vẽ A-01 / A-02
      </text>
    </svg>
  );
};
