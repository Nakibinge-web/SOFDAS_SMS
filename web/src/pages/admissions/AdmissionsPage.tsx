import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, Eye, FileText, Paperclip, Plus, Search, XCircle } from 'lucide-react';
import { admissionsApi, classesApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { Admission, AdmissionDocument, PaginationMeta, SchoolClass } from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';
import { formatDate } from '../../utils/format';

function formatFileSize(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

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

  const createFormRef = useRef<HTMLFormElement>(null);
  const enrollFormRef = useRef<HTMLFormElement>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [viewAdmission, setViewAdmission] = useState<Admission | null>(null);
  const [enrollTarget, setEnrollTarget] = useState<Admission | null>(null);
  const [enrollStreamId, setEnrollStreamId] = useState('');
  const [enrollCreateAccount, setEnrollCreateAccount] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [openingDocIndex, setOpeningDocIndex] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState<number>(0);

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
      admissionsApi
        .pendingCount()
        .then((res) => setPendingCount(res.data.data.pending_count ?? 0))
        .catch(() => {});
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

  const { validate: validateCreate } = useJqueryValidation(createFormRef, {
    enabled: createOpen,
    rules: {
      first_name: { required: true, maxlength: 100 },
      last_name: { required: true, maxlength: 100 },
      gender: { required: true },
      date_of_birth: { required: true, pastDate: true },
      academic_year: { required: true, minlength: 4, maxlength: 20 },
      email: { email: true },
      phone: { phoneNumber: true },
      guardian_name: { required: true, maxlength: 150 },
      guardian_phone: { required: true, phoneNumber: true },
      guardian_email: { email: true },
      remarks: { maxlength: 1000 },
    },
    messages: {
      first_name: { required: 'Please enter the applicant\'s first name.' },
      last_name: { required: 'Please enter the applicant\'s last name.' },
      date_of_birth: {
        required: 'Please enter the date of birth.',
        pastDate: 'Date of birth must be in the past.',
      },
      academic_year: { required: 'Please enter the academic year.' },
      email: { email: 'Please enter a valid student email address.' },
      guardian_name: { required: 'Please enter the guardian\'s full name.' },
      guardian_phone: {
        required: 'Please enter the guardian\'s phone number.',
        phoneNumber: 'Please enter a valid phone number.',
      },
      guardian_email: { email: 'Please enter a valid guardian email address.' },
    },
  });

  const { validate: validateEnroll } = useJqueryValidation(enrollFormRef, {
    enabled: Boolean(enrollTarget),
    rules: {
      stream_id: { digits: true },
    },
    messages: {
      stream_id: { digits: 'Please select a valid stream.' },
    },
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCreate()) return;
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
      window.dispatchEvent(new Event('sms:admissions-updated'));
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

  const openView = async (a: Admission) => {
    setViewAdmission(a);
    try {
      const { data } = await admissionsApi.get(a.id);
      setViewAdmission(data.data);
    } catch {
      // Keep the row details already shown if refresh fails
    }
  };

  const openEnroll = (a: Admission) => {
    setEnrollTarget(a);
    let defaultStreamId = a.stream_id ? String(a.stream_id) : '';
    if (!defaultStreamId && a.class_id) {
      const targetClass = classes.find((c) => c.id === a.class_id);
      if (targetClass?.streams?.[0]) {
        defaultStreamId = String(targetClass.streams[0].id);
      }
    }
    setEnrollStreamId(defaultStreamId);
    setEnrollCreateAccount(Boolean(a.email));
  };

  const handleApprove = async (a: Admission) => {
    setSubmitting(true);
    try {
      const { data } = await admissionsApi.update(a.id, { status: 'approved' });
      const admNo = data.data.student_admission_number ? ` (${data.data.student_admission_number})` : '';
      toast.success(`${a.full_name} approved and added to Students as active${admNo}.`);
      setViewAdmission(null);
      window.dispatchEvent(new Event('sms:admissions-updated'));
      loadAdmissions();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEnroll() || !enrollTarget) return;
    setSubmitting(true);
    try {
      const { data } = await admissionsApi.enroll(enrollTarget.id, {
        stream_id: enrollStreamId ? Number(enrollStreamId) : null,
        create_user_account: enrollCreateAccount,
      });
      const admNo = data.data.student_admission_number ? ` (${data.data.student_admission_number})` : '';
      toast.success(`${enrollTarget.full_name} enrolled and added to Students as active${admNo}.`);
      setEnrollTarget(null);
      window.dispatchEvent(new Event('sms:admissions-updated'));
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
      window.dispatchEvent(new Event('sms:admissions-updated'));
      loadAdmissions();
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleOpenDocument = async (admissionId: number, doc: AdmissionDocument, download: boolean) => {
    setOpeningDocIndex(doc.index);
    try {
      const res = await admissionsApi.getDocumentBlob(admissionId, doc.index, download);
      const blob = new Blob([res.data], { type: doc.mime_type || res.data.type || 'application/octet-stream' });
      const blobUrl = URL.createObjectURL(blob);

      if (download) {
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = doc.original_name || `${doc.label}`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      } else {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to open document.'));
    } finally {
      setOpeningDocIndex(null);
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
          <p className="text-xs font-mono text-slate-500 flex flex-wrap items-center gap-1.5">
            <span>
              {a.application_number}
              {a.student_admission_number ? ` → ${a.student_admission_number}` : ''}
            </span>
            {a.documents && a.documents.length > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 font-sans text-[10px] font-medium text-blue-700">
                <Paperclip className="h-2.5 w-2.5" /> {a.documents.length}
              </span>
            )}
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
          <button
            type="button"
            onClick={() => openView(a)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-blue-600"
            title="View Admission Details"
          >
            <Eye className="h-3.5 w-3.5" /> View
          </button>
          {hasPermission('admissions.approve') && a.status !== 'enrolled' && a.status !== 'rejected' && (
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
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">Admissions</h1>
            {pendingCount > 0 && (
              <span
                className="inline-flex items-center justify-center rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white shadow-xs"
                title={`${pendingCount} pending admission(s)`}
              >
                {pendingCount} new
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">Review new student admission applications and enroll approved learners into streams.</p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/portal/admission"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4" /> Public Portal
          </a>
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
        <form ref={createFormRef} onSubmit={handleCreate} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <input name="first_name" placeholder="First Name *" value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <input name="last_name" placeholder="Last Name *" value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <select name="gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <input name="date_of_birth" type="date" value={form.date_of_birth} onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <select name="class_id" value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value, stream_id: '' })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="">Target Class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <select name="stream_id" value={form.stream_id} onChange={(e) => setForm({ ...form, stream_id: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                <option value="">Preferred Stream (Optional)</option>
                {selectedFormClass?.streams?.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
            </div>
            <div>
              <input name="previous_school" placeholder="Previous School" value={form.previous_school} onChange={(e) => setForm({ ...form, previous_school: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <input name="academic_year" placeholder="Academic Year (e.g. 2026)" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <input name="email" type="email" placeholder="Student Email (Optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <input name="phone" placeholder="Student Phone (Optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase text-slate-600">Guardian Details *</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <input name="guardian_name" placeholder="Guardian Full Name *" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <input name="guardian_phone" placeholder="Guardian Phone *" value={form.guardian_phone} onChange={(e) => setForm({ ...form, guardian_phone: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <input name="guardian_email" type="email" placeholder="Guardian Email" value={form.guardian_email} onChange={(e) => setForm({ ...form, guardian_email: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" />
              </div>
              <div>
                <select name="guardian_relationship" value={form.guardian_relationship} onChange={(e) => setForm({ ...form, guardian_relationship: e.target.value })} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="mother">Mother</option>
                  <option value="father">Father</option>
                  <option value="guardian">Guardian</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <textarea name="remarks" rows={2} placeholder="Remarks / Notes" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!viewAdmission} title="Admission Application Details" onClose={() => setViewAdmission(null)}>
        {viewAdmission && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{viewAdmission.full_name}</h3>
                <p className="text-xs font-mono text-slate-500">
                  Ref: {viewAdmission.application_number}
                  {viewAdmission.student_admission_number
                    ? ` • Student #: ${viewAdmission.student_admission_number}`
                    : ''}
                </p>
              </div>
              <Badge tone={statusTone(viewAdmission.status)}>
                {viewAdmission.status.replace('_', ' ')}
              </Badge>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Student Information
              </h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Full Name</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.full_name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Gender</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 capitalize">{viewAdmission.gender}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Date of Birth</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{formatDate(viewAdmission.date_of_birth)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Student Phone</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.phone || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Student Email</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.email || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Home Address</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.address || '—'}</dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Academic Placement
              </h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Target Class</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.class_name || 'Unassigned'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Preferred Stream</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.stream_name || 'Not specified'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Academic Year &amp; Term</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {viewAdmission.academic_year}{viewAdmission.term ? ` • ${viewAdmission.term}` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Previous School</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.previous_school || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Application Date</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{formatDate(viewAdmission.application_date)}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Admission / Enrollment Date</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {viewAdmission.admission_date ? formatDate(viewAdmission.admission_date) : '—'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Parent / Guardian Contact
              </h4>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Guardian Name</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.guardian_name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Relationship</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 capitalize">
                    {viewAdmission.guardian_relationship || 'guardian'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Guardian Phone</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.guardian_phone}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Guardian Email</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">{viewAdmission.guardian_email || '—'}</dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Submitted Documents ({viewAdmission.documents?.length ?? 0})
              </h4>
              {viewAdmission.documents && viewAdmission.documents.length > 0 ? (
                <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50 text-xs">
                  {viewAdmission.documents.map((doc) => (
                    <li key={doc.index} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{doc.label}</p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {doc.original_name} • {formatFileSize(doc.size)}
                          </p>
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={openingDocIndex === doc.index}
                          onClick={() => handleOpenDocument(viewAdmission.id, doc, false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 disabled:opacity-50"
                        >
                          <Eye className="h-3.5 w-3.5" /> Open
                        </button>
                        <button
                          type="button"
                          disabled={openingDocIndex === doc.index}
                          onClick={() => handleOpenDocument(viewAdmission.id, doc, true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          title="Download document"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-500">
                  No documents were uploaded with this application.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Remarks &amp; Processing
              </h4>
              <div className="rounded-xl bg-slate-50 p-4 text-xs space-y-2">
                <p className="text-slate-700 whitespace-pre-wrap">
                  {viewAdmission.remarks || 'No additional remarks provided.'}
                </p>
                {viewAdmission.processed_by_name && (
                  <p className="text-slate-500 border-t border-slate-200 pt-2">
                    Processed by: <strong className="text-slate-700">{viewAdmission.processed_by_name}</strong>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
              {hasPermission('admissions.approve') && viewAdmission.status !== 'enrolled' && viewAdmission.status !== 'rejected' && (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      const target = viewAdmission;
                      setViewAdmission(null);
                      await handleReject(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" /> Reject
                  </button>
                  {viewAdmission.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleApprove(viewAdmission)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      const target = viewAdmission;
                      setViewAdmission(null);
                      openEnroll(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve &amp; Enroll
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setViewAdmission(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!enrollTarget} title={`Approve & Enroll — ${enrollTarget?.full_name}`} onClose={() => setEnrollTarget(null)} maxWidth="max-w-lg">
        <form ref={enrollFormRef} onSubmit={handleEnroll} noValidate className="space-y-4">
          <p className="text-xs text-slate-600">
            Enrolling creates an active student record with an automatic admission number and links it to application <span className="font-mono font-semibold">{enrollTarget?.application_number}</span>.
          </p>
          <div>
            <label htmlFor="enroll-stream-id" className="block text-xs font-medium text-slate-700 mb-1">Assign Stream</label>
            <select id="enroll-stream-id" name="stream_id" value={enrollStreamId} onChange={(e) => setEnrollStreamId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">Select stream (optional)</option>
              {allStreams.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
            </select>
          </div>
          {enrollTarget?.email && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input name="create_user_account" type="checkbox" checked={enrollCreateAccount} onChange={(e) => setEnrollCreateAccount(e.target.checked)} />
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
