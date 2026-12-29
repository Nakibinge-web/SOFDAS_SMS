import { apiClient } from './client';
import type {
  AcademicCalendarEvent,
  AcademicCalendarResponse,
  AcademicStructureOverview,
  AcademicTerm,
  AcademicYear,
  Admission,
  ApiResponse,
  AttendanceRecord,
  BiometricCandidatesResponse,
  BiometricLiveBoard,
  BiometricRecord,
  BiometricScanResult,
  BiometricSummary,
  ClassTimetableResponse,
  Employee,
  EmployeeSummary,
  Examination,
  ExamResult,
  GradingScale,
  PerformanceReport,
  ReportCardData,
  Role,
  SchoolClass,
  Staff,
  Student,
  StudentAcademicHistoryResponse,
  Subject,
  Teacher,
  TeacherTimetableResponse,
  TimetableConfigResponse,
  TimetableConflictCheckResponse,
  TimetableDay,
  TimetableEntry,
  TimetablePeriod,
  User,
} from '../types';

export const authApi = {
  login: (payload: { email: string; password: string; device_name?: string }) =>
    apiClient.post<ApiResponse<{ user: User; token: string; token_type: string }>>('/auth/login', payload),
  logout: () => apiClient.post<ApiResponse<null>>('/auth/logout'),
  me: () => apiClient.get<ApiResponse<User>>('/auth/me'),
  forgotPassword: (email: string) =>
    apiClient.post<ApiResponse<{ email: string; debug_reset_token?: string }>>('/auth/forgot-password', { email }),
  resetPassword: (payload: { email: string; token: string; password: string; password_confirmation: string }) =>
    apiClient.post<ApiResponse<null>>('/auth/reset-password', payload),
  updateProfile: (payload: { name: string; phone?: string | null }) =>
    apiClient.put<ApiResponse<User>>('/auth/profile', payload),
  changePassword: (payload: { current_password: string; password: string; password_confirmation: string }) =>
    apiClient.put<ApiResponse<null>>('/auth/change-password', payload),
};

export const reportsApi = {
  dashboard: () => apiClient.get<ApiResponse<Record<string, any>>>('/reports/dashboard'),
  attendance: (params?: Record<string, any>) => apiClient.get<ApiResponse<any>>('/reports/attendance', { params }),
};

