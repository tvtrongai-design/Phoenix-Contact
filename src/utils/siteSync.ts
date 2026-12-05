import { FLOORPLATE_META, ZONE_TRADES } from '../data/pxcProjectData';
import {
  FloorZone,
  PinnedSitePhoto,
  RfiIssue,
  SiteDailyLog,
  SitePhoto,
  WbsTask,
  ZoneTradeKey,
} from '../types';

/**
 * Computes area-weighted progress for a specific trade across a subset of zones.
 */
function weightedTradeAvg(zones: FloorZone[], trade: ZoneTradeKey): number {
  const totalArea = zones.reduce((s, z) => s + z.areaM2, 0) || 1;
  return Math.round(
    zones.reduce((s, z) => s + (z.tradeProgress[trade] ?? 0) * z.areaM2, 0) / totalArea
  );
}

/**
 * Single Source of Truth:
 * Automatically synchronizes Construction & Commissioning WBS task progress
 * whenever any room's 8-trade matrix on the A-02 floorplan is updated.
 */
export function syncTasksFromZones(tasks: WbsTask[], zones: FloorZone[]): WbsTask[] {
  const avgDemolition = weightedTradeAvg(zones, 'demolition');
  const avgPartition = weightedTradeAvg(zones, 'partition');
  const avgMepRough = weightedTradeAvg(zones, 'mepRough');
  const avgCeiling = weightedTradeAvg(zones, 'ceiling');
  const avgFlooring = weightedTradeAvg(zones, 'flooring');
  const avgGlazing = weightedTradeAvg(zones, 'glazing');
  const avgFurniture = weightedTradeAvg(zones, 'furniture');
  const avgCommissioning = weightedTradeAvg(zones, 'commissioning');

  const labZones = zones.filter((z) => z.category === 'lab' || z.id === 'z-03');
  const officeHuddleZones = zones.filter(
    (z) => z.category === 'office' || z.category === 'meeting' || z.id === 'z-10'
  );
  const mepHvacZones = zones.filter((z) =>
    ['z-05', 'z-10', 'z-01', 'z-02', 'z-04'].includes(z.id)
  );

  const wbsProgressMap: Record<string, number> = {
    '3.1': avgDemolition,
    '3.2': avgPartition,
    '3.3': weightedTradeAvg(
      zones.filter((z) => ['z-12', 'z-01', 'z-02', 'z-13', 'z-14'].includes(z.id)),
      'mepRough'
    ),
    '3.4': avgMepRough,
    '3.5': weightedTradeAvg(mepHvacZones, 'mepRough'),
    '3.6': Math.round(avgPartition * 0.45 + avgCeiling * 0.55),
    '3.7': avgCeiling,
    '3.8': Math.round(avgCeiling * 0.65 + avgMepRough * 0.35),
    '3.9': weightedTradeAvg(labZones, 'flooring'),
    '3.10': avgGlazing,
    '3.11': Math.round(
      weightedTradeAvg(officeHuddleZones, 'flooring') * 0.45 + avgFurniture * 0.55
    ),
    '3.12': avgFurniture,
    '4.1': avgCommissioning,
    '4.2': avgCommissioning,
    '4.3': avgCommissioning,
  };

  return tasks.map((task) => {
    const mapped = wbsProgressMap[task.wbsCode];
    if (mapped === undefined) return task;
    const clamped = Math.min(100, Math.max(0, mapped));
    const status: WbsTask['status'] =
      clamped === 100
        ? 'completed'
        : clamped === 0
        ? 'not_started'
        : task.status === 'delayed'
        ? 'delayed'
        : 'in_progress';
    return {
      ...task,
      progress: clamped,
      status,
    };
  });
}

// Explicit mapping of baseline RFI codes to affected A-02 zones
const RFI_ZONE_HINTS: Record<string, string[]> = {
  'RFI-01': ['z-01', 'z-02'],
  'RFI-02': ['z-01', 'z-02'],
  'RFI-03': ['z-01'],
  'RFI-04': ['z-07', 'z-12', 'z-01'],
  'RFI-05': ['z-13', 'z-16', 'z-15', 'z-14'],
  'RFI-06': ['z-05'],
};

