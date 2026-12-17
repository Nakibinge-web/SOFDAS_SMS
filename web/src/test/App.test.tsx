import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Badge, statusTone } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { LoginPage } from '../pages/auth/LoginPage';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { ToastProvider } from '../contexts/ToastContext';
import { AuthProvider } from '../contexts/AuthContext';
import * as endpoints from '../api/endpoints';

describe('Web Reusable Components', () => {
  it('renders Badge with semantic tone mapping', () => {
    expect(statusTone('paid')).toBe('emerald');
    expect(statusTone('absent')).toBe('rose');
    expect(statusTone('partial')).toBe('amber');

    render(<Badge tone="emerald">Active</Badge>);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('renders DataTable rows and empty state', () => {
    const { rerender } = render(
      <DataTable
        columns={[{ key: 'name', header: 'Name', render: (r: { id: number; name: string }) => r.name }]}
        data={[]}
        emptyTitle="No students yet"
      />
    );
    expect(screen.getByText('No students yet')).toBeInTheDocument();

    rerender(
      <DataTable
        columns={[{ key: 'name', header: 'Name', render: (r: { id: number; name: string }) => r.name }]}
        data={[{ id: 1, name: 'Daniel Mukasa' }]}
      />
    );
    expect(screen.getByText('Daniel Mukasa')).toBeInTheDocument();
  });
});

describe('Authentication Flow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('submits credentials to Laravel API login endpoint and stores token', async () => {
    const loginSpy = vi.spyOn(endpoints.authApi, 'login').mockResolvedValue({
      data: {
        success: true,
        message: 'Login successful.',
        data: {
          token: 'test-sanctum-token-123',
          token_type: 'Bearer',
          user: {
            id: 1,
            name: 'Grace Namono',
            email: 'admin@sms.local',
            phone: null,
            status: 'active',
            avatar_url: null,
            last_login_at: null,
            roles: [{ id: 2, name: 'school_admin', display_name: 'School Administrator' }],
            permissions: ['students.view'],
          },
        },
      },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await user.type(screen.getByLabelText(/email address/i), 'admin@sms.local');
    await user.type(screen.getByLabelText(/password/i), 'Password@123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({
        email: 'admin@sms.local',
        password: 'Password@123',
        device_name: 'web',
      });
    });

    expect(localStorage.getItem('sms_auth_token')).toBe('test-sanctum-token-123');
  });

  it('renders only the 8 redesigned navigation modules for an authenticated admin', async () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'Profile retrieved.',
        data: {
          id: 1,
          name: 'Super Administrator',
          email: 'superadmin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 1, name: 'super_admin', display_name: 'Super Admin' }],
          permissions: [],
        },
      },
    } as any);

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/dashboard']}>
            <DashboardLayout />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    const nav = await screen.findByRole('navigation', { name: /main navigation/i });
    const links = Array.from(nav.querySelectorAll('a')).map((a) => a.textContent?.trim());

    expect(links).toEqual([
      'Dashboard',
      'Students',
      'Staff & Teachers',
      'Attendance',
      'Subjects',
      'Classes',
      'Admissions',
      'Profile',
    ]);
  });
});