export const studentsApi = {
  list: (params?: Record<string, any>) => apiClient.get<ApiResponse<Student[]>>('/students', { params }),
  get: (id: number) => apiClient.get<ApiResponse<Student>>(`/students/${id}`),
  create: (payload: Record<string, any>) => apiClient.post<ApiResponse<Student>>('/students', payload),
  update: (id: number, payload: Record<string, any>) => apiClient.put<ApiResponse<Student>>(`/students/${id}`, payload),
  remove: (id: number, hard = false) => apiClient.delete<ApiResponse<null>>(`/students/${id}`, { params: { hard } }),
  uploadPhoto: (id: number, file: File) => {
    const form = new FormData();
    form.append('photo', file);
    return apiClient.post<ApiResponse<Student>>(`/students/${id}/photo`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  importCsv: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post<ApiResponse<{ imported: number; failed: number; errors: Array<{ row: number; message: string }> }>>(
      '/students/import-csv',
      form,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
  },
  academicHistory: (id: number) =>
    apiClient.get<ApiResponse<StudentAcademicHistoryResponse>>(`/students/${id}/academic-history`),
};

export const staffApi = {
  list: (params?: Record<string, any>) => apiClient.get<ApiResponse<Staff[]>>('/staff', { params }),
  get: (id: number) => apiClient.get<ApiResponse<Staff>>(`/staff/${id}`),
  create: (payload: Record<string, any>) => apiClient.post<ApiResponse<Staff>>('/staff', payload),
  update: (id: number, payload: Record<string, any>) => apiClient.put<ApiResponse<Staff>>(`/staff/${id}`, payload),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/staff/${id}`),
  toggleStatus: (id: number) => apiClient.patch<ApiResponse<Staff>>(`/staff/${id}/toggle-status`),
  teachers: (params?: Record<string, any>) => apiClient.get<ApiResponse<Teacher[]>>('/teachers', { params }),
  getTeacher: (id: number) => apiClient.get<ApiResponse<Teacher>>(`/teachers/${id}`),
  updateTeacher: (id: number, payload: Record<string, any>) => apiClient.put<ApiResponse<Teacher>>(`/teachers/${id}`, payload),
  removeTeacher: (id: number) => apiClient.delete<ApiResponse<null>>(`/teachers/${id}`),
  syncAssignments: (
    teacherId: number,
    payload: {
      stream_ids?: number[];
      class_ids?: number[];
      class_teacher_stream_ids?: number[];
      subject_ids?: number[];
      primary_subject_ids?: number[];
      academic_year?: string;
      mode?: 'sync' | 'attach';
    }
  ) => apiClient.put<ApiResponse<Teacher>>(`/teachers/${teacherId}/assignments`, payload),
  assignStream: (teacherId: number, payload: { stream_id?: number; stream_ids?: number[]; is_class_teacher?: boolean; academic_year?: string }) =>
    apiClient.post<ApiResponse<Teacher>>(`/teachers/${teacherId}/streams`, payload),
  removeStream: (teacherId: number, streamId: number) =>
    apiClient.delete<ApiResponse<null>>(`/teachers/${teacherId}/streams/${streamId}`),
  assignSubject: (teacherId: number, payload: { subject_id?: number; subject_ids?: number[]; is_primary?: boolean }) =>
    apiClient.post<ApiResponse<Teacher>>(`/teachers/${teacherId}/subjects`, payload),
  removeSubject: (teacherId: number, subjectId: number) =>
    apiClient.delete<ApiResponse<null>>(`/teachers/${teacherId}/subjects/${subjectId}`),
};

export const employeesApi = {
  list: (params?: {
    search?: string;
    employee_type?: string;
    employment_type?: 'full_time' | 'part_time' | '';
    department?: string;
    status?: string;
    has_tin?: boolean | string;
    page?: number;
    per_page?: number;
  }) => apiClient.get<ApiResponse<Employee[]>>('/employees', { params }),
  summary: () => apiClient.get<ApiResponse<EmployeeSummary>>('/employees/summary'),
  get: (id: number) => apiClient.get<ApiResponse<Employee>>(`/employees/${id}`),
  create: (payload: Record<string, any>) => apiClient.post<ApiResponse<Employee>>('/employees', payload),
  update: (id: number, payload: Record<string, any>) =>
    apiClient.put<ApiResponse<Employee>>(`/employees/${id}`, payload),
  toggleStatus: (id: number) =>
    apiClient.patch<ApiResponse<Employee>>(`/employees/${id}/toggle-status`),
  remove: (id: number, hard = false) =>
    apiClient.delete<ApiResponse<null>>(`/employees/${id}`, { params: { hard } }),
};

export const classesApi = {
  list: () => apiClient.get<ApiResponse<SchoolClass[]>>('/classes'),
  create: (payload: Record<string, any>) => apiClient.post<ApiResponse<SchoolClass>>('/classes', payload),
  update: (id: number, payload: Record<string, any>) => apiClient.put<ApiResponse<SchoolClass>>(`/classes/${id}`, payload),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/classes/${id}`),
  addStream: (classId: number, payload: { name: string; code?: string; capacity?: number; room?: string }) =>
    apiClient.post<ApiResponse<any>>(`/classes/${classId}/streams`, payload),
  deleteStream: (streamId: number) => apiClient.delete<ApiResponse<null>>(`/classes/streams/${streamId}`),
};

export const subjectsApi = {
  list: (params?: Record<string, any>) => apiClient.get<ApiResponse<Subject[]>>('/subjects', { params }),
  create: (payload: Record<string, any>) => apiClient.post<ApiResponse<Subject>>('/subjects', payload),
  update: (id: number, payload: Record<string, any>) => apiClient.put<ApiResponse<Subject>>(`/subjects/${id}`, payload),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/subjects/${id}`),
};

export const attendanceApi = {
  list: (params?: Record<string, any>) => apiClient.get<ApiResponse<AttendanceRecord[]>>('/attendance', { params }),
  record: (payload: Record<string, any>) => apiClient.post<ApiResponse<AttendanceRecord[]>>('/attendance', payload),
  update: (id: number, payload: { status: string; remarks?: string }) =>
    apiClient.put<ApiResponse<AttendanceRecord>>(`/attendance/${id}`, payload),
  studentHistory: (studentId: number) => apiClient.get<ApiResponse<any>>(`/attendance/student/${studentId}`),
  report: (params?: Record<string, any>) => apiClient.get<ApiResponse<any>>('/attendance/report', { params }),
  biometricLive: (params?: { date?: string }) =>
    apiClient.get<ApiResponse<BiometricLiveBoard>>('/attendance/biometric/live', { params }),
  biometricScan: (payload: Record<string, any> | FormData) =>
    apiClient.post<ApiResponse<BiometricScanResult>>(
      '/attendance/biometric/scan',
      payload,
      payload instanceof FormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined,
    ),
  resetMidnight: (payload?: { reference_time?: string }) =>
    apiClient.post<ApiResponse<{ reset_count: number }>>('/attendance/biometric/reset-midnight', payload ?? {}),
};

export const biometricsApi = {
  list: (params?: {
    search?: string;
    person_type?: string;
    status?: string;
    page?: number;
    per_page?: number;
  }) => apiClient.get<ApiResponse<BiometricRecord[]>>('/biometrics', { params }),
  summary: () => apiClient.get<ApiResponse<BiometricSummary>>('/biometrics/summary'),
  candidates: () => apiClient.get<ApiResponse<BiometricCandidatesResponse>>('/biometrics/candidates'),
  enroll: (payload: Record<string, any> | FormData) =>
    apiClient.post<ApiResponse<BiometricRecord>>(
      '/biometrics',
      payload,
      payload instanceof FormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined,
    ),
  get: (id: number) => apiClient.get<ApiResponse<BiometricRecord>>(`/biometrics/${id}`),
  downloadBlob: (id: number) =>
    apiClient.get<Blob>(`/biometrics/${id}/blob`, { responseType: 'blob' }),
  updateStatus: (id: number, payload: { status: 'active' | 'suspended' | 'revoked'; notes?: string }) =>
    apiClient.patch<ApiResponse<BiometricRecord>>(`/biometrics/${id}/status`, payload),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/biometrics/${id}`),
};