/**
 * Returns all RFIs linked to a specific floor zone (via explicit map or text match).
 */
export function getRfisForZone(zone: FloorZone, rfiIssues: RfiIssue[]): RfiIssue[] {
  const nameLower = zone.name.toLowerCase();
  const codeLower = zone.code.toLowerCase();
  return rfiIssues.filter((rfi) => {
    const hinted = RFI_ZONE_HINTS[rfi.code];
    if (hinted && hinted.includes(zone.id)) return true;
    const text = `${rfi.title} ${rfi.impact} ${rfi.resolution}`.toLowerCase();
    if (text.includes(codeLower) || text.includes(nameLower)) return true;
    // Partial friendly name matches
    if (zone.id === 'z-01' && (text.includes('open esd') || text.includes('open lab'))) return true;
    if (zone.id === 'z-02' && text.includes('emc')) return true;
    if (zone.id === 'z-12' && text.includes('open office')) return true;
    if (zone.id === 'z-13' && text.includes('meeting 1')) return true;
    if (zone.id === 'z-16' && text.includes('manager')) return true;
    if (zone.id === 'z-05' && text.includes('it-ups')) return true;
    if (zone.id === 'z-10' && text.includes('pantry')) return true;
    return false;
  });
}

export function getZoneRfiSummaryMap(
  zones: FloorZone[],
  rfiIssues: RfiIssue[]
): Record<string, { total: number; critical: number }> {
  const openRfis = rfiIssues.filter((r) => r.status !== 'resolved');
  const map: Record<string, { total: number; critical: number }> = {};
  zones.forEach((zone) => {
    const matched = getRfisForZone(zone, openRfis);
    if (matched.length > 0) {
      map[zone.id] = {
        total: matched.length,
        critical: matched.filter((r) => r.severity === 'critical').length,
      };
    }
  });
  return map;
}

export function photoMatchesZone(photo: SitePhoto, zone: FloorZone): boolean {
  if (photo.zoneId && photo.zoneId === zone.id) return true;
  const pZone = photo.zone.toLowerCase();
  const zName = zone.name.toLowerCase();
  const zCode = zone.code.toLowerCase();
  return (
    pZone === zName ||
    pZone.includes(zName) ||
    zName.includes(pZone) ||
    pZone.includes(zCode)
  );
}

export function getZonePhotoCountMap(
  zones: FloorZone[],
  dailyLogs: SiteDailyLog[]
): Record<string, number> {
  const allPhotos = dailyLogs.flatMap((l) => l.photos ?? []);
  const map: Record<string, number> = {};
  zones.forEach((zone) => {
    const count = allPhotos.filter((ph) => photoMatchesZone(ph, zone)).length;
    if (count > 0) {
      map[zone.id] = count;
    }
  });
  return map;
}

export function svgToMeters(svgX: number, svgY: number): { meterX: number; meterZ: number } {
  const { svgOriginX, svgOriginY, svgScalePxPerM, widthM, depthM } = FLOORPLATE_META;
  const mx = Math.max(0, Math.min(widthM, (svgX - svgOriginX) / svgScalePxPerM));
  const mz = Math.max(0, Math.min(depthM, (svgY - svgOriginY) / svgScalePxPerM));
  return {
    meterX: Number(mx.toFixed(1)),
    meterZ: Number(mz.toFixed(1)),
  };
}

export function metersToSvg(meterX: number, meterZ: number): { pinX: number; pinY: number } {
  const { svgOriginX, svgOriginY, svgScalePxPerM } = FLOORPLATE_META;
  return {
    pinX: Math.round(svgOriginX + meterX * svgScalePxPerM),
    pinY: Math.round(svgOriginY + meterZ * svgScalePxPerM),
  };
}

/**
 * Detects which A-02 zone contains an exact (svgX, svgY) floorplan coordinate.
 */
