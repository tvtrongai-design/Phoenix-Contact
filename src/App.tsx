import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Download,
  FileCheck2,
  FileSearch,
  FileSpreadsheet,
  FileText,
  HardHat,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Shield,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { DailyReportStudio } from './components/DailyReportStudio';
import { Design3DHubView } from './components/Design3DHubView';
import { DocumentAnalyzerView } from './components/DocumentAnalyzerView';
import { LoginScreen } from './components/LoginScreen';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PdfDrawingDrawer } from './components/PdfDrawingDrawer';
import { ProcurementRfiView } from './components/ProcurementRfiView';
import { ScheduleGanttView } from './components/ScheduleGanttView';
import { SdwRegisterView } from './components/SdwRegisterView';
import { ShiftCloseWizard } from './components/ShiftCloseWizard';
import { SiteControlView } from './components/SiteControlView';
import { SiteMapsLogistics } from './components/SiteMapsLogistics';
import { TeamAccessView } from './components/TeamAccessView';
import {
  INITIAL_PROJECT_STATE,
  PROJECT_INFO,
  computeZoneProgress,
} from './data/pxcProjectData';
import {
  ActiveTab,
  AuthorizedUser,
  IssuedDailyReport,
  MilestoneStatus,
  ProcurementItem,
  ProcurementStatus,
  ProjectMilestone,
  ProjectState,
  RfiIssue,
  RfiStatus,
  SdwDrawing,
  SdwStatus,
  SiteDailyLog,
  SitePhoto,
  UserRole,
  WbsTask,
  ZoneDesignAsset,
  ZoneTradeKey,
} from './types';
import {
  ROLE_META,
  authFetch,
  canEditMasterData,
  canSubmitFieldUpdates,
  clearAuthToken,
  isReadOnlyUser,
} from './utils/authSession';
import { downloadTextFile, formatDayToFullDate } from './utils/format';
import { syncTasksFromZones } from './utils/siteSync';

const STORAGE_KEY = 'pxc_site_control_v2';
const LEGACY_STORAGE_KEY = 'pxc_rnd_project_state_v1';

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  breadcrumb: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
}> = [
  {
    id: 'overview',
    label: 'Tổng quan Công trường',
    breadcrumb: 'Điều hành thi công · Hạn bàn giao 15/01/2027',
    icon: LayoutDashboard,
  },
  {
    id: 'site_control',
    label: 'Công trường & Mặt bằng A-02',
    breadcrumb: 'Cập nhật 16 khu vực, 8 công tác & Ảnh ngày',
    icon: HardHat,
  },
  {
    id: 'shift_close',
    label: 'Chốt ca 17h00 (3 bước)',
    breadcrumb: 'Quy trình Chốt ca cuối ngày & Phát hành Báo cáo',
    icon: ClipboardCheck,
    roles: ['admin', 'commander', 'coordinator', 'supervisor', 'subcontractor'],
  },
  {
    id: 'daily_report',
    label: 'Báo cáo BGĐ & Phoenix',
    breadcrumb: 'Xuất Báo cáo Ngày, Ảnh Zalo PNG & Lịch sử phát hành',
    icon: FileCheck2,
  },
  {
    id: 'design_3d',
    label: 'Hồ sơ 3D & Studio AI',
    breadcrumb: 'Mô hình 3D Tầng 6 & Render/Video AI',
    icon: Box,
  },
  {
    id: 'schedule',
    label: 'Kế hoạch 60 ngày & Gantt',
    breadcrumb: 'Tiến độ 4 giai đoạn, Cột mốc & Nhật ký ngày',
    icon: CalendarRange,
    roles: ['admin', 'commander', 'coordinator', 'supervisor', 'subcontractor', 'director'],
  },
  {
    id: 'sdw',
    label: 'Hồ sơ SDW chi tiết',
    breadcrumb: 'Danh mục 31 bản vẽ Shop Drawing',
    icon: FileSpreadsheet,
  },
  {
    id: 'procurement',
    label: 'Vật tư & RFI Kỹ thuật',
    breadcrumb: 'Đặt hàng Long-Lead & Vướng mắc công trường',
    icon: PackageCheck,
    roles: ['admin', 'commander', 'coordinator', 'supervisor', 'subcontractor', 'director'],
  },
  {
    id: 'docs_ai',
    label: 'Phân tích Tài liệu AI',
    breadcrumb: 'Đọc PDF, Word, Excel, PowerPoint & Hỏi đáp Kỹ thuật',
    icon: FileSearch,
    roles: ['admin', 'commander', 'coordinator', 'supervisor', 'subcontractor', 'director'],
  },
  {
    id: 'logistics',
    label: 'Hậu cần & Bản đồ OneHub',
    breadcrumb: 'Vật tư & Lộ trình Google Maps',
    icon: MapPin,
    roles: ['admin', 'commander', 'coordinator', 'supervisor', 'subcontractor', 'director'],
  },
  {
    id: 'team_access',
    label: 'Nhân sự & Phân quyền',
    breadcrumb: 'Quản lý danh sách đăng nhập (Email/SĐT) & Phân quyền',
    icon: Users,
    roles: ['admin'],
  },
];