export const admissionsApi = {
  list: (params?: Record<string, any>) => apiClient.get<ApiResponse<Admission[]>>('/admissions', { params }),
  pendingCount: () => apiClient.get<ApiResponse<{ pending_count: number }>>('/admissions/pending-count'),
  get: (id: number) => apiClient.get<ApiResponse<Admission>>(`/admissions/${id}`),
  getDocumentBlob: (id: number, index: number, download = false) =>
    apiClient.get<Blob>(`/admissions/${id}/documents/${index}`, {
      params: download ? { download: 1 } : undefined,
      responseType: 'blob',
    }),
  create: (payload: Record<string, any>) => apiClient.post<ApiResponse<Admission>>('/admissions', payload),
  update: (id: number, payload: Record<string, any>) => apiClient.put<ApiResponse<Admission>>(`/admissions/${id}`, payload),
  enroll: (id: number, payload?: { stream_id?: number | null; create_user_account?: boolean; remarks?: string }) =>
    apiClient.post<ApiResponse<Admission>>(`/admissions/${id}/enroll`, payload ?? {}),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/admissions/${id}`),
};

export const portalApi = {
  admissionOptions: () =>
    apiClient.get<
      ApiResponse<{
        school_name: string;
        default_academic_year: string;
        terms: string[];
        classes: SchoolClass[];
      }>
    >('/portal/admission/options'),
  submitAdmission: (payload: Record<string, any> | FormData) =>
    apiClient.post<ApiResponse<Admission>>(
      '/portal/admission',
      payload,
      payload instanceof FormData
        ? { headers: { 'Content-Type': 'multipart/form-data' } }
        : undefined
    ),
};

export const academicYearsApi = {
  structure: () => apiClient.get<ApiResponse<AcademicStructureOverview>>('/academic-structure'),
  list: () => apiClient.get<ApiResponse<AcademicYear[]>>('/academic-years'),
  get: (id: number) => apiClient.get<ApiResponse<AcademicYear>>(`/academic-years/${id}`),
  create: (payload: {
    name: string;
    start_date: string;
    end_date: string;
    is_current?: boolean;
    status?: 'active' | 'completed' | 'archived';
    terms?: Array<{ term_number: 1 | 2 | 3; start_date: string; end_date: string }>;
  }) => apiClient.post<ApiResponse<AcademicYear>>('/academic-years', payload),
  update: (id: number, payload: Record<string, any>) =>
    apiClient.put<ApiResponse<AcademicYear>>(`/academic-years/${id}`, payload),
  setCurrent: (id: number) =>
    apiClient.patch<ApiResponse<AcademicYear>>(`/academic-years/${id}/set-current`),
  assignStudents: (
    id: number,
    payload: { scope: 'unassigned' | 'class' | 'all_active' | 'selected'; class_id?: number; student_ids?: number[] }
  ) =>
    apiClient.post<ApiResponse<{ academic_year_id: number; academic_year_name: string; updated_count: number }>>(
      `/academic-years/${id}/assign-students`,
      payload
    ),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/academic-years/${id}`),
};