export function findZoneAtSvgPoint(
  zones: FloorZone[],
  svgX: number,
  svgY: number
): FloorZone | undefined {
  const { meterX, meterZ } = svgToMeters(svgX, svgY);

  // Check small non-corridor rooms first so Circulation (large bounding rect) doesn't shadow nested rooms
  const prioritized = [...zones].sort((a, b) => {
    if (a.id === 'z-07' && b.id !== 'z-07') return 1;
    if (b.id === 'z-07' && a.id !== 'z-07') return -1;
    return a.areaM2 - b.areaM2;
  });

  for (const zone of prioritized) {
    const { x, z, w, d, shape, extraWingM } = zone.boundsM;
    if (shape === 'esd_l_wrap' && extraWingM) {
      const inMain = meterX >= x && meterX <= x + w && meterZ >= z && meterZ <= z + d;
      const inWing =
        meterX >= extraWingM.x &&
        meterX <= extraWingM.x + extraWingM.w &&
        meterZ >= extraWingM.z &&
        meterZ <= extraWingM.z + extraWingM.d;
      if (inMain || inWing) return zone;
    } else if (zone.id === 'z-07') {
      // Circulation corridors (excluding enclosed rooms)
      const inBounds =
        svgX >= zone.rect.x &&
        svgX <= zone.rect.x + zone.rect.w &&
        svgY >= zone.rect.y &&
        svgY <= zone.rect.y + zone.rect.h;
      if (inBounds) return zone;
    } else {
      if (meterX >= x && meterX <= x + w && meterZ >= z && meterZ <= z + d) {
        return zone;
      }
    }
  }
  return undefined;
}

/**
 * Resolves every photo across dailyLogs into a deterministic A-02 floorplan pin.
 */
export function getPinnedPhotos(
  dailyLogs: SiteDailyLog[],
  zones: FloorZone[]
): PinnedSitePhoto[] {
  const results: PinnedSitePhoto[] = [];
  const fallbackCounterByZone = new Map<string, number>();

  for (const log of dailyLogs) {
    for (const photo of log.photos ?? []) {
      const matchedZone = zones.find((z) => photoMatchesZone(photo, z));

      if (typeof photo.pinX === 'number' && typeof photo.pinY === 'number') {
        const coords =
          typeof photo.meterX === 'number' && typeof photo.meterZ === 'number'
            ? { meterX: photo.meterX, meterZ: photo.meterZ }
            : svgToMeters(photo.pinX, photo.pinY);
        results.push({
          logId: log.id,
          dayNumber: log.dayNumber,
          dateLabel: log.dateLabel,
          photo,
          resolvedZoneId: matchedZone?.id,
          resolvedZoneCode: matchedZone?.code,
          resolvedZoneName: matchedZone?.name ?? photo.zone,
          pinX: photo.pinX,
          pinY: photo.pinY,
          meterX: coords.meterX,
          meterZ: coords.meterZ,
          hasExplicitPin: true,
        });
      } else {
        const baseX = matchedZone?.labelAnchor?.x ?? (matchedZone ? matchedZone.rect.x + matchedZone.rect.w / 2 : 420);
        const baseY = matchedZone?.labelAnchor?.y ?? (matchedZone ? matchedZone.rect.y + matchedZone.rect.h / 2 : 160);
        const key = matchedZone?.id ?? 'floor';
        const idx = fallbackCounterByZone.get(key) ?? 0;
        fallbackCounterByZone.set(key, idx + 1);
        const offsetAngle = idx * 1.65;
        const offsetR = idx === 0 ? 0 : 14 + Math.floor(idx / 4) * 10;
        const px = Math.round(baseX + Math.cos(offsetAngle) * offsetR);
        const py = Math.round(baseY + Math.sin(offsetAngle) * offsetR);
        const coords = svgToMeters(px, py);

        results.push({
          logId: log.id,
          dayNumber: log.dayNumber,
          dateLabel: log.dateLabel,
          photo,
          resolvedZoneId: matchedZone?.id,
          resolvedZoneCode: matchedZone?.code,
          resolvedZoneName: matchedZone?.name ?? photo.zone,
          pinX: px,
          pinY: py,
          meterX: coords.meterX,
          meterZ: coords.meterZ,
          hasExplicitPin: false,
        });
      }
    }
  }

  return results;
}

