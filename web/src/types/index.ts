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
  teacher_id?: number | null;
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

export interface AcademicTerm {
  id: number;
  academic_year_id: number;
  term_number: 1 | 2 | 3;
  name: 'First Term' | 'Second Term' | 'Third Term' | string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  academic_year?: { id: number; name: string } | null;
}

export interface AcademicYear {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  status?: 'active' | 'completed' | 'archived';
  students_count?: number;
  terms?: AcademicTerm[];
}

export interface GradingScaleBand {
  id?: number;
  grading_scale_id?: number;
  grade: string;
  min_score: string | number;
  max_score: string | number;
  points?: string | number | null;
  remark?: string | null;
}

export interface GradingScale {
  id: number;
  name: string;
  is_default: boolean;
  description?: string | null;
  bands: GradingScaleBand[];
}

export interface Examination {
  id: number;
  name: string;
  academic_year_id: number;
  academic_term_id: number;
  grading_scale_id: number;
  start_date: string;
  end_date: string;
  status: 'scheduled' | 'ongoing' | 'completed' | 'published';
  description?: string | null;
  results_count?: number;
  academic_year?: { id: number; name: string } | null;
  academic_term?: { id: number; name: string; term_number?: number } | null;
  grading_scale?: GradingScale | null;
}

export interface ExamResult {
  id: number;
  examination_id: number;
  examination_name?: string | null;
  student_id: number;
  student_name?: string | null;
  admission_number?: string | null;
  school_class_id: number;
  class_name?: string | null;
  subject_id: number;
  subject_name?: string | null;
  subject_code?: string | null;
  marks: string;
  max_marks: string;
  percentage: string;
  grade: string;
  points?: string | null;
  remark?: string | null;
  created_at?: string;
}

export interface ReportCardData {
  school_name: string;
  generated_at: string;
  examination: {
    id: number;
    name: string;
    academic_year?: string | null;
    academic_term?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    status: string;
  };
  grading_scale?: {
    id: number;
    name: string;
    bands: GradingScaleBand[];
  } | null;
  student: {
    id: number;
    admission_number: string;
    full_name: string;
    gender?: string | null;
    class_id?: number | null;
    class_name?: string | null;
    stream_name?: string | null;
    academic_year?: string | null;
    guardian_name?: string | null;
    guardian_phone?: string | null;
  };
  subjects: Array<{
    subject_id: number;
    subject_code?: string | null;
    subject_name?: string | null;
    marks: string;
    max_marks: string;
    percentage: string;
    grade: string;
    points?: string | null;
    remark?: string | null;
  }>;
  summary: {
    subjects_count: number;
    total_marks: string;
    total_max_marks: string;
    average_percentage: string;
    average_points?: string | null;
    overall_grade: string;
    overall_remark?: string | null;
    class_rank?: number | null;
    class_size: number;
  };
  attendance_summary?: {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    attendance_rate: number;
  };
}

export interface PerformanceReport {
  overall_summary: {
    total_entries: number;
    students_assessed: number;
    average_percentage: number;
    highest_percentage: number;
    lowest_percentage: number;
    pass_rate: number;
    overall_grade: string;
    grade_distribution: Record<string, number>;
  };
  by_class: Array<{
    class_id: number;
    class_name: string;
    students_count: number;
    entries: number;
    total_marks: number;
    average_percentage: number;
    highest_percentage: number;
    lowest_percentage: number;
    pass_rate: number;
    overall_grade: string;
  }>;
  by_subject: Array<{
    subject_id: number;
    subject_code: string;
    subject_name: string;
    entries: number;
    average_percentage: number;
    highest_percentage: number;
    lowest_percentage: number;
    pass_rate: number;
    overall_grade: string;
  }>;
  by_class_and_subject: Array<{
    class_id: number;
    class_name: string;
    subject_id: number;
    subject_code: string;
    subject_name: string;
    entries: number;
    average_percentage: number;
    highest_percentage: number;
    lowest_percentage: number;
    pass_rate: number;
    overall_grade: string;
  }>;
  top_students: Array<{
    rank: number;
    student_id: number;
    admission_number: string;
    full_name: string;
    class_name: string;
    stream_name?: string | null;
    subjects_count: number;
    total_marks: number;
    total_max_marks: number;
    average_percentage: number;
    overall_grade: string;
  }>;
}

