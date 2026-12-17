import React, { useCallback, useEffect, useState } from 'react';
import { Layers, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { classesApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { SchoolClass } from '../../types';
import { Badge } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { EmptyState } from '../../components/EmptyState';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';

export function ClassesPage() {
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission(['classes.manage', 'streams.manage', 'academic.manage']);
  const toast = useToast();

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolClass | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SchoolClass | null>(null);

  const [classForm, setClassForm] = useState({
    name: '',
    code: '',
    level: '1',
    capacity: '45',
    description: '',
  });

  const [streamDrafts, setStreamDrafts] = useState<Record<number, { name: string; room: string; capacity: string }>>({});

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await classesApi.list();
      setClasses(data.data);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const openCreate = () => {
    setEditing(null);
    setClassForm({ name: '', code: '', level: '1', capacity: '45', description: '' });
    setFormOpen(true);
  };

  const openEdit = (cls: SchoolClass) => {
    setEditing(cls);
    setClassForm({
      name: cls.name,
      code: cls.code,
      level: String(cls.level),
      capacity: cls.capacity ? String(cls.capacity) : '',
      description: cls.description || '',
    });
    setFormOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: classForm.name,
        code: classForm.code,
        level: Number(classForm.level) || 1,
        capacity: classForm.capacity ? Number(classForm.capacity) : null,
        description: classForm.description || null,
      };
      if (editing) {
        await classesApi.update(editing.id, payload);
        toast.success('Class updated.');
      } else {
        await classesApi.create(payload);
        toast.success('Class created.');
      }
      setFormOpen(false);
      loadClasses();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClass = async () => {
    if (!confirmDelete) return;
    setSubmitting(true);
    try {
      await classesApi.remove(confirmDelete.id);
      toast.success('Class deleted.');
      setConfirmDelete(null);
      loadClasses();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddStream = async (classId: number) => {
    const draft = streamDrafts[classId];
    const name = draft?.name?.trim();
    if (!name) return;
    try {
      await classesApi.addStream(classId, {
        name,
        room: draft?.room?.trim() || undefined,
        capacity: draft?.capacity ? Number(draft.capacity) : undefined,
      });
      setStreamDrafts((prev) => ({ ...prev, [classId]: { name: '', room: '', capacity: '' } }));
      toast.success(`Stream "${name}" added.`);
      loadClasses();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleDeleteStream = async (streamId: number) => {
    try {
      await classesApi.deleteStream(streamId);
      toast.success('Stream removed.');
      loadClasses();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Classes &amp; Streams</h1>
          <p className="text-sm text-slate-500">Organize classes and their streams (each class connects one-to-many with streams).</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Add Class
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading classes..." />
      ) : classes.length === 0 ? (
        <EmptyState
          title="No classes configured"
          description="Create your first class and add streams to place students."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {classes.map((cls) => {
            const draft = streamDrafts[cls.id] ?? { name: '', room: '', capacity: '' };
            return (
              <div key={cls.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                      <Layers className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{cls.name}</h3>
                      <p className="text-xs text-slate-500 font-mono">
                        Code: {cls.code} • Level {cls.level}
                        {cls.capacity ? ` • Cap: ${cls.capacity}` : ''}
                      </p>
                      {cls.description && <p className="mt-1 text-xs text-slate-600">{cls.description}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="blue">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" /> {cls.students_count ?? 0}
                      </span>
                    </Badge>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEdit(cls)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                          title="Edit Class"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(cls)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete Class"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-3 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Streams ({cls.streams?.length ?? 0})
                  </p>
                  {cls.streams?.length ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {cls.streams.map((st) => (
                        <div key={st.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
                          <div>
                            <p className="font-semibold text-slate-800">{st.name}</p>
                            <p className="text-[11px] text-slate-500">
                              {st.room || st.code || 'Stream'} • {st.students_count ?? 0} students
                              {st.capacity ? ` / ${st.capacity}` : ''}
                            </p>
                          </div>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => handleDeleteStream(st.id)}
                              className="rounded p-1 text-slate-400 hover:text-rose-600"
                              title="Remove Stream"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No streams added yet.</p>
                  )}

                  {canManage && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        placeholder="Stream name (e.g. North)"
                        value={draft.name}
                        onChange={(e) => setStreamDrafts((p) => ({ ...p, [cls.id]: { ...draft, name: e.target.value } }))}
                        className="flex-1 min-w-[140px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Room"
                        value={draft.room}
                        onChange={(e) => setStreamDrafts((p) => ({ ...p, [cls.id]: { ...draft, room: e.target.value } }))}
                        className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        placeholder="Cap"
                        value={draft.capacity}
                        onChange={(e) => setStreamDrafts((p) => ({ ...p, [cls.id]: { ...draft, capacity: e.target.value } }))}
                        className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddStream(cls.id)}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        + Stream
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={formOpen} title={editing ? 'Edit Class' : 'Create Class'} onClose={() => setFormOpen(false)} maxWidth="max-w-lg">
        <form onSubmit={handleSaveClass} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Class Name *</label>
              <input required value={classForm.name} onChange={(e) => setClassForm({ ...classForm, name: e.target.value })} placeholder="e.g. Grade 3 or Senior 2" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Code *</label>
              <input required value={classForm.code} onChange={(e) => setClassForm({ ...classForm, code: e.target.value })} placeholder="e.g. G3" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Level</label>
              <input type="number" min={1} value={classForm.level} onChange={(e) => setClassForm({ ...classForm, level: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Capacity</label>
              <input type="number" min={1} value={classForm.capacity} onChange={(e) => setClassForm({ ...classForm, capacity: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea rows={2} value={classForm.description} onChange={(e) => setClassForm({ ...classForm, description: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Create Class'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete Class"
        message={`Delete "${confirmDelete?.name}" and its streams? Students in those streams will become unassigned.`}
        confirmLabel="Delete"
        destructive
        loading={submitting}
        onConfirm={handleDeleteClass}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
