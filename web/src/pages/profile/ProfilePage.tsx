import React, { useEffect, useRef, useState } from 'react';
import { Lock, Monitor, UserCircle } from 'lucide-react';
import { authApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { Badge, statusTone } from '../../components/Badge';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();

  const profileFormRef = useRef<HTMLFormElement>(null);
  const passwordFormRef = useRef<HTMLFormElement>(null);

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [pwForm, setPwForm] = useState({ current_password: '', password: '', password_confirmation: '' });
  const [savingPw, setSavingPw] = useState(false);

  const [autoLaunch, setAutoLaunch] = useState<boolean | null>(null);

  useEffect(() => {
    setName(user?.name || '');
    setPhone(user?.phone || '');
  }, [user?.name, user?.phone]);

  useEffect(() => {
    if (window.desktopBridge) {
      window.desktopBridge.getAutoLaunch().then(setAutoLaunch).catch(() => {});
    }
  }, []);

  const { validate: validateProfile } = useJqueryValidation(profileFormRef, {
    rules: {
      name: { required: true, minlength: 2, maxlength: 120 },
      phone: { phoneNumber: true },
    },
    messages: {
      name: {
        required: 'Please enter your full name.',
        minlength: 'Full name must be at least 2 characters.',
      },
    },
  });

  const { validate: validatePassword, resetValidation: resetPasswordValidation } = useJqueryValidation(
    passwordFormRef,
    {
      rules: {
        current_password: { required: true },
        password: { required: true, minlength: 8 },
        password_confirmation: { required: true, minlength: 8, equalTo: '#profile-new-password' },
      },
      messages: {
        current_password: { required: 'Please enter your current password.' },
        password: {
          required: 'Please enter a new password.',
          minlength: 'New password must be at least 8 characters.',
        },
        password_confirmation: {
          required: 'Please confirm your new password.',
          minlength: 'Confirmation must be at least 8 characters.',
          equalTo: 'New password and confirmation do not match.',
        },
      },
    },
  );

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateProfile()) return;
    setSavingProfile(true);
    try {
      await authApi.updateProfile({ name, phone: phone || null });
      await refreshUser();
      toast.success('Profile settings updated.');
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePassword()) return;
    setSavingPw(true);
    try {
      await authApi.changePassword(pwForm);
      setPwForm({ current_password: '', password: '', password_confirmation: '' });
      resetPasswordValidation();
      toast.success('Password changed successfully.');
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSavingPw(false);
    }
  };

  const handleToggleAutoLaunch = async (enabled: boolean) => {
    if (!window.desktopBridge) return;
    const updated = await window.desktopBridge.setAutoLaunch(enabled);
    setAutoLaunch(updated);
    toast.success(`Desktop auto-start ${updated ? 'enabled' : 'disabled'}.`);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Profile Settings</h1>
        <p className="text-sm text-slate-500">Manage your personal information, phone number, and password.</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-lg font-bold text-white">
              {user?.name?.charAt(0).toUpperCase() ?? <UserCircle className="h-6 w-6" />}
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">{user?.name}</h2>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {user?.status && <Badge tone={statusTone(user.status)}>{user.status}</Badge>}
            {user?.roles?.map((r) => (
              <Badge key={r.id} tone="indigo">{r.display_name}</Badge>
            ))}
          </div>
        </div>

        <form ref={profileFormRef} onSubmit={handleUpdateProfile} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                id="profile-name"
                name="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label htmlFor="profile-phone" className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                id="profile-phone"
                name="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1555000100"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="profile-email" className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
              <input
                id="profile-email"
                name="email"
                disabled
                value={user?.email || ''}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-500"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-slate-600" />
          <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
        </div>
        <form ref={passwordFormRef} onSubmit={handleChangePassword} noValidate className="space-y-3 max-w-md">
          <div>
            <label htmlFor="profile-current-password" className="block text-xs font-medium text-slate-700 mb-1">Current Password *</label>
            <input
              id="profile-current-password"
              name="current_password"
              type="password"
              value={pwForm.current_password}
              onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="profile-new-password" className="block text-xs font-medium text-slate-700 mb-1">New Password *</label>
            <input
              id="profile-new-password"
              name="password"
              type="password"
              placeholder="Minimum 8 characters"
              value={pwForm.password}
              onChange={(e) => setPwForm({ ...pwForm, password: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="profile-confirm-password" className="block text-xs font-medium text-slate-700 mb-1">Confirm New Password *</label>
            <input
              id="profile-confirm-password"
              name="password_confirmation"
              type="password"
              value={pwForm.password_confirmation}
              onChange={(e) => setPwForm({ ...pwForm, password_confirmation: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={savingPw}
            className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>

      {window.desktopBridge && autoLaunch !== null && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Monitor className="h-5 w-5 text-indigo-600 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Desktop Startup</h2>
              <p className="text-xs text-slate-500">Automatically launch SMS Desktop when you sign in to your computer.</p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={autoLaunch}
              onChange={(e) => handleToggleAutoLaunch(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Start at Login
          </label>
        </div>
      )}
    </div>
  );
}
