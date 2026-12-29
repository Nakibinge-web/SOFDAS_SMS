import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Badge, statusTone } from '../components/Badge';
import { DataTable } from '../components/DataTable';
import { LoginPage } from '../pages/auth/LoginPage';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { AdmissionPortalPage } from '../pages/portal/AdmissionPortalPage';
import { AdmissionsPage } from '../pages/admissions/AdmissionsPage';
import { ProfilePage } from '../pages/profile/ProfilePage';
import { ClassesPage } from '../pages/classes/ClassesPage';
import { StaffPage } from '../pages/staff/StaffPage';
import { EmployeesPage } from '../pages/employees/EmployeesPage';
import { AttendancePage } from '../pages/attendance/AttendancePage';
import { BiometricsPortalPage } from '../pages/biometrics/BiometricsPortalPage';
import { AcademicYearsPage } from '../pages/academics/AcademicYearsPage';
import { AcademicCalendarPage } from '../pages/calendar/AcademicCalendarPage';
import { ExaminationsPage } from '../pages/examinations/ExaminationsPage';
import { GradingSystemPage } from '../pages/grading/GradingSystemPage';
import { TimetablesPage } from '../pages/timetables/TimetablesPage';
import { ToastProvider } from '../contexts/ToastContext';
import { AuthProvider } from '../contexts/AuthContext';
import * as endpoints from '../api/endpoints';
import { resolveWebApiBaseUrl } from '../api/client';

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

  it('renders configured navigation modules and red pending admissions badge', async () => {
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
    vi.spyOn(endpoints.admissionsApi, 'pendingCount').mockResolvedValue({
      data: {
        success: true,
        message: 'Pending admissions count retrieved.',
        data: { pending_count: 3 },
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
    const badge = await screen.findByLabelText('3 pending admissions');
    expect(badge).toHaveTextContent('3');

    const hrefs = Array.from(nav.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual([
      '/dashboard',
      '/students',
      '/staff',
      '/employees',
      '/attendance',
      '/subjects',
      '/classes',
      '/academic-years',
      '/academic-calendar',
      '/examinations',
      '/grading',
      '/timetables',
      '/admissions',
      '/profile',
    ]);
  });

  it('submits a student application on /portal/admission and shows reference number', async () => {
    vi.spyOn(endpoints.portalApi, 'admissionOptions').mockResolvedValue({
      data: {
        success: true,
        message: 'Admission portal options retrieved.',
        data: {
          school_name: 'School Management System',
          default_academic_year: '2026',
          terms: ['Term 1', 'Term 2', 'Term 3'],
          classes: [
            {
              id: 1,
              name: 'Senior 1',
              code: 'S1',
              level: 1,
              streams: [{ id: 10, class_id: 1, name: 'East', code: 'S1-E' }],
            },
          ],
        },
      },
    } as any);

    const submitSpy = vi.spyOn(endpoints.portalApi, 'submitAdmission').mockResolvedValue({
      data: {
        success: true,
        message: 'Your admission application has been submitted successfully.',
        data: {
          id: 99,
          application_number: 'ADM-2026-0099',
          first_name: 'Joel',
          last_name: 'Kigozi',
          full_name: 'Joel Kigozi',
          gender: 'male',
          date_of_birth: '2012-06-15',
          class_id: 1,
          class_name: 'Senior 1',
          stream_id: 10,
          stream_name: 'East',
          guardian_name: 'Ruth Kigozi',
          guardian_phone: '+256700123456',
          guardian_relationship: 'mother',
          academic_year: '2026',
          term: 'Term 1',
          application_date: '2026-12-18',
          status: 'pending',
        },
      },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/portal/admission']}>
          <AdmissionPortalPage />
        </MemoryRouter>
      </ToastProvider>
    );

    await screen.findByRole('option', { name: 'Senior 1 (S1)' });

    await user.type(screen.getByLabelText(/first name/i), 'Joel');
    await user.type(screen.getByLabelText(/last name/i), 'Kigozi');
    await user.selectOptions(screen.getByLabelText(/gender/i), 'male');
    await user.type(screen.getByLabelText(/date of birth/i), '2012-06-15');
    await user.selectOptions(screen.getByLabelText(/applying for class/i), '1');
    await user.selectOptions(screen.getByLabelText(/preferred stream/i), '10');
    await user.type(screen.getByLabelText(/guardian full name/i), 'Ruth Kigozi');
    await user.type(screen.getByLabelText(/guardian phone/i), '+256700123456');

    await user.click(screen.getByRole('button', { name: /submit admission application/i }));

    await waitFor(() => {
      expect(submitSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          first_name: 'Joel',
          last_name: 'Kigozi',
          class_id: 1,
          stream_id: 10,
          guardian_name: 'Ruth Kigozi',
          guardian_phone: '+256700123456',
        })
      );
    });

    expect(await screen.findByText('ADM-2026-0099')).toBeInTheDocument();
  }, 15000);

  it('opens admission details modal when clicking View in Admissions module', async () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'Profile retrieved.',
        data: {
          id: 1,
          name: 'School Admin',
          email: 'admin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 1, name: 'super_admin', display_name: 'Super Admin' }],
          permissions: ['admissions.view', 'admissions.approve'],
        },
      },
    } as any);

    const sampleAdmission = {
      id: 42,
      application_number: 'ADM-2026-0042',
      first_name: 'Joel',
      middle_name: 'Moses',
      last_name: 'Kigozi',
      full_name: 'Joel Moses Kigozi',
      gender: 'male' as const,
      date_of_birth: '2012-06-15',
      email: 'joel@example.com',
      phone: '+256701112233',
      address: 'Kampala Central',
      previous_school: 'Kitante Primary School',
      class_id: 1,
      class_name: 'Senior 1',
      stream_id: 10,
      stream_name: 'East',
      guardian_name: 'Ruth Kigozi',
      guardian_phone: '+256772112233',
      guardian_email: 'ruth@example.com',
      guardian_relationship: 'mother',
      academic_year: '2026',
      term: 'Term 1',
      application_date: '2026-12-19',
      status: 'pending' as const,
      remarks: 'Aggregate 6 in PLE.',
      documents: [
        {
          index: 0,
          label: 'Birth Certificate',
          original_name: 'birth_cert.pdf',
          mime_type: 'application/pdf',
          size: 204800,
        },
      ],
    };

    vi.spyOn(endpoints.classesApi, 'list').mockResolvedValue({
      data: { success: true, message: 'ok', data: [] },
    } as any);
    vi.spyOn(endpoints.admissionsApi, 'list').mockResolvedValue({
      data: { success: true, message: 'ok', data: [sampleAdmission] },
    } as any);
    vi.spyOn(endpoints.admissionsApi, 'pendingCount').mockResolvedValue({
      data: { success: true, message: 'ok', data: { pending_count: 1 } },
    } as any);
    vi.spyOn(endpoints.admissionsApi, 'get').mockResolvedValue({
      data: { success: true, message: 'ok', data: sampleAdmission },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/admissions']}>
            <AdmissionsPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    const viewBtn = await screen.findByRole('button', { name: /view/i });
    await user.click(viewBtn);

    expect(await screen.findByText('Admission Application Details')).toBeInTheDocument();
    expect(screen.getByText('Kitante Primary School')).toBeInTheDocument();
    expect(screen.getByText('Kampala Central')).toBeInTheDocument();
    expect(screen.getByText('Aggregate 6 in PLE.')).toBeInTheDocument();
    expect(screen.getByText('ruth@example.com')).toBeInTheDocument();
    expect(screen.getByText('Birth Certificate')).toBeInTheDocument();
    expect(screen.getByText(/birth_cert\.pdf/i)).toBeInTheDocument();
  });
});