export const academicTermsApi = {
  list: (params?: { academic_year_id?: number }) =>
    apiClient.get<ApiResponse<AcademicTerm[]>>('/terms', { params }),
  update: (id: number, payload: { start_date?: string; end_date?: string; is_current?: boolean }) =>
    apiClient.put<ApiResponse<AcademicTerm>>(`/terms/${id}`, payload),
  setCurrent: (id: number) =>
    apiClient.patch<ApiResponse<AcademicTerm>>(`/terms/${id}/set-current`),
};

export const academicCalendarApi = {
  month: (params?: {
    year?: number;
    month?: number;
    date?: string;
    date_from?: string;
    date_to?: string;
    event_type?: string;
    audience?: string;
    search?: string;
    academic_year_id?: number | string;
    academic_term_id?: number | string;
  }) => apiClient.get<ApiResponse<AcademicCalendarResponse>>('/academic-calendar', { params }),
  upcoming: (limit = 10) =>
    apiClient.get<ApiResponse<AcademicCalendarEvent[]>>('/academic-calendar/upcoming', { params: { limit } }),
  get: (id: number) => apiClient.get<ApiResponse<AcademicCalendarEvent>>(`/academic-calendar/${id}`),
  create: (payload: Record<string, any>) =>
    apiClient.post<ApiResponse<AcademicCalendarEvent>>('/academic-calendar', payload),
  update: (id: number, payload: Record<string, any>) =>
    apiClient.put<ApiResponse<AcademicCalendarEvent>>(`/academic-calendar/${id}`, payload),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/academic-calendar/${id}`),
};

export const gradingScalesApi = {
  list: () => apiClient.get<ApiResponse<GradingScale[]>>('/grading-scales'),
  get: (id: number) => apiClient.get<ApiResponse<GradingScale>>(`/grading-scales/${id}`),
  create: (payload: {
    name: string;
    is_default?: boolean;
    description?: string | null;
    bands: Array<{
      grade: string;
      min_score: number;
      max_score: number;
      points?: number | null;
      remark?: string | null;
    }>;
  }) => apiClient.post<ApiResponse<GradingScale>>('/grading-scales', payload),
  update: (
    id: number,
    payload: {
      name: string;
      is_default?: boolean;
      description?: string | null;
      bands: Array<{
        grade: string;
        min_score: number;
        max_score: number;
        points?: number | null;
        remark?: string | null;
      }>;
    }
  ) => apiClient.put<ApiResponse<GradingScale>>(`/grading-scales/${id}`, payload),
  setDefault: (id: number) =>
    apiClient.patch<ApiResponse<GradingScale>>(`/grading-scales/${id}/set-default`),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/grading-scales/${id}`),
  evaluate: (payload: { score: number; grading_scale_id?: number }) =>
    apiClient.post<
      ApiResponse<{
        score: number;
        grading_scale_id: number;
        grading_scale_name: string;
        grade: string;
        min_score: string | null;
        max_score: string | null;
        points: string | null;
        remark: string;
      }>
    >('/grading-scales/evaluate', payload),
};

