export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: PaginationMeta;
  errors?: Record<string, string[]>;
}

export interface PaginationMeta {
  current_page: number;
  from: number | null;
  last_page: number;
  per_page: number;
  to: number | null;
  total: number;
}

export interface Role {
  id: number;
  name: 'super_admin' | 'school_admin' | 'bursar' | 'teacher' | 'student' | 'class_teacher' | string;
  display_name: string;
  description?: string;
  is_system?: boolean;
  permissions?: Permission[];
}

export interface Permission {
  id: number;
  name: string;
  module: string;
  display_name: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  status: 'active' | 'inactive' | 'suspended';
  avatar_url: string | null;
  last_login_at: string | null;
  roles: Role[];
  permissions: string[];
  staff_id?: number | null;
  student_id?: number | null;
  created_at?: string;
}

export interface Stream {
  id: number;
  class_id: number;
  name: string;
  code?: string | null;
  capacity?: number | null;
  room?: string | null;
  status?: 'active' | 'inactive';
  students_count?: number;
}

export interface SchoolClass {
  id: number;
  name: string;
  code: string;
  level: number;
  capacity?: number | null;
  description?: string | null;
  status?: 'active' | 'inactive';
  streams_count?: number;
  students_count?: number;
  streams?: Stream[];
}

export interface Subject {
  id: number;
  name: string;
  code: string;
  department?: string | null;
  description?: string | null;
  is_compulsory: boolean;
  pass_mark: string;
  status?: 'active' | 'inactive';
  students_count?: number;
  teachers_count?: number;
}

export interface Student {
  id: number;
  user_id?: number | null;
  admission_number: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  full_name: string;
  gender: 'male' | 'female' | 'other';
  date_of_birth: string;
  nationality?: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  photo_url: string | null;
  stream_id: number | null;
  class_id?: number | null;
  stream?: { id: number; class_id: number; name: string; code?: string | null } | null;
  school_class?: { id: number; name: string; code: string } | null;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  guardian_email?: string | null;
  guardian_relationship?: string | null;
  medical_notes?: string | null;
  subjects?: Array<{ id: number; name: string; code: string; department?: string | null }>;
  enrollment_date: string;
  status: 'active' | 'inactive' | 'graduated' | 'transferred' | 'suspended';
  created_at?: string;
}

export interface Staff {
  id: number;
  user_id: number;
  staff_number: string;
  staff_category: 'teaching' | 'non_teaching';
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  gender?: string | null;
  date_of_birth?: string | null;
  phone?: string | null;
  address?: string | null;
  department?: string | null;
  designation?: string | null;
  qualification?: string | null;
  employment_type: 'full_time' | 'part_time' | 'contract';
  hire_date?: string | null;
  salary?: string | null;
  status: 'active' | 'on_leave' | 'inactive';
  roles?: Role[];
  created_at?: string;
}

export interface Teacher {
  id: number;
  user_id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  phone?: string | null;
  department?: string | null;
  specialization?: string | null;
  qualification?: string | null;
  employment_type: 'full_time' | 'part_time' | 'contract';
  hire_date?: string | null;
  status: 'active' | 'on_leave' | 'inactive';
  roles?: Role[];
  subjects: Array<{
    id: number;
    name: string;
    code: string;
    is_primary: boolean;
  }>;
  streams: Array<{
    id: number;
    name: string;
    class_id: number;
    class_name?: string | null;
    is_class_teacher: boolean;
  }>;
}

export interface AttendanceRecord {
  id: number;
  user_id: number;
  user_name?: string | null;
  user_email?: string | null;
  user_roles?: string[];
  admission_number?: string | null;
  stream_id?: number | null;
  stream_name?: string | null;
  class_id?: number | null;
  class_name?: string | null;
  subject_id?: number | null;
  subject_name?: string | null;
  attendance_date: string;
  session: 'full_day' | 'morning' | 'afternoon' | 'lesson';
  check_in_time?: string | null;
  check_out_time?: string | null;
  status: 'present' | 'absent' | 'late' | 'excused';
  remarks?: string | null;
  recorded_by?: number | null;
  recorded_by_name?: string | null;
}

export interface Admission {
  id: number;
  application_number: string;
  student_id?: number | null;
  student_admission_number?: string | null;
  class_id?: number | null;
  class_name?: string | null;
  stream_id?: number | null;
  stream_name?: string | null;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  full_name: string;
  gender: 'male' | 'female' | 'other';
  date_of_birth: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  previous_school?: string | null;
  guardian_name: string;
  guardian_phone: string;
  guardian_email?: string | null;
  guardian_relationship?: string | null;
  academic_year: string;
  term?: string | null;
  application_date: string;
  admission_date?: string | null;
  status: 'pending' | 'under_review' | 'approved' | 'enrolled' | 'rejected' | 'withdrawn';
  remarks?: string | null;
  processed_by?: number | null;
  processed_by_name?: string | null;
  created_at?: string;
}

export interface DesktopBridge {
  isDesktop: true;
  platform: string;
  appVersion: string;
  getApiUrl: () => Promise<string>;
  getToken: () => Promise<string | null>;
  setToken: (token: string) => Promise<void>;
  clearToken: () => Promise<void>;
  getAutoLaunch: () => Promise<boolean>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;
}

declare global {
  interface Window {
    desktopBridge?: DesktopBridge;
  }
}