export interface StudentAcademicHistoryResponse {
  student: Student;
  subjects: Array<{
    id: number;
    name: string;
    code: string;
    department?: string | null;
    academic_year?: string | null;
    term?: string | null;
    status?: string | null;
  }>;
  attendance_summary: {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    attendance_rate: number;
  };
  academic_summary?: {
    exams_taken: number;
    total_subject_entries: number;
    cumulative_average_percentage: string;
    best_average_percentage: string;
    best_exam_name?: string | null;
    overall_grade: string;
    overall_remark?: string | null;
  };
  exam_history?: Array<{
    examination_id: number;
    examination_name: string;
    academic_year?: string | null;
    academic_term?: string | null;
    start_date?: string | null;
    status: string;
    class_name?: string | null;
    subjects_count: number;
    total_marks: string;
    total_max_marks: string;
    average_percentage: string;
    overall_grade: string;
    overall_remark?: string | null;
    class_rank?: number | null;
    class_size: number;
    results: Array<{
      id: number;
      subject_id: number;
      subject_code?: string | null;
      subject_name?: string | null;
      marks: string;
      max_marks: string;
      percentage: string;
      grade: string;
      points?: string | null;
      remark?: string | null;
    }>;
  }>;
}

export interface AcademicStructureOverview {
  current_academic_year: AcademicYear | null;
  current_term: AcademicTerm | null;
  academic_years: AcademicYear[];
  classes: SchoolClass[];
  default_grading_scale: GradingScale | null;
  summary: {
    academic_years_count: number;
    terms_per_year: number;
    classes_count: number;
    streams_count: number;
    subjects_count: number;
    core_subjects_count: number;
    students_total: number;
    students_attached_to_year: number;
    students_unassigned_year: number;
  };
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
  academic_year_id?: number | null;
  academic_year?: { id: number; name: string; is_current?: boolean } | null;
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
  status: 'active' | 'inactive' | 'transferred' | 'suspended';
  created_at?: string;
}

export interface TeacherSubjectAssignment {
  id: number;
  name: string;
  code: string;
  is_primary: boolean;
}

export interface TeacherStreamAssignment {
  id: number;
  name: string;
  class_id: number;
  class_name?: string | null;
  is_class_teacher: boolean;
}

export interface Staff {
  id: number;
  user_id: number;
  teacher_id?: number | null;
  employee_number?: string | null;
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
  specialization?: string | null;
  qualification?: string | null;
  employment_type: 'full_time' | 'part_time' | 'contract';
  hire_date?: string | null;
  salary?: string | null;
  status: 'active' | 'on_leave' | 'inactive';
  roles?: Role[];
  subjects?: TeacherSubjectAssignment[];
  streams?: TeacherStreamAssignment[];
  created_at?: string;
}

export interface Teacher {
  id: number;
  staff_id?: number | null;
  staff_number?: string | null;
  staff_category?: 'teaching' | 'non_teaching';
  user_id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string | null;
  gender?: string | null;
  date_of_birth?: string | null;
  phone?: string | null;
  address?: string | null;
  department?: string | null;
  designation?: string | null;
  specialization?: string | null;
  qualification?: string | null;
  employment_type: 'full_time' | 'part_time' | 'contract';
  hire_date?: string | null;
  salary?: string | null;
  status: 'active' | 'on_leave' | 'inactive';
  roles?: Role[];
  subjects: TeacherSubjectAssignment[];
  streams: TeacherStreamAssignment[];
}

export interface AttendanceRecord {
  id: number;
  user_id?: number | null;
  student_id?: number | null;
  staff_id?: number | null;
  biometric_data_id?: number | null;
  user_name?: string | null;
  person_name?: string | null;
  person_category?: 'student' | 'teaching_staff' | 'non_teaching_staff' | string;
  person_identifier?: string | null;
  user_email?: string | null;
  user_roles?: string[];
  admission_number?: string | null;
  staff_number?: string | null;
  stream_id?: number | null;
  stream_name?: string | null;
  class_id?: number | null;
  class_name?: string | null;
  subject_id?: number | null;
  subject_name?: string | null;
  attendance_date: string;
  session: 'full_day' | 'morning' | 'afternoon' | 'lesson';
  source?: 'manual' | 'biometric';
  check_in_time?: string | null;
  check_out_time?: string | null;
  status: 'present' | 'absent' | 'late' | 'excused';
  biometric_state?: 'came_in' | 'gone_out' | 'auto_reset_missed_out' | null;
  biometric_state_label?: string | null;
  device_id?: string | null;
  auto_reset_at?: string | null;
  remarks?: string | null;
  recorded_by?: number | null;
  recorded_by_name?: string | null;
}

