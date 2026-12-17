import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { LoadingSpinner } from '../components/LoadingSpinner';

export function ProtectedRoute({
  children,
  permission,
  permissions,
}: {
  children: React.ReactNode;
  permission?: string;
  permissions?: string[];
}) {
  const { isAuthenticated, loading, hasPermission, hasAnyPermission } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <LoadingSpinner label="Verifying session..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const required = permissions ?? (permission ? [permission] : []);
  if (required.length > 0 && !hasAnyPermission(required) && !(required.length === 1 && hasPermission(required[0]))) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <h2 className="text-base font-bold text-rose-800">Access Denied</h2>
        <p className="mt-1 text-sm text-rose-700">You do not have permission to view this module.</p>
      </div>
    );
  }

  return <>{children}</>;
}
