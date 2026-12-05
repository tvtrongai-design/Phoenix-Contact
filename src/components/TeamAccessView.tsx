import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Lock,
  Mail,
  Phone,
  Plus,
  Search,
  Shield,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AuthorizedUser, UserRole } from '../types';
import { ROLE_META, authFetch } from '../utils/authSession';
import { exportRosterExcel, parseRosterExcel } from '../utils/scheduleExcel';

interface TeamAccessViewProps {
  currentUser: AuthorizedUser;
  onNotify: (msg: string) => void;
  onCurrentUserUpdated?: (user: AuthorizedUser) => void;
}

const ASSIGNABLE_ROLES: UserRole[] = [
  'admin',
  'commander',
  'coordinator',
  'supervisor',
  'subcontractor',
  'director',
  'client',
];

export const TeamAccessView: React.FC<TeamAccessViewProps> = ({
  currentUser,
  onNotify,
  onCurrentUserUpdated,
}) => {
  const [users, setUsers] = useState<AuthorizedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<AuthorizedUser | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const excelInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    organization: 'TONA CORP',
    role: 'supervisor' as UserRole,
    active: true,
    resetPassword: false,
  });

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/roster');
      const data = (await res.json()) as { users?: AuthorizedUser[]; error?: string };
      if (res.ok && Array.isArray(data.users)) {
        setUsers(data.users);
      } else {
        onNotify(data.error || 'Không thể tải danh sách nhân sự.');
      }
    } catch {
      onNotify('Lỗi kết nối khi tải danh sách nhân sự.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  const metrics = useMemo(() => {
    const activeCount = users.filter((u) => u.active).length;
    const masterCount = users.filter((u) =>
      ['admin', 'commander', 'coordinator'].includes(u.role)
    ).length;
    const fieldCount = users.filter((u) =>
      ['supervisor', 'subcontractor'].includes(u.role)
    ).length;
    const viewerCount = users.filter((u) => ['director', 'client'].includes(u.role)).length;
    return { total: users.length, activeCount, masterCount, fieldCount, viewerCount };
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${u.fullName} ${u.email} ${u.phone} ${u.organization}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, roleFilter, search]);

  const openAddModal = () => {
    setEditingUser(null);
    setFormError(null);
    setForm({
      fullName: '',
      email: '',
      phone: '',
      organization: 'Đội thi công / Giám sát',
      role: 'supervisor',
      active: true,
      resetPassword: false,
    });
    setShowModal(true);
  };

  const openEditModal = (u: AuthorizedUser) => {
    setEditingUser(u);
    setFormError(null);
    setForm({
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      organization: u.organization,
      role: u.role,
      active: u.active,
      resetPassword: false,
    });
    setShowModal(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.fullName.trim() || (!form.email.trim() && !form.phone.trim())) {
      setFormError('Vui lòng nhập Họ tên và ít nhất Email hoặc Số điện thoại.');
      return;
    }

    setSubmitting(true);
    try {
      const url = editingUser ? `/api/roster/${editingUser.id}` : '/api/roster';
      const method = editingUser ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = (await res.json()) as {
        user?: AuthorizedUser;
        users?: AuthorizedUser[];
        error?: string;
      };
      if (!res.ok || !data.users) {
        setFormError(data.error || 'Không thể lưu thông tin nhân sự.');
        return;
      }
      setUsers(data.users);
      if (data.user && data.user.id === currentUser.id) {
        onCurrentUserUpdated?.(data.user);
      }
      setShowModal(false);
      onNotify(
        editingUser
          ? `Đã cập nhật phân quyền cho ${form.fullName}.`
          : `Đã thêm ${form.fullName} vào danh sách đăng nhập.`
      );
    } catch {
      setFormError('Lỗi kết nối máy chủ khi lưu nhân sự.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (u: AuthorizedUser) => {
    try {
      const res = await authFetch(`/api/roster/${u.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !u.active }),
      });
      const data = (await res.json()) as { users?: AuthorizedUser[]; error?: string };
      if (!res.ok || !data.users) {
        onNotify(data.error || 'Không thể thay đổi trạng thái tài khoản.');
        return;
      }
      setUsers(data.users);
      onNotify(
        u.active
          ? `Đã tạm khóa quyền đăng nhập của ${u.fullName}.`
          : `Đã mở lại quyền đăng nhập cho ${u.fullName}.`
      );
    } catch {
      onNotify('Lỗi kết nối máy chủ.');
    }
  };

  const handleDeleteUser = async (u: AuthorizedUser) => {
    try {
      const res = await authFetch(`/api/roster/${u.id}`, { method: 'DELETE' });
      const data = (await res.json()) as { users?: AuthorizedUser[]; error?: string };
      if (!res.ok || !data.users) {
        onNotify(data.error || 'Không thể xóa nhân sự.');
        return;
      }
      setUsers(data.users);
      onNotify(`Đã xóa ${u.fullName} khỏi danh sách truy cập.`);
    } catch {
      onNotify('Lỗi kết nối máy chủ.');
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseRosterExcel(file);
      if (parsed.length === 0) {
        onNotify('Không tìm thấy dòng nhân sự hợp lệ (cần Họ tên và Email hoặc SĐT).');
        return;
      }
      const res = await authFetch('/api/roster/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ users: parsed, mode: 'merge' }),
      });
      const data = (await res.json()) as { users?: AuthorizedUser[]; error?: string };
      if (!res.ok || !data.users) {
        onNotify(data.error || 'Không thể nhập danh sách nhân sự từ Excel.');
        return;
      }
      setUsers(data.users);
      onNotify(`Đã nhập & đồng bộ ${parsed.length} nhân sự từ file Excel.`);
    } catch {
      onNotify('Không thể đọc file Excel danh sách nhân sự.');
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <section className="grid grid-cols-2 divide-x divide-y divide-slate-200 border border-slate-200 bg-white sm:grid-cols-4 sm:divide-y-0">
        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Nhân sự được cấp quyền</span>
            <Users className="h-3.5 w-3.5 text-[#0098A1]" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900">
            {metrics.activeCount}/{metrics.total}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Đang hoạt động / Tổng danh sách</p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>CHT &amp; Điều phối</span>
            <Shield className="h-3.5 w-3.5 text-[#007780]" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#007780]">
            {metrics.masterCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Toàn quyền chỉnh sửa &amp; duyệt RFI</p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Giám sát &amp; Thầu phụ</span>
            <UserCheck className="h-3.5 w-3.5 text-amber-600" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-amber-700">
            {metrics.fieldCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Cập nhật hiện trường, gửi RFI &amp; Nhật ký</p>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Ban GĐ &amp; Khách hàng</span>
            <Lock className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-700">
            {metrics.viewerCount}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Chỉ xem tiến độ &amp; báo cáo</p>
        </div>
      </section>

      {/* Toolbar */}
      <section className="border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-3.5 py-3.5 sm:px-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Danh sách Nhân sự Đăng nhập &amp; Phân quyền (Admin quản lý)
            </h2>
            <p className="text-xs text-slate-500">
              Chỉ Email hoặc Số điện thoại trong danh sách đang hoạt động mới đăng nhập được. Mật khẩu mặc định ban đầu là{' '}
              <span className="font-mono font-semibold text-slate-700">12345678</span>; thành viên có thể tự đổi mật khẩu sau khi vào hệ thống.
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2 text-xs sm:w-auto">
            <button
              type="button"
              onClick={() => exportRosterExcel(users)}
              className="inline-flex h-10 items-center gap-1.5 border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:border-[#0098A1] hover:text-[#007780] sm:h-8"
            >
              <Download className="h-3.5 w-3.5 text-[#0098A1]" />
              Xuất Excel
            </button>
            <button
              type="button"
              onClick={() => excelInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-1.5 border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:border-[#0098A1] hover:text-[#007780] sm:h-8"
            >
              <Upload className="h-3.5 w-3.5 text-[#0098A1]" />
              Nhập Excel
            </button>
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportExcel}
              className="hidden"
            />
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 bg-[#0098A1] px-3.5 font-medium text-white hover:bg-[#007780] sm:h-8 sm:flex-none"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm nhân sự
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs sm:px-5">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm họ tên, email, SĐT, đơn vị..."
              className="h-10 w-full border border-slate-200 bg-white pr-2.5 pl-8 text-xs focus:border-[#0098A1] focus:outline-none sm:h-8"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
            className="h-10 border border-slate-200 bg-white px-2.5 text-xs sm:h-8"
          >
            <option value="all">Tất cả vai trò ({users.length})</option>
            {ASSIGNABLE_ROLES.map((rk) => (
              <option key={rk} value={rk}>
                {ROLE_META[rk].label}
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Đang tải danh sách nhân sự...</div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-slate-200 md:hidden">
              {filteredUsers.map((u) => {
                const meta = ROLE_META[u.role];
                return (
                  <div key={`m-${u.id}`} className="space-y-2 p-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{u.fullName}</div>
                        <div className="text-[11px] text-slate-500">{u.organization}</div>
                      </div>
                      <span className={`px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}>
                        {meta.shortLabel}
                      </span>
                    </div>
                    <div className="space-y-0.5 font-mono text-[11px] text-slate-600">
                      {u.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="h-3 w-3 text-slate-400" />
                          <span>{u.email}</span>
                        </div>
                      )}
                      {u.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3 w-3 text-slate-400" />
                          <span>{u.phone}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                      <span
                        className={`font-medium ${
                          u.active ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {u.active ? 'Đang hoạt động' : 'Đã tạm khóa'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="h-8 border border-slate-200 px-2.5 text-[11px] font-medium text-slate-700"
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(u)}
                          className="h-8 border border-slate-200 px-2.5 text-[11px] font-medium text-slate-700"
                        >
                          {u.active ? 'Khóa' : 'Mở'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase">
                    <th className="px-4 py-3">Nhân sự &amp; Đơn vị</th>
                    <th className="px-4 py-3">Email / SĐT đăng nhập</th>
                    <th className="px-4 py-3">Vai trò phân quyền</th>
                    <th className="px-4 py-3">Phạm vi quyền</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => {
                    const meta = ROLE_META[u.role];
                    return (
                      <tr key={u.id} className={u.active ? 'hover:bg-slate-50/70' : 'bg-slate-50/80 opacity-75'}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {u.fullName}
                            {u.id === currentUser.id && (
                              <span className="ml-1.5 bg-[#E6F6F7] px-1.5 py-0.5 text-[10px] font-semibold text-[#006B72]">
                                Bạn
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">{u.organization}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                          {u.email && <div>{u.email}</div>}
                          {u.phone && <div className="text-slate-500">{u.phone}</div>}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
                            {meta.shortLabel}
                          </span>
                        </td>
                        <td className="max-w-xs px-4 py-3 text-[11px] text-slate-600">
                          {meta.description}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              u.active ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                u.active ? 'bg-emerald-600' : 'bg-red-600'
                              }`}
                            />
                            {u.active ? 'Hoạt động' : 'Tạm khóa'}
                          </span>
                          <div className="mt-0.5 text-[10px] text-slate-400">
                            {u.hasCustomPassword ? 'Đã đổi mật khẩu riêng' : 'Mật khẩu mặc định (12345678)'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex h-7 items-center gap-1 border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3 w-3" />
                              Sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(u)}
                              className="inline-flex h-7 items-center gap-1 border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              {u.active ? (
                                <>
                                  <Lock className="h-3 w-3 text-amber-600" />
                                  Khóa
                                </>
                              ) : (
                                <>
                                  <Unlock className="h-3 w-3 text-emerald-600" />
                                  Mở
                                </>
                              )}
                            </button>
                            {u.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(u)}
                                className="inline-flex h-7 items-center border border-slate-200 bg-white px-2 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                                title="Xóa khỏi danh sách"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleSaveUser}
            className="w-full max-w-lg border border-slate-200 bg-white"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingUser ? `Chỉnh sửa nhân sự: ${editingUser.fullName}` : 'Thêm nhân sự được phép đăng nhập'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Họ và tên *</label>
                <input
                  type="text"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="VD: Trần Anh Phương"
                  className="mt-1 h-9 w-full border border-slate-200 px-2.5"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-700">Email đăng nhập</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="email@congty.vn"
                    className="mt-1 h-9 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Số điện thoại đăng nhập</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="0908xxxxxx"
                    className="mt-1 h-9 w-full border border-slate-200 px-2.5 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-medium text-slate-700">Đơn vị / Bộ môn</label>
                  <input
                    type="text"
                    value={form.organization}
                    onChange={(e) => setForm({ ...form, organization: e.target.value })}
                    placeholder="VD: Nhà thầu phụ Sàn ESD"
                    className="mt-1 h-9 w-full border border-slate-200 px-2.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Vai trò phân quyền *</label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                    className="mt-1 h-9 w-full border border-slate-200 px-2"
                  >
                    {ASSIGNABLE_ROLES.map((rk) => (
                      <option key={rk} value={rk}>
                        {ROLE_META[rk].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                <strong>Quyền hạn vai trò đã chọn:</strong> {ROLE_META[form.role].description}
              </div>

              <label className="flex cursor-pointer items-center gap-2 pt-1 text-slate-700">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  className="accent-[#0098A1]"
                />
                Cho phép tài khoản này đăng nhập (Hoạt động)
              </label>

              {editingUser ? (
                <label className="flex cursor-pointer items-center gap-2 border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
                  <input
                    type="checkbox"
                    checked={form.resetPassword}
                    onChange={(e) => setForm({ ...form, resetPassword: e.target.checked })}
                    className="accent-[#0098A1]"
                  />
                  <span>
                    Đặt lại mật khẩu về mặc định (<strong className="font-mono">12345678</strong>)
                  </span>
                </label>
              ) : (
                <div className="border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  Mật khẩu mặc định khi tạo tài khoản mới:{' '}
                  <strong className="font-mono text-slate-900">12345678</strong> (nhân sự có thể tự đổi sau khi đăng nhập).
                </div>
              )}

              {formError && (
                <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="h-8 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-8 items-center gap-1.5 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitting ? 'Đang lưu...' : 'Lưu thông tin'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