export function isWholeFloorTask(task: WbsTask): boolean {
  const z = task.zone.trim().toLowerCase();
  return (
    z.includes('toàn tầng') ||
    z.includes('pháp lý') ||
    z.includes('văn phòng tona') ||
    z.includes('tổng thể') ||
    z === 'all' ||
    z === 'toàn bộ'
  );
}

export function taskMatchesZone(
  task: WbsTask,
  zone: FloorZone,
  includeWholeFloor = true
): boolean {
  if (isWholeFloorTask(task)) {
    return includeWholeFloor;
  }

  const raw = task.zone.toLowerCase();
  const zCode = zone.code.toLowerCase();
  const zName = zone.name.toLowerCase();

  if (raw.includes(zCode) || raw.includes(zName)) return true;

  const segments = raw
    .split(/[/,+;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const hasSeg = (candidates: string[]) =>
    segments.some((seg) => candidates.includes(seg));

  switch (zone.id) {
    case 'z-01':
      return (
        hasSeg(['open esd lab', 'esd lab', 'epa', 'lab', 'esd']) ||
        raw.includes('open esd')
      );
    case 'z-02':
      return hasSeg(['emc', 'emc lab', 'mec', 'lab']) || raw.includes('emc');
    case 'z-03':
      return (
        hasSeg(['storage lab', 'storage (lab)', 'lab']) ||
        raw.includes('storage lab')
      );
    case 'z-04':
      return hasSeg(['waste', 'waste room']) || raw.includes('waste');
    case 'z-05':
      return (
        hasSeg(['it ups', 'it-ups', 'ups']) ||
        raw.includes('it ups') ||
        raw.includes('it-ups')
      );
    case 'z-06':
      return hasSeg(['storage (office)', 'storage office', 'office']);
    case 'z-07':
      return (
        hasSeg(['circulation', 'hành lang', 'corridor']) ||
        raw.includes('hành lang')
      );
    case 'z-08':
      return (
        hasSeg(['entrance', 'waiting', 'waiting room', 'lễ tân']) ||
        raw.includes('entrance')
      );
    case 'z-09':
      return hasSeg(['print', 'photocopy', 'office']);
    case 'z-10':
      return hasSeg(['pantry']) || raw.includes('pantry');
    case 'z-11':
      return (
        hasSeg(['huddle', 'huddle zone', 'event']) || raw.includes('huddle')
      );
    case 'z-12':
      return hasSeg(['open office', 'office']) || raw.includes('open office');
    case 'z-13':
      return hasSeg(['meeting 1', 'meeting 1-2', 'meeting 1 & 2', 'meeting']);
    case 'z-14':
      return hasSeg(['meeting 2', 'meeting 1-2', 'meeting 1 & 2', 'meeting']);
    case 'z-15':
      return hasSeg(['guest', 'guest office', 'office']);
    case 'z-16':
      return hasSeg(['manager', 'manager office', 'office']);
    default:
      return false;
  }
}

export function getTasksForZone(
  zone: FloorZone,
  tasks: WbsTask[],
  includeWholeFloor = true
): WbsTask[] {
  return tasks
    .filter((task) => taskMatchesZone(task, zone, includeWholeFloor))
    .sort((a, b) => {
      const aWhole = isWholeFloorTask(a) ? 1 : 0;
      const bWhole = isWholeFloorTask(b) ? 1 : 0;
      if (aWhole !== bWhole) return aWhole - bWhole;
      return a.startDay - b.startDay;
    });
}

export function getZoneTaskSummaryMap(
  zones: FloorZone[],
  tasks: WbsTask[]
): Record<string, { directTotal: number; pendingDirect: number }> {
  const map: Record<string, { directTotal: number; pendingDirect: number }> = {};
  zones.forEach((zone) => {
    const matched = tasks.filter((t) => taskMatchesZone(t, zone, false));
    map[zone.id] = {
      directTotal: matched.length,
      pendingDirect: matched.filter((t) => t.progress < 100).length,
    };
  });
  return map;
}

export { ZONE_TRADES };