describe('jQuery Validation on Input Forms', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('blocks invalid login submissions and displays jQuery Validation messages', async () => {
    const loginSpy = vi.spyOn(endpoints.authApi, 'login');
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

    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Please enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Please enter your password.')).toBeInTheDocument();
    expect(loginSpy).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/email address/i), 'invalid-email');
    await user.type(screen.getByLabelText(/password/i), 'Password@123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(loginSpy).not.toHaveBeenCalled();
  });

  it('blocks incomplete admission portal form and validates phone format via jQuery Validation', async () => {
    vi.spyOn(endpoints.portalApi, 'admissionOptions').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          school_name: 'School Management System',
          default_academic_year: '2026',
          terms: ['Term 1'],
          classes: [{ id: 1, name: 'Senior 1', code: 'S1', level: 1, streams: [] }],
        },
      },
    } as any);
    const submitSpy = vi.spyOn(endpoints.portalApi, 'submitAdmission');
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/portal/admission']}>
          <AdmissionPortalPage />
        </MemoryRouter>
      </ToastProvider>
    );

    await screen.findByRole('option', { name: 'Senior 1 (S1)' });

    await user.type(screen.getByLabelText(/guardian phone/i), '123');
    await user.click(screen.getByRole('button', { name: /submit admission application/i }));

    expect(await screen.findByText("Please enter the student's first name.")).toBeInTheDocument();
    expect(screen.getByText('Please select the class you are applying for.')).toBeInTheDocument();
    expect(screen.getByText('Please enter a valid phone number (at least 7 digits).')).toBeInTheDocument();
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('validates password confirmation match on ProfilePage via jQuery Validation', async () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          id: 1,
          name: 'School Admin',
          email: 'admin@sms.local',
          phone: '+256700111222',
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 1, name: 'super_admin', display_name: 'Super Admin' }],
          permissions: [],
        },
      },
    } as any);
    const changePwSpy = vi.spyOn(endpoints.authApi, 'changePassword');
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/profile']}>
            <ProfilePage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await screen.findByText('Profile Settings');

    await user.type(screen.getByLabelText(/current password/i), 'OldPass@123');
    await user.type(screen.getByLabelText(/^new password/i), 'NewPass@123');
    await user.type(screen.getByLabelText(/confirm new password/i), 'Mismatch@123');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByText('New password and confirmation do not match.')).toBeInTheDocument();
    expect(changePwSpy).not.toHaveBeenCalled();
  });

  it('validates inline Add Stream form on ClassesPage via jQuery Validation', async () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          id: 1,
          name: 'School Admin',
          email: 'admin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 1, name: 'super_admin', display_name: 'Super Admin' }],
          permissions: ['classes.manage', 'streams.manage'],
        },
      },
    } as any);
    vi.spyOn(endpoints.classesApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [{ id: 1, name: 'Senior 1', code: 'S1', level: 1, capacity: 45, streams: [] }],
      },
    } as any);
    const addStreamSpy = vi.spyOn(endpoints.classesApi, 'addStream');
    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/classes']}>
            <ClassesPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    const addBtn = await screen.findByRole('button', { name: /\+ stream/i });
    await user.click(addBtn);

    expect(await screen.findByText('Enter a stream name.')).toBeInTheDocument();
    expect(addStreamSpy).not.toHaveBeenCalled();
  });
});

