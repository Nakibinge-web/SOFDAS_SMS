import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { subjectsApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { Subject } from '../../types';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { EmptyState } from '../../components/EmptyState';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';

export function SubjectsPage() {
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission(['subjects.manage', 'academic.manage']);
  const toast = useToast();

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const subjectFormRef = useRef<HTMLFormElement>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Subject | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    code: '',
    department: '',
    pass_mark: '50',
    is_compulsory: true,
    description: '',
    status: 'active' as 'active' | 'inactive',
  });

  const loadSubjects = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await subjectsApi.list({ search: debouncedSearch || undefined });
      setSubjects(data.data);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, toast]);

  useEffect(() => {
    loadSubjects();
  }, [loadSubjects]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      code: '',
      department: '',
      pass_mark: '50',
      is_compulsory: true,
      description: '',
      status: 'active',
    });
    setFormOpen(true);
  };

  const openEdit = (s: Subject) => {
    setEditing(s);
    setForm({
      name: s.name,
      code: s.code,
      department: s.department || '',
      pass_mark: String(s.pass_mark ?? '50'),
      is_compulsory: Boolean(s.is_compulsory),
      description: s.description || '',
      status: s.status || 'active',
    });
    setFormOpen(true);
  };

  const { validate: validateSubject } = useJqueryValidation(subjectFormRef, {
    enabled: formOpen,
    rules: {
      name: { required: true, maxlength: 120 },
      code: { required: true, codeFormat: true, maxlength: 30 },
      department: { maxlength: 100 },
      pass_mark: { required: true, number: true, min: 0, max: 100 },
      description: { maxlength: 500 },
    },
    messages: {
      name: { required: 'Please enter a subject name.' },
      code: { required: 'Please enter a subject code.' },
      pass_mark: {
        required: 'Please enter a pass mark.',
        number: 'Pass mark must be a valid number.',
        min: 'Pass mark cannot be less than 0.',
        max: 'Pass mark cannot exceed 100.',
      },
    },
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateSubject()) return;
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        code: form.code,
        department: form.department || null,
        pass_mark: Number(form.pass_mark) || 50,
        is_compulsory: form.is_compulsory,
        description: form.description || null,
        status: form.status,
      };
      if (editing) {
        await subjectsApi.update(editing.id, payload);
        toast.success('Subject updated.');
      } else {
        await subjectsApi.create(payload);
        toast.success('Subject created.');
      }
      setFormOpen(false);
      loadSubjects();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setSubmitting(true);
    try {
      await subjectsApi.remove(confirmDelete.id);
      toast.success('Subject deleted.');
      setConfirmDelete(null);
      loadSubjects();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const departments = Array.from(
    new Set(subjects.map((s) => s.department).filter((d): d is string => Boolean(d)))
  ).sort();

  const filteredSubjects = departmentFilter
    ? subjects.filter((s) => s.department === departmentFilter)
    : subjects;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Subjects</h1>
          <p className="text-sm text-slate-500">
            All school subjects ({filteredSubjects.length}) — manage departments, pass marks, and core/elective status.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add Subject
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subjects by name, code, or department..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Departments</option>
          {departments.map((dept) => (
            <option key={dept} value={dept}>{dept}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading subjects..." />
      ) : filteredSubjects.length === 0 ? (
        <EmptyState
          title="No subjects found"
          description="Add your school subjects to assign them to students and teachers."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSubjects.map((sub) => (
            <div key={sub.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-blue-200 transition-colors">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900 leading-snug">{sub.name}</h3>
                      <p className="text-xs font-mono text-slate-500">
                        {sub.code}{sub.department ? ` • ${sub.department}` : ''}
                      </p>
                    </div>
                  </div>
                  <Badge tone={sub.is_compulsory ? 'emerald' : 'amber'}>
                    {sub.is_compulsory ? 'Core' : 'Elective'}
                  </Badge>
                </div>

                {sub.description && (
                  <p className="text-xs text-slate-600 line-clamp-2">{sub.description}</p>
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center gap-3">
                  <span>Pass: <strong className="text-slate-800">{sub.pass_mark}%</strong></span>
                  <span>{sub.students_count ?? 0} students</span>
                  <span>{sub.teachers_count ?? 0} teachers</span>
                </div>
                <div className="flex items-center gap-1">
                  {sub.status && sub.status !== 'active' && <Badge tone={statusTone(sub.status)}>{sub.status}</Badge>}
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(sub)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                        title="Edit Subject"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(sub)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete Subject"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={formOpen} title={editing ? 'Edit Subject' : 'Add Subject'} onClose={() => setFormOpen(false)} maxWidth="max-w-lg">
        <form ref={subjectFormRef} onSubmit={handleSave} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="subject-name" className="block text-xs font-medium text-slate-700 mb-1">Subject Name *</label>
              <input id="subject-name" name="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Mathematics" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="subject-code" className="block text-xs font-medium text-slate-700 mb-1">Subject Code *</label>
              <input id="subject-code" name="code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="e.g. MTH101" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="subject-department" className="block text-xs font-medium text-slate-700 mb-1">Department</label>
              <input id="subject-department" name="department" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} placeholder="e.g. Sciences" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="subject-pass-mark" className="block text-xs font-medium text-slate-700 mb-1">Pass Mark (%) *</label>
              <input id="subject-pass-mark" name="pass_mark" type="number" min={0} max={100} value={form.pass_mark} onChange={(e) => setForm({ ...form, pass_mark: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label htmlFor="subject-status" className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select id="subject-status" name="status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              name="is_compulsory"
              type="checkbox"
              checked={form.is_compulsory}
              onChange={(e) => setForm({ ...form, is_compulsory: e.target.checked })}
            />
            Compulsory (Core) Subject
          </label>

          <div>
            <label htmlFor="subject-description" className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea id="subject-description" name="description" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Subject'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete Subject"
        message={`Delete "${confirmDelete?.name}" (${confirmDelete?.code})?`}
        confirmLabel="Delete"
        destructive
        loading={submitting}
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
