import { apiClient } from './client';
import type {
  AcademicCalendarResponse,
  ApiResponse,
  AttendanceRecord,
  ClassTimetableResponse,
  Employee,
  ExamResult,
  SchoolClass,
  Student,
  StudentFee,
  TeacherSummary,
  TeacherTimetableResponse,
  TimetableEntry,
  User,
} from '../types';

export const mobileApi = {
  login: (email: string, password: string) =>
    apiClient.post<ApiResponse<{ user: User; token: string }>>('/auth/login', {
      email,
      password,
      device_name: 'mobile-android',
    }),
  logout: () => apiClient.post<ApiResponse<null>>('/auth/logout'),
  me: () => apiClient.get<ApiResponse<User>>('/auth/me'),
  forgotPassword: (email: string) =>
    apiClient.post<ApiResponse<{ email: string; debug_reset_token?: string }>>('/auth/forgot-password', { email }),
  updateProfile: (payload: { name: string; phone?: string | null }) =>
    apiClient.put<ApiResponse<User>>('/auth/profile', payload),
  changePassword: (payload: { current_password: string; password: string; password_confirmation: string }) =>
    apiClient.put<ApiResponse<null>>('/auth/change-password', payload),

  dashboard: () => apiClient.get<ApiResponse<Record<string, any>>>('/reports/dashboard'),
  classes: () => apiClient.get<ApiResponse<SchoolClass[]>>('/classes'),
  teachers: (params?: Record<string, any>) => apiClient.get<ApiResponse<TeacherSummary[]>>('/teachers', { params }),

  students: (params?: Record<string, any>) => apiClient.get<ApiResponse<Student[]>>('/students', { params }),
  createStudent: (payload: Record<string, any>) => apiClient.post<ApiResponse<Student>>('/students', payload),

  employees: (params?: Record<string, any>) => apiClient.get<ApiResponse<Employee[]>>('/employees', { params }),

  attendance: (params?: Record<string, any>) => apiClient.get<ApiResponse<AttendanceRecord[]>>('/attendance', { params }),
  recordAttendance: (payload: Record<string, any>) => apiClient.post<ApiResponse<AttendanceRecord[]>>('/attendance', payload),

  studentFees: (params?: Record<string, any>) => apiClient.get<ApiResponse<StudentFee[]>>('/fees/student-fees', { params }),
  recordPayment: (payload: Record<string, any>) => apiClient.post<ApiResponse<any>>('/payments', payload),

  results: (params?: Record<string, any>) => apiClient.get<ApiResponse<ExamResult[]>>('/results', { params }),
  reportCard: (examId: number, studentId: number) =>
    apiClient.get<ApiResponse<any>>(`/results/report-card/${examId}/${studentId}`),

  timetable: (params?: Record<string, any>) => apiClient.get<ApiResponse<TimetableEntry[]>>('/timetables', { params }),
  timetableByClass: (classId: number, params?: Record<string, any>) =>
    apiClient.get<ApiResponse<ClassTimetableResponse>>(`/timetables/class/${classId}`, { params }),
  timetableByTeacher: (teacherId: number, params?: Record<string, any>) =>
    apiClient.get<ApiResponse<TeacherTimetableResponse>>(`/timetables/teacher/${teacherId}`, { params }),

  academicCalendar: (params?: { year?: number; month?: number }) =>
    apiClient.get<ApiResponse<AcademicCalendarResponse>>('/academic-calendar', { params }),
};