describe('Staff & Teachers Management', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const mockAdminSession = () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          id: 1,
          name: 'School Admin',
          email: 'admin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 1, name: 'super_admin', display_name: 'Super Admin' }],
          permissions: [
            'staff.view',
            'staff.create',
            'staff.update',
            'staff.delete',
            'teachers.view',
            'teachers.update',
            'teachers.delete',
            'teachers.assign',
          ],
        },
      },
    } as any);

    vi.spyOn(endpoints.usersApi, 'roles').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          { id: 4, name: 'teacher', display_name: 'Teacher' },
          { id: 6, name: 'class_teacher', display_name: 'Class Teacher' },
        ],
      },
    } as any);

    vi.spyOn(endpoints.classesApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            id: 1,
            name: 'Senior 1',
            code: 'S1',
            level: 1,
            streams: [
              { id: 11, class_id: 1, name: 'East', code: 'S1-E' },
              { id: 12, class_id: 1, name: 'West', code: 'S1-W' },
            ],
          },
          {
            id: 2,
            name: 'Senior 2',
            code: 'S2',
            level: 2,
            streams: [
              { id: 21, class_id: 2, name: 'East', code: 'S2-E' },
              { id: 22, class_id: 2, name: 'West', code: 'S2-W' },
            ],
          },
        ],
      },
    } as any);

    vi.spyOn(endpoints.subjectsApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          { id: 101, name: 'Mathematics', code: 'MTH101', is_compulsory: true, pass_mark: '50' },
          { id: 102, name: 'Physics', code: 'PHY101', is_compulsory: true, pass_mark: '50' },
          { id: 103, name: 'Chemistry', code: 'CHM101', is_compulsory: true, pass_mark: '50' },
        ],
      },
    } as any);
  };

  it('supports viewing, editing, and deleting a staff member from Staff Directory', async () => {
    mockAdminSession();

    const sampleStaff = {
      id: 7,
      user_id: 20,
      teacher_id: 3,
      employee_number: 'TCH-2026-0003',
      staff_number: 'STF-2026-0007',
      staff_category: 'teaching' as const,
      first_name: 'Samuel',
      last_name: 'Mukasa',
      full_name: 'Samuel Mukasa',
      email: 'samuel@sms.local',
      phone: '+256701223344',
      department: 'Sciences',
      designation: 'Physics Teacher',
      qualification: 'B.Sc. Ed',
      employment_type: 'full_time' as const,
      hire_date: '2026-01-15',
      status: 'active' as const,
      roles: [{ id: 4, name: 'teacher', display_name: 'Teacher' }],
      streams: [],
      subjects: [],
    };

    vi.spyOn(endpoints.staffApi, 'list').mockResolvedValue({
      data: { success: true, message: 'ok', data: [sampleStaff] },
    } as any);
    vi.spyOn(endpoints.staffApi, 'get').mockResolvedValue({
      data: { success: true, message: 'ok', data: sampleStaff },
    } as any);
    const updateSpy = vi.spyOn(endpoints.staffApi, 'update').mockResolvedValue({
      data: { success: true, message: 'updated', data: sampleStaff },
    } as any);
    const deleteSpy = vi.spyOn(endpoints.staffApi, 'remove').mockResolvedValue({
      data: { success: true, message: 'deleted', data: null },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/staff']}>
            <StaffPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    // 1. View staff details modal
    const viewBtn = await screen.findByRole('button', { name: /^view$/i });
    await user.click(viewBtn);
    expect(await screen.findByText('Staff Member Details')).toBeInTheDocument();
    expect(screen.getByText('B.Sc. Ed')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^close$/i }));

    // 2. Edit staff details
    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    expect(await screen.findByText('Edit Staff / Teacher Information')).toBeInTheDocument();
    const deptInput = screen.getByLabelText(/department/i);
    await user.clear(deptInput);
    await user.type(deptInput, 'STEM');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        7,
        expect.objectContaining({
          first_name: 'Samuel',
          last_name: 'Mukasa',
          department: 'STEM',
        })
      );
    });

    // 3. Delete staff member
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    expect(await screen.findByText('Delete Staff Member')).toBeInTheDocument();
    const confirmDeleteButtons = screen.getAllByRole('button', { name: /^delete$/i });
    await user.click(confirmDeleteButtons[confirmDeleteButtons.length - 1]);

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(7);
    });
  }, 15000);

  it('assigns multiple classes, streams, and subjects at once to a teacher', async () => {
    mockAdminSession();

    const sampleTeacher = {
      id: 3,
      staff_id: 7,
      staff_number: 'STF-2026-0007',
      staff_category: 'teaching' as const,
      user_id: 20,
      employee_number: 'TCH-2026-0003',
      first_name: 'Samuel',
      last_name: 'Mukasa',
      full_name: 'Samuel Mukasa',
      email: 'samuel@sms.local',
      phone: '+256701223344',
      department: 'Sciences',
      designation: 'Physics Teacher',
      specialization: 'Physics Teacher',
      qualification: 'B.Sc. Ed',
      employment_type: 'full_time' as const,
      hire_date: '2026-01-15',
      status: 'active' as const,
      roles: [{ id: 4, name: 'teacher', display_name: 'Teacher' }],
      streams: [],
      subjects: [],
    };

    vi.spyOn(endpoints.staffApi, 'list').mockResolvedValue({
      data: { success: true, message: 'ok', data: [] },
    } as any);
    vi.spyOn(endpoints.staffApi, 'teachers').mockResolvedValue({
      data: { success: true, message: 'ok', data: [sampleTeacher] },
    } as any);
    const syncSpy = vi.spyOn(endpoints.staffApi, 'syncAssignments').mockResolvedValue({
      data: { success: true, message: 'ok', data: sampleTeacher },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/staff']}>
            <StaffPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    await user.click(screen.getByRole('button', { name: /teachers & assignments/i }));
    const assignBtn = await screen.findByRole('button', { name: /^assign$/i });
    await user.click(assignBtn);

    expect(await screen.findByText(/assign classes, streams & subjects/i)).toBeInTheDocument();

    // Select entire Senior 1 class (streams 11 and 12) + Senior 2 East (stream 21)
    await user.click(screen.getByLabelText(/senior 1 \(s1\)/i));
    const eastCheckboxes = screen.getAllByLabelText(/^east$/i);
    await user.click(eastCheckboxes[1]);

    // Select multiple subjects at once (Mathematics + Physics)
    await user.click(screen.getByLabelText(/mathematics/i));
    await user.click(screen.getByLabelText(/physics/i));

    await user.click(screen.getByRole('button', { name: /save assignments/i }));

    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledWith(
        3,
        expect.objectContaining({
          stream_ids: expect.arrayContaining([11, 12, 21]),
          subject_ids: expect.arrayContaining([101, 102]),
          mode: 'sync',
        })
      );
    });
  });
});

