export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  meta?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
  errors?: Record<string, string[]>;
}

export interface Role {
  id: number;
  name: string;
  display_name: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  roles: Role[];
  permissions: string[];
  staff_id?: number | null;
  teacher_id?: number | null;
  student_id?: number | null;
  guardian_id?: number | null;
}

export interface Student {
  id: number;
  admission_number: string;
  first_name: string;
  last_name: string;
  full_name: string;
  gender: string;
  date_of_birth: string;
  email: string | null;
  phone: string | null;
  current_class?: { id: number; name: string; code: string } | null;
  current_stream?: { id: number; name: string } | null;
  status: string;
}

export interface SchoolClass {
  id: number;
  name: string;
  code: string;
}

export interface AttendanceRecord {
  id: number;
  student_id?: number | null;
  staff_id?: number | null;
  student_name?: string;
  user_name?: string;
  person_name?: string;
  admission_number?: string;
  class_name?: string;
  attendance_date: string;
  session: string;
  source?: 'manual' | 'biometric';
  check_in_time?: string | null;
  check_out_time?: string | null;
  status: 'present' | 'absent' | 'late' | 'excused';
  biometric_state?: 'came_in' | 'gone_out' | 'auto_reset_missed_out' | null;
  biometric_state_label?: string | null;
  remarks?: string | null;
}

export interface StudentFee {
  id: number;
  student_name?: string;
  admission_number?: string;
  description: string;
  amount_due: string;
  amount_paid: string;
  balance: string;
  status: string;
}

export interface ExamResult {
  id: number;
  examination_id: number;
  examination_name?: string;
  student_id: number;
  student_name?: string;
  subject_name?: string;
  marks: string;
  max_marks: string;
  percentage: string;
  grade: string;
  remark?: string | null;
}

export interface TeacherSummary {
  id: number;
  employee_number: string;
  full_name: string;
  department?: string | null;
}

export interface Employee {
  id: number;
  employee_number: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  full_name: string;
  phone?: string | null;
  email?: string | null;
  tin?: string | null;
  employee_type: string;
  employee_type_label: string;
  department?: string | null;
  job_title?: string | null;
  employment_type: 'full_time' | 'part_time';
  employment_type_label: string;
  salary: string;
  salary_currency: string;
  pay_frequency: string;
  status: string;
}

export interface TimetableDay {
  id: number;
  day_of_week: number;
  name: string;
  short_name: string;
  is_active: boolean;
  sort_order: number;
}

export interface TimetablePeriod {
  id: number;
  name: string;
  start_time: string;
  end_time: string;
  sort_order: number;
  is_break: boolean;
  duration_minutes?: number;
}

export interface TimetableEntry {
  id: number;
  day_of_week: number;
  day_name?: string;
  period_id?: number;
  period_name?: string;
  start_time?: string;
  end_time?: string;
  subject_id?: number;
  subject_name?: string;
  subject_code?: string;
  school_class_id?: number;
  class_name?: string;
  stream_name?: string | null;
  teacher_id?: number;
  teacher_name?: string;
  room?: string | null;
  notes?: string | null;
}

export interface TimetableSummary {
  total_lessons: number;
  subjects_count: number;
  teachers_count: number;
  classes_count: number;
  weekly_hours: number;
}

export interface ClassTimetableResponse {
  class: { id: number; name: string; code: string };
  days: TimetableDay[];
  periods: TimetablePeriod[];
  entries: TimetableEntry[];
  summary: TimetableSummary;
}

export interface TeacherTimetableResponse {
  teacher: { id: number; full_name: string; employee_number: string; department?: string | null };
  days: TimetableDay[];
  periods: TimetablePeriod[];
  entries: TimetableEntry[];
  summary: TimetableSummary;
}

export interface AcademicCalendarEvent {
  id: number;
  title: string;
  description?: string | null;
  event_date: string;
  end_date?: string | null;
  is_multi_day: boolean;
  start_time?: string | null;
  end_time?: string | null;
  is_all_day: boolean;
  event_type: string;
  event_type_label: string;
  color: string;
  location?: string | null;
  audience_label: string;
  is_school_closed: boolean;
}

export interface AcademicCalendarResponse {
  year: number;
  month: number;
  month_name: string;
  days_in_month: number;
  events: AcademicCalendarEvent[];
  events_by_date: Record<string, AcademicCalendarEvent[]>;
}
