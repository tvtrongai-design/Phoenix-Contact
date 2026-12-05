export type ProjectPhaseId = 'sdw' | 'procurement' | 'construction' | 'commissioning';

export type Discipline = 'ARCH' | 'ACMV' | 'ELEC' | 'ELV' | 'PS_FF' | 'PM';

export type SdwStatus =
  | 'drafting'
  | 'internal_review'
  | 'submitted'
  | 'revise'
  | 'approved';

export type TaskStatus = 'not_started' | 'in_progress' | 'delayed' | 'completed';

export type MilestoneStatus = 'upcoming' | 'at_risk' | 'achieved' | 'overdue';

export type ProcurementStatus =
  | 'bidding'
  | 'submittal'
  | 'po_issued'
  | 'manufacturing'
  | 'delivered'
  | 'installed';

export type RfiSeverity = 'critical' | 'high' | 'medium';
export type RfiStatus = 'open' | 'pending_approval' | 'resolved';

export type ZoneTradeKey =
  | 'demolition'
  | 'partition'
  | 'mepRough'
  | 'ceiling'
  | 'flooring'
  | 'glazing'
  | 'furniture'
  | 'commissioning';

export type ZoneTradeProgress = Record<ZoneTradeKey, number>;

export interface ZoneDesignAsset {
  id: string;
  zoneId: string;
  kind: 'snapshot_3d' | 'ai_render' | 'video_text' | 'video_animate';
  title: string;
  prompt: string;
  mediaUrl: string;
  mimeType: string;
  aspectRatio?: string;
  createdAt: string;
}

export interface ProjectPhaseMeta {
  id: ProjectPhaseId;
  code: string;
  name: string;
  shortName: string;
  startDay: number;
  endDay: number;
  weightPct: number;
  lead: string;
  objective: string;
}

export interface ProjectMilestone {
  id: string;
  code: string;
  phaseId: ProjectPhaseId;
  title: string;
  targetDay: number;
  actualDay?: number;
  owner: string;
  approvalGate: string;
  deliverable: string;
  status: MilestoneStatus;
}

export interface SdwDrawing {
  id: string;
  code: string;
  title: string;
  discipline: Exclude<Discipline, 'PM'>;
  pdfPage: number;
  revision: string;
  status: SdwStatus;
  designer: string;
  checker: string;
  targetDay: number;
  approvedDay?: number;
  linkedZones: string[];
  notes: string;
  checklist: { label: string; done: boolean }[];
}

export interface WbsTask {
  id: string;
  wbsCode: string;
  phaseId: ProjectPhaseId;
  name: string;
  discipline: Discipline;
  startDay: number;
  durationDays: number;
  progress: number; // 0..100
  status: TaskStatus;
  isCritical: boolean;
  owner: string;
  zone: string;
  dependency?: string;
  notes?: string;
}

export interface ProcurementItem {
  id: string;
  code: string;
  name: string;
  specRef: string;
  discipline: Exclude<Discipline, 'PM'>;
  vendor: string;
  leadTimeDays: number;
  orderDeadlineDay: number;
  deliveryTargetDay: number;
  status: ProcurementStatus;
  notes: string;
}

export interface RfiIssue {
  id: string;
  code: string;
  title: string;
  discipline: Discipline;
  drawingRef: string;
  pdfPage?: number;
  severity: RfiSeverity;
  status: RfiStatus;
  raisedDay: number;
  dueDay: number;
  owner: string;
  impact: string;
  resolution: string;
}

export interface FloorZoneBoundsM {
  x: number;
  z: number;
  w: number;
  d: number;
  shape?: 'rect' | 'esd_l_wrap' | 'curved_sw';
  extraWingM?: { x: number; z: number; w: number; d: number };
}

export interface FloorZone {
  id: string;
  code: string;
  name: string;
  category: 'lab' | 'office' | 'meeting' | 'support';
  areaM2: number;
  ceilingHeightMm: number;
  floorFinish: string;
  ceilingFinish: string;
  keyElements: string;
  progress: number;
  sdwCount: number;
  // Exact A-02 real-world bounds in meters inside 43.8m x 28.2m floorplate
  boundsM: FloorZoneBoundsM;
  // Exact proportional SVG coordinates inside 920x612 viewBox
  rect: { x: number; y: number; w: number; h: number };
  svgPath?: string;
  labelAnchor?: { x: number; y: number };
  // 8-trade detailed construction tracking per room
  tradeProgress: ZoneTradeProgress;
  siteNotes?: string;
}

export type SitePhotoVariant =
  | 'partition'
  | 'mep'
  | 'hvac'
  | 'esd_floor'
  | 'demolition';

export interface SitePhoto {
  id: string;
  url?: string; // Compressed data URL when uploaded from device
  caption: string;
  zone: string;
  zoneId?: string;
  pinX?: number; // 0..920 SVG X coordinate on A-02 floorplan
  pinY?: number; // 0..612 SVG Y coordinate on A-02 floorplan
  meterX?: number; // 0..43.8m real-world X on Tầng 6
  meterZ?: number; // 0..28.2m real-world Z on Tầng 6
  tradeKey?: ZoneTradeKey;
  capturedAt: string;
  isPlaceholder?: boolean;
  placeholderVariant?: SitePhotoVariant;
}

export interface PinnedSitePhoto {
  logId: string;
  dayNumber: number;
  dateLabel: string;
  photo: SitePhoto;
  resolvedZoneId?: string;
  resolvedZoneCode?: string;
  resolvedZoneName: string;
  pinX: number;
  pinY: number;
  meterX: number;
  meterZ: number;
  hasExplicitPin: boolean;
}

export interface SiteDailyLog {
  id: string;
  dayNumber: number;
  dateLabel: string;
  weather: string;
  manpowerArch: number;
  manpowerMe: number;
  summary: string;
  safetyStatus: 'An toàn' | 'Cần lưu ý';
  supervisor: string;
  photos?: SitePhoto[];
}

export type UserRole =
  | 'admin'
  | 'commander'
  | 'coordinator'
  | 'supervisor'
  | 'subcontractor'
  | 'director'
  | 'client';

export interface AuthorizedUser {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  organization: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  lastLoginAt?: string;
  hasCustomPassword?: boolean;
  passwordUpdatedAt?: string;
}

export interface IssuedDailyReport {
  id: string;
  dayNumber: number;
  dateLabel: string;
  audience: 'bgd' | 'phoenix';
  language: 'vi' | 'bilingual';
  author: string;
  recipient: string;
  overallActualPct: number;
  overallPlannedPct: number;
  areaWeightedPct: number;
  manpowerTotal: number;
  todaySummary: string;
  tomorrowPlan: string;
  blockersNote: string;
  photoCount: number;
  issuedAt: string;
}

export interface ProjectState {
  currentDay: number; // 1..60
  projectStartDate: string; // 2026-11-17 -> Day 60 = 15/01/2027
  durationDays: number;
  milestones: ProjectMilestone[];
  sdwDrawings: SdwDrawing[];
  tasks: WbsTask[];
  procurementItems: ProcurementItem[];
  rfiIssues: RfiIssue[];
  zones: FloorZone[];
  dailyLogs: SiteDailyLog[];
  designAssets?: ZoneDesignAsset[];
  issuedReports?: IssuedDailyReport[];
  lastUpdatedBy?: string;
  lastSyncedAt?: string;
}

export type ActiveTab =
  | 'overview'
  | 'site_control'
  | 'shift_close'
  | 'daily_report'
  | 'design_3d'
  | 'schedule'
  | 'sdw'
  | 'procurement'
  | 'docs_ai'
  | 'logistics'
  | 'team_access';