function hydrateProjectState(parsed: Partial<ProjectState>): ProjectState {
  const defaultPhotosByLogId = new Map(
    INITIAL_PROJECT_STATE.dailyLogs.map((l) => [l.id, l.photos ?? []])
  );
  const defaultPhotoById = new Map(
    INITIAL_PROJECT_STATE.dailyLogs.flatMap((l) => (l.photos ?? []).map((p) => [p.id, p]))
  );
  const hydratedLogs = Array.isArray(parsed.dailyLogs)
    ? parsed.dailyLogs.map((log) => {
        const photos =
          log.photos !== undefined
            ? log.photos.map((ph) => {
                if (typeof ph.pinX === 'number') return ph;
                const base = defaultPhotoById.get(ph.id);
                return base
                  ? {
                      ...ph,
                      zoneId: ph.zoneId ?? base.zoneId,
                      pinX: base.pinX,
                      pinY: base.pinY,
                      meterX: base.meterX,
                      meterZ: base.meterZ,
                      tradeKey: ph.tradeKey ?? base.tradeKey,
                    }
                  : ph;
              })
            : defaultPhotosByLogId.get(log.id) ?? [];
        return { ...log, photos };
      })
    : INITIAL_PROJECT_STATE.dailyLogs;

  const parsedZonesById = new Map(
    (Array.isArray(parsed.zones) ? parsed.zones : []).map((z) => [z.id, z])
  );
  const hydratedZones = INITIAL_PROJECT_STATE.zones.map((baseZone) => {
    const saved = parsedZonesById.get(baseZone.id);
    if (!saved) return baseZone;
    return {
      ...baseZone,
      progress: typeof saved.progress === 'number' ? saved.progress : baseZone.progress,
      tradeProgress: saved.tradeProgress
        ? { ...baseZone.tradeProgress, ...saved.tradeProgress }
        : baseZone.tradeProgress,
      siteNotes: saved.siteNotes ?? baseZone.siteNotes,
    };
  });

  const replaceCommander = (val: string) =>
    val.replace(/Võ Thái Phong/g, 'Trần Anh Phương');

  return {
    ...INITIAL_PROJECT_STATE,
    currentDay:
      typeof parsed.currentDay === 'number'
        ? Math.min(60, Math.max(1, parsed.currentDay))
        : INITIAL_PROJECT_STATE.currentDay,
    projectStartDate: INITIAL_PROJECT_STATE.projectStartDate,
    durationDays: INITIAL_PROJECT_STATE.durationDays,
    milestones: Array.isArray(parsed.milestones)
      ? parsed.milestones.map((m) => ({ ...m, owner: replaceCommander(m.owner) }))
      : INITIAL_PROJECT_STATE.milestones,
    sdwDrawings: Array.isArray(parsed.sdwDrawings)
      ? parsed.sdwDrawings.map((d) => ({ ...d, checker: replaceCommander(d.checker) }))
      : INITIAL_PROJECT_STATE.sdwDrawings,
    tasks: Array.isArray(parsed.tasks)
      ? parsed.tasks.map((t) => ({ ...t, owner: replaceCommander(t.owner) }))
      : INITIAL_PROJECT_STATE.tasks,
    procurementItems: Array.isArray(parsed.procurementItems)
      ? parsed.procurementItems
      : INITIAL_PROJECT_STATE.procurementItems,
    rfiIssues: Array.isArray(parsed.rfiIssues)
      ? parsed.rfiIssues.map((r) => ({ ...r, owner: replaceCommander(r.owner) }))
      : INITIAL_PROJECT_STATE.rfiIssues,
    zones: hydratedZones,
    dailyLogs: hydratedLogs.map((l) => ({
      ...l,
      supervisor: replaceCommander(l.supervisor),
    })),
    designAssets: Array.isArray(parsed.designAssets) ? parsed.designAssets : [],
    issuedReports: Array.isArray(parsed.issuedReports) ? parsed.issuedReports : [],
    lastUpdatedBy: parsed.lastUpdatedBy,
    lastSyncedAt: parsed.lastSyncedAt,
  };
}

function loadInitialState(): ProjectState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return INITIAL_PROJECT_STATE;
    const parsed = JSON.parse(raw) as Partial<ProjectState>;
    if (!parsed || !Array.isArray(parsed.sdwDrawings) || !Array.isArray(parsed.zones)) {
      return INITIAL_PROJECT_STATE;
    }
    return hydrateProjectState(parsed);
  } catch {
    return INITIAL_PROJECT_STATE;
  }
}