describe('Academic Years, Academic Structure & Grading System', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const mockAdmin = () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          id: 1,
          name: 'School Admin',
          email: 'admin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 1, name: 'super_admin', display_name: 'Super Admin' }],
          permissions: ['academic.view', 'academic.manage', 'grading.view', 'grading.manage', 'classes.view'],
        },
      },
    } as any);
  };

  it('displays academic year with strictly 3 terms and creates a new academic year', async () => {
    mockAdmin();

    const year2026 = {
      id: 1,
      name: '2026',
      start_date: '2026-01-01',
      end_date: '2026-12-31',
      is_current: true,
      status: 'active' as const,
      students_count: 3,
      terms: [
        { id: 1, academic_year_id: 1, term_number: 1 as const, name: 'First Term', start_date: '2026-02-02', end_date: '2026-05-01', is_current: false },
        { id: 2, academic_year_id: 1, term_number: 2 as const, name: 'Second Term', start_date: '2026-05-25', end_date: '2026-08-21', is_current: false },
        { id: 3, academic_year_id: 1, term_number: 3 as const, name: 'Third Term', start_date: '2026-09-14', end_date: '2026-12-18', is_current: true },
      ],
    };

    vi.spyOn(endpoints.academicYearsApi, 'structure').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          current_academic_year: year2026,
          current_term: year2026.terms[2],
          academic_years: [year2026],
          classes: [],
          default_grading_scale: null,
          summary: {
            academic_years_count: 1,
            terms_per_year: 3,
            classes_count: 6,
            streams_count: 12,
            subjects_count: 7,
            core_subjects_count: 7,
            students_total: 3,
            students_attached_to_year: 3,
            students_unassigned_year: 0,
          },
        },
      },
    } as any);

    const createYearSpy = vi.spyOn(endpoints.academicYearsApi, 'create').mockResolvedValue({
      data: { success: true, message: 'created', data: year2026 },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/academic-years']}>
            <AcademicYearsPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(await screen.findByText('Academic Year 2026')).toBeInTheDocument();
    expect(screen.getByText('First Term')).toBeInTheDocument();
    expect(screen.getByText('Second Term')).toBeInTheDocument();
    expect(screen.getAllByText('Third Term').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /add academic year/i }));
    const nameInput = await screen.findByLabelText(/academic year name/i);
    await user.clear(nameInput);
    await user.type(nameInput, '2027');
    await user.click(screen.getByRole('button', { name: /create academic year/i }));

    await waitFor(() => {
      expect(createYearSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: '2027',
        })
      );
    });
  });

  it('displays default A-E grading scale bands and computes live grades', async () => {
    mockAdmin();

    vi.spyOn(endpoints.gradingScalesApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            id: 1,
            name: 'Standard School Grading System',
            is_default: true,
            description: 'Default percentage grading scale.',
            bands: [
              { id: 1, grade: 'A', min_score: '80.00', max_score: '100.00', points: '5.00', remark: 'Excellent' },
              { id: 2, grade: 'B', min_score: '70.00', max_score: '79.00', points: '4.00', remark: 'Very Good' },
              { id: 3, grade: 'C', min_score: '60.00', max_score: '69.00', points: '3.00', remark: 'Good' },
              { id: 4, grade: 'D', min_score: '50.00', max_score: '59.00', points: '2.00', remark: 'Fair' },
              { id: 5, grade: 'E', min_score: '0.00', max_score: '49.00', points: '1.00', remark: 'Needs Improvement' },
            ],
          },
        ],
      },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/grading']}>
            <GradingSystemPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(await screen.findByText('Standard School Grading System')).toBeInTheDocument();
    expect(screen.getByText('80–100%')).toBeInTheDocument();
    expect(screen.getByText('70–79%')).toBeInTheDocument();
    expect(screen.getByText('60–69%')).toBeInTheDocument();
    expect(screen.getByText('50–59%')).toBeInTheDocument();
    expect(screen.getByText('0–49%')).toBeInTheDocument();

    const scoreInput = screen.getByLabelText(/percentage score/i);
    await user.clear(scoreInput);
    await user.type(scoreInput, '74');

    expect(screen.getByText('Range: 70–79%')).toBeInTheDocument();
  });

  it('creates an examination, records marks with live grade/average calculation, and views report card', async () => {
    mockAdmin();

    const standardScale = {
      id: 1,
      name: 'Standard School Grading System',
      is_default: true,
      bands: [
        { id: 1, grade: 'A', min_score: '80', max_score: '100', points: '5', remark: 'Excellent' },
        { id: 2, grade: 'B', min_score: '70', max_score: '79', points: '4', remark: 'Very Good' },
        { id: 3, grade: 'C', min_score: '60', max_score: '69', points: '3', remark: 'Good' },
        { id: 4, grade: 'D', min_score: '50', max_score: '59', points: '2', remark: 'Fair' },
        { id: 5, grade: 'E', min_score: '0', max_score: '49', points: '1', remark: 'Needs Improvement' },
      ],
    };

    const sampleExam = {
      id: 10,
      name: 'End of Third Term 2026',
      academic_year_id: 1,
      academic_term_id: 3,
      grading_scale_id: 1,
      start_date: '2026-11-23',
      end_date: '2026-12-04',
      status: 'published' as const,
      results_count: 2,
      academic_year: { id: 1, name: '2026' },
      academic_term: { id: 3, name: 'Third Term', term_number: 3 },
      grading_scale: standardScale,
    };

    vi.spyOn(endpoints.examinationsApi, 'list').mockResolvedValue({
      data: { success: true, message: 'ok', data: [sampleExam] },
    } as any);
    const createExamSpy = vi.spyOn(endpoints.examinationsApi, 'create').mockResolvedValue({
      data: { success: true, message: 'created', data: sampleExam },
    } as any);
    vi.spyOn(endpoints.academicYearsApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            id: 1,
            name: '2026',
            start_date: '2026-01-01',
            end_date: '2026-12-31',
            is_current: true,
            terms: [
              { id: 1, academic_year_id: 1, term_number: 1, name: 'First Term', start_date: '2026-02-02', end_date: '2026-05-01', is_current: false },
              { id: 3, academic_year_id: 1, term_number: 3, name: 'Third Term', start_date: '2026-09-14', end_date: '2026-12-18', is_current: true },
            ],
          },
        ],
      },
    } as any);
    vi.spyOn(endpoints.classesApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [{ id: 1, name: 'Senior 1', code: 'S1', level: 1, streams: [{ id: 11, class_id: 1, name: 'East' }] }],
      },
    } as any);
    vi.spyOn(endpoints.subjectsApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [{ id: 101, name: 'Mathematics', code: 'MTH101', is_compulsory: true, pass_mark: '50' }],
      },
    } as any);
    vi.spyOn(endpoints.gradingScalesApi, 'list').mockResolvedValue({
      data: { success: true, message: 'ok', data: [standardScale] },
    } as any);
    vi.spyOn(endpoints.studentsApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            id: 1,
            admission_number: 'SMS-2026-0001',
            first_name: 'Daniel',
            last_name: 'Mukasa',
            full_name: 'Daniel Mukasa',
            gender: 'male',
            date_of_birth: '2012-05-12',
            email: null,
            phone: null,
            address: null,
            photo_url: null,
            stream_id: 11,
            class_id: 1,
            stream: { id: 11, class_id: 1, name: 'East' },
            school_class: { id: 1, name: 'Senior 1', code: 'S1' },
            enrollment_date: '2026-02-02',
            status: 'active',
          },
        ],
      },
    } as any);
    vi.spyOn(endpoints.resultsApi, 'list').mockResolvedValue({
      data: { success: true, message: 'ok', data: [] },
    } as any);
    const recordSpy = vi.spyOn(endpoints.resultsApi, 'recordMarks').mockResolvedValue({
      data: { success: true, message: 'saved', data: [] },
    } as any);
    vi.spyOn(endpoints.resultsApi, 'reportCard').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          school_name: 'School Management System',
          generated_at: '2026-12-21T12:00:00Z',
          examination: { id: 10, name: 'End of Third Term 2026', academic_year: '2026', academic_term: 'Third Term', status: 'published' },
          grading_scale: standardScale,
          student: { id: 1, admission_number: 'SMS-2026-0001', full_name: 'Daniel Mukasa', class_name: 'Senior 1', stream_name: 'East', academic_year: '2026' },
          subjects: [
            { subject_id: 101, subject_code: 'MTH101', subject_name: 'Mathematics', marks: '88.00', max_marks: '100.00', percentage: '88.00', grade: 'A', points: '5.00', remark: 'Excellent' },
          ],
          summary: {
            subjects_count: 1,
            total_marks: '88.00',
            total_max_marks: '100.00',
            average_percentage: '88.00',
            overall_grade: 'A',
            overall_remark: 'Excellent',
            class_rank: 1,
            class_size: 2,
          },
        },
      },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/examinations']}>
            <ExaminationsPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(await screen.findByText('End of Third Term 2026')).toBeInTheDocument();

    // Create a new examination
    await user.click(screen.getByRole('button', { name: /create examination/i }));
    await user.type(await screen.findByLabelText(/examination name/i), 'Mid-Term 1 2026');
    const modalSubmitBtns = screen.getAllByRole('button', { name: /create examination/i });
    await user.click(modalSubmitBtns[modalSubmitBtns.length - 1]);

    await waitFor(() => {
      expect(createExamSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Mid-Term 1 2026', academic_year_id: 1 })
      );
    });

    // Record marks with live grade calculation
    const tabBtns = screen.getAllByRole('button', { name: /record marks/i });
    await user.click(tabBtns[0]);
    await user.selectOptions(await screen.findByLabelText(/class \*/i), '1');
    await user.selectOptions(screen.getByLabelText(/subject \*/i), '101');
    const marksInput = await screen.findByLabelText(/marks for daniel mukasa/i);
    await user.type(marksInput, '88');
    expect(screen.getAllByText('88.0%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('88.00% (A)')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save marks & calculate grades/i }));
    await waitFor(() => {
      expect(recordSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          examination_id: 10,
          school_class_id: 1,
          subject_id: 101,
          entries: [expect.objectContaining({ student_id: 1, marks: 88, max_marks: 100 })],
        })
      );
    });

    // View Report Card
    const rcTabs = screen.getAllByRole('button', { name: /report cards/i });
    await user.click(rcTabs[0]);
    await user.selectOptions(await screen.findByLabelText(/^student$/i), '1');
    expect(await screen.findByText('Official Academic Report Card')).toBeInTheDocument();
    expect(screen.getByText('#1 of 2')).toBeInTheDocument();
  }, 15000);
});