export const examinationsApi = {
  list: (params?: { academic_year_id?: number | string; academic_term_id?: number | string; status?: string }) =>
    apiClient.get<ApiResponse<Examination[]>>('/examinations', { params }),
  get: (id: number) => apiClient.get<ApiResponse<Examination>>(`/examinations/${id}`),
  create: (payload: {
    name: string;
    academic_year_id: number;
    academic_term_id: number;
    grading_scale_id?: number;
    start_date: string;
    end_date: string;
    status?: string;
    description?: string | null;
  }) => apiClient.post<ApiResponse<Examination>>('/examinations', payload),
  update: (id: number, payload: Record<string, any>) =>
    apiClient.put<ApiResponse<Examination>>(`/examinations/${id}`, payload),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/examinations/${id}`),
};

export const resultsApi = {
  list: (params?: {
    examination_id?: number | string;
    class_id?: number | string;
    subject_id?: number | string;
    student_id?: number | string;
    per_page?: number;
  }) => apiClient.get<ApiResponse<ExamResult[]>>('/results', { params }),
  recordMarks: (payload: {
    examination_id: number;
    school_class_id: number;
    subject_id: number;
    entries: Array<{
      student_id: number;
      marks: number;
      max_marks: number;
      remark?: string | null;
    }>;
  }) => apiClient.post<ApiResponse<ExamResult[]>>('/results', payload),
  reportCard: (examinationId: number, studentId: number) =>
    apiClient.get<ApiResponse<ReportCardData>>(`/results/report-card/${examinationId}/${studentId}`),
  performance: (params?: {
    examination_id?: number | string;
    class_id?: number | string;
    subject_id?: number | string;
  }) => apiClient.get<ApiResponse<PerformanceReport>>('/results/performance', { params }),
};

export const timetablesApi = {
  config: () => apiClient.get<ApiResponse<TimetableConfigResponse>>('/timetables/config'),
  days: (params?: { active_only?: boolean }) =>
    apiClient.get<ApiResponse<TimetableDay[]>>('/timetables/days', { params }),
  syncDays: (days: Array<{ day_of_week: number; is_active: boolean; name?: string; short_name?: string; sort_order?: number }>) =>
    apiClient.put<ApiResponse<TimetableDay[]>>('/timetables/days', { days }),
  updateDay: (id: number, payload: { is_active?: boolean; name?: string; short_name?: string; sort_order?: number }) =>
    apiClient.patch<ApiResponse<TimetableDay>>(`/timetables/days/${id}`, payload),
  periods: () => apiClient.get<ApiResponse<TimetablePeriod[]>>('/timetables/periods'),
  createPeriod: (payload: {
    name: string;
    start_time: string;
    end_time: string;
    sort_order?: number;
    is_break?: boolean;
  }) => apiClient.post<ApiResponse<TimetablePeriod>>('/timetables/periods', payload),
  updatePeriod: (
    id: number,
    payload: {
      name?: string;
      start_time?: string;
      end_time?: string;
      sort_order?: number;
      is_break?: boolean;
    }
  ) => apiClient.put<ApiResponse<TimetablePeriod>>(`/timetables/periods/${id}`, payload),
  deletePeriod: (id: number) => apiClient.delete<ApiResponse<null>>(`/timetables/periods/${id}`),
  list: (params?: {
    academic_year_id?: number | string;
    academic_term_id?: number | string;
    class_id?: number | string;
    stream_id?: number | string;
    teacher_id?: number | string;
    subject_id?: number | string;
    day_of_week?: number | string;
  }) => apiClient.get<ApiResponse<TimetableEntry[]>>('/timetables', { params }),
  byClass: (
    classId: number,
    params?: {
      stream_id?: number | string;
      academic_year_id?: number | string;
      academic_term_id?: number | string;
    }
  ) => apiClient.get<ApiResponse<ClassTimetableResponse>>(`/timetables/class/${classId}`, { params }),
  byTeacher: (
    teacherId: number,
    params?: {
      academic_year_id?: number | string;
      academic_term_id?: number | string;
    }
  ) => apiClient.get<ApiResponse<TeacherTimetableResponse>>(`/timetables/teacher/${teacherId}`, { params }),
  checkConflicts: (payload: {
    academic_year_id: number;
    academic_term_id?: number | null;
    school_class_id: number;
    stream_id?: number | null;
    teacher_id: number;
    period_id: number;
    day_of_week: number;
    ignore_entry_id?: number | null;
  }) => apiClient.post<ApiResponse<TimetableConflictCheckResponse>>('/timetables/check-conflicts', payload),
  create: (payload: {
    academic_year_id: number;
    academic_term_id?: number | null;
    school_class_id: number;
    stream_id?: number | null;
    subject_id: number;
    teacher_id: number;
    period_id: number;
    day_of_week: number;
    room?: string | null;
    notes?: string | null;
  }) => apiClient.post<ApiResponse<TimetableEntry>>('/timetables', payload),
  bulkCreate: (payload: {
    academic_year_id: number;
    academic_term_id?: number | null;
    school_class_id: number;
    stream_id?: number | null;
    entries: Array<{
      subject_id: number;
      teacher_id: number;
      period_id: number;
      day_of_week: number;
      room?: string | null;
      notes?: string | null;
    }>;
  }) => apiClient.post<ApiResponse<TimetableEntry[]>>('/timetables/bulk', payload),
  update: (id: number, payload: Record<string, any>) =>
    apiClient.put<ApiResponse<TimetableEntry>>(`/timetables/${id}`, payload),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/timetables/${id}`),
};

export const usersApi = {
  roles: () => apiClient.get<ApiResponse<Role[]>>('/users/roles'),
};
