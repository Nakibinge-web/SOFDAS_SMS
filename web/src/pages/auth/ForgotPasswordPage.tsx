import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '../../layouts/AuthLayout';
import { authApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';

export function ForgotPasswordPage() {
  const formRef = useRef<HTMLFormElement>(null);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ message: string; debugToken?: string } | null>(null);

  const { validate } = useJqueryValidation(formRef, {
    enabled: !result,
    rules: {
      email: { required: true, email: true },
    },
    messages: {
      email: {
        required: 'Please enter your registered email address.',
        email: 'Please enter a valid email address.',
      },
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setError(null);
    setSubmitting(true);
    try {
      const { data } = await authApi.forgotPassword(email.trim());
      setResult({ message: data.message, debugToken: data.data?.debug_reset_token });
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Forgot Password" subtitle="Request a password reset token for your account">
      {result ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <p>{result.message}</p>
            {result.debugToken && (
              <div className="mt-3 rounded-lg bg-white p-2.5 text-xs text-slate-700 break-all border border-emerald-200">
                <span className="font-semibold">Dev Reset Token:</span> {result.debugToken}
              </div>
            )}
          </div>
          <Link
            to={`/reset-password?email=${encodeURIComponent(email)}${result.debugToken ? `&token=${encodeURIComponent(result.debugToken)}` : ''}`}
            className="block w-full text-center rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Continue to Reset Password
          </Link>
        </div>
      ) : (
        <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="reset-email" className="block text-sm font-medium text-slate-700 mb-1">
              Registered Email
            </label>
            <input
              id="reset-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@sms.local"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'Sending...' : 'Request Reset Token'}
          </button>
          <div className="text-center">
            <Link to="/login" className="text-xs font-medium text-slate-600 hover:text-blue-600">
              Back to Sign In
            </Link>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
