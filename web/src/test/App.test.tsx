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
import { AcademicYearsPage } from '../pages/academics/AcademicYearsPage';
import { ExaminationsPage } from '../pages/examinations/ExaminationsPage';
import { GradingSystemPage } from '../pages/grading/GradingSystemPage';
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
      '/attendance',
      '/subjects',
      '/classes',
      '/academic-years',
      '/examinations',
      '/grading',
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
  });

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
