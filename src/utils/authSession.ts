import { UserRole } from '../types';

// Session Bearer token is kept strictly in JS memory (never localStorage/sessionStorage).
let memoryToken: string | null = null;

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function clearAuthToken(): void {
  memoryToken = null;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (!API_BASE_URL) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'PXC-Control');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const target = typeof input === 'string' ? resolveApiUrl(input) : input;
  return fetch(target, {
    ...init,
    credentials: 'include',
    headers,
  });
}

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    readOnly: boolean;
    canEditMaster: boolean;
    canSubmitField: boolean;
    canManageUsers: boolean;
    description: string;
  }
> = {
  admin: {
    label: 'Quản trị hệ thống (Admin)',
    shortLabel: 'Admin',
    badgeClass: 'bg-slate-900 text-white',
    readOnly: false,
    canEditMaster: true,
    canSubmitField: true,
    canManageUsers: true,
    description: 'Quản lý danh sách nhân sự được đăng nhập, phân quyền & toàn quyền dữ liệu dự án.',
  },
  commander: {
    label: 'Chỉ huy trưởng (CHT)',
    shortLabel: 'Chỉ huy trưởng',
    badgeClass: 'bg-[#0098A1] text-white',
    readOnly: false,
    canEditMaster: true,
    canSubmitField: true,
    canManageUsers: false,
    description: 'Toàn quyền chỉnh sửa tiến độ, SDW, vật tư, chốt/duyệt RFI & phát hành báo cáo.',
  },
  coordinator: {
    label: 'Điều phối dự án',
    shortLabel: 'Điều phối dự án',
    badgeClass: 'bg-[#007780] text-white',
    readOnly: false,
    canEditMaster: true,
    canSubmitField: true,
    canManageUsers: false,
    description: 'Toàn quyền chỉnh sửa dữ liệu kỹ thuật, tiến độ 60 ngày, xử lý RFI & phát hành báo cáo.',
  },
  supervisor: {
    label: 'Kỹ sư giám sát hiện trường',
    shortLabel: 'Kỹ sư giám sát',
    badgeClass: 'bg-amber-100 text-amber-800 border border-amber-300',
    readOnly: false,
    canEditMaster: false,
    canSubmitField: true,
    canManageUsers: false,
    description: 'Cập nhật tiến độ thi công, ghim ảnh thực tế, gửi RFI mới & ghi nhật ký công việc hàng ngày.',
  },
  subcontractor: {
    label: 'Nhà thầu phụ thi công',
    shortLabel: 'Nhà thầu phụ',
    badgeClass: 'bg-sky-100 text-sky-800 border border-sky-300',
    readOnly: false,
    canEditMaster: false,
    canSubmitField: true,
    canManageUsers: false,
    description: 'Cập nhật khối lượng khu vực phụ trách, ghim ảnh hiện trạng, gửi RFI & báo cáo vướng mắc.',
  },
  director: {
    label: 'Ban Giám đốc (TONA CORP)',
    shortLabel: 'Ban Giám đốc',
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-300',
    readOnly: true,
    canEditMaster: false,
    canSubmitField: false,
    canManageUsers: false,
    description: 'Chế độ theo dõi điều hành tổng thể & xem lịch sử báo cáo BGĐ (Chỉ xem).',
  },
  client: {
    label: 'Khách hàng (Phoenix Contact)',
    shortLabel: 'Phoenix Contact',
    badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    readOnly: true,
    canEditMaster: false,
    canSubmitField: false,
    canManageUsers: false,
    description: 'Chế độ theo dõi tiến độ, mặt bằng A-02, mô hình 3D & Báo cáo CĐT (Chỉ xem).',
  },
};

export function canEditMasterData(role: UserRole): boolean {
  return ROLE_META[role]?.canEditMaster ?? false;
}

export function canSubmitFieldUpdates(role: UserRole): boolean {
  return ROLE_META[role]?.canSubmitField ?? false;
}

export function isReadOnlyUser(role: UserRole): boolean {
  return ROLE_META[role]?.readOnly ?? true;
}
