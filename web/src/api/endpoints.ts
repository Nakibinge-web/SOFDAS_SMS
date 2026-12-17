import { apiClient } from './client';
import type {
  Admission,
  ApiResponse,
  AttendanceRecord,
  Role,
  SchoolClass,
  Staff,
  Student,
  Subject,
  Teacher,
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
  academicHistory: (id: number) => apiClient.get<ApiResponse<any>>(`/students/${id}/academic-history`),
};

export const staffApi = {
  list: (params?: Record<string, any>) => apiClient.get<ApiResponse<Staff[]>>('/staff', { params }),
  create: (payload: Record<string, any>) => apiClient.post<ApiResponse<Staff>>('/staff', payload),
  update: (id: number, payload: Record<string, any>) => apiClient.put<ApiResponse<Staff>>(`/staff/${id}`, payload),
  toggleStatus: (id: number) => apiClient.patch<ApiResponse<Staff>>(`/staff/${id}/toggle-status`),
  teachers: (params?: Record<string, any>) => apiClient.get<ApiResponse<Teacher[]>>('/teachers', { params }),
  assignStream: (teacherId: number, payload: { stream_id: number; is_class_teacher?: boolean; academic_year?: string }) =>
    apiClient.post<ApiResponse<Teacher>>(`/teachers/${teacherId}/streams`, payload),
  removeStream: (teacherId: number, streamId: number) =>
    apiClient.delete<ApiResponse<null>>(`/teachers/${teacherId}/streams/${streamId}`),
  assignSubject: (teacherId: number, payload: { subject_id: number; is_primary?: boolean }) =>
    apiClient.post<ApiResponse<Teacher>>(`/teachers/${teacherId}/subjects`, payload),
  removeSubject: (teacherId: number, subjectId: number) =>
    apiClient.delete<ApiResponse<null>>(`/teachers/${teacherId}/subjects/${subjectId}`),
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
};

export const admissionsApi = {
  list: (params?: Record<string, any>) => apiClient.get<ApiResponse<Admission[]>>('/admissions', { params }),
  get: (id: number) => apiClient.get<ApiResponse<Admission>>(`/admissions/${id}`),
  create: (payload: Record<string, any>) => apiClient.post<ApiResponse<Admission>>('/admissions', payload),
  update: (id: number, payload: Record<string, any>) => apiClient.put<ApiResponse<Admission>>(`/admissions/${id}`, payload),
  enroll: (id: number, payload?: { stream_id?: number | null; create_user_account?: boolean; remarks?: string }) =>
    apiClient.post<ApiResponse<Admission>>(`/admissions/${id}/enroll`, payload ?? {}),
  remove: (id: number) => apiClient.delete<ApiResponse<null>>(`/admissions/${id}`),
};

export const usersApi = {
  roles: () => apiClient.get<ApiResponse<Role[]>>('/users/roles'),
};
