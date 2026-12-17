import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Search, XCircle } from 'lucide-react';
import { admissionsApi, classesApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { Admission, PaginationMeta, SchoolClass } from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { formatDate } from '../../utils/format';

export function AdmissionsPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();

  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | undefined>();
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [enrollTarget, setEnrollTarget] = useState<Admission | null>(null);
  const [enrollStreamId, setEnrollStreamId] = useState('');
  const [enrollCreateAccount, setEnrollCreateAccount] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    gender: 'female',
    date_of_birth: '',
    email: '',
    phone: '',
    address: '',
    previous_school: '',
    class_id: '',
    stream_id: '',
    guardian_name: '',
    guardian_phone: '',
    guardian_email: '',
    guardian_relationship: 'guardian',
    academic_year: String(new Date().getFullYear()),
    term: 'Term 1',
    remarks: '',
  });

  const loadAdmissions = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await admissionsApi.list({
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        page,
      });
      setAdmissions(data.data);
      setMeta(data.meta);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page, toast]);

  useEffect(() => {
    loadAdmissions();
  }, [loadAdmissions]);

  useEffect(() => {
    classesApi.list().then((r) => setClasses(r.data.data)).catch(() => {});
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await admissionsApi.create({
        ...form,
        class_id: form.class_id ? Number(form.class_id) : null,
        stream_id: form.stream_id ? Number(form.stream_id) : null,
        email: form.email || null,
        phone: form.phone || null,
        guardian_email: form.guardian_email || null,
      });
      toast.success('Admission application created.');
      setCreateOpen(false);
      setForm({
        first_name: '',
        last_name: '',
        gender: 'female',
        date_of_birth: '',
        email: '',
        phone: '',
        address: '',
        previous_school: '',
        class_id: '',
        stream_id: '',
        guardian_name: '',
        guardian_phone: '',
        guardian_email: '',
        guardian_relationship: 'guardian',
        academic_year: String(new Date().getFullYear()),
        term: 'Term 1',
        remarks: '',
      });
      loadAdmissions();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openEnroll = (a: Admission) => {
    setEnrollTarget(a);
    setEnrollStreamId(a.stream_id ? String(a.stream_id) : '');
    setEnrollCreateAccount(Boolean(a.email));
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollTarget) return;
    setSubmitting(true);
    try {
      await admissionsApi.enroll(enrollTarget.id, {
        stream_id: enrollStreamId ? Number(enrollStreamId) : null,
        create_user_account: enrollCreateAccount,
      });
      toast.success(`${enrollTarget.full_name} approved and enrolled as a student.`);
      setEnrollTarget(null);
      loadAdmissions();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async (a: Admission) => {
    try {
      await admissionsApi.update(a.id, { status: 'rejected' });
      toast.success(`Application ${a.application_number} marked as rejected.`);
      loadAdmissions();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const selectedFormClass = classes.find((c) => String(c.id) === form.class_id);
  const allStreams = classes.flatMap((c) =>
    (c.streams ?? []).map((st) => ({ id: st.id, label: `${c.name} — ${st.name}` }))
  );

  const columns: Column<Admission>[] = [
    {
      key: 'applicant',
      header: 'Applicant',
      render: (a) => (
        <div>
          <p className="font-semibold text-slate-900">{a.full_name}</p>
          <p className="text-xs font-mono text-slate-500">
            {a.application_number}
            {a.student_admission_number ? ` → ${a.student_admission_number}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Class / Stream',
      render: (a) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">
            {a.class_name || 'Unassigned'}{a.stream_name ? ` (${a.stream_name})` : ''}
          </p>
          <p className="text-slate-500">{a.academic_year}{a.term ? ` • ${a.term}` : ''}</p>
        </div>
      ),
    },
    {
      key: 'guardian',
      header: 'Guardian',
      render: (a) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{a.guardian_name}</p>
          <p className="text-slate-500">{a.guardian_phone}</p>
        </div>
      ),
    },
    { key: 'date', header: 'Applied', render: (a) => <span className="text-xs text-slate-600">{formatDate(a.application_date)}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (a) => <Badge tone={statusTone(a.status)}>{a.status.replace('_', ' ')}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (a) => (
        <div className="inline-flex items-center gap-1.5">
          {hasPermission('admissions.approve') && !a.student_id && a.status !== 'rejected' && (
            <>
              <button
                type="button"
                onClick={() => openEnroll(a)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                title="Approve & Enroll"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Enroll
              </button>
              <button
                type="button"
                onClick={() => handleReject(a)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="Reject Application"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admissions</h1>
          <p className="text-sm text-slate-500">Review new student admission applications and enroll approved learners into streams.</p>
        </div>
        {hasPermission('admissions.create') && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> New Application
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search by applicant name, application #, guardian..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="under_review">Under Review</option>
          <option value="approved">Approved</option>
          <option value="enrolled">Enrolled</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      <DataTable
        columns={columns}
        data={admissions}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No admission applications"
        emptyDescription="Submit a new admission application to begin onboarding a student."
      />

      <Modal open={createOpen} title="New Admission Application" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input required placeholder="First Name *" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input required placeholder="Last Name *" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
            <input required type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value, stream_id: '' })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Target Class</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={form.stream_id} onChange={(e) => setForm({ ...form, stream_id: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Preferred Stream (Optional)</option>
              {selectedFormClass?.streams?.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
            </select>
            <input placeholder="Previous School" value={form.previous_school} onChange={(e) => setForm({ ...form, previous_school: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Academic Year (e.g. 2026)" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input type="email" placeholder="Student Email (Optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input placeholder="Student Phone (Optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase text-slate-600">Guardian Details *</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required placeholder="Guardian Full Name *" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              <input required placeholder="Guardian Phone *" value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              <input type="email" placeholder="Guardian Email" value={form.guardian_email} onChange={(e) => setForm({ ...form, guardian_email: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              <select value={form.guardian_relationship} onChange={(e) => setForm({ ...form, guardian_relationship: e.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                <option value="mother">Mother</option>
                <option value="father">Father</option>
                <option value="guardian">Guardian</option>
              </select>
            </div>
          </div>

          <textarea rows={2} placeholder="Remarks / Notes" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!enrollTarget} title={`Approve & Enroll — ${enrollTarget?.full_name}`} onClose={() => setEnrollTarget(null)} maxWidth="max-w-lg">
        <form onSubmit={handleEnroll} className="space-y-4">
          <p className="text-xs text-slate-600">
            Enrolling creates an active student record with an automatic admission number and links it to application <span className="font-mono font-semibold">{enrollTarget?.application_number}</span>.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Assign Stream</label>
            <select value={enrollStreamId} onChange={(e) => setEnrollStreamId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select stream (optional)</option>
              {allStreams.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
            </select>
          </div>
          {enrollTarget?.email && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={enrollCreateAccount} onChange={(e) => setEnrollCreateAccount(e.target.checked)} />
              Create student login account for {enrollTarget.email}
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEnrollTarget(null)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
              {submitting ? 'Enrolling...' : 'Approve & Enroll'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
