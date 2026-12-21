import React, { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthLayout } from '../../layouts/AuthLayout';
import { authApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import { useToast } from '../../contexts/ToastContext';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState(params.get('email') || '');
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { validate } = useJqueryValidation(formRef, {
    rules: {
      email: { required: true, email: true },
      token: { required: true },
      password: { required: true, minlength: 8 },
      password_confirmation: { required: true, minlength: 8, equalTo: '#reset-password' },
    },
    messages: {
      email: {
        required: 'Please enter your email address.',
        email: 'Please enter a valid email address.',
      },
      token: {
        required: 'Please enter the reset token.',
      },
      password: {
        required: 'Please enter a new password.',
        minlength: 'Password must be at least 8 characters.',
      },
      password_confirmation: {
        required: 'Please confirm your new password.',
        minlength: 'Password must be at least 8 characters.',
        equalTo: 'Passwords do not match.',
      },
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setError(null);
    setSubmitting(true);
    try {
      await authApi.resetPassword({
        email: email.trim(),
        token: token.trim(),
        password,
        password_confirmation: confirmation,
      });
      toast.success('Password reset successfully. You may now sign in.');
      navigate('/login');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Reset Password" subtitle="Enter your reset token and choose a new password">
      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        )}
        <div>
          <label htmlFor="reset-email" className="block text-sm font-medium text-slate-700 mb-1">Email</label>
          <input
            id="reset-email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="reset-token" className="block text-sm font-medium text-slate-700 mb-1">Reset Token</label>
          <input
            id="reset-token"
            name="token"
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="reset-password" className="block text-sm font-medium text-slate-700 mb-1">New Password</label>
          <input
            id="reset-password"
            name="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="reset-password-confirmation" className="block text-sm font-medium text-slate-700 mb-1">Confirm New Password</label>
          <input
            id="reset-password-confirmation"
            name="password_confirmation"
            type="password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {submitting ? 'Updating...' : 'Reset Password'}
        </button>
        <div className="text-center">
          <Link to="/login" className="text-xs font-medium text-slate-600 hover:text-blue-600">
            Back to Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
