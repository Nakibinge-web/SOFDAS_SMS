import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Eye, FileText, Pencil, Plus, Search, Upload, UserX } from 'lucide-react';
import { academicYearsApi, classesApi, studentsApi, subjectsApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { AcademicYear, PaginationMeta, SchoolClass, Student, Subject } from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';
import { formatDate } from '../../utils/format';

export function StudentsPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();

  const [students, setStudents] = useState<Student[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | undefined>();
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [classFilter, setClassFilter] = useState('');
  const [streamFilter, setStreamFilter] = useState('');
  const [academicYearFilter, setAcademicYearFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const studentFormRef = useRef<HTMLFormElement>(null);
  const csvFormRef = useRef<HTMLFormElement>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [profileModal, setProfileModal] = useState<{ student: Student; history: any } | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState<Student | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    first_name: '',
    middle_name: '',
    last_name: '',
    gender: 'male',
    date_of_birth: '',
    nationality: '',
    email: '',
    phone: '',
    address: '',
    class_id: '',
    stream_id: '',
    academic_year_id: '',
    enrollment_date: new Date().toISOString().slice(0, 10),
    status: 'active',
    create_user_account: false,
    guardian_name: '',
    guardian_phone: '',
    guardian_email: '',
    guardian_relationship: 'guardian',
    subject_ids: [] as number[],
  });

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await studentsApi.list({
        search: debouncedSearch || undefined,
        class_id: classFilter || undefined,
        stream_id: streamFilter || undefined,
        academic_year_id: academicYearFilter || undefined,
        status: statusFilter || undefined,
        page,
      });
      setStudents(data.data);
      setMeta(data.meta);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, classFilter, streamFilter, academicYearFilter, statusFilter, page, toast]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  useEffect(() => {
    classesApi.list().then((r) => setClasses(r.data.data)).catch(() => {});
    subjectsApi.list().then((r) => setSubjects(r.data.data)).catch(() => {});
    academicYearsApi.list().then((r) => setAcademicYears(r.data.data)).catch(() => {});
  }, []);

  const currentAcademicYear = academicYears.find((y) => y.is_current) ?? academicYears[0];

  const openCreate = () => {
    setEditing(null);
    setForm({
      first_name: '',
      middle_name: '',
      last_name: '',
      gender: 'male',
      date_of_birth: '',
      nationality: '',
      email: '',
      phone: '',
      address: '',
      class_id: '',
      stream_id: '',
      academic_year_id: currentAcademicYear ? String(currentAcademicYear.id) : '',
      enrollment_date: new Date().toISOString().slice(0, 10),
      status: 'active',
      create_user_account: false,
      guardian_name: '',
      guardian_phone: '',
      guardian_email: '',
      guardian_relationship: 'guardian',
      subject_ids: [],
    });
    setFormOpen(true);
  };

  const openEdit = (s: Student) => {
    setEditing(s);
    setForm({
      first_name: s.first_name,
      middle_name: s.middle_name || '',
      last_name: s.last_name,
      gender: s.gender,
      date_of_birth: s.date_of_birth,
      nationality: s.nationality || '',
      email: s.email || '',
      phone: s.phone || '',
      address: s.address || '',
      class_id: s.class_id ? String(s.class_id) : '',
      stream_id: s.stream_id ? String(s.stream_id) : '',
      academic_year_id: s.academic_year_id
        ? String(s.academic_year_id)
        : currentAcademicYear
          ? String(currentAcademicYear.id)
          : '',
      enrollment_date: s.enrollment_date,
      status: s.status,
      create_user_account: false,
      guardian_name: s.guardian_name || '',
      guardian_phone: s.guardian_phone || '',
      guardian_email: s.guardian_email || '',
      guardian_relationship: s.guardian_relationship || 'guardian',
      subject_ids: s.subjects?.map((sub) => sub.id) ?? [],
    });
    setFormOpen(true);
  };

  const toggleSubject = (subjectId: number) => {
    setForm((prev) => ({
      ...prev,
      subject_ids: prev.subject_ids.includes(subjectId)
        ? prev.subject_ids.filter((id) => id !== subjectId)
        : [...prev.subject_ids, subjectId],
    }));
  };

  const { validate: validateStudentForm } = useJqueryValidation(studentFormRef, {
    enabled: formOpen,
    rules: {
      first_name: { required: true, maxlength: 100 },
      last_name: { required: true, maxlength: 100 },
      gender: { required: true },
      date_of_birth: { required: true, pastDate: true },
      email: {
        required: {
          depends: () =>
            Boolean(
              studentFormRef.current?.querySelector<HTMLInputElement>(
                'input[name="create_user_account"]',
              )?.checked,
            ),
        },
        email: true,
      },
      phone: { phoneNumber: true },
      academic_year_id: { required: true },
      enrollment_date: { required: true, dateISO: true },
      address: { maxlength: 255 },
      guardian_name: { maxlength: 150 },
      guardian_phone: { phoneNumber: true },
      guardian_email: { email: true },
    },
    messages: {
      first_name: { required: 'Please enter the student\'s first name.' },
      last_name: { required: 'Please enter the student\'s last name.' },
      gender: { required: 'Please select a gender.' },
      date_of_birth: {
        required: 'Please enter the date of birth.',
        pastDate: 'Date of birth must be in the past.',
      },
      email: {
        required: 'Student email is required when creating a login account.',
        email: 'Please enter a valid student email address.',
      },
      academic_year_id: { required: 'Please attach the student to an academic year.' },
      enrollment_date: { required: 'Please enter an enrollment date.' },
      guardian_email: { email: 'Please enter a valid guardian email address.' },
    },
  });

  const { validate: validateCsvForm } = useJqueryValidation(csvFormRef, {
    enabled: csvOpen,
    rules: {
      csv_file: { required: true, csvFile: true },
    },
    messages: {
      csv_file: {
        required: 'Please select a CSV file to import.',
        csvFile: 'Please select a valid .csv file.',
      },
    },
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStudentForm()) return;
    setSubmitting(true);
    try {
      const payload: Record<string, any> = {
        first_name: form.first_name,
        middle_name: form.middle_name || null,
        last_name: form.last_name,
        gender: form.gender,
        date_of_birth: form.date_of_birth,
        nationality: form.nationality || null,
        email: form.email || null,
        phone: form.phone || null,
        address: form.address || null,
        stream_id: form.stream_id ? Number(form.stream_id) : null,
        academic_year_id: form.academic_year_id ? Number(form.academic_year_id) : null,
        guardian_name: form.guardian_name || null,
        guardian_phone: form.guardian_phone || null,
        guardian_email: form.guardian_email || null,
        guardian_relationship: form.guardian_relationship || null,
        enrollment_date: form.enrollment_date,
        status: form.status,
        subject_ids: form.subject_ids,
      };

      if (!editing) {
        payload.create_user_account = form.create_user_account;
        await studentsApi.create(payload);
        toast.success('Student registered successfully.');
      } else {
        await studentsApi.update(editing.id, payload);
        toast.success('Student information updated.');
      }
      setFormOpen(false);
      loadStudents();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openProfile = async (s: Student) => {
    try {
      const { data } = await studentsApi.academicHistory(s.id);
      setProfileModal({ student: data.data.student, history: data.data });
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handlePhotoUpload = async (studentId: number, file: File) => {
    try {
      const { data } = await studentsApi.uploadPhoto(studentId, file);
      toast.success('Student photo uploaded.');
      if (profileModal && profileModal.student.id === studentId) {
        setProfileModal({ ...profileModal, student: data.data });
      }
      loadStudents();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCsvForm() || !csvFile) return;
    setSubmitting(true);
    try {
      const { data } = await studentsApi.importCsv(csvFile);
      toast.success(`Imported ${data.data.imported} student(s). Failed: ${data.data.failed}`);
      setCsvOpen(false);
      setCsvFile(null);
      loadStudents();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeactivate = async () => {
    if (!confirmDeactivate) return;
    setSubmitting(true);
    try {
      await studentsApi.remove(confirmDeactivate.id, false);
      toast.success(`${confirmDeactivate.full_name} has been deactivated.`);
      setConfirmDeactivate(null);
      loadStudents();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedClass = classes.find((c) => String(c.id) === form.class_id);
  const filterClassObj = classes.find((c) => String(c.id) === classFilter);
  const filterStreams = filterClassObj
    ? (filterClassObj.streams ?? []).map((st) => ({ id: st.id, label: st.name }))
    : classes.flatMap((c) =>
        (c.streams ?? []).map((st) => ({ id: st.id, label: `${c.name} — ${st.name}` }))
      );

  const columns: Column<Student>[] = [
    {
      key: 'student',
      header: 'Student',
      render: (s) => (
        <div className="flex items-center gap-3">
          {s.photo_url ? (
            <img src={s.photo_url} alt={s.full_name} className="h-9 w-9 rounded-full object-cover border border-slate-200" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
              {s.first_name[0]}{s.last_name[0]}
            </div>
          )}
          <div>
            <p className="font-semibold text-slate-900">{s.full_name}</p>
            <p className="font-mono text-xs text-slate-500">{s.admission_number}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'class',
      header: 'Class & Stream',
      render: (s) => (
        <div>
          <span className="font-medium text-slate-800">
            {s.school_class?.name ?? 'Unassigned'}
            {s.stream ? ` (${s.stream.name})` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'academic_year',
      header: 'Academic Year',
      render: (s) =>
        s.academic_year ? (
          <Badge tone={s.academic_year.is_current ? 'indigo' : 'slate'}>{s.academic_year.name}</Badge>
        ) : (
          <span className="text-xs text-slate-400">Unassigned</span>
        ),
    },
    { key: 'gender', header: 'Gender', render: (s) => <span className="capitalize">{s.gender}</span> },
    {
      key: 'guardian',
      header: 'Guardian',
      render: (s) => (
        <div className="text-xs">
          <p className="font-medium text-slate-700">{s.guardian_name || '—'}</p>
          {s.guardian_phone && <p className="text-slate-500">{s.guardian_phone}</p>}
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (s) => <Badge tone={statusTone(s.status)}>{s.status}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (s) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openProfile(s)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
            title="View Profile"
          >
            <Eye className="h-4 w-4" />
          </button>
          {hasPermission('students.update') && (
            <button
              type="button"
              onClick={() => openEdit(s)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600"
              title="Edit Student"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {hasPermission('students.delete') && s.status === 'active' && (
            <button
              type="button"
              onClick={() => setConfirmDeactivate(s)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
              title="Deactivate Student"
            >
              <UserX className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Students</h1>
          <p className="text-sm text-slate-500">Manage enrolled students, stream placements, subjects, and guardian contacts.</p>
        </div>
        <div className="flex items-center gap-2">
          {hasPermission('students.create') && (
            <>
              <button
                type="button"
                onClick={() => setCsvOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-4 w-4" /> Import CSV
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-xs"
              >
                <Plus className="h-4 w-4" /> Register Student
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by name, admission number, guardian, email..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter by class"
          value={classFilter}
          onChange={(e) => { setClassFilter(e.target.value); setStreamFilter(''); setPage(1); }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          aria-label="Filter by stream"
          value={streamFilter}
          onChange={(e) => { setStreamFilter(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Streams</option>
          {filterStreams.map((st) => (
            <option key={st.id} value={st.id}>{st.label}</option>
          ))}
        </select>
        <select
          aria-label="Filter by academic year"
          value={academicYearFilter}
          onChange={(e) => { setAcademicYearFilter(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Academic Years</option>
          {academicYears.map((yr) => (
            <option key={yr.id} value={yr.id}>
              {yr.name}{yr.is_current ? ' (Current)' : ''}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="transferred">Transferred</option>
          <option value="suspended">Suspended</option>
        </select>
        {(search || classFilter || streamFilter || academicYearFilter || statusFilter) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setClassFilter('');
              setStreamFilter('');
              setAcademicYearFilter('');
              setStatusFilter('');
              setPage(1);
            }}
            className="text-xs font-medium text-blue-600 hover:underline px-2"
          >
            Reset
          </button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={students}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No students found"
        emptyDescription="Register a new student or adjust your search filters."
      />

      <Modal open={formOpen} title={editing ? 'Edit Student' : 'Register New Student'} onClose={() => setFormOpen(false)}>
        <form ref={studentFormRef} onSubmit={handleSave} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="student-first-name" className="block text-xs font-medium text-slate-700 mb-1">First Name *</label>
              <input id="student-first-name" name="first_name" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="student-last-name" className="block text-xs font-medium text-slate-700 mb-1">Last Name *</label>
              <input id="student-last-name" name="last_name" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="student-gender" className="block text-xs font-medium text-slate-700 mb-1">Gender *</label>
              <select id="student-gender" name="gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="student-dob" className="block text-xs font-medium text-slate-700 mb-1">Date of Birth *</label>
              <input id="student-dob" name="date_of_birth" type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="student-email" className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input id="student-email" name="email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="student-phone" className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input id="student-phone" name="phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="student-class-id" className="block text-xs font-medium text-slate-700 mb-1">Class</label>
              <select
                id="student-class-id"
                name="class_id"
                value={form.class_id}
                onChange={(e) => setForm({ ...form, class_id: e.target.value, stream_id: '' })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="student-stream-id" className="block text-xs font-medium text-slate-700 mb-1">Stream</label>
              <select
                id="student-stream-id"
                name="stream_id"
                value={form.stream_id}
                onChange={(e) => setForm({ ...form, stream_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select stream</option>
                {selectedClass?.streams?.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="student-academic-year-id" className="block text-xs font-medium text-slate-700 mb-1">Academic Year *</label>
              <select
                id="student-academic-year-id"
                name="academic_year_id"
                value={form.academic_year_id}
                onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select academic year *</option>
                {academicYears.map((yr) => (
                  <option key={yr.id} value={yr.id}>
                    {yr.name}{yr.is_current ? ' (Current)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="student-enrollment-date" className="block text-xs font-medium text-slate-700 mb-1">Enrollment Date *</label>
              <input id="student-enrollment-date" name="enrollment_date" type="date" value={form.enrollment_date} onChange={(e) => setForm({ ...form, enrollment_date: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="student-status" className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select id="student-status" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="transferred">Transferred</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="student-address" className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input id="student-address" name="address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase text-slate-600">Guardian Contact</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <input name="guardian_name" placeholder="Guardian Full Name" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <input name="guardian_phone" placeholder="Guardian Phone" value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <input name="guardian_email" type="email" placeholder="Guardian Email" value={form.guardian_email} onChange={(e) => setForm({ ...form, guardian_email: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <select name="guardian_relationship" value={form.guardian_relationship} onChange={(e) => setForm({ ...form, guardian_relationship: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="father">Father</option>
                  <option value="mother">Mother</option>
                  <option value="guardian">Guardian</option>
                </select>
              </div>
            </div>
          </div>

          {subjects.length > 0 && (
            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Enrolled Subjects</p>
              <div className="flex flex-wrap gap-2">
                {subjects.map((sub) => {
                  const active = form.subject_ids.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => toggleSubject(sub.id)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {sub.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {!editing && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                name="create_user_account"
                type="checkbox"
                checked={form.create_user_account}
                onChange={(e) => setForm({ ...form, create_user_account: e.target.checked })}
              />
              Create student login account (uses student email &amp; default password)
            </label>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Register Student'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!profileModal} title="Student Profile" onClose={() => setProfileModal(null)}>
        {profileModal && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-4">
                {profileModal.student.photo_url ? (
                  <img src={profileModal.student.photo_url} alt={profileModal.student.full_name} className="h-16 w-16 rounded-full object-cover border" />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 text-lg font-bold text-blue-700">
                    {profileModal.student.first_name[0]}{profileModal.student.last_name[0]}
                  </div>
                )}
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{profileModal.student.full_name}</h3>
                  <p className="font-mono text-xs text-slate-500">{profileModal.student.admission_number}</p>
                  <p className="text-xs text-slate-600">
                    {profileModal.student.school_class?.name || 'Unassigned'}
                    {profileModal.student.stream ? ` (${profileModal.student.stream.name})` : ''} • Enrolled {formatDate(profileModal.student.enrollment_date)}
                  </p>
                </div>
              </div>
              {hasPermission('students.update') && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Camera className="h-4 w-4" /> Upload Photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePhotoUpload(profileModal.student.id, f);
                    }}
                  />
                </label>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div><span className="text-slate-500">Academic Year:</span> <strong className="text-slate-900">{profileModal.student.academic_year?.name || 'Unassigned'}</strong></div>
              <div><span className="text-slate-500">DOB:</span> {formatDate(profileModal.student.date_of_birth)}</div>
              <div><span className="text-slate-500">Gender:</span> <span className="capitalize">{profileModal.student.gender}</span></div>
              <div><span className="text-slate-500">Email:</span> {profileModal.student.email || '—'}</div>
              <div><span className="text-slate-500">Phone:</span> {profileModal.student.phone || '—'}</div>
              <div className="col-span-2"><span className="text-slate-500">Address:</span> {profileModal.student.address || '—'}</div>
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Guardian Contact</h4>
              {profileModal.student.guardian_name ? (
                <div className="rounded-lg bg-slate-50 px-3 py-2 flex flex-wrap justify-between gap-2 text-xs">
                  <span>
                    <strong>{profileModal.student.guardian_name}</strong>
                    {profileModal.student.guardian_relationship ? ` (${profileModal.student.guardian_relationship})` : ''}
                  </span>
                  <span className="text-slate-600">{profileModal.student.guardian_phone || profileModal.student.guardian_email || '—'}</span>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No guardian contact recorded.</p>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Enrolled Subjects</h4>
              {profileModal.history.subjects?.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {profileModal.history.subjects.map((sub: any) => (
                    <Badge key={sub.id} tone="blue">{sub.name} ({sub.code})</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No subjects assigned yet.</p>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Attendance Summary</h4>
              <p className="text-xs text-slate-600">
                Rate: <strong>{profileModal.history.attendance_summary.attendance_rate}%</strong> ({profileModal.history.attendance_summary.present} present, {profileModal.history.attendance_summary.absent} absent, {profileModal.history.attendance_summary.late} late)
              </p>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-900">Academic History &amp; Examinations</h4>
                <Link
                  to={`/examinations?tab=history&studentId=${profileModal.student.id}`}
                  onClick={() => setProfileModal(null)}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Open Full History →
                </Link>
              </div>
              {profileModal.history.exam_history?.length ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg bg-slate-50 px-3 py-2">
                      <span className="text-slate-500 block">Exams Taken</span>
                      <strong className="text-slate-900">{profileModal.history.academic_summary?.exams_taken ?? 0}</strong>
                    </div>
                    <div className="rounded-lg bg-blue-50/70 px-3 py-2">
                      <span className="text-blue-700 block">Cumulative Avg</span>
                      <strong className="text-blue-900">{profileModal.history.academic_summary?.cumulative_average_percentage ?? '0.00'}%</strong>
                    </div>
                    <div className="rounded-lg bg-emerald-50/70 px-3 py-2">
                      <span className="text-emerald-700 block">Overall Grade</span>
                      <strong className="text-emerald-900">{profileModal.history.academic_summary?.overall_grade ?? 'N/A'}</strong>
                    </div>
                  </div>
                  {profileModal.history.exam_history.map((ex: any) => (
                    <div key={ex.examination_id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{ex.examination_name}</p>
                        <p className="text-slate-500">
                          {ex.academic_year || '—'} • {ex.academic_term || '—'} • Total: {Number(ex.total_marks).toFixed(1)}/{Number(ex.total_max_marks).toFixed(0)} • Avg: <strong>{Number(ex.average_percentage).toFixed(2)}%</strong>
                          {ex.class_rank ? ` • Rank #${ex.class_rank}/${ex.class_size}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge tone="indigo">Grade {ex.overall_grade}</Badge>
                        <Link
                          to={`/examinations?tab=report-cards&examId=${ex.examination_id}&studentId=${profileModal.student.id}`}
                          onClick={() => setProfileModal(null)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          <FileText className="h-3 w-3" /> Report Card
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No examination results recorded for this student yet.</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={csvOpen} title="Import Students from CSV" onClose={() => { setCsvOpen(false); setCsvFile(null); }} maxWidth="max-w-lg">
        <form ref={csvFormRef} onSubmit={handleCsvImport} noValidate className="space-y-4">
          <p className="text-xs text-slate-600">
            Upload a CSV file with headers: <code className="bg-slate-100 px-1 py-0.5 rounded">first_name,last_name,gender,date_of_birth,email,phone,address,stream_id,guardian_name,guardian_phone</code>.
            Admission numbers are generated automatically.
          </p>
          <div>
            <input
              name="csv_file"
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
              className="w-full rounded-lg border border-slate-300 p-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setCsvOpen(false); setCsvFile(null); }} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {submitting ? 'Importing...' : 'Import CSV'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!confirmDeactivate}
        title="Deactivate Student"
        message={`Are you sure you want to deactivate ${confirmDeactivate?.full_name}? Their historical records will remain preserved.`}
        confirmLabel="Deactivate"
        destructive
        loading={submitting}
        onConfirm={handleDeactivate}
        onCancel={() => setConfirmDeactivate(null)}
      />
    </div>
  );
}