describe('Timetable Management', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const mockAdmin = () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          id: 1,
          name: 'Grace Namono',
          email: 'admin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 2, name: 'school_admin', display_name: 'School Admin' }],
          permissions: [
            'timetables.view',
            'timetables.manage',
            'academic.view',
            'academic.manage',
            'classes.view',
            'subjects.view',
            'teachers.view',
          ],
        },
      },
    } as any);
  };

  it('renders class and teacher timetables, detects conflicts, creates slots, and configures days & periods', async () => {
    mockAdmin();

    const sampleDays = [
      { id: 1, day_of_week: 1, name: 'Monday', short_name: 'Mon', is_active: true, sort_order: 1, entries_count: 1 },
      { id: 2, day_of_week: 2, name: 'Tuesday', short_name: 'Tue', is_active: true, sort_order: 2, entries_count: 0 },
      { id: 3, day_of_week: 3, name: 'Wednesday', short_name: 'Wed', is_active: true, sort_order: 3, entries_count: 0 },
      { id: 4, day_of_week: 4, name: 'Thursday', short_name: 'Thu', is_active: true, sort_order: 4, entries_count: 0 },
      { id: 5, day_of_week: 5, name: 'Friday', short_name: 'Fri', is_active: true, sort_order: 5, entries_count: 0 },
      { id: 6, day_of_week: 6, name: 'Saturday', short_name: 'Sat', is_active: false, sort_order: 6, entries_count: 0 },
      { id: 7, day_of_week: 7, name: 'Sunday', short_name: 'Sun', is_active: false, sort_order: 7, entries_count: 0 },
    ];
    const activeDays = sampleDays.filter((d) => d.is_active);
    const samplePeriods = [
      { id: 1, name: 'Period 1', start_time: '08:00:00', end_time: '08:40:00', sort_order: 1, is_break: false, duration_minutes: 40, entries_count: 1 },
      { id: 2, name: 'Morning Break', start_time: '10:00:00', end_time: '10:30:00', sort_order: 2, is_break: true, duration_minutes: 30, entries_count: 0 },
    ];
    const sampleEntry = {
      id: 10,
      academic_year_id: 1,
      academic_term_id: 3,
      school_class_id: 1,
      class_name: 'Senior 1',
      class_code: 'S1',
      stream_id: 11,
      stream_name: 'East',
      subject_id: 101,
      subject_name: 'Mathematics',
      subject_code: 'MTH101',
      teacher_id: 1,
      teacher_name: 'David Kato',
      teacher_employee_number: 'TCH-2026-0001',
      period_id: 1,
      period_name: 'Period 1',
      start_time: '08:00:00',
      end_time: '08:40:00',
      day_of_week: 1,
      day_name: 'Monday',
      room: 'Room 101',
    };

    vi.spyOn(endpoints.timetablesApi, 'config').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          days: sampleDays,
          active_days: activeDays,
          periods: samplePeriods,
          current_academic_year: { id: 1, name: '2026', start_date: '2026-01-01', end_date: '2026-12-31', is_current: true },
          current_term: { id: 3, academic_year_id: 1, term_number: 3, name: 'Third Term', start_date: '2026-09-14', end_date: '2026-12-18', is_current: true },
        },
      },
    } as any);

    vi.spyOn(endpoints.academicYearsApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            id: 1,
            name: '2026',
            start_date: '2026-01-01',
            end_date: '2026-12-31',
            is_current: true,
            terms: [
              { id: 3, academic_year_id: 1, term_number: 3, name: 'Third Term', start_date: '2026-09-14', end_date: '2026-12-18', is_current: true },
            ],
          },
        ],
      },
    } as any);

    vi.spyOn(endpoints.classesApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            id: 1,
            name: 'Senior 1',
            code: 'S1',
            level: 1,
            streams: [
              { id: 11, class_id: 1, name: 'East', room: 'Room 101' },
              { id: 12, class_id: 1, name: 'West', room: 'Room 102' },
            ],
          },
        ],
      },
    } as any);

    vi.spyOn(endpoints.subjectsApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          { id: 101, name: 'Mathematics', code: 'MTH101', is_compulsory: true, pass_mark: '50' },
          { id: 102, name: 'English', code: 'ENG101', is_compulsory: true, pass_mark: '50' },
        ],
      },
    } as any);

    vi.spyOn(endpoints.staffApi, 'teachers').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            id: 1,
            user_id: 4,
            employee_number: 'TCH-2026-0001',
            first_name: 'David',
            last_name: 'Kato',
            full_name: 'David Kato',
            email: 'teacher@sms.local',
            department: 'Sciences',
            employment_type: 'full_time',
            status: 'active',
            subjects: [{ id: 101, name: 'Mathematics', code: 'MTH101', is_primary: true }],
            streams: [],
          },
          {
            id: 2,
            user_id: 5,
            employee_number: 'TCH-2026-0002',
            first_name: 'Sarah',
            last_name: 'Achieng',
            full_name: 'Sarah Achieng',
            email: 'teacher2@sms.local',
            department: 'Languages',
            employment_type: 'full_time',
            status: 'active',
            subjects: [{ id: 102, name: 'English', code: 'ENG101', is_primary: true }],
            streams: [],
          },
        ],
      },
    } as any);

    vi.spyOn(endpoints.timetablesApi, 'byClass').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          class: { id: 1, name: 'Senior 1', code: 'S1', streams: [{ id: 11, name: 'East' }] },
          stream: null,
          days: activeDays,
          periods: samplePeriods,
          entries: [sampleEntry],
          summary: { total_lessons: 1, subjects_count: 1, teachers_count: 1, classes_count: 1, total_minutes: 40, weekly_hours: 0.7 },
        },
      },
    } as any);

    vi.spyOn(endpoints.timetablesApi, 'byTeacher').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          teacher: { id: 1, full_name: 'David Kato', employee_number: 'TCH-2026-0001', department: 'Sciences' },
          days: activeDays,
          periods: samplePeriods,
          entries: [sampleEntry],
          summary: { total_lessons: 1, subjects_count: 1, teachers_count: 1, classes_count: 1, total_minutes: 40, weekly_hours: 0.7 },
        },
      },
    } as any);

    vi.spyOn(endpoints.timetablesApi, 'checkConflicts').mockImplementation(async (payload) => {
      if (payload.teacher_id === 1 && payload.day_of_week === 1 && payload.period_id === 1) {
        return {
          data: {
            success: true,
            message: 'Conflicts detected.',
            data: {
              has_conflicts: true,
              conflicts: [
                {
                  field: 'teacher_id',
                  type: 'teacher_conflict',
                  message: 'Timetable conflict: David Kato is already assigned to Senior 1 (East) during Period 1 on Monday.',
                },
              ],
              errors: {
                teacher_id: ['Timetable conflict: David Kato is already assigned to Senior 1 (East) during Period 1 on Monday.'],
              },
            },
          },
        } as any;
      }
      return {
        data: {
          success: true,
          message: 'No conflicts detected.',
          data: { has_conflicts: false, conflicts: [], errors: {} },
        },
      } as any;
    });

    const createEntrySpy = vi.spyOn(endpoints.timetablesApi, 'create').mockResolvedValue({
      data: { success: true, message: 'Timetable entry scheduled.', data: sampleEntry },
    } as any);

    const syncDaysSpy = vi.spyOn(endpoints.timetablesApi, 'syncDays').mockResolvedValue({
      data: {
        success: true,
        message: 'School days updated.',
        data: sampleDays.map((d) => (d.day_of_week === 6 ? { ...d, is_active: true } : d)),
      },
    } as any);

    const createPeriodSpy = vi.spyOn(endpoints.timetablesApi, 'createPeriod').mockResolvedValue({
      data: {
        success: true,
        message: 'Timetable period created.',
        data: { id: 3, name: 'Period 2', start_time: '10:30:00', end_time: '11:10:00', sort_order: 3, is_break: false, duration_minutes: 40, entries_count: 0 },
      },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/timetables']}>
            <TimetablesPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    // 1. Verify Class Timetable renders lesson & break
    expect(await screen.findByText('Mathematics')).toBeInTheDocument();
    expect(screen.getByText('David Kato')).toBeInTheDocument();
    expect(screen.getByText(/Morning Break \(10:00/i)).toBeInTheDocument();

    // 2. Open Schedule Lesson modal on Tuesday Period 1, test conflict warning on Monday, then schedule conflict-free
    await user.click(screen.getByRole('button', { name: /schedule lesson/i }));
    expect(await screen.findByText(/scheduling conflict detected/i)).toBeInTheDocument();

    // Switch to Tuesday (day 2) and Sarah Achieng (teacher 2) -> clears conflict
    await user.selectOptions(screen.getByLabelText(/school day \*/i), '2');
    await user.selectOptions(screen.getByLabelText(/subject \*/i), '102');
    await user.selectOptions(screen.getByLabelText(/teacher \*/i), '2');
    expect(await screen.findByText(/no teacher or class conflicts detected/i)).toBeInTheDocument();

    const submitBtns = screen.getAllByRole('button', { name: /schedule lesson/i });
    await user.click(submitBtns[submitBtns.length - 1]);

    await waitFor(() => {
      expect(createEntrySpy).toHaveBeenCalledWith(
        expect.objectContaining({
          school_class_id: 1,
          subject_id: 102,
          teacher_id: 2,
          period_id: 1,
          day_of_week: 2,
        })
      );
    });

    // 3. Switch to Teacher Timetable tab
    await user.click(screen.getByRole('button', { name: /teacher timetable/i }));
    expect(await screen.findByRole('heading', { name: /david kato/i })).toBeInTheDocument();

    // 4. Switch to School Days & Periods tab, toggle Saturday, save, and create a new period
    await user.click(screen.getByRole('button', { name: /school days & periods/i }));
    await user.click(screen.getByRole('button', { name: /saturday/i }));
    await user.click(screen.getByRole('button', { name: /save school days/i }));

    await waitFor(() => {
      expect(syncDaysSpy).toHaveBeenCalledWith(
        expect.arrayContaining([expect.objectContaining({ day_of_week: 6, is_active: true })])
      );
    });

    const addPeriodBtns = screen.getAllByRole('button', { name: /add period/i });
    await user.click(addPeriodBtns[0]);
    const nameInput = await screen.findByLabelText(/period name \*/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Period 2');

    // Verify jQuery Validation blocks end time earlier than start time
    const startTimeInput = screen.getByLabelText(/start time \*/i);
    const endTimeInput = screen.getByLabelText(/end time \*/i);
    await user.clear(startTimeInput);
    await user.type(startTimeInput, '11:00');
    await user.clear(endTimeInput);
    await user.type(endTimeInput, '10:30');
    await user.click(screen.getByRole('button', { name: /create period/i }));
    expect(await screen.findByText(/end time must be after start time/i)).toBeInTheDocument();
    expect(createPeriodSpy).not.toHaveBeenCalled();

    // Fix end time and submit valid period
    await user.clear(endTimeInput);
    await user.type(endTimeInput, '11:40');
    await user.click(screen.getByRole('button', { name: /create period/i }));

    await waitFor(() => {
      expect(createPeriodSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Period 2', start_time: '11:00', end_time: '11:40', is_break: false })
      );
    });
  }, 15000);
});

