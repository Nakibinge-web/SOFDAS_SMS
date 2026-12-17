import React, { useCallback, useEffect, useState } from 'react';
import { BookMarked, Plus, Power, Trash2 } from 'lucide-react';
import { classesApi, staffApi, subjectsApi, usersApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { PaginationMeta, Role, SchoolClass, Staff, Subject, Teacher } from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';

export function StaffPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();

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

  const [createOpen, setCreateOpen] = useState(false);
  const [assignTeacher, setAssignTeacher] = useState<Teacher | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: 'Password@123',
    phone: '',
    staff_category: 'teaching' as 'teaching' | 'non_teaching',
    department: '',
    designation: '',
    qualification: '',
    employment_type: 'full_time',
    hire_date: new Date().toISOString().slice(0, 10),
    role: 'teacher',
  });

  const [assignForm, setAssignForm] = useState({
    stream_id: '',
    subject_id: '',
    is_class_teacher: false,
  });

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await staffApi.create({
        ...form,
        roles: [form.role],
      });
      toast.success('Staff member registered successfully.');
      setCreateOpen(false);
      setForm({
        first_name: '',
        last_name: '',
        email: '',
        password: 'Password@123',
        phone: '',
        staff_category: 'teaching',
        department: '',
        designation: '',
        qualification: '',
        employment_type: 'full_time',
        hire_date: new Date().toISOString().slice(0, 10),
        role: 'teacher',
      });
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

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTeacher || (!assignForm.stream_id && !assignForm.subject_id)) return;
    setSubmitting(true);
    try {
      if (assignForm.stream_id) {
        await staffApi.assignStream(assignTeacher.id, {
          stream_id: Number(assignForm.stream_id),
          is_class_teacher: assignForm.is_class_teacher,
        });
      }
      if (assignForm.subject_id) {
        await staffApi.assignSubject(assignTeacher.id, {
          subject_id: Number(assignForm.subject_id),
        });
      }
      toast.success('Teacher assignment saved.');
      setAssignTeacher(null);
      setAssignForm({ stream_id: '', subject_id: '', is_class_teacher: false });
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const allStreams = classes.flatMap((c) =>
    (c.streams ?? []).map((st) => ({
      id: st.id,
      label: `${c.name} — ${st.name}`,
    }))
  );

  const staffColumns: Column<Staff>[] = [
    {
      key: 'name',
      header: 'Staff Member',
      render: (m) => (
        <div>
          <p className="font-semibold text-slate-900">{m.full_name}</p>
          <p className="text-xs text-slate-500 font-mono">{m.staff_number} • {m.email}</p>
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
            {m.roles?.map((r) => <Badge key={r.id} tone="indigo">{r.display_name}</Badge>)}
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
      render: (m) => (
        <div className="inline-flex items-center gap-1.5">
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
        </div>
      ),
    },
  ];

  const teacherColumns: Column<Teacher>[] = [
    {
      key: 'teacher',
      header: 'Teacher',
      render: (t) => (
        <div>
          <p className="font-semibold text-slate-900">{t.full_name}</p>
          <p className="text-xs text-slate-500 font-mono">{t.employee_number} • {t.email}</p>
        </div>
      ),
    },
    {
      key: 'streams',
      header: 'Assigned Streams',
      render: (t) => (
        <div className="flex flex-wrap gap-1.5">
          {t.streams.length ? (
            t.streams.map((st) => (
              <span key={st.id} className="inline-flex items-center gap-1 rounded-md bg-blue-50 border border-blue-100 px-2 py-0.5 text-xs text-blue-800">
                {st.class_name ? `${st.class_name} (${st.name})` : st.name}
                {st.is_class_teacher ? ' ★' : ''}
                {hasPermission('teachers.assign') && (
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
              <span key={sub.id} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                {sub.name}
                {hasPermission('teachers.assign') && (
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
      render: (t) =>
        hasPermission('teachers.assign') ? (
          <button
            type="button"
            onClick={() => setAssignTeacher(t)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200"
          >
            <BookMarked className="h-3.5 w-3.5" /> Assign
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Staff &amp; Teachers</h1>
          <p className="text-sm text-slate-500">Manage teaching and non-teaching staff, roles, and teacher stream/subject assignments.</p>
        </div>
        {hasPermission('staff.create') && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Register Staff
          </button>
        )}
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => { setTab('staff'); setPage(1); }}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            tab === 'staff' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Staff Directory
        </button>
        <button
          type="button"
          onClick={() => { setTab('teachers'); setPage(1); }}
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
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder={tab === 'staff' ? 'Search staff by name, number, department...' : 'Search teachers by name, employee number, specialization...'}
          className="flex-1 min-w-[220px] max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        {tab === 'staff' && (
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Categories</option>
            <option value="teaching">Teaching Staff</option>
            <option value="non_teaching">Non-Teaching Staff</option>
          </select>
        )}
      </div>

      {tab === 'staff' ? (
        <DataTable columns={staffColumns} data={staff} loading={loading} meta={staffMeta} onPageChange={setPage} emptyTitle="No staff members found" />
      ) : (
        <DataTable columns={teacherColumns} data={teachers} loading={loading} meta={teacherMeta} onPageChange={setPage} emptyTitle="No teachers found" />
      )}

      <Modal open={createOpen} title="Register Staff Member" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required placeholder="First Name *" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required placeholder="Last Name *" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required type="email" placeholder="Work Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required type="password" minLength={8} placeholder="Initial Password *" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select
              value={form.staff_category}
              onChange={(e) => setForm({ ...form, staff_category: e.target.value as 'teaching' | 'non_teaching' })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="teaching">Teaching Staff</option>
              <option value="non_teaching">Non-Teaching Staff</option>
            </select>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {roles.filter((r) => r.name !== 'student').map((r) => (
                <option key={r.id} value={r.name}>{r.display_name}</option>
              ))}
            </select>
            <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Department (e.g. Sciences)" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Designation (e.g. Senior Teacher)" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Qualification" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={form.employment_type} onChange={(e) => setForm({ ...form, employment_type: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="full_time">Full Time</option>
              <option value="part_time">Part Time</option>
              <option value="contract">Contract</option>
            </select>
            <input type="date" value={form.hire_date} onChange={(e) => setForm({ ...form, hire_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Saving...' : 'Create Staff'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!assignTeacher} title={`Assign Stream / Subject — ${assignTeacher?.full_name}`} onClose={() => setAssignTeacher(null)} maxWidth="max-w-lg">
        <form onSubmit={handleAssign} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Assign Stream</label>
            <select value={assignForm.stream_id} onChange={(e) => setAssignForm({ ...assignForm, stream_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select stream (optional)</option>
              {allStreams.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
            </select>
          </div>
          {assignForm.stream_id && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={assignForm.is_class_teacher}
                onChange={(e) => setAssignForm({ ...assignForm, is_class_teacher: e.target.checked })}
              />
              Designate as Class Teacher for this stream
            </label>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Assign Subject</label>
            <select value={assignForm.subject_id} onChange={(e) => setAssignForm({ ...assignForm, subject_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select subject (optional)</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAssignTeacher(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting || (!assignForm.stream_id && !assignForm.subject_id)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {submitting ? 'Saving...' : 'Save Assignment'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