export default function App() {
  const [state, setState] = useState<ProjectState>(() => loadInitialState());
  const [currentUser, setCurrentUser] = useState<AuthorizedUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pdfDrawer, setPdfDrawer] = useState<{
    isOpen: boolean;
    page: number;
    drawingId: string | null;
  }>({ isOpen: false, page: 1, drawingId: null });
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [syncInfo, setSyncInfo] = useState<{
    status: 'idle' | 'syncing' | 'synced' | 'offline';
    revision: number;
    updatedAt?: string;
    updatedBy?: string;
  }>({ status: 'idle', revision: 0 });

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const skipNextServerPushRef = useRef(true);
  const serverRevisionRef = useRef(0);

  // Restore existing HttpOnly cookie session on page load / reload / new tab
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authFetch('/api/auth/me');
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { user?: AuthorizedUser };
          if (data.user) {
            serverRevisionRef.current = 0;
            skipNextServerPushRef.current = true;
            setCurrentUser(data.user);
          }
        }
      } catch {
        // Ignore network errors during initial session probe
      } finally {
        if (active) setCheckingSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const userRole: UserRole = currentUser?.role ?? 'client';
  const canEditMaster = canEditMasterData(userRole);
  const canSubmitField = canSubmitFieldUpdates(userRole);
  const isReadOnly = isReadOnlyUser(userRole);

  const visibleNavItems = useMemo(
    () =>
      NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(userRole)),
    [userRole]
  );

  // Redirect if current tab becomes hidden when switching role
  useEffect(() => {
    if (!visibleNavItems.some((i) => i.id === activeTab)) {
      setActiveTab('overview');
    }
  }, [visibleNavItems, activeTab]);

  // Save to localStorage backup
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      try {
        const compactState: ProjectState = {
          ...state,
          designAssets: (state.designAssets ?? []).filter(
            (a) => a.kind !== 'video_text' && a.kind !== 'video_animate'
          ),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compactState));
      } catch {
        // Ignore quota errors
      }
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Pull latest workspace from Express server
  const pullFromServer = useCallback(async (notifyIfUpdated = false) => {
    try {
      const res = await authFetch('/api/workspace/state');
      if (res.status === 401) {
        clearAuthToken();
        setCurrentUser(null);
        setAuthNotice('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        exists: boolean;
        updatedAt?: string;
        updatedBy?: string;
        revision?: number;
        state?: Partial<ProjectState>;
      };

      if (data.exists && data.state && (data.revision ?? 0) > serverRevisionRef.current) {
        serverRevisionRef.current = data.revision ?? 0;
        skipNextServerPushRef.current = true;
        setState(hydrateProjectState(data.state));
        setSyncInfo({
          status: 'synced',
          revision: data.revision ?? 0,
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
        });
        if (notifyIfUpdated) {
          showToast(`Đã đồng bộ dữ liệu mới nhất (#${data.revision}) từ ${data.updatedBy ?? 'máy chủ'}.`);
        }
      } else {
        setSyncInfo((prev) => ({
          ...prev,
          status: 'synced',
          revision: data.revision ?? prev.revision,
          updatedAt: data.updatedAt ?? prev.updatedAt,
          updatedBy: data.updatedBy ?? prev.updatedBy,
        }));
      }
    } catch {
      setSyncInfo((prev) => ({ ...prev, status: 'offline' }));
    }
  }, []);

  // Push current workspace to Express server
  const pushToServer = useCallback(
    async (payloadState: ProjectState) => {
      if (!currentUser || !canSubmitField) return;
      try {
        setSyncInfo((prev) => ({ ...prev, status: 'syncing' }));
        const res = await authFetch('/api/workspace/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state: payloadState,
            updatedBy: currentUser.fullName || ROLE_META[userRole].shortLabel,
          }),
        });
        if (res.status === 401) {
          clearAuthToken();
          setCurrentUser(null);
          setAuthNotice('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
          return;
        }
        if (!res.ok) {
          setSyncInfo((prev) => ({ ...prev, status: 'offline' }));
          return;
        }
        const data = (await res.json()) as {
          ok: boolean;
          updatedAt: string;
          updatedBy: string;
          revision: number;
        };
        serverRevisionRef.current = data.revision;
        setSyncInfo({
          status: 'synced',
          revision: data.revision,
          updatedAt: data.updatedAt,
          updatedBy: data.updatedBy,
        });
      } catch {
        setSyncInfo((prev) => ({ ...prev, status: 'offline' }));
      }
    },
    [currentUser, canSubmitField, userRole]
  );

  // Initial pull & periodic 20s polling across devices while authenticated
  useEffect(() => {
    if (!currentUser) return;
    void pullFromServer(false);
    const timer = window.setInterval(() => {
      void pullFromServer(false);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [currentUser, pullFromServer]);

  // Debounced auto-push on edits (when authenticated & writable)
  useEffect(() => {
    if (skipNextServerPushRef.current) {
      skipNextServerPushRef.current = false;
      return;
    }
    if (!currentUser || !canSubmitField) return;
    const handle = window.setTimeout(() => {
      void pushToServer(state);
    }, 1100);
    return () => window.clearTimeout(handle);
  }, [state, currentUser, canSubmitField, pushToServer]);

  const handleAuthenticated = (user: AuthorizedUser) => {
    serverRevisionRef.current = 0;
    skipNextServerPushRef.current = true;
    setAuthNotice(null);
    setCurrentUser(user);
    setActiveTab('overview');
  };

  const handleLogout = async () => {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network errors
    }
    clearAuthToken();
    serverRevisionRef.current = 0;
    skipNextServerPushRef.current = true;
    setAuthNotice(null);
    setShowChangePassword(false);
    setCurrentUser(null);
    setMobileMenuOpen(false);
  };

  // RBAC Guards
  const guardFieldWrite = () => {
    if (!canSubmitField) {
      showToast('Tài khoản đang ở chế độ Chỉ xem, không thể cập nhật dữ liệu.');
      return false;
    }
    return true;
  };

  const guardMasterWrite = () => {
    if (!canEditMaster) {
      showToast('Chỉ Admin, Chỉ huy trưởng hoặc Điều phối dự án mới có quyền thực hiện thao tác này.');
      return false;
    }
    return true;
  };

  const handleUpdateTaskProgress = (taskId: string, progress: number) => {
    if (!guardFieldWrite()) return;
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              progress,
              status:
                progress === 100
                  ? 'completed'
                  : progress === 0
                  ? 'not_started'
                  : 'in_progress',
            }
          : t
      ),
    }));
  };

  const handleAddTask = (task: Omit<WbsTask, 'id'>) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      tasks: [...prev.tasks, { ...task, id: `t-${Date.now()}` }],
    }));
    showToast('Đã thêm hạng mục mới vào kế hoạch 60 ngày.');
  };

  const handleUpdateMilestoneStatus = (milestoneId: string, status: MilestoneStatus) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      milestones: prev.milestones.map((m) =>
        m.id === milestoneId
          ? { ...m, status, actualDay: status === 'achieved' ? prev.currentDay : undefined }
          : m
      ),
    }));
  };

  const handleAddDailyLog = (log: Omit<SiteDailyLog, 'id'>) => {
    if (!guardFieldWrite()) return;
    setState((prev) => ({
      ...prev,
      dailyLogs: [{ ...log, id: `log-${Date.now()}` }, ...prev.dailyLogs],
    }));
    showToast('Đã lưu nhật ký công trường.');
  };

  const handleAddPhotoToLog = (logId: string, photo: SitePhoto) => {
    if (!guardFieldWrite()) return;
    setState((prev) => ({
      ...prev,
      dailyLogs: prev.dailyLogs.map((l) =>
        l.id === logId ? { ...l, photos: [...(l.photos ?? []), photo] } : l
      ),
    }));
    showToast('Đã đính kèm ảnh hiện trạng vào nhật ký.');
  };

  const handleQuickAttachZonePhoto = (zoneName: string, photo: Omit<SitePhoto, 'id'>) => {
    if (!guardFieldWrite()) return;
    const newPhoto: SitePhoto = {
      ...photo,
      id: `ph-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    setState((prev) => {
      const existing = prev.dailyLogs.find((l) => l.dayNumber === prev.currentDay);
      if (existing) {
        return {
          ...prev,
          dailyLogs: prev.dailyLogs.map((l) =>
            l.id === existing.id
              ? { ...l, photos: [newPhoto, ...(l.photos ?? [])] }
              : l
          ),
        };
      }
      const createdLog: SiteDailyLog = {
        id: `log-${Date.now()}`,
        dayNumber: prev.currentDay,
        dateLabel: formatDayToFullDate(prev.projectStartDate, prev.currentDay),
        weather: 'Nắng ráo',
        manpowerArch: 14,
        manpowerMe: 12,
        summary: `Cập nhật hình ảnh hiện trạng thi công khu vực ${zoneName}.`,
        safetyStatus: 'An toàn',
        supervisor: currentUser?.fullName || 'Trần Anh Phương',
        photos: [newPhoto],
      };
      return {
        ...prev,
        dailyLogs: [createdLog, ...prev.dailyLogs],
      };
    });
    showToast(`Đã lưu ảnh khu vực ${zoneName} vào Ngày ${state.currentDay}.`);
  };

  const handleRemovePhotoFromLog = (logId: string, photoId: string) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      dailyLogs: prev.dailyLogs.map((l) =>
        l.id === logId
          ? { ...l, photos: (l.photos ?? []).filter((ph) => ph.id !== photoId) }
          : l
      ),
    }));
    showToast('Đã xóa ảnh khỏi nhật ký.');
  };

  const handleArchiveIssuedReport = (report: Omit<IssuedDailyReport, 'id'>) => {
    if (!guardMasterWrite()) return;
    const newRep: IssuedDailyReport = {
      ...report,
      id: `rep-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    };
    setState((prev) => ({
      ...prev,
      issuedReports: [newRep, ...(prev.issuedReports ?? [])],
    }));
    showToast(`Đã lưu Báo cáo Ngày ${report.dayNumber} vào lịch sử phát hành.`);
  };

  const handleCommitShiftClose = (
    logPayload: Omit<SiteDailyLog, 'id'>,
    reportsToIssue: Omit<IssuedDailyReport, 'id'>[]
  ) => {
    if (!guardFieldWrite()) return;
    setState((prev) => {
      const existing = prev.dailyLogs.find((l) => l.dayNumber === logPayload.dayNumber);
      const updatedLogs = existing
        ? prev.dailyLogs.map((l) =>
            l.id === existing.id
              ? {
                  ...l,
                  ...logPayload,
                  photos:
                    (logPayload.photos?.length ?? 0) > 0 ? logPayload.photos : l.photos,
                }
              : l
          )
        : [{ ...logPayload, id: `log-${Date.now()}` }, ...prev.dailyLogs];

      const stampedReports: IssuedDailyReport[] = canEditMaster
        ? reportsToIssue.map((r, idx) => ({
            ...r,
            id: `rep-${Date.now()}-${idx}`,
          }))
        : [];

      return {
        ...prev,
        dailyLogs: updatedLogs,
        issuedReports: [...stampedReports, ...(prev.issuedReports ?? [])],
      };
    });
    showToast(
      canEditMaster
        ? `Đã chốt ca Ngày ${logPayload.dayNumber} và phát hành song song 2 báo cáo!`
        : `Đã lưu nhật ký công việc & vướng mắc Ngày ${logPayload.dayNumber}.`
    );
  };

  const handleImportScheduleExcel = (payload: {
    tasks: Omit<WbsTask, 'id'>[];
    milestones: Omit<ProjectMilestone, 'id'>[];
    dailyLogs: Omit<SiteDailyLog, 'id'>[];
    mode: 'merge' | 'replace';
  }) => {
    if (!guardMasterWrite()) return;
    const stamp = Date.now();
    setState((prev) => {
      let nextTasks = prev.tasks;
      let nextMilestones = prev.milestones;
      let nextLogs = prev.dailyLogs;

      if (payload.tasks.length > 0) {
        if (payload.mode === 'replace') {
          nextTasks = payload.tasks.map((t, idx) => ({ ...t, id: `t-${stamp}-${idx}` }));
        } else {
          const updated = [...prev.tasks];
          const codeMap = new Map<string, number>();
          updated.forEach((t, idx) => codeMap.set(t.wbsCode.trim().toLowerCase(), idx));
          payload.tasks.forEach((inc, idx) => {
            const key = inc.wbsCode.trim().toLowerCase();
            const existingIdx = codeMap.get(key);
            if (existingIdx !== undefined) {
              updated[existingIdx] = { ...inc, id: updated[existingIdx].id };
            } else {
              codeMap.set(key, updated.length);
              updated.push({ ...inc, id: `t-${stamp}-${idx}` });
            }
          });
          nextTasks = updated;
        }
      }

      if (payload.milestones.length > 0) {
        if (payload.mode === 'replace') {
          nextMilestones = payload.milestones.map((m, idx) => ({ ...m, id: `m-${stamp}-${idx}` }));
        } else {
          const updated = [...prev.milestones];
          const codeMap = new Map<string, number>();
          updated.forEach((m, idx) => codeMap.set(m.code.trim().toLowerCase(), idx));
          payload.milestones.forEach((inc, idx) => {
            const key = inc.code.trim().toLowerCase();
            const existingIdx = codeMap.get(key);
            if (existingIdx !== undefined) {
              updated[existingIdx] = { ...inc, id: updated[existingIdx].id };
            } else {
              codeMap.set(key, updated.length);
              updated.push({ ...inc, id: `m-${stamp}-${idx}` });
            }
          });
          nextMilestones = updated;
        }
      }

      if (payload.dailyLogs.length > 0) {
        const photosByDay = new Map<number, SitePhoto[]>();
        prev.dailyLogs.forEach((l) => {
          if (l.photos?.length) photosByDay.set(l.dayNumber, l.photos);
        });

        if (payload.mode === 'replace') {
          nextLogs = payload.dailyLogs.map((l, idx) => ({
            ...l,
            id: `log-${stamp}-${idx}`,
            photos: photosByDay.get(l.dayNumber) ?? [],
          }));
        } else {
          const updated = [...prev.dailyLogs];
          const dayMap = new Map<number, number>();
          updated.forEach((l, idx) => dayMap.set(l.dayNumber, idx));
          const brandNew: SiteDailyLog[] = [];
          payload.dailyLogs.forEach((inc, idx) => {
            const existingIdx = dayMap.get(inc.dayNumber);
            if (existingIdx !== undefined) {
              updated[existingIdx] = {
                ...inc,
                id: updated[existingIdx].id,
                photos: updated[existingIdx].photos ?? [],
              };
            } else {
              brandNew.push({
                ...inc,
                id: `log-${stamp}-${idx}`,
                photos: [],
              });
            }
          });
          nextLogs = [...brandNew, ...updated];
        }
      }

      return {
        ...prev,
        tasks: nextTasks,
        milestones: nextMilestones,
        dailyLogs: nextLogs,
      };
    });

    showToast(
      `Đã nhập từ Excel: ${payload.tasks.length} WBS · ${payload.milestones.length} cột mốc · ${payload.dailyLogs.length} nhật ký.`
    );
  };

  const handleUpdateSdwStatus = (id: string, status: SdwStatus) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      sdwDrawings: prev.sdwDrawings.map((d) =>
        d.id === id
          ? {
              ...d,
              status,
              approvedDay: status === 'approved' ? prev.currentDay : d.approvedDay,
            }
          : d
      ),
    }));
  };

  const handleToggleSdwChecklist = (id: string, index: number) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      sdwDrawings: prev.sdwDrawings.map((d) =>
        d.id === id
          ? {
              ...d,
              checklist: d.checklist.map((item, idx) =>
                idx === index ? { ...item, done: !item.done } : item
              ),
            }
          : d
      ),
    }));
  };

  const handleAddSdwDrawing = (drawing: Omit<SdwDrawing, 'id'>) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      sdwDrawings: [...prev.sdwDrawings, { ...drawing, id: `sdw-${Date.now()}` }],
    }));
    showToast(`Đã bổ sung bản vẽ ${drawing.code} vào danh mục SDW.`);
  };

  const handleUpdateProcurementStatus = (id: string, status: ProcurementStatus) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      procurementItems: prev.procurementItems.map((item) =>
        item.id === id ? { ...item, status } : item
      ),
    }));
  };

  const handleAddProcurementItem = (item: Omit<ProcurementItem, 'id'>) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      procurementItems: [...prev.procurementItems, { ...item, id: `pr-${Date.now()}` }],
    }));
    showToast(`Đã thêm gói vật tư ${item.code}.`);
  };

  const handleUpdateRfiStatus = (id: string, status: RfiStatus) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      rfiIssues: prev.rfiIssues.map((r) => (r.id === id ? { ...r, status } : r)),
    }));
  };

  const handleAddRfi = (rfi: Omit<RfiIssue, 'id'>) => {
    if (!guardFieldWrite()) return;
    const safeRfi: Omit<RfiIssue, 'id'> = canEditMaster ? rfi : { ...rfi, status: 'open' };
    setState((prev) => ({
      ...prev,
      rfiIssues: [{ ...safeRfi, id: `rfi-${Date.now()}` }, ...prev.rfiIssues],
    }));
    showToast(`Đã gửi yêu cầu kỹ thuật ${safeRfi.code}.`);
  };

  const handleImportProcurementAndRfi = (payload: {
    procurementItems: Omit<ProcurementItem, 'id'>[];
    rfiIssues: Omit<RfiIssue, 'id'>[];
    mode: 'merge' | 'replace';
  }) => {
    if (!guardMasterWrite()) return;
    const stamp = Date.now();
    setState((prev) => {
      let nextProcurement = prev.procurementItems;
      let nextRfi = prev.rfiIssues;

      if (payload.procurementItems.length > 0) {
        if (payload.mode === 'replace') {
          nextProcurement = payload.procurementItems.map((item, idx) => ({
            ...item,
            id: `pr-${stamp}-${idx}`,
          }));
        } else {
          const updated = [...prev.procurementItems];
          const codeIndexMap = new Map<string, number>();
          updated.forEach((p, idx) => codeIndexMap.set(p.code.trim().toLowerCase(), idx));

          payload.procurementItems.forEach((incoming, idx) => {
            const key = incoming.code.trim().toLowerCase();
            const existingIdx = codeIndexMap.get(key);
            if (existingIdx !== undefined) {
              updated[existingIdx] = {
                ...incoming,
                id: updated[existingIdx].id,
              };
            } else {
              codeIndexMap.set(key, updated.length);
              updated.push({
                ...incoming,
                id: `pr-${stamp}-${idx}`,
              });
            }
          });
          nextProcurement = updated;
        }
      }

      if (payload.rfiIssues.length > 0) {
        if (payload.mode === 'replace') {
          nextRfi = payload.rfiIssues.map((rfi, idx) => ({
            ...rfi,
            id: `rfi-${stamp}-${idx}`,
          }));
        } else {
          const updated = [...prev.rfiIssues];
          const codeIndexMap = new Map<string, number>();
          updated.forEach((r, idx) => codeIndexMap.set(r.code.trim().toLowerCase(), idx));

          const newOnes: RfiIssue[] = [];
          payload.rfiIssues.forEach((incoming, idx) => {
            const key = incoming.code.trim().toLowerCase();
            const existingIdx = codeIndexMap.get(key);
            if (existingIdx !== undefined) {
              updated[existingIdx] = {
                ...incoming,
                id: updated[existingIdx].id,
              };
            } else {
              newOnes.push({
                ...incoming,
                id: `rfi-${stamp}-${idx}`,
              });
            }
          });
          nextRfi = [...newOnes, ...updated];
        }
      }

      return {
        ...prev,
        procurementItems: nextProcurement,
        rfiIssues: nextRfi,
      };
    });

    showToast(
      `Đã nhập từ Excel: ${payload.procurementItems.length} vật tư · ${payload.rfiIssues.length} RFI.`
    );
  };

  const handleUpdateZoneProgress = (zoneId: string, progress: number) => {
    if (!guardFieldWrite()) return;
    setState((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.id === zoneId ? { ...z, progress } : z)),
    }));
  };

  const handleUpdateZoneTrade = (zoneId: string, trade: ZoneTradeKey, value: number) => {
    if (!guardFieldWrite()) return;
    setState((prev) => {
      const nextZones = prev.zones.map((z) => {
        if (z.id !== zoneId) return z;
        const nextTrades = { ...z.tradeProgress, [trade]: value };
        return {
          ...z,
          tradeProgress: nextTrades,
          progress: computeZoneProgress(nextTrades),
        };
      });
      return {
        ...prev,
        zones: nextZones,
        tasks: syncTasksFromZones(prev.tasks, nextZones),
      };
    });
  };

  const handleUpdateZoneNotes = (zoneId: string, siteNotes: string) => {
    if (!guardFieldWrite()) return;
    setState((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.id === zoneId ? { ...z, siteNotes } : z)),
    }));
  };

  const handleAddDesignAsset = (asset: Omit<ZoneDesignAsset, 'id'>) => {
    if (!guardFieldWrite()) return;
    setState((prev) => ({
      ...prev,
      designAssets: [{ ...asset, id: `asset-${Date.now()}` }, ...(prev.designAssets ?? [])],
    }));
    showToast('Đã lưu tài liệu vào Hồ sơ Thiết kế 3D khu vực.');
  };

  const handleRemoveDesignAsset = (assetId: string) => {
    if (!guardMasterWrite()) return;
    setState((prev) => ({
      ...prev,
      designAssets: (prev.designAssets ?? []).filter((a) => a.id !== assetId),
    }));
    showToast('Đã xóa tài liệu khỏi Hồ sơ 3D.');
  };

  const handleExportJson = () => {
    downloadTextFile(
      `PXC_SiteControl_Day${state.currentDay}.json`,
      JSON.stringify(state, null, 2),
      'application/json;charset=utf-8'
    );
    showToast('Đã xuất tệp sao lưu JSON tiến độ công trường.');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!guardMasterWrite()) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<ProjectState>;
        if (parsed && Array.isArray(parsed.sdwDrawings) && Array.isArray(parsed.zones)) {
          setState(hydrateProjectState(parsed));
          showToast('Đã khôi phục dữ liệu công trường từ tệp JSON.');
        } else {
          showToast('Tệp JSON không đúng cấu trúc dự án PXC.');
        }
      } catch {
        showToast('Không thể đọc tệp JSON đã chọn.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetBaseline = async () => {
    if (!guardMasterWrite()) return;
    skipNextServerPushRef.current = true;
    serverRevisionRef.current = 0;
    setState(INITIAL_PROJECT_STATE);
    setShowResetConfirm(false);
    try {
      await authFetch('/api/workspace/state', { method: 'DELETE' });
    } catch {
      // Ignore
    }
    showToast('Đã khôi phục toàn bộ dữ liệu gốc theo hồ sơ thiết kế PXC.');
  };

  const activeNav =
    visibleNavItems.find((n) => n.id === activeTab) ?? visibleNavItems[0];
  const activeDrawerDrawing =
    pdfDrawer.drawingId
      ? state.sdwDrawings.find((d) => d.id === pdfDrawer.drawingId) ?? null
      : null;

  const openSdwCount = state.sdwDrawings.filter((d) => d.status !== 'approved').length;
  const openRfiCount = state.rfiIssues.filter((r) => r.status !== 'resolved').length;
  const handoverDateLabel = formatDayToFullDate(state.projectStartDate, state.durationDays);
  const syncTimeFormatted = syncInfo.updatedAt
    ? new Date(syncInfo.updatedAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const mobileBottomTabs = isReadOnly
    ? [
        { id: 'overview' as ActiveTab, label: 'Tổng quan', icon: LayoutDashboard },
        { id: 'site_control' as ActiveTab, label: 'A-02', icon: HardHat },
        { id: 'design_3d' as ActiveTab, label: 'Hồ sơ 3D', icon: Box },
        { id: 'daily_report' as ActiveTab, label: 'Báo cáo', icon: FileCheck2 },
      ]
    : [
        { id: 'overview' as ActiveTab, label: 'Tổng quan', icon: LayoutDashboard },
        { id: 'site_control' as ActiveTab, label: 'A-02', icon: HardHat },
        { id: 'design_3d' as ActiveTab, label: '3D', icon: Box },
        { id: 'shift_close' as ActiveTab, label: 'Chốt ca', icon: ClipboardCheck },
        { id: 'daily_report' as ActiveTab, label: 'Báo cáo', icon: FileCheck2 },
      ];

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] px-4 text-xs text-slate-600">
        Đang khôi phục phiên làm việc PXC Control...
      </div>
    );
  }

  if (!currentUser) {
    return <LoginScreen notice={authNotice} onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div className="flex min-h-screen bg-[#F7F8FA] text-slate-900">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        {/* Brand Wordmark */}
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#0098A1] font-mono text-xs font-semibold text-white">
            PX
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold tracking-tight text-slate-900">
              PXC Control
            </div>
            <div className="truncate text-[11px] text-slate-500">
              TONA CORP · OneHub 6F
            </div>
          </div>
        </div>

        {/* Authenticated User & Permission Card */}
        <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate font-semibold text-slate-900">{currentUser.fullName}</div>
              <div className="truncate text-[11px] text-slate-500">{currentUser.organization}</div>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Đăng xuất"
              className="inline-flex h-7 shrink-0 items-center gap-1 border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:border-red-200 hover:text-red-700"
            >
              <LogOut className="h-3 w-3" />
              Thoát
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold ${ROLE_META[userRole].badgeClass}`}
            >
              <Shield className="h-2.5 w-2.5" />
              {ROLE_META[userRole].shortLabel}
            </span>
            <button
              type="button"
              onClick={() => setShowChangePassword(true)}
              className="inline-flex h-6 items-center gap-1 border border-slate-200 bg-white px-2 text-[10px] font-medium text-slate-700 hover:border-[#0098A1] hover:text-[#007780]"
            >
              <KeyRound className="h-2.5 w-2.5 text-[#0098A1]" />
              Đổi mật khẩu
            </button>
          </div>
          <p className="mt-1.5 text-[10px] leading-snug text-slate-500">
            {ROLE_META[userRole].description}
          </p>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-0.5 p-3">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const counter =
              item.id === 'sdw'
                ? `${state.sdwDrawings.length - openSdwCount}/${state.sdwDrawings.length}`
                : item.id === 'procurement' && openRfiCount > 0
                ? `${openRfiCount} RFI`
                : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#E6F6F7] text-[#006B72]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#0098A1]' : 'text-slate-400'
                    }`}
                  />
                  {item.label}
                </span>
                {counter && (
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {counter}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Interactive Day Reporting Selector */}
        <div className="border-t border-slate-200 p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700">Mốc báo cáo hiện tại</span>
            <span className="font-mono font-semibold tabular-nums text-[#007780]">
              Ngày {state.currentDay}/60
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={60}
            disabled={!canEditMaster}
            value={state.currentDay}
            onChange={(e) =>
              canEditMaster &&
              setState((prev) => ({ ...prev, currentDay: Number(e.target.value) }))
            }
            aria-label="Chọn ngày báo cáo trong khung 60 ngày"
            className="mt-2 w-full accent-[#0098A1] disabled:cursor-not-allowed disabled:opacity-60"
          />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
            <span>17/11</span>
            <span className="font-semibold text-slate-700">
              {formatDayToFullDate(state.projectStartDate, state.currentDay)}
            </span>
            <span className="font-semibold text-[#007780]">15/01/27</span>
          </div>
        </div>

        {/* Multi-Device Server Sync + JSON Backup Footer */}
        <div className="border-t border-slate-200 bg-slate-50/70 p-4 text-[11px] text-slate-500">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
              <Cloud className="h-3.5 w-3.5 text-[#0098A1]" />
              Đồng bộ máy chủ
            </span>
            <button
              type="button"
              onClick={() =>
                isReadOnly ? void pullFromServer(true) : void pushToServer(state)
              }
              className="inline-flex items-center gap-1 font-medium text-[#007780] hover:underline"
              title="Đồng bộ dữ liệu giữa các thiết bị"
            >
              <RefreshCw
                className={`h-3 w-3 ${syncInfo.status === 'syncing' ? 'animate-spin' : ''}`}
              />
              Đồng bộ ngay
            </button>
          </div>
          <div className="mt-1 flex items-center gap-1 font-mono text-[10px] text-slate-500">
            {syncInfo.status === 'synced' ? (
              <>
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                <span>
                  #{syncInfo.revision} · {syncTimeFormatted ?? 'Đã lưu'}
                  {syncInfo.updatedBy ? ` (${syncInfo.updatedBy})` : ''}
                </span>
              </>
            ) : (
              <span>Lưu tự động trên máy chủ &amp; trình duyệt</span>
            )}
          </div>

          <div className="mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="flex flex-1 items-center justify-center gap-1 border border-slate-200 bg-white py-1.5 font-medium text-slate-700 hover:bg-slate-50"
              title="Xuất sao lưu JSON"
            >
              <Download className="h-3 w-3" />
              Lưu JSON
            </button>
            {canEditMaster && (
              <>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-1 border border-slate-200 bg-white py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                  title="Nhập tệp JSON"
                >
                  <Upload className="h-3 w-3" />
                  Nhập
                </button>
                <button
                  type="button"
                  onClick={() => setShowResetConfirm(true)}
                  className="flex items-center justify-center border border-slate-200 bg-white px-2 py-1.5 text-slate-500 hover:text-red-700"
                  title="Khôi phục dữ liệu gốc"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </>
            )}
          </div>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportJson}
            className="hidden"
          />
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center bg-[#0098A1] font-mono text-[11px] font-semibold text-white">
                  PX
                </span>
                <span className="text-sm font-bold text-slate-900">PXC Control</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-10 w-10 items-center justify-center text-slate-500 hover:bg-slate-100"
                aria-label="Đóng menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-900">
                    {currentUser.fullName}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {currentUser.organization}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex h-8 shrink-0 items-center gap-1 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700"
                >
                  <LogOut className="h-3 w-3" />
                  Đăng xuất
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold ${ROLE_META[userRole].badgeClass}`}
                >
                  <Shield className="h-2.5 w-2.5" />
                  {ROLE_META[userRole].label}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowChangePassword(true);
                  }}
                  className="inline-flex h-8 items-center gap-1 border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700"
                >
                  <KeyRound className="h-3 w-3 text-[#0098A1]" />
                  Đổi mật khẩu
                </button>
              </div>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium ${
                      isActive ? 'bg-[#E6F6F7] text-[#006B72]' : 'text-slate-600'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Mobile Day Reporting Slider */}
            <div className="border-t border-slate-200 px-4 py-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700">Mốc báo cáo</span>
                <span className="font-mono font-semibold text-[#007780]">
                  N{state.currentDay}/60 · {formatDayToFullDate(state.projectStartDate, state.currentDay)}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={60}
                disabled={!canEditMaster}
                value={state.currentDay}
                onChange={(e) =>
                  canEditMaster &&
                  setState((prev) => ({ ...prev, currentDay: Number(e.target.value) }))
                }
                aria-label="Chọn ngày báo cáo trong khung 60 ngày"
                className="mt-2 h-6 w-full accent-[#0098A1] disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>

            {/* Mobile Sync + JSON Backup Footer */}
            <div className="space-y-2 border-t border-slate-200 bg-slate-50/70 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-xs">
              <button
                type="button"
                onClick={() => {
                  void (isReadOnly ? pullFromServer(true) : pushToServer(state));
                  setMobileMenuOpen(false);
                }}
                className="flex min-h-[40px] w-full items-center justify-center gap-1.5 border border-slate-200 bg-white font-medium text-[#007780]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncInfo.status === 'syncing' ? 'animate-spin' : ''}`}
                />
                Đồng bộ máy chủ {syncInfo.revision ? `(#${syncInfo.revision})` : ''}
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="flex min-h-[40px] flex-1 items-center justify-center gap-1 border border-slate-200 bg-white font-medium text-slate-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  Lưu JSON
                </button>
                {canEditMaster && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        importInputRef.current?.click();
                        setMobileMenuOpen(false);
                      }}
                      className="flex min-h-[40px] flex-1 items-center justify-center gap-1 border border-slate-200 bg-white font-medium text-slate-700"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Nhập
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowResetConfirm(true);
                        setMobileMenuOpen(false);
                      }}
                      className="flex min-h-[40px] items-center justify-center border border-slate-200 bg-white px-3 text-slate-500 hover:text-red-700"
                      aria-label="Khôi phục dữ liệu gốc"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (Strict 3-Zone Contract) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-4 lg:gap-6 lg:px-6">
          {/* Zone 1: Breadcrumb */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 shrink-0 items-center justify-center border border-slate-200 text-slate-600 lg:hidden"
              aria-label="Mở menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="hidden font-medium text-slate-500 whitespace-nowrap sm:inline">
                Phoenix Contact R&amp;D
              </span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <h1 className="truncate text-sm font-semibold text-slate-900">
                {activeNav.breadcrumb}
              </h1>
            </div>
          </div>

          {/* Zone 2: Field Execution Schedule Parameters */}
          <div className="hidden items-center gap-3 font-mono text-xs tabular-nums text-slate-500 xl:flex whitespace-nowrap">
            <span>{ROLE_META[userRole].shortLabel}</span>
            <span className="text-slate-300">·</span>
            <span className="font-semibold text-[#007780]">Bàn giao {handoverDateLabel}</span>
            <span className="text-slate-300">·</span>
            <span>Ngày {state.currentDay}/60</span>
            <span className="text-slate-300">·</span>
            <span>{PROJECT_INFO.netAreaM2} m²</span>
          </div>

          {/* Zone 3: Single Primary Action */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setPdfDrawer({ isOpen: true, page: 1, drawingId: null })}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 bg-[#0098A1] px-3 text-xs font-medium text-white whitespace-nowrap hover:bg-[#007780] sm:h-8 sm:px-3.5"
            >
              <FileText className="h-3.5 w-3.5" />
              <span className="sm:hidden">PDF (37)</span>
              <span className="hidden sm:inline">Hồ sơ PDF (37 trang)</span>
            </button>
          </div>
        </header>

        {/* Subtle Read-only Banner for Director / Client Mode */}
        {isReadOnly && (
          <div className="border-b border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900 sm:px-4 lg:px-6">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
              <span>
                Đang đăng nhập với tài khoản <strong>{currentUser.fullName}</strong> (
                {ROLE_META[userRole].label} · Chỉ xem, tự động làm mới dữ liệu công trường mỗi 20 giây).
              </span>
            </div>
          </div>
        )}

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-3 pb-24 sm:p-4 lg:p-6 lg:pb-6">
          {activeTab === 'overview' && (
            <OverviewDashboard
              state={state}
              readOnly={isReadOnly}
              onNavigate={setActiveTab}
              onOpenPdfPage={(page) => setPdfDrawer({ isOpen: true, page, drawingId: null })}
              onUpdateZoneProgress={handleUpdateZoneProgress}
            />
          )}

          {activeTab === 'site_control' && (
            <SiteControlView
              state={state}
              readOnly={isReadOnly}
              canEditMaster={canEditMaster}
              onUpdateZoneTrade={handleUpdateZoneTrade}
              onUpdateZoneNotes={handleUpdateZoneNotes}
              onUpdateTaskProgress={handleUpdateTaskProgress}
              onQuickAttachZonePhoto={handleQuickAttachZonePhoto}
              onRemovePhotoFromLog={handleRemovePhotoFromLog}
              onNavigate={setActiveTab}
              onOpenPdfPage={(page) => setPdfDrawer({ isOpen: true, page, drawingId: null })}
            />
          )}

          {activeTab === 'shift_close' && (
            <ShiftCloseWizard
              state={state}
              readOnly={isReadOnly}
              onUpdateZoneTrade={handleUpdateZoneTrade}
              onQuickAttachZonePhoto={handleQuickAttachZonePhoto}
              onRemovePhotoFromLog={handleRemovePhotoFromLog}
              onCommitShiftClose={handleCommitShiftClose}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'daily_report' && (
            <DailyReportStudio
              state={state}
              userRole={userRole}
              onArchiveIssuedReport={canEditMaster ? handleArchiveIssuedReport : undefined}
            />
          )}

          {activeTab === 'design_3d' && (
            <Design3DHubView
              state={state}
              readOnly={isReadOnly}
              canEditMaster={canEditMaster}
              onUpdateZoneTrade={handleUpdateZoneTrade}
              onAddDesignAsset={handleAddDesignAsset}
              onRemoveDesignAsset={handleRemoveDesignAsset}
            />
          )}

          {activeTab === 'schedule' && (
            <ScheduleGanttView
              state={state}
              canEditMaster={canEditMaster}
              readOnly={isReadOnly}
              onUpdateTaskProgress={handleUpdateTaskProgress}
              onAddTask={handleAddTask}
              onUpdateMilestoneStatus={handleUpdateMilestoneStatus}
              onAddDailyLog={handleAddDailyLog}
              onAddPhotoToLog={handleAddPhotoToLog}
              onRemovePhotoFromLog={handleRemovePhotoFromLog}
              onImportScheduleExcel={canEditMaster ? handleImportScheduleExcel : undefined}
            />
          )}

          {activeTab === 'sdw' && (
            <SdwRegisterView
              state={state}
              canEditMaster={canEditMaster}
              onOpenDrawing={(drw) =>
                setPdfDrawer({ isOpen: true, page: drw.pdfPage, drawingId: drw.id })
              }
              onUpdateStatus={handleUpdateSdwStatus}
              onAddDrawing={handleAddSdwDrawing}
            />
          )}

          {activeTab === 'procurement' && (
            <ProcurementRfiView
              state={state}
              canEditMaster={canEditMaster}
              readOnly={isReadOnly}
              onUpdateProcurementStatus={handleUpdateProcurementStatus}
              onAddProcurementItem={handleAddProcurementItem}
              onUpdateRfiStatus={handleUpdateRfiStatus}
              onAddRfi={handleAddRfi}
              onImportExcelData={canEditMaster ? handleImportProcurementAndRfi : undefined}
              onOpenPdfPage={(page) => setPdfDrawer({ isOpen: true, page, drawingId: null })}
            />
          )}

          {activeTab === 'docs_ai' && <DocumentAnalyzerView state={state} />}

          {activeTab === 'logistics' && <SiteMapsLogistics />}

          {activeTab === 'team_access' && currentUser.role === 'admin' && (
            <TeamAccessView
              currentUser={currentUser}
              onNotify={showToast}
              onCurrentUserUpdated={(updated) => setCurrentUser(updated)}
            />
          )}
        </main>
      </div>

      {/* In-App PDF Drawing Viewer Drawer */}
      <PdfDrawingDrawer
        isOpen={pdfDrawer.isOpen}
        page={pdfDrawer.page}
        drawing={activeDrawerDrawing}
        projectStartDate={state.projectStartDate}
        canEditMaster={canEditMaster}
        onClose={() => setPdfDrawer((p) => ({ ...p, isOpen: false }))}
        onPageChange={(page) => setPdfDrawer((p) => ({ ...p, page }))}
        onUpdateDrawingStatus={handleUpdateSdwStatus}
        onToggleChecklist={handleToggleSdwChecklist}
        onAnalyzeInAi={() => {
          setPdfDrawer((p) => ({ ...p, isOpen: false }));
          setActiveTab('docs_ai');
        }}
      />

      {/* Reset Baseline Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Khôi phục dữ liệu gốc công trường?
              </h3>
            </div>
            <div className="p-5 text-xs leading-relaxed text-slate-600">
              Thao tác này sẽ đặt lại toàn bộ tiến độ WBS 60 ngày (bàn giao 15/01/2027), tiến độ
              16 khu vực, danh mục 31 bản vẽ SDW, nhật ký ảnh hiện trường và lịch sử báo cáo về dữ
              liệu chuẩn ban đầu. Bạn nên lưu tệp JSON trước nếu cần giữ lại các cập nhật hiện tại.
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="h-8 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void handleResetBaseline()}
                className="h-8 bg-red-600 px-4 text-xs font-medium text-white hover:bg-red-700"
              >
                Khôi phục gốc
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Field Navigation Bar */}
      <nav
        aria-label="Điều hướng nhanh công trường"
        className={`fixed inset-x-0 bottom-0 z-30 grid border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden ${
          mobileBottomTabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
        }`}
      >
        {mobileBottomTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[10px] font-medium ${
                isActive ? 'bg-[#E6F6F7]/70 text-[#006B72]' : 'text-slate-600'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#0098A1]' : 'text-slate-400'}`} />
              <span className="max-w-full truncate">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Change Password Modal */}
      {showChangePassword && (
        <ChangePasswordModal
          currentUser={currentUser}
          onClose={() => setShowChangePassword(false)}
          onSuccess={(updatedUser) => {
            setCurrentUser(updatedUser);
            setShowChangePassword(false);
            showToast('Đã đổi mật khẩu thành công.');
          }}
        />
      )}

      {/* Subtle Toast Feedback */}
      {toastMessage && (
        <div className="fixed inset-x-3 bottom-20 z-50 border border-slate-700 bg-slate-900 px-4 py-2.5 text-center text-xs font-medium text-white sm:inset-x-auto sm:right-5 sm:text-left lg:bottom-5">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