describe('Employees Directory (Non-User HR Module)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('lists employees with full/part-time badges and nullable TIN, views profile, and registers a new employee without TIN', async () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          id: 1,
          name: 'Grace Namono',
          email: 'admin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 2, name: 'school_admin', display_name: 'School Admin' }],
          permissions: ['employees.view', 'employees.create', 'employees.update', 'employees.delete'],
        },
      },
    } as any);

    const existingEmployee = {
      id: 1,
      employee_number: 'EMP-2026-0001',
      first_name: 'John',
      last_name: 'Ssemwogerere',
      full_name: 'John Ssemwogerere',
      gender: 'male',
      phone: '+256772110001',
      tin: null,
      employee_type: 'security',
      employee_type_label: 'Security',
      department: 'Security & Safety',
      job_title: 'Head Security Guard',
      employment_type: 'full_time' as const,
      employment_type_label: 'Full Time',
      salary: '420000.00',
      salary_currency: 'UGX',
      pay_frequency: 'monthly',
      hire_date: '2023-01-15',
      status: 'active' as const,
    };

    vi.spyOn(endpoints.employeesApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [existingEmployee],
        meta: { current_page: 1, from: 1, last_page: 1, per_page: 15, to: 1, total: 1 },
      },
    } as any);

    vi.spyOn(endpoints.employeesApi, 'summary').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          total_employees: 1,
          active_employees: 1,
          inactive_employees: 0,
          full_time_count: 1,
          part_time_count: 0,
          with_tin_count: 0,
          without_tin_count: 1,
          total_payroll: '420000.00',
          average_salary: '420000.00',
          by_type: [{ employee_type: 'security', label: 'Security', count: 1, total_salary: '420000.00' }],
          departments: ['Security & Safety'],
          employee_type_options: [
            { value: 'security', label: 'Security' },
            { value: 'nurse', label: 'School Nurse' },
            { value: 'driver', label: 'Driver' },
          ],
        },
      },
    } as any);

    const createSpy = vi.spyOn(endpoints.employeesApi, 'create').mockResolvedValue({
      data: { success: true, message: 'Employee registered successfully.', data: existingEmployee },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/employees']}>
            <EmployeesPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(await screen.findByText('John Ssemwogerere')).toBeInTheDocument();
    expect(screen.getByText('Not provided')).toBeInTheDocument();
    expect(screen.getAllByText('UGX 420,000').length).toBeGreaterThanOrEqual(1);

    // View full profile modal
    await user.click(screen.getByRole('button', { name: /view john ssemwogerere/i }));
    expect(await screen.findByText('Non-System User')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /close dialog/i }));

    // Register a new Part-Time employee with empty (nullable) TIN
    await user.click(screen.getByRole('button', { name: /add employee/i }));
    await user.type(await screen.findByLabelText(/first name \*/i), 'Agnes');
    await user.type(screen.getByLabelText(/last name \*/i), 'Namukasa');
    await user.selectOptions(screen.getByLabelText(/employee type \*/i), 'nurse');
    await user.selectOptions(screen.getByLabelText(/part time or full time \*/i), 'part_time');
    await user.type(screen.getByLabelText(/salary \(ugx\) \*/i), '450000');

    await user.click(screen.getByRole('button', { name: /save employee/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          first_name: 'Agnes',
          last_name: 'Namukasa',
          employee_type: 'nurse',
          employment_type: 'part_time',
          salary: 450000,
          salary_currency: 'UGX',
          tin: null,
        })
      );
    });
  }, 15000);
});