export interface BiometricRecord {
  id: number;
  person_type: 'student' | 'staff';
  person_category: 'student' | 'teaching_staff' | 'non_teaching_staff' | string;
  person_category_label: string;
  student_id?: number | null;
  staff_id?: number | null;
  person_name: string;
  person_identifier?: string | null;
  class_name?: string | null;
  stream_name?: string | null;
  department?: string | null;
  designation?: string | null;
  staff_category?: 'teaching' | 'non_teaching' | null;
  finger_label: string;
  finger_display_name: string;
  template_hash: string;
  template_hash_short: string;
  template_mime: string;
  template_size: number;
  has_blob: boolean;
  device_id?: string | null;
  device_user_code?: string | null;
  quality_score?: number | null;
  status: 'active' | 'suspended' | 'revoked';
  enrolled_by?: number | null;
  enrolled_by_name?: string | null;
  enrolled_at?: string | null;
  last_matched_at?: string | null;
  notes?: string | null;
  created_at?: string;
}

export interface BiometricSummary {
  today: string;
  next_reset_at: string;
  total_templates: number;
  active_templates: number;
  students_enrolled: number;
  teaching_staff_enrolled: number;
  non_teaching_staff_enrolled: number;
  total_blob_bytes: number;
  today_came_in: number;
  today_gone_out: number;
  today_total_scanned: number;
  auto_reset_last_midnight: number;
}

export interface BiometricCandidatesResponse {
  students: Array<{
    id: number;
    full_name: string;
    admission_number: string;
    class_name?: string | null;
    stream_name?: string | null;
    biometrics_count: number;
  }>;
  staff: Array<{
    id: number;
    full_name: string;
    staff_number: string;
    staff_category: 'teaching' | 'non_teaching';
    department?: string | null;
    designation?: string | null;
    biometrics_count: number;
  }>;
  finger_labels: Array<{ value: string; label: string }>;
}

export interface BiometricScanResult {
  action: 'came_in' | 'gone_out';
  action_label: 'Came In' | 'Gone Out' | string;
  message: string;
  attendance_date: string;
  scanned_at: string;
  resets_at: string;
  reset_previous_day_count: number;
  biometric: BiometricRecord;
  attendance: AttendanceRecord;
}

export interface BiometricLiveBoard {
  date: string;
  server_time: string;
  next_reset_at: string;
  counts: {
    came_in: number;
    gone_out: number;
    auto_reset: number;
    total: number;
  };
  entries: AttendanceRecord[];
  recent_logs: Array<{
    id: number;
    event_type: 'came_in' | 'gone_out' | 'already_gone_out' | 'auto_reset' | 'unmatched' | string;
    person_name: string;
    person_identifier?: string | null;
    person_category?: string | null;
    finger_label?: string | null;
    attendance_date?: string | null;
    scanned_at?: string | null;
    device_id?: string | null;
    message?: string | null;
  }>;
}

export interface AdmissionDocument {
  index: number;
  label: string;
  original_name: string;
  mime_type: string;
  size: number;
  uploaded_at?: string | null;
  url?: string | null;
  endpoint?: string;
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
  documents?: AdmissionDocument[];
  processed_by?: number | null;
  processed_by_name?: string | null;
  created_at?: string;
}

