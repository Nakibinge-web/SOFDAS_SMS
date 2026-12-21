import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  CheckSquare,
  Eye,
  Layers,
  Pencil,
  Plus,
  Power,
  Star,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import { classesApi, staffApi, subjectsApi, usersApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type {
  PaginationMeta,
  Role,
  SchoolClass,
  Staff,
  Subject,
  Teacher,
  TeacherStreamAssignment,
  TeacherSubjectAssignment,
} from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';
import { formatDate } from '../../utils/format';

interface StaffProfileView {
  kind: 'staff' | 'teacher';
  id: number;
  staff_id?: number | null;
  teacher_id?: number | null;
  user_id: number;
  staff_number?: string | null;
  employee_number?: string | null;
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
  roles: Role[];
  streams: TeacherStreamAssignment[];
  subjects: TeacherSubjectAssignment[];
}

interface AssignTarget {
  teacherId: number;
  fullName: string;
  streams: TeacherStreamAssignment[];
  subjects: TeacherSubjectAssignment[];
}

interface DeleteTarget {
  kind: 'staff' | 'teacher';
  id: number;
  fullName: string;
  identifier: string;
}

interface StaffFormState {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  phone: string;
  gender: string;
  date_of_birth: string;
  address: string;
  staff_category: 'teaching' | 'non_teaching';
  department: string;
  designation: string;
  qualification: string;
  employment_type: 'full_time' | 'part_time' | 'contract';
  hire_date: string;
  status: 'active' | 'on_leave' | 'inactive';
  role: string;
}

const createEmptyForm = (): StaffFormState => ({
  first_name: '',
  last_name: '',
  email: '',
  password: 'Password@123',
  phone: '',
  gender: '',
  date_of_birth: '',
  address: '',
  staff_category: 'teaching',
  department: '',
  designation: '',
  qualification: '',
  employment_type: 'full_time',
  hire_date: new Date().toISOString().slice(0, 10),
  status: 'active',
  role: 'teacher',
});

function staffToProfile(m: Staff): StaffProfileView {
  return {
    kind: 'staff',
    id: m.id,
    staff_id: m.id,
    teacher_id: m.teacher_id ?? null,
    user_id: m.user_id,
    staff_number: m.staff_number,
    employee_number: m.employee_number ?? null,
    staff_category: m.staff_category,
    first_name: m.first_name,
    last_name: m.last_name,
    full_name: m.full_name,
    email: m.email,
    gender: m.gender ?? null,
    date_of_birth: m.date_of_birth ?? null,
    phone: m.phone ?? null,
    address: m.address ?? null,
    department: m.department ?? null,
    designation: m.designation ?? null,
    specialization: m.specialization ?? m.designation ?? null,
    qualification: m.qualification ?? null,
    employment_type: m.employment_type,
    hire_date: m.hire_date ?? null,
    salary: m.salary ?? null,
    status: m.status,
    roles: m.roles ?? [],
    streams: m.streams ?? [],
    subjects: m.subjects ?? [],
  };
}

function teacherToProfile(t: Teacher): StaffProfileView {
  return {
    kind: 'teacher',
    id: t.id,
    staff_id: t.staff_id ?? null,
    teacher_id: t.id,
    user_id: t.user_id,
    staff_number: t.staff_number ?? null,
    employee_number: t.employee_number,
    staff_category: t.staff_category ?? 'teaching',
    first_name: t.first_name,
    last_name: t.last_name,
    full_name: t.full_name,
    email: t.email ?? '',
    gender: t.gender ?? null,
    date_of_birth: t.date_of_birth ?? null,
    phone: t.phone ?? null,
    address: t.address ?? null,
    department: t.department ?? null,
    designation: t.designation ?? t.specialization ?? null,
    specialization: t.specialization ?? null,
    qualification: t.qualification ?? null,
    employment_type: t.employment_type,
    hire_date: t.hire_date ?? null,
    salary: t.salary ?? null,
    status: t.status,
    roles: t.roles ?? [],
    streams: t.streams ?? [],
    subjects: t.subjects ?? [],
  };
}

export function StaffPage() {
  const { user: currentUser, hasPermission, hasAnyPermission } = useAuth();
  const toast = useToast();

  const canCreate = hasPermission('staff.create');
  const canUpdateStaff = hasAnyPermission(['staff.update', 'teachers.update']);
  const canDeleteStaff = hasAnyPermission(['staff.delete', 'teachers.delete']);
  const canAssignTeacher = hasPermission('teachers.assign');

  const [tab, setTab] = useState<'staff' | 'teachers'>('staff');
  const [staff, setStaff] = useState<Staff[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [staffMeta, setStaffMeta] = useState<PaginationMeta | undefined>();
  const [teacherMeta, setTeacherMeta] = useState<PaginationMeta | undefined>();

  const [roles, setRoles] = useState<Role[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);

  const staffFormRef = useRef<HTMLFormElement>(null);
  const assignFormRef = useRef<HTMLFormElement>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<{ kind: 'staff' | 'teacher'; id: number } | null>(null);
  const isEditingRef = useRef(false);
  isEditingRef.current = Boolean(editingTarget);

  const [viewProfile, setViewProfile] = useState<StaffProfileView | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState<StaffFormState>(createEmptyForm);

  // Multi-class / multi-stream / multi-subject assignment state
  const [selectedStreamIds, setSelectedStreamIds] = useState<number[]>([]);
  const [classTeacherStreamIds, setClassTeacherStreamIds] = useState<number[]>([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState<number[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'staff') {
        const { data } = await staffApi.list({
          search: search || undefined,
          staff_category: categoryFilter || undefined,
          page,
        });
        setStaff(data.data);
        setStaffMeta(data.meta);
      } else {
        const { data } = await staffApi.teachers({
          search: search || undefined,
          page,
        });
        setTeachers(data.data);
        setTeacherMeta(data.meta);
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [tab, search, categoryFilter, page, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    usersApi.roles().then((r) => setRoles(r.data.data)).catch(() => {});
    classesApi.list().then((r) => setClasses(r.data.data)).catch(() => {});
    subjectsApi.list().then((r) => setSubjects(r.data.data)).catch(() => {});
  }, []);

  const { validate: validateStaffForm } = useJqueryValidation(staffFormRef, {
    enabled: formOpen,
    rules: {
      first_name: { required: true, maxlength: 80 },
      last_name: { required: true, maxlength: 80 },
      email: { required: true, email: true, maxlength: 150 },
      password: {
        required: { depends: () => !isEditingRef.current },
        minlength: 8,
      },
      staff_category: { required: true },
      role: { required: true },
      phone: { phoneNumber: true },
      date_of_birth: { pastDate: true },
      department: { maxlength: 80 },
      designation: { maxlength: 100 },
      qualification: { maxlength: 150 },
      hire_date: { required: true, dateISO: true },
    },
    messages: {
      first_name: { required: "Please enter the staff member's first name." },
      last_name: { required: "Please enter the staff member's last name." },
      email: {
        required: 'Please enter a work email address.',
        email: 'Please enter a valid work email address.',
      },
      password: {
        required: 'Please enter an initial password.',
        minlength: 'Password must be at least 8 characters.',
      },
      role: { required: 'Please select a role.' },
      date_of_birth: { pastDate: 'Date of birth must be in the past.' },
      hire_date: { required: 'Please select a hire date.' },
    },
  });

  const { validate: validateAssign, resetValidation: resetAssignValidation } = useJqueryValidation(assignFormRef, {
    enabled: Boolean(assignTarget),
    rules: {
      assignment_selection: { required: true },
    },
    messages: {
      assignment_selection: {
        required: 'Please select at least one class/stream or subject to assign.',
      },
    },
  });

  useEffect(() => {
    if (assignTarget && (selectedStreamIds.length > 0 || selectedSubjectIds.length > 0)) {
      resetAssignValidation();
    }
  }, [assignTarget, selectedStreamIds.length, selectedSubjectIds.length, resetAssignValidation]);

  const openCreateModal = () => {
    setEditingTarget(null);
    setForm(createEmptyForm());
    setFormOpen(true);
  };

  const openEditFromProfile = (profile: StaffProfileView) => {
    setEditingTarget(
      profile.staff_id
        ? { kind: 'staff', id: profile.staff_id }
        : { kind: profile.kind, id: profile.id },
    );
    setForm({
      first_name: profile.first_name || '',
      last_name: profile.last_name || '',
      email: profile.email || '',
      password: '',
      phone: profile.phone || '',
      gender: profile.gender || '',
      date_of_birth: profile.date_of_birth || '',
      address: profile.address || '',
      staff_category: profile.staff_category || 'teaching',
      department: profile.department || '',
      designation: profile.designation || profile.specialization || '',
      qualification: profile.qualification || '',
      employment_type: profile.employment_type || 'full_time',
      hire_date: profile.hire_date || new Date().toISOString().slice(0, 10),
      status: profile.status || 'active',
      role: profile.roles?.[0]?.name || (profile.staff_category === 'teaching' ? 'teacher' : 'school_admin'),
    });
    setFormOpen(true);
  };

  const openViewStaff = async (member: Staff) => {
    setViewProfile(staffToProfile(member));
    try {
      const { data } = await staffApi.get(member.id);
      setViewProfile(staffToProfile(data.data));
    } catch {
      // Keep row details already shown
    }
  };

  const openViewTeacher = async (teacher: Teacher) => {
    setViewProfile(teacherToProfile(teacher));
    try {
      const { data } = await staffApi.getTeacher(teacher.id);
      setViewProfile(teacherToProfile(data.data));
    } catch {
      // Keep row details already shown
    }
  };

  const openAssignModal = (target: AssignTarget) => {
    setAssignTarget(target);
    setSelectedStreamIds(target.streams.map((st) => st.id));
    setClassTeacherStreamIds(target.streams.filter((st) => st.is_class_teacher).map((st) => st.id));
    setSelectedSubjectIds(target.subjects.map((sub) => sub.id));
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateStaffForm()) return;
    setSubmitting(true);
    try {
      const payload: Record<string, any> = {
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        gender: form.gender || null,
        date_of_birth: form.date_of_birth || null,
        address: form.address.trim() || null,
        staff_category: form.staff_category,
        department: form.department.trim() || null,
        designation: form.designation.trim() || null,
        specialization: form.designation.trim() || null,
        qualification: form.qualification.trim() || null,
        employment_type: form.employment_type,
        hire_date: form.hire_date || null,
        status: form.status,
        roles: form.role ? [form.role] : undefined,
      };

      if (!editingTarget) {
        payload.password = form.password;
        await staffApi.create(payload);
        toast.success('Staff member registered successfully.');
      } else {
        if (form.password.trim()) {
          payload.password = form.password;
        }
        if (editingTarget.kind === 'staff') {
          await staffApi.update(editingTarget.id, payload);
        } else {
          await staffApi.updateTeacher(editingTarget.id, payload);
        }
        toast.success('Staff information updated successfully.');
      }

      setFormOpen(false);
      setEditingTarget(null);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      if (deleteTarget.kind === 'staff') {
        await staffApi.remove(deleteTarget.id);
      } else {
        await staffApi.removeTeacher(deleteTarget.id);
      }
      toast.success(`${deleteTarget.fullName} has been deleted.`);
      setDeleteTarget(null);
      setViewProfile(null);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (member: Staff) => {
    try {
      await staffApi.toggleStatus(member.id);
      toast.success(`Updated status for ${member.full_name}.`);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const toggleStreamSelection = (streamId: number) => {
    setSelectedStreamIds((prev) => {
      if (prev.includes(streamId)) {
        setClassTeacherStreamIds((ct) => ct.filter((id) => id !== streamId));
        return prev.filter((id) => id !== streamId);
      }
      return [...prev, streamId];
    });
  };

  const toggleClassStreams = (schoolClass: SchoolClass) => {
    const classStreamIds = (schoolClass.streams ?? []).map((st) => st.id);
    if (classStreamIds.length === 0) return;

    const allSelected = classStreamIds.every((id) => selectedStreamIds.includes(id));
    if (allSelected) {
      setSelectedStreamIds((prev) => prev.filter((id) => !classStreamIds.includes(id)));
      setClassTeacherStreamIds((prev) => prev.filter((id) => !classStreamIds.includes(id)));
    } else {
      setSelectedStreamIds((prev) => Array.from(new Set([...prev, ...classStreamIds])));
    }
  };

  const toggleClassTeacher = (streamId: number) => {
    if (!selectedStreamIds.includes(streamId)) {
      setSelectedStreamIds((prev) => [...prev, streamId]);
      setClassTeacherStreamIds((prev) => Array.from(new Set([...prev, streamId])));
      return;
    }
    setClassTeacherStreamIds((prev) =>
      prev.includes(streamId) ? prev.filter((id) => id !== streamId) : [...prev, streamId],
    );
  };

  const toggleSubjectSelection = (subjectId: number) => {
    setSelectedSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId],
    );
  };

  const allStreamIds = useMemo(
    () => classes.flatMap((c) => (c.streams ?? []).map((st) => st.id)),
    [classes],
  );

  const selectedClassCount = useMemo(
    () =>
      classes.filter((c) => (c.streams ?? []).some((st) => selectedStreamIds.includes(st.id)))
        .length,
    [classes, selectedStreamIds],
  );

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAssign() || !assignTarget) return;
    setSubmitting(true);
    try {
      await staffApi.syncAssignments(assignTarget.teacherId, {
        stream_ids: selectedStreamIds,
        class_teacher_stream_ids: classTeacherStreamIds.filter((id) =>
          selectedStreamIds.includes(id),
        ),
        subject_ids: selectedSubjectIds,
        mode: 'sync',
      });
      toast.success(
        `Saved ${selectedStreamIds.length} stream(s) across ${selectedClassCount} class(es) and ${selectedSubjectIds.length} subject(s) for ${assignTarget.fullName}.`,
      );
      setAssignTarget(null);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const staffColumns: Column<Staff>[] = [
    {
      key: 'name',
      header: 'Staff Member',
      render: (m) => (
        <div>
          <p className="font-semibold text-slate-900">{m.full_name}</p>
          <p className="text-xs text-slate-500 font-mono">
            {m.staff_number} • {m.email}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (m) => (
        <Badge tone={statusTone(m.staff_category)}>
          {m.staff_category === 'teaching' ? 'Teaching' : 'Non-Teaching'}
        </Badge>
      ),
    },
    {
      key: 'role',
      header: 'Role & Department',
      render: (m) => (
        <div className="space-y-1">
          <div className="flex flex-wrap gap-1">
            {m.roles?.map((r) => (
              <Badge key={r.id} tone="indigo">
                {r.display_name}
              </Badge>
            ))}
          </div>
          <p className="text-xs text-slate-500">{m.designation || m.department || '—'}</p>
        </div>
      ),
    },
    { key: 'phone', header: 'Phone', render: (m) => <span className="text-xs text-slate-600">{m.phone || '—'}</span> },
    { key: 'status', header: 'Status', render: (m) => <Badge tone={statusTone(m.status)}>{m.status}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (m) => {
        const isSelf = currentUser?.id === m.user_id;
        return (
          <div className="inline-flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => openViewStaff(m)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-blue-600"
              title="View Staff Details"
            >
              <Eye className="h-3.5 w-3.5" /> View
            </button>
            {canUpdateStaff && (
              <button
                type="button"
                onClick={() => openEditFromProfile(staffToProfile(m))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200"
                title="Edit Staff"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
            )}
            {canAssignTeacher && m.staff_category === 'teaching' && m.teacher_id && (
              <button
                type="button"
                onClick={() =>
                  openAssignModal({
                    teacherId: m.teacher_id as number,
                    fullName: m.full_name,
                    streams: m.streams ?? [],
                    subjects: m.subjects ?? [],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                title="Assign Classes, Streams & Subjects"
              >
                <BookMarked className="h-3.5 w-3.5" /> Assign
              </button>
            )}
            {hasPermission('staff.update') && (
              <button
                type="button"
                onClick={() => handleToggle(m)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                title="Toggle Active / Inactive"
              >
                <Power className="h-4 w-4" />
              </button>
            )}
            {canDeleteStaff && !isSelf && (
              <button
                type="button"
                onClick={() =>
                  setDeleteTarget({
                    kind: 'staff',
                    id: m.id,
                    fullName: m.full_name,
                    identifier: m.staff_number,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                title="Delete Staff"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const teacherColumns: Column<Teacher>[] = [
    {
      key: 'teacher',
      header: 'Teacher',
      render: (t) => (
        <div>
          <p className="font-semibold text-slate-900">{t.full_name}</p>
          <p className="text-xs text-slate-500 font-mono">
            {t.employee_number} • {t.email}
          </p>
        </div>
      ),
    },
    {
      key: 'streams',
      header: 'Assigned Classes & Streams',
      render: (t) => (
        <div className="flex flex-wrap gap-1.5">
          {t.streams.length ? (
            t.streams.map((st) => (
              <span
                key={st.id}
                className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-100 px-2 py-0.5 text-xs text-blue-800"
              >
                {st.class_name ? `${st.class_name} (${st.name})` : st.name}
                {st.is_class_teacher ? ' ★' : ''}
                {canAssignTeacher && (
                  <button
                    type="button"
                    onClick={async () => {
                      await staffApi.removeStream(t.id, st.id);
                      toast.success('Stream removed.');
                      loadData();
                    }}
                    className="text-blue-400 hover:text-rose-600"
                    title="Remove stream"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
        </div>
      ),
    },
    {
      key: 'subjects',
      header: 'Assigned Subjects',
      render: (t) => (
        <div className="flex flex-wrap gap-1.5">
          {t.subjects.length ? (
            t.subjects.map((sub) => (
              <span
                key={sub.id}
                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
              >
                {sub.name}
                {canAssignTeacher && (
                  <button
                    type="button"
                    onClick={async () => {
                      await staffApi.removeSubject(t.id, sub.id);
                      toast.success('Subject removed.');
                      loadData();
                    }}
                    className="text-slate-400 hover:text-rose-600"
                    title="Remove subject"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))
          ) : (
            <span className="text-xs text-slate-400">—</span>
          )}
        </div>
      ),
    },
    { key: 'status', header: 'Status', render: (t) => <Badge tone={statusTone(t.status)}>{t.status}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (t) => {
        const isSelf = currentUser?.id === t.user_id;
        return (
          <div className="inline-flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => openViewTeacher(t)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-blue-600"
              title="View Teacher Details"
            >
              <Eye className="h-3.5 w-3.5" /> View
            </button>
            {canUpdateStaff && (
              <button
                type="button"
                onClick={() => openEditFromProfile(teacherToProfile(t))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200"
                title="Edit Teacher"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
            )}
            {canAssignTeacher && (
              <button
                type="button"
                onClick={() =>
                  openAssignModal({
                    teacherId: t.id,
                    fullName: t.full_name,
                    streams: t.streams ?? [],
                    subjects: t.subjects ?? [],
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                title="Assign Classes, Streams & Subjects"
              >
                <BookMarked className="h-3.5 w-3.5" /> Assign
              </button>
            )}
            {canDeleteStaff && !isSelf && (
              <button
                type="button"
                onClick={() =>
                  setDeleteTarget({
                    kind: 'teacher',
                    id: t.id,
                    fullName: t.full_name,
                    identifier: t.employee_number,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                title="Delete Teacher"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const nonStudentRoles = roles.filter((r) => r.name !== 'student');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Staff &amp; Teachers</h1>
          <p className="text-sm text-slate-500">
            Manage teaching and non-teaching staff, edit profiles, and assign multiple classes, streams, and subjects to teachers.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Register Staff
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            setTab('staff');
            setPage(1);
          }}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            tab === 'staff' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Staff Directory
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('teachers');
            setPage(1);
          }}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            tab === 'teachers' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Teachers &amp; Assignments
        </button>
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder={
            tab === 'staff'
              ? 'Search staff by name, number, department...'
              : 'Search teachers by name, employee number, specialization...'
          }
          className="flex-1 min-w-[220px] max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        {tab === 'staff' && (
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Categories</option>
            <option value="teaching">Teaching Staff</option>
            <option value="non_teaching">Non-Teaching Staff</option>
          </select>
        )}
      </div>

      {tab === 'staff' ? (
        <DataTable
          columns={staffColumns}
          data={staff}
          loading={loading}
          meta={staffMeta}
          onPageChange={setPage}
          emptyTitle="No staff members found"
        />
      ) : (
        <DataTable
          columns={teacherColumns}
          data={teachers}
          loading={loading}
          meta={teacherMeta}
          onPageChange={setPage}
          emptyTitle="No teachers found"
        />
      )}

      {/* Register / Edit Staff Modal */}
      <Modal
        open={formOpen}
        title={editingTarget ? 'Edit Staff / Teacher Information' : 'Register Staff Member'}
        onClose={() => {
          setFormOpen(false);
          setEditingTarget(null);
        }}
      >
        <form ref={staffFormRef} onSubmit={handleSaveStaff} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="staff-first-name" className="block text-xs font-medium text-slate-700 mb-1">
                First Name *
              </label>
              <input
                id="staff-first-name"
                name="first_name"
                placeholder="First Name *"
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-last-name" className="block text-xs font-medium text-slate-700 mb-1">
                Last Name *
              </label>
              <input
                id="staff-last-name"
                name="last_name"
                placeholder="Last Name *"
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-email" className="block text-xs font-medium text-slate-700 mb-1">
                Work Email *
              </label>
              <input
                id="staff-email"
                name="email"
                type="email"
                placeholder="Work Email *"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-password" className="block text-xs font-medium text-slate-700 mb-1">
                {editingTarget ? 'New Password (Optional)' : 'Initial Password *'}
              </label>
              <input
                id="staff-password"
                name="password"
                type="password"
                placeholder={editingTarget ? 'Leave blank to keep current password' : 'Initial Password *'}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-category" className="block text-xs font-medium text-slate-700 mb-1">
                Staff Category *
              </label>
              <select
                id="staff-category"
                name="staff_category"
                value={form.staff_category}
                onChange={(e) =>
                  setForm({ ...form, staff_category: e.target.value as 'teaching' | 'non_teaching' })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="teaching">Teaching Staff</option>
                <option value="non_teaching">Non-Teaching Staff</option>
              </select>
            </div>
            <div>
              <label htmlFor="staff-role" className="block text-xs font-medium text-slate-700 mb-1">
                Role *
              </label>
              <select
                id="staff-role"
                name="role"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {nonStudentRoles.length > 0 ? (
                  nonStudentRoles.map((r) => (
                    <option key={r.id} value={r.name}>
                      {r.display_name}
                    </option>
                  ))
                ) : (
                  <option value={form.role || 'teacher'}>{form.role || 'Teacher'}</option>
                )}
              </select>
            </div>
            <div>
              <label htmlFor="staff-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone
              </label>
              <input
                id="staff-phone"
                name="phone"
                placeholder="+256 700 000000"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-gender" className="block text-xs font-medium text-slate-700 mb-1">
                Gender
              </label>
              <select
                id="staff-gender"
                name="gender"
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label htmlFor="staff-dob" className="block text-xs font-medium text-slate-700 mb-1">
                Date of Birth
              </label>
              <input
                id="staff-dob"
                name="date_of_birth"
                type="date"
                value={form.date_of_birth}
                onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-department" className="block text-xs font-medium text-slate-700 mb-1">
                Department
              </label>
              <input
                id="staff-department"
                name="department"
                placeholder="e.g. Sciences"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-designation" className="block text-xs font-medium text-slate-700 mb-1">
                Designation / Specialization
              </label>
              <input
                id="staff-designation"
                name="designation"
                placeholder="e.g. Senior Teacher"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-qualification" className="block text-xs font-medium text-slate-700 mb-1">
                Qualification
              </label>
              <input
                id="staff-qualification"
                name="qualification"
                placeholder="e.g. B.Sc. Education"
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="staff-employment-type" className="block text-xs font-medium text-slate-700 mb-1">
                Employment Type
              </label>
              <select
                id="staff-employment-type"
                name="employment_type"
                value={form.employment_type}
                onChange={(e) =>
                  setForm({
                    ...form,
                    employment_type: e.target.value as 'full_time' | 'part_time' | 'contract',
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="full_time">Full Time</option>
                <option value="part_time">Part Time</option>
                <option value="contract">Contract</option>
              </select>
            </div>
            <div>
              <label htmlFor="staff-hire-date" className="block text-xs font-medium text-slate-700 mb-1">
                Hire Date *
              </label>
              <input
                id="staff-hire-date"
                name="hire_date"
                type="date"
                value={form.hire_date}
                onChange={(e) => setForm({ ...form, hire_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {editingTarget && (
              <div>
                <label htmlFor="staff-status" className="block text-xs font-medium text-slate-700 mb-1">
                  Status
                </label>
                <select
                  id="staff-status"
                  name="status"
                  value={form.status}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      status: e.target.value as 'active' | 'on_leave' | 'inactive',
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="on_leave">On Leave</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            )}
            <div className="sm:col-span-2">
              <label htmlFor="staff-address" className="block text-xs font-medium text-slate-700 mb-1">
                Address
              </label>
              <input
                id="staff-address"
                name="address"
                placeholder="Residential address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingTarget(null);
              }}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingTarget ? 'Save Changes' : 'Create Staff'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Staff / Teacher Details Modal */}
      <Modal
        open={!!viewProfile}
        title="Staff Member Details"
        onClose={() => setViewProfile(null)}
      >
        {viewProfile && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-base font-bold text-white">
                  {viewProfile.first_name?.charAt(0)}
                  {viewProfile.last_name?.charAt(0) || <UserCircle2 className="h-6 w-6" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{viewProfile.full_name}</h3>
                  <p className="text-xs font-mono text-slate-500">
                    {[viewProfile.staff_number, viewProfile.employee_number].filter(Boolean).join(' • ')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={statusTone(viewProfile.staff_category)}>
                  {viewProfile.staff_category === 'teaching' ? 'Teaching Staff' : 'Non-Teaching Staff'}
                </Badge>
                <Badge tone={statusTone(viewProfile.status)}>{viewProfile.status.replace('_', ' ')}</Badge>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Personal &amp; Contact Information
              </h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Work Email</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewProfile.email || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Phone</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewProfile.phone || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Gender</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 capitalize">
                    {viewProfile.gender || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Date of Birth</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {viewProfile.date_of_birth ? formatDate(viewProfile.date_of_birth) : '—'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-slate-500">Address</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewProfile.address || '—'}</dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Employment &amp; Role
              </h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Department</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewProfile.department || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Designation / Specialization</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {viewProfile.designation || viewProfile.specialization || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Qualification</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewProfile.qualification || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Employment Type</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 capitalize">
                    {viewProfile.employment_type.replace('_', ' ')}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Hire Date</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {viewProfile.hire_date ? formatDate(viewProfile.hire_date) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Assigned Roles</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {viewProfile.roles.length > 0 ? (
                      viewProfile.roles.map((r) => (
                        <Badge key={r.id} tone="indigo">
                          {r.display_name}
                        </Badge>
                      ))
                    ) : (
                      <span className="font-semibold text-slate-900">—</span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {(viewProfile.staff_category === 'teaching' || viewProfile.teacher_id) && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Teaching Assignments
                </h4>
                <div className="rounded-xl bg-slate-50 p-4 space-y-3 text-xs">
                  <div>
                    <p className="text-slate-500 mb-1.5">
                      Classes &amp; Streams ({viewProfile.streams.length})
                    </p>
                    {viewProfile.streams.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {viewProfile.streams.map((st) => (
                          <Badge key={st.id} tone="blue">
                            {st.class_name ? `${st.class_name} (${st.name})` : st.name}
                            {st.is_class_teacher ? ' ★ Class Teacher' : ''}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400">No classes or streams assigned yet.</p>
                    )}
                  </div>
                  <div>
                    <p className="text-slate-500 mb-1.5">
                      Subjects ({viewProfile.subjects.length})
                    </p>
                    {viewProfile.subjects.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {viewProfile.subjects.map((sub) => (
                          <Badge key={sub.id} tone="emerald">
                            {sub.name} ({sub.code})
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-400">No subjects assigned yet.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
              {canUpdateStaff && (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewProfile;
                    setViewProfile(null);
                    openEditFromProfile(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              )}
              {canAssignTeacher && viewProfile.teacher_id && (
                <button
                  type="button"
                  onClick={() => {
                    const target = viewProfile;
                    setViewProfile(null);
                    openAssignModal({
                      teacherId: target.teacher_id as number,
                      fullName: target.full_name,
                      streams: target.streams,
                      subjects: target.subjects,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <BookMarked className="h-3.5 w-3.5" /> Assign Classes &amp; Subjects
                </button>
              )}
              {canDeleteStaff && currentUser?.id !== viewProfile.user_id && (
                <button
                  type="button"
                  onClick={() => {
                    setDeleteTarget({
                      kind: viewProfile.staff_id ? 'staff' : viewProfile.kind,
                      id: viewProfile.staff_id ?? viewProfile.id,
                      fullName: viewProfile.full_name,
                      identifier: viewProfile.staff_number || viewProfile.employee_number || '',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewProfile(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Multi-Class, Multi-Stream & Multi-Subject Teacher Assignment Modal */}
      <Modal
        open={!!assignTarget}
        title={`Assign Classes, Streams & Subjects — ${assignTarget?.fullName}`}
        onClose={() => setAssignTarget(null)}
        maxWidth="max-w-2xl"
      >
        <form ref={assignFormRef} onSubmit={handleAssignSubmit} noValidate className="space-y-5">
          {/* Summary bar + jQuery Validation anchor */}
          <div
            data-jq-error-anchor="true"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900"
          >
            <div className="flex flex-wrap items-center gap-3 font-medium">
              <span>
                Classes: <strong>{selectedClassCount}</strong>
              </span>
              <span>
                Streams: <strong>{selectedStreamIds.length}</strong>
              </span>
              <span>
                Subjects: <strong>{selectedSubjectIds.length}</strong>
              </span>
            </div>
            <span className="text-[11px] text-blue-700">
              Select multiple classes, streams, and subjects at once.
            </span>
            <input
              name="assignment_selection"
              type="text"
              readOnly
              tabIndex={-1}
              aria-hidden="true"
              value={selectedStreamIds.length > 0 || selectedSubjectIds.length > 0 ? 'selected' : ''}
              onChange={() => {}}
              className="sr-only"
            />
          </div>

          {/* Classes & Streams Multi-Select */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-blue-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Classes &amp; Streams
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedStreamIds(allStreamIds)}
                  className="font-medium text-blue-600 hover:underline"
                >
                  Select All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStreamIds([]);
                    setClassTeacherStreamIds([]);
                  }}
                  className="font-medium text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            {classes.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-64 overflow-y-auto pr-1">
                {classes.map((cls) => {
                  const classStreams = cls.streams ?? [];
                  const selectedInClass = classStreams.filter((st) =>
                    selectedStreamIds.includes(st.id),
                  ).length;
                  const allInClassSelected =
                    classStreams.length > 0 && selectedInClass === classStreams.length;

                  return (
                    <div
                      key={cls.id}
                      className={`rounded-xl border p-3 space-y-2 transition-colors ${
                        selectedInClass > 0
                          ? 'border-blue-300 bg-blue-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={classStreams.length === 0}
                            checked={allInClassSelected}
                            onChange={() => toggleClassStreams(cls)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <span>
                            {cls.name} ({cls.code})
                          </span>
                        </label>
                        {classStreams.length > 0 && (
                          <span className="text-[11px] font-medium text-slate-500">
                            {selectedInClass}/{classStreams.length}
                          </span>
                        )}
                      </div>

                      {classStreams.length > 0 ? (
                        <div className="space-y-1.5 pl-6">
                          {classStreams.map((st) => {
                            const checked = selectedStreamIds.includes(st.id);
                            const isCt = classTeacherStreamIds.includes(st.id);
                            return (
                              <div
                                key={st.id}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleStreamSelection(st.id)}
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                                  />
                                  <span>{st.name}</span>
                                </label>
                                {checked && (
                                  <button
                                    type="button"
                                    onClick={() => toggleClassTeacher(st.id)}
                                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold border transition-colors ${
                                      isCt
                                        ? 'border-amber-300 bg-amber-100 text-amber-800'
                                        : 'border-slate-200 bg-white text-slate-500 hover:bg-amber-50 hover:text-amber-700'
                                    }`}
                                    title="Toggle Class Teacher designation for this stream"
                                  >
                                    <Star className="h-2.5 w-2.5" />
                                    {isCt ? 'Class Teacher' : 'Set Class Teacher'}
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="pl-6 text-[11px] text-slate-400">
                          No streams configured for this class.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                No classes available yet. Add classes and streams in the Classes module.
              </p>
            )}
          </div>

          {/* Subjects Multi-Select */}
          <div className="space-y-2.5 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <CheckSquare className="h-4 w-4 text-emerald-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Subjects
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setSelectedSubjectIds(subjects.map((s) => s.id))}
                  className="font-medium text-blue-600 hover:underline"
                >
                  Select All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedSubjectIds([])}
                  className="font-medium text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            {subjects.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                {subjects.map((sub) => {
                  const checked = selectedSubjectIds.includes(sub.id);
                  return (
                    <label
                      key={sub.id}
                      className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSubjectSelection(sub.id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                      />
                      <span className="leading-tight">
                        <span className="block font-semibold">{sub.name}</span>
                        <span className="text-[10px] font-mono text-slate-500">{sub.code}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                No subjects configured yet.
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => setAssignTarget(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Assignments'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Staff / Teacher Confirmation Dialog */}
      <ConfirmDialog
        open={!!deleteTarget}
        title={deleteTarget?.kind === 'teacher' ? 'Delete Teacher' : 'Delete Staff Member'}
        message={`Are you sure you want to delete ${deleteTarget?.fullName}${
          deleteTarget?.identifier ? ` (${deleteTarget.identifier})` : ''
        }? Their profile will be removed from active listings and their login access will be deactivated.`}
        confirmLabel="Delete"
        destructive
        loading={submitting}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