describe('Fingerprint Biometric Attendance & Biometrics Record Portal', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  const mockAdmin = () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          id: 1,
          name: 'Grace Namono',
          email: 'admin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 2, name: 'school_admin', display_name: 'School Admin' }],
          permissions: ['attendance.view', 'attendance.record', 'biometrics.view', 'biometrics.manage'],
        },
      },
    } as any);
  };

  it('enrolls a biometric BLOB template in BiometricsPortalPage and records Came In / Gone Out scans on AttendancePage', async () => {
    mockAdmin();

    const sampleBio = {
      id: 1,
      person_type: 'student' as const,
      person_category: 'student',
      person_category_label: 'Student',
      student_id: 1,
      staff_id: null,
      person_name: 'Daniel Mukasa',
      person_identifier: 'SMS-2026-0001',
      class_name: 'Senior 1',
      stream_name: 'East',
      finger_label: 'right_thumb',
      finger_display_name: 'Right Thumb',
      template_hash: 'abcdef1234567890abcdef1234567890',
      template_hash_short: 'abcdef123456',
      template_mime: 'application/octet-stream',
      template_size: 128,
      has_blob: true,
      device_id: 'MAIN-GATE-FP01',
      quality_score: 96,
      status: 'active' as const,
    };

    vi.spyOn(endpoints.biometricsApi, 'list').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: [sampleBio],
        meta: { current_page: 1, from: 1, last_page: 1, per_page: 15, to: 1, total: 1 },
      },
    } as any);

    vi.spyOn(endpoints.biometricsApi, 'summary').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          today: '2026-12-29',
          next_reset_at: '2026-12-30T00:00:00Z',
          total_templates: 1,
          active_templates: 1,
          students_enrolled: 1,
          teaching_staff_enrolled: 0,
          non_teaching_staff_enrolled: 0,
          total_blob_bytes: 128,
          today_came_in: 0,
          today_gone_out: 0,
          today_total_scanned: 0,
          auto_reset_last_midnight: 0,
        },
      },
    } as any);

    vi.spyOn(endpoints.biometricsApi, 'candidates').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          students: [{ id: 1, full_name: 'Daniel Mukasa', admission_number: 'SMS-2026-0001', class_name: 'Senior 1', stream_name: 'East', biometrics_count: 1 }],
          staff: [{ id: 1, full_name: 'Grace Namono', staff_number: 'STF-2026-0001', staff_category: 'non_teaching', department: 'Administration', biometrics_count: 0 }],
          finger_labels: [{ value: 'right_thumb', label: 'Right Thumb' }, { value: 'left_thumb', label: 'Left Thumb' }],
        },
      },
    } as any);

    const enrollSpy = vi.spyOn(endpoints.biometricsApi, 'enroll').mockResolvedValue({
      data: { success: true, message: 'Biometric fingerprint BLOB stored successfully.', data: sampleBio },
    } as any);

    const user = userEvent.setup();

    const { unmount } = render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/biometrics']}>
            <BiometricsPortalPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(await screen.findByText('Biometrics Record Portal')).toBeInTheDocument();
    expect(await screen.findByText('Daniel Mukasa')).toBeInTheDocument();

    // Enroll a Non-Teaching Staff thumbprint BLOB
    await user.click(screen.getByRole('button', { name: /enroll fingerprint/i }));
    await user.click(await screen.findByRole('button', { name: /staff \(teaching & non-teaching\)/i }));
    await user.click(screen.getByRole('button', { name: /capture thumbprint/i }));
    expect(await screen.findByText(/captured 128 bytes binary blob/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save biometric record/i }));
    await waitFor(() => {
      expect(enrollSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          staff_id: 1,
          finger_label: 'right_thumb',
        })
      );
    });

    unmount();

    // Now test Fingerprint Attendance Terminal (Came In -> Gone Out)
    vi.spyOn(endpoints.classesApi, 'list').mockResolvedValue({ data: { success: true, message: 'ok', data: [] } } as any);
    vi.spyOn(endpoints.subjectsApi, 'list').mockResolvedValue({ data: { success: true, message: 'ok', data: [] } } as any);
    vi.spyOn(endpoints.attendanceApi, 'biometricLive').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          date: '2026-12-29',
          server_time: '2026-12-29T07:00:00Z',
          next_reset_at: '2026-12-30T00:00:00Z',
          counts: { came_in: 1, gone_out: 0, auto_reset: 0, total: 1 },
          entries: [],
          recent_logs: [],
        },
      },
    } as any);

    const scanSpy = vi
      .spyOn(endpoints.attendanceApi, 'biometricScan')
      .mockResolvedValueOnce({
        data: {
          success: true,
          message: 'Daniel Mukasa recorded as Came In at 07:00 AM.',
          data: {
            action: 'came_in',
            action_label: 'Came In',
            message: 'Daniel Mukasa recorded as Came In at 07:00 AM.',
            attendance_date: '2026-12-29',
            scanned_at: '2026-12-29T07:00:00Z',
            resets_at: '2026-12-30T00:00:00Z',
            reset_previous_day_count: 0,
            biometric: sampleBio,
            attendance: {
              id: 50,
              attendance_date: '2026-12-29',
              session: 'full_day',
              source: 'biometric',
              check_in_time: '07:00:00',
              check_out_time: null,
              status: 'present',
              biometric_state: 'came_in',
              biometric_state_label: 'Came In',
            },
          },
        },
      } as any)
      .mockResolvedValueOnce({
        data: {
          success: true,
          message: 'Daniel Mukasa recorded as Gone Out at 04:30 PM.',
          data: {
            action: 'gone_out',
            action_label: 'Gone Out',
            message: 'Daniel Mukasa recorded as Gone Out at 04:30 PM.',
            attendance_date: '2026-12-29',
            scanned_at: '2026-12-29T16:30:00Z',
            resets_at: '2026-12-30T00:00:00Z',
            reset_previous_day_count: 0,
            biometric: sampleBio,
            attendance: {
              id: 50,
              attendance_date: '2026-12-29',
              session: 'full_day',
              source: 'biometric',
              check_in_time: '07:00:00',
              check_out_time: '16:30:00',
              status: 'present',
              biometric_state: 'gone_out',
              biometric_state_label: 'Gone Out',
            },
          },
        },
      } as any);

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/attendance']}>
            <AttendancePage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(await screen.findByText(/auto-resets at 12:00 am/i)).toBeInTheDocument();
    await screen.findByRole('option', { name: /daniel mukasa/i });

    // 1st scan -> Came In
    await user.click(screen.getByRole('button', { name: /place thumb on scanner/i }));
    expect(await screen.findByText(/CAME IN — Daniel Mukasa/i)).toBeInTheDocument();

    // 2nd scan before 12:00 AM -> Gone Out
    await user.click(screen.getByRole('button', { name: /place thumb on scanner/i }));
    expect(await screen.findByText(/GONE OUT — Daniel Mukasa/i)).toBeInTheDocument();
    expect(scanSpy).toHaveBeenCalledTimes(2);
  }, 15000);
});