export interface Employee {
  id: number;
  employee_number: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  full_name: string;
  gender?: 'male' | 'female' | 'other' | string | null;
  date_of_birth?: string | null;
  national_id?: string | null;
  nationality?: string | null;
  marital_status?: 'single' | 'married' | 'divorced' | 'widowed' | string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  emergency_contact_relationship?: string | null;
  tin?: string | null;
  employee_type: string;
  employee_type_label: string;
  department?: string | null;
  job_title?: string | null;
  qualification?: string | null;
  employment_type: 'full_time' | 'part_time';
  employment_type_label: string;
  salary: string;
  salary_currency: string;
  pay_frequency: 'monthly' | 'biweekly' | 'weekly' | 'hourly' | string;
  bank_name?: string | null;
  bank_account_number?: string | null;
  hire_date?: string | null;
  status: 'active' | 'on_leave' | 'suspended' | 'terminated' | 'inactive';
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface EmployeeSummary {
  total_employees: number;
  active_employees: number;
  inactive_employees: number;
  full_time_count: number;
  part_time_count: number;
  with_tin_count: number;
  without_tin_count: number;
  total_payroll: string;
  average_salary: string;
  by_type: Array<{
    employee_type: string;
    label: string;
    count: number;
    total_salary: string;
  }>;
  departments: string[];
  employee_type_options: Array<{ value: string; label: string }>;
}

export interface AcademicCalendarEvent {
  id: number;
  academic_year_id?: number | null;
  academic_year_name?: string | null;
  academic_term_id?: number | null;
  academic_term_name?: string | null;
  title: string;
  description?: string | null;
  event_date: string;
  end_date?: string | null;
  effective_end_date?: string | null;
  is_multi_day: boolean;
  start_time?: string | null;
  end_time?: string | null;
  is_all_day: boolean;
  event_type: 'special_event' | 'academic' | 'examination' | 'holiday' | 'sports' | 'meeting' | 'deadline' | string;
  event_type_label: string;
  color: 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'violet' | 'slate' | string;
  location?: string | null;
  audience: 'all' | 'students' | 'teachers' | 'staff' | 'parents' | string;
  audience_label: string;
  is_school_closed: boolean;
  created_by?: number | null;
  created_by_name?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AcademicCalendarResponse {
  year: number;
  month: number;
  month_name: string;
  month_start: string;
  month_end: string;
  days_in_month: number;
  events: AcademicCalendarEvent[];
  events_by_date: Record<string, AcademicCalendarEvent[]>;
  summary: {
    total_events: number;
    special_events: number;
    holidays: number;
    examinations: number;
    academic: number;
    sports: number;
    meetings: number;
    deadlines: number;
    school_closed_days: number;
  };
  options?: {
    event_types: Array<{ value: string; label: string }>;
    audiences: Array<{ value: string; label: string }>;
    colors: string[];
  };
}

export interface TimetableDay {
  id: number;
  day_of_week: number;
  name: string;
  short_name: string;
  is_active: boolean;
  sort_order: number;
  entries_count?: number;
}

export interface TimetablePeriod {
  id: number;
  name: string;
  start_time: string;
  end_time: string;
  sort_order: number;
  is_break: boolean;
  duration_minutes?: number;
  entries_count?: number;
}

export interface TimetableEntry {
  id: number;
  academic_year_id: number;
  academic_year_name?: string | null;
  academic_term_id?: number | null;
  academic_term_name?: string | null;
  school_class_id: number;
  class_name?: string | null;
  class_code?: string | null;
  stream_id?: number | null;
  stream_name?: string | null;
  subject_id: number;
  subject_name?: string | null;
  subject_code?: string | null;
  subject_department?: string | null;
  teacher_id: number;
  teacher_name?: string | null;
  teacher_employee_number?: string | null;
  period_id: number;
  period_name?: string | null;
  period_sort_order?: number | null;
  start_time?: string | null;
  end_time?: string | null;
  duration_minutes?: number;
  day_of_week: number;
  day_name: string;
  day_short_name?: string;
  room?: string | null;
  notes?: string | null;
}

export interface TimetableSummary {
  total_lessons: number;
  subjects_count: number;
  teachers_count: number;
  classes_count: number;
  total_minutes: number;
  weekly_hours: number;
}

export interface TimetableConfigResponse {
  days: TimetableDay[];
  active_days: TimetableDay[];
  periods: TimetablePeriod[];
  current_academic_year: Pick<AcademicYear, 'id' | 'name' | 'start_date' | 'end_date' | 'is_current'> | null;
  current_term: Pick<AcademicTerm, 'id' | 'academic_year_id' | 'term_number' | 'name' | 'start_date' | 'end_date' | 'is_current'> | null;
}

export interface ClassTimetableResponse {
  class: {
    id: number;
    name: string;
    code: string;
    streams?: Array<{ id: number; name: string; code?: string | null; room?: string | null }>;
  };
  stream: { id: number; name: string; code?: string | null; room?: string | null } | null;
  days: TimetableDay[];
  periods: TimetablePeriod[];
  entries: TimetableEntry[];
  summary: TimetableSummary;
}

export interface TeacherTimetableResponse {
  teacher: {
    id: number;
    full_name: string;
    employee_number: string;
    department?: string | null;
    specialization?: string | null;
    subjects?: Array<{ id: number; name: string; code: string }>;
    streams?: Array<{ id: number; name: string; class_id: number; class_name?: string | null }>;
  };
  days: TimetableDay[];
  periods: TimetablePeriod[];
  entries: TimetableEntry[];
  summary: TimetableSummary;
}

export interface TimetableConflictItem {
  field: string;
  type: 'inactive_day' | 'invalid_period' | 'break_period' | 'stream_mismatch' | 'term_mismatch' | 'class_conflict' | 'teacher_conflict' | string;
  message: string;
  conflicting_entry?: TimetableEntry | null;
}

export interface TimetableConflictCheckResponse {
  has_conflicts: boolean;
  conflicts: TimetableConflictItem[];
  errors: Record<string, string[]>;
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
