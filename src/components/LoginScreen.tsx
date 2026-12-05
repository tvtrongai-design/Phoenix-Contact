import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { AuthorizedUser } from '../types';
import { resolveApiUrl, setAuthToken } from '../utils/authSession';

interface LoginScreenProps {
  onAuthenticated: (user: AuthorizedUser) => void;
  notice?: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated, notice }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = identifier.trim();
    if (!cleaned) {
      setError('Vui lòng nhập Email hoặc Số điện thoại đã được Admin cấp quyền.');
      return;
    }
    if (!password) {
      setError('Vui lòng nhập mật khẩu (mặc định 12345678 nếu bạn chưa đổi).');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(resolveApiUrl('/api/auth/login'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'PXC-Control',
        },
        body: JSON.stringify({ identifier: cleaned, password }),
      });
      const rawText = await res.text();
      let data: { token?: string; user?: AuthorizedUser; error?: string } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = {};
        }
      }
      if (!res.ok || !data.token || !data.user) {
        if (res.status === 404) {
          const isNetlifyStatic =
            typeof window !== 'undefined' &&
            window.location.hostname.toLowerCase().includes('netlify.app');
          setError(
            isNetlifyStatic
              ? 'Trang Netlify này chỉ đang chạy bản tĩnh (chưa có máy chủ /api xác thực). Vui lòng deploy lại từ mã nguồn kèm Netlify Functions hoặc mở trực tiếp bằng đường dẫn ứng dụng trên AI Studio.'
              : 'Không kết nối được máy chủ xác thực (HTTP 404). Vui lòng tải lại trang (F5) hoặc cập nhật lại bản triển khai mới nhất.'
          );
        } else {
          setError(
            data.error ||
              `Không thể đăng nhập (HTTP ${res.status}). Vui lòng kiểm tra lại Email/SĐT và mật khẩu.`
          );
        }
        return;
      }
      setAuthToken(data.token);
      onAuthenticated(data.user);
    } catch {
      setError('Không thể kết nối máy chủ xác thực. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F7F8FA] px-4 py-8 text-slate-900">
      <div className="mx-auto w-full max-w-md border border-slate-200 bg-white">
        {/* Header */}
        <div className="border-b border-slate-200 bg-slate-900 px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-[#0098A1] font-mono text-sm font-bold text-white">
              PX
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight">PXC Control · TONA CORP</h1>
              <p className="truncate text-xs text-slate-300">
                Trung tâm R&amp;D Phoenix Contact · Tầng 6 OneHub Saigon
              </p>
            </div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-[#0098A1]" />
              Đăng nhập Nhân sự Dự án
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Nhập <strong>Email</strong> hoặc <strong>Số điện thoại</strong> đã được Admin đăng ký cùng mật khẩu cá nhân (mật khẩu mặc định ban đầu:{' '}
              <span className="font-mono font-semibold text-slate-700">12345678</span>).
            </p>
          </div>

          <div>
            <label htmlFor="pxc-login-id" className="block text-xs font-medium text-slate-700">
              Email hoặc Số điện thoại
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="pxc-login-id"
                type="text"
                autoFocus
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="VD: email@congty.vn hoặc 0908xxxxxx"
                className="h-11 w-full border border-slate-300 bg-white pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0098A1] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pxc-login-password" className="block text-xs font-medium text-slate-700">
              Mật khẩu
            </label>
            <div className="relative mt-1.5">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="pxc-login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mặc định: 12345678"
                className="h-11 w-full border border-slate-300 bg-white pr-10 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0098A1] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {(error || notice) && (
            <div className="border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
              {error || notice}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 w-full items-center justify-center gap-2 bg-[#0098A1] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#007780] disabled:opacity-60"
          >
            {loading ? 'Đang kiểm tra quyền truy cập...' : 'Vào hệ thống PXC Control'}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>

          <div className="border-t border-slate-100 pt-4 text-[11px] leading-relaxed text-slate-500">
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-slate-700">
              <Lock className="h-3.5 w-3.5 text-[#0098A1]" />
              Cơ chế phân quyền &amp; bảo mật
            </div>
            <ul className="space-y-1">
              <li>
                • <strong className="text-slate-700">Chỉ huy trưởng &amp; Điều phối dự án:</strong>{' '}
                Toàn quyền chỉnh sửa kế hoạch, SDW, vật tư, duyệt RFI &amp; phát hành báo cáo.
              </li>
              <li>
                • <strong className="text-slate-700">Kỹ sư giám sát &amp; Nhà thầu phụ:</strong>{' '}
                Cập nhật tiến độ thi công A-02, ghim ảnh thực tế, gửi RFI mới &amp; báo cáo công việc ngày.
              </li>
              <li>
                • <strong className="text-slate-700">Đổi mật khẩu:</strong> Mỗi thành viên có thể tự đổi mật khẩu riêng sau khi đăng nhập trong thanh tài khoản.
              </li>
            </ul>
            <div className="mt-3 flex items-center gap-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3 w-3" /> Xác thực Email
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3 w-3" /> Xác thực SĐT
              </span>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