describe('Academic Calendar Module', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('displays monthly calendar days and activities and supports add, view, edit, and delete of special events', async () => {
    localStorage.setItem('sms_auth_token', 'test-token');
    vi.spyOn(endpoints.authApi, 'me').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          id: 1,
          name: 'Grace Namono',
          email: 'admin@sms.local',
          phone: null,
          status: 'active',
          avatar_url: null,
          last_login_at: null,
          roles: [{ id: 2, name: 'school_admin', display_name: 'School Admin' }],
          permissions: ['calendar.view', 'calendar.manage', 'academic.view', 'academic.manage'],
        },
      },
    } as any);

    const today = new Date();
    const y = today.getFullYear();
    const m = today.getMonth() + 1;
    const dStr = `${y}-${String(m).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const sampleEvent = {
      id: 101,
      title: 'Annual Speech Day',
      description: 'Awards and speeches in the main hall.',
      event_date: dStr,
      end_date: null,
      effective_end_date: dStr,
      is_multi_day: false,
      start_time: '09:00:00',
      end_time: '13:00:00',
      is_all_day: false,
      event_type: 'special_event',
      event_type_label: 'Special Event',
      color: 'emerald',
      location: 'Main Hall',
      audience: 'all',
      audience_label: 'Whole School',
      is_school_closed: false,
      created_by_name: 'Grace Namono',
    };

    vi.spyOn(endpoints.academicYearsApi, 'list').mockResolvedValue({
      data: { success: true, message: 'ok', data: [] },
    } as any);

    vi.spyOn(endpoints.academicCalendarApi, 'month').mockResolvedValue({
      data: {
        success: true,
        message: 'ok',
        data: {
          year: y,
          month: m,
          month_name: today.toLocaleString('en-US', { month: 'long' }),
          month_start: `${y}-${String(m).padStart(2, '0')}-01`,
          month_end: `${y}-${String(m).padStart(2, '0')}-28`,
          days_in_month: 31,
          events: [sampleEvent],
          events_by_date: { [dStr]: [sampleEvent] },
          summary: {
            total_events: 1,
            special_events: 1,
            holidays: 0,
            examinations: 0,
            academic: 0,
            sports: 0,
            meetings: 0,
            deadlines: 0,
            school_closed_days: 0,
          },
        },
      },
    } as any);

    const createSpy = vi.spyOn(endpoints.academicCalendarApi, 'create').mockResolvedValue({
      data: { success: true, message: 'created', data: sampleEvent },
    } as any);
    const updateSpy = vi.spyOn(endpoints.academicCalendarApi, 'update').mockResolvedValue({
      data: { success: true, message: 'updated', data: sampleEvent },
    } as any);
    const deleteSpy = vi.spyOn(endpoints.academicCalendarApi, 'remove').mockResolvedValue({
      data: { success: true, message: 'deleted', data: null },
    } as any);

    const user = userEvent.setup();

    render(
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/academic-calendar']}>
            <AcademicCalendarPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    );

    expect(await screen.findByText('Academic Calendar')).toBeInTheDocument();
    expect((await screen.findAllByText(/Annual Speech Day/i)).length).toBeGreaterThanOrEqual(1);

    // 1. View event details
    await user.click(screen.getByRole('button', { name: /view annual speech day/i }));
    expect(await screen.findByText('Event Details')).toBeInTheDocument();
    expect(screen.getAllByText('Awards and speeches in the main hall.').length).toBeGreaterThanOrEqual(2);
    await user.click(screen.getByRole('button', { name: /close dialog/i }));

    // 2. Add a special event
    await user.click(screen.getByRole('button', { name: /add special event/i }));
    await user.type(await screen.findByLabelText(/event \/ activity title \*/i), 'Science Exhibition');
    await user.click(screen.getByRole('button', { name: /create event/i }));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Science Exhibition',
          event_date: dStr,
          event_type: 'special_event',
        })
      );
    });

    // 3. Edit existing event
    await user.click(screen.getByRole('button', { name: /edit annual speech day/i }));
    const titleInput = await screen.findByLabelText(/event \/ activity title \*/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Annual Speech & Awards Day');
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        101,
        expect.objectContaining({ title: 'Annual Speech & Awards Day' })
      );
    });

    // 4. Delete existing event
    await user.click(screen.getByRole('button', { name: /delete annual speech day/i }));
    expect(await screen.findByText('Delete Calendar Event')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /delete event/i }));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(101);
    });
  }, 15000);
});

describe('Portable API Base URL Resolution', () => {
  it('resolves localhost dynamically to the active PC host while preserving port and production URLs', () => {
    expect(resolveWebApiBaseUrl('http://localhost:8000/api/v1', 'localhost')).toBe(
      'http://localhost:8000/api/v1'
    );
    expect(resolveWebApiBaseUrl('http://localhost:8000/api/v1', '192.168.1.42')).toBe(
      'http://192.168.1.42:8000/api/v1'
    );
    expect(resolveWebApiBaseUrl('http://localhost/api/v1', '10.0.0.15')).toBe(
      'http://10.0.0.15/api/v1'
    );
    expect(resolveWebApiBaseUrl('http://127.0.0.1:8000/api/v1', 'school-pc.local')).toBe(
      'http://school-pc.local:8000/api/v1'
    );
    expect(resolveWebApiBaseUrl('https://api.school.ac.ug/api/v1', '192.168.1.42')).toBe(
      'https://api.school.ac.ug/api/v1'
    );
  });
});
