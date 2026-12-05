import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { AuthorizedUser } from '../types';
import { authFetch, setAuthToken } from '../utils/authSession';

interface ChangePasswordModalProps {
  currentUser: AuthorizedUser;
  onClose: () => void;
  onSuccess: (updatedUser: AuthorizedUser) => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  currentUser,
  onClose,
  onSuccess,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Vui lòng điền đầy đủ mật khẩu hiện tại, mật khẩu mới và xác nhận mật khẩu.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Mật khẩu mới phải có ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Xác nhận mật khẩu mới không khớp.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Mật khẩu mới phải khác mật khẩu hiện tại.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        user?: AuthorizedUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(data.error || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu hiện tại.');
        return;
      }
      if (data.token) {
        setAuthToken(data.token);
      }
      onSuccess(data.user);
    } catch {
      setError('Lỗi kết nối máy chủ khi đổi mật khẩu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md border border-slate-200 bg-white shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#0098A1]" />
            <h3 className="text-sm font-semibold text-slate-900">Đổi mật khẩu tài khoản</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="text-slate-400 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5 p-5 text-xs">
          <div className="border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <div>
              Tài khoản: <strong className="text-slate-900">{currentUser.fullName}</strong>
            </div>
            <div className="mt-0.5 text-slate-500">
              {currentUser.hasCustomPassword
                ? 'Bạn đang sử dụng mật khẩu cá nhân đã thiết lập.'
                : 'Tài khoản đang sử dụng mật khẩu mặc định (12345678). Nên đổi sang mật khẩu riêng để bảo mật.'}
            </div>
          </div>

          <div>
            <label htmlFor="pxc-cur-pwd" className="block font-medium text-slate-700">
              Mật khẩu hiện tại *
            </label>
            <div className="relative mt-1">
              <input
                id="pxc-cur-pwd"
                type={showCurrent ? 'text' : 'password'}
                autoFocus
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={
                  currentUser.hasCustomPassword ? 'Nhập mật khẩu hiện tại' : 'Mặc định: 12345678'
                }
                className="h-10 w-full border border-slate-200 pr-9 pl-2.5 text-sm sm:h-9 sm:text-xs"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={showCurrent ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pxc-new-pwd" className="block font-medium text-slate-700">
              Mật khẩu mới (tối thiểu 6 ký tự) *
            </label>
            <div className="relative mt-1">
              <input
                id="pxc-new-pwd"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu mới"
                className="h-10 w-full border border-slate-200 pr-9 pl-2.5 text-sm sm:h-9 sm:text-xs"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={showNew ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pxc-cfm-pwd" className="block font-medium text-slate-700">
              Xác nhận mật khẩu mới *
            </label>
            <input
              id="pxc-cfm-pwd"
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              className="mt-1 h-10 w-full border border-slate-200 px-2.5 text-sm sm:h-9 sm:text-xs"
            />
          </div>

          {error && (
            <div className="border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 sm:h-8"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-9 items-center gap-1.5 bg-[#0098A1] px-4 text-xs font-medium text-white hover:bg-[#007780] disabled:opacity-60 sm:h-8"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {submitting ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}
          </button>
        </div>
      </form>
    </div>
  );
};
