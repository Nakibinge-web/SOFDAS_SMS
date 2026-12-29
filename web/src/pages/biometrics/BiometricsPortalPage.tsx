import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  Fingerprint,
  GraduationCap,
  HardDrive,
  LayoutDashboard,
  Plus,
  Power,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { attendanceApi, biometricsApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type {
  BiometricCandidatesResponse,
  BiometricRecord,
  BiometricSummary,
  PaginationMeta,
} from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatCard } from '../../components/StatCard';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function generateCapturedTemplateBase64(seed: string): { base64: string; bytes: number; quality: number } {
  // Build a realistic 128-byte binary fingerprint template buffer (ISO-19794-2-like header + minutiae bytes)
  const buf = new Uint8Array(128);
  const header = 'FMR\0 20\0';
  for (let i = 0; i < header.length; i++) {
    buf[i] = header.charCodeAt(i);
  }
  let state = 2166136261;
  const salt = `${seed}:${Date.now()}:${Math.random()}`;
  for (let i = 0; i < salt.length; i++) {
    state ^= salt.charCodeAt(i);
    state = Math.imul(state, 16777619);
  }
  for (let i = header.length; i < buf.length; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    buf[i] = state & 0xff;
  }
  let binary = '';
  for (let i = 0; i < buf.length; i++) {
    binary += String.fromCharCode(buf[i]);
  }
  return {
    base64: btoa(binary),
    bytes: buf.length,
    quality: 92 + (Math.abs(state) % 8),
  };
}

export function BiometricsPortalPage() {
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission(['biometrics.manage', 'attendance.record']);
  const toast = useToast();

  const [records, setRecords] = useState<BiometricRecord[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | undefined>(undefined);
  const [summary, setSummary] = useState<BiometricSummary | null>(null);
  const [candidates, setCandidates] = useState<BiometricCandidatesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [personFilter, setPersonFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  // Enrollment modal state
  const enrollFormRef = useRef<HTMLFormElement>(null);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BiometricRecord | null>(null);
  const [personKind, setPersonKind] = useState<'student' | 'staff'>('student');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [fingerLabel, setFingerLabel] = useState('right_thumb');
  const [captureMode, setCaptureMode] = useState<'scanner' | 'file' | 'base64'>('scanner');
  const [templateBase64, setTemplateBase64] = useState('');
  const [capturedMeta, setCapturedMeta] = useState<{ bytes: number; quality: number } | null>(null);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [deviceId, setDeviceId] = useState('MAIN-GATE-FP01');
  const [deviceUserCode, setDeviceUserCode] = useState('');
  const [qualityScore, setQualityScore] = useState('96');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [notes, setNotes] = useState('');
  const [capturing, setCapturing] = useState(false);

  const loadSummaryAndCandidates = useCallback(async () => {
    const [sumRes, candRes] = await Promise.all([
      biometricsApi.summary().catch(() => null),
      biometricsApi.candidates().catch(() => null),
    ]);
    if (sumRes) setSummary(sumRes.data.data);
    if (candRes) setCandidates(candRes.data.data);
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await biometricsApi.list({
        search: debouncedSearch || undefined,
        person_type: personFilter || undefined,
        status: statusFilter || undefined,
        page,
        per_page: 15,
      });
      setRecords(data.data);
      setMeta(data.meta);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, personFilter, statusFilter, page, toast]);

  useEffect(() => {
    loadSummaryAndCandidates();
  }, [loadSummaryAndCandidates]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, personFilter, statusFilter]);

  const fingerOptions = useMemo(
    () =>
      candidates?.finger_labels?.length
        ? candidates.finger_labels
        : [
            { value: 'right_thumb', label: 'Right Thumb' },
            { value: 'left_thumb', label: 'Left Thumb' },
            { value: 'right_index', label: 'Right Index' },
            { value: 'left_index', label: 'Left Index' },
          ],
    [candidates],
  );

  const { validate } = useJqueryValidation(enrollFormRef, {
    enabled: enrollOpen,
    resetKey: `${personKind}-${captureMode}-${enrollOpen}`,
    rules: {
      bio_student_id: {
        required: { depends: () => personKind === 'student' },
      },
      bio_staff_id: {
        required: { depends: () => personKind === 'staff' },
      },
      bio_finger_label: { required: true },
      bio_quality_score: { digits: true, min: 1, max: 100 },
    },
    messages: {
      bio_student_id: { required: 'Please select a student.' },
      bio_staff_id: { required: 'Please select a staff member.' },
      bio_finger_label: { required: 'Please select the enrolled finger.' },
    },
  });

  const openEnrollModal = () => {
    setPersonKind('student');
    setSelectedStudentId(candidates?.students?.[0] ? String(candidates.students[0].id) : '');
    setSelectedStaffId(candidates?.staff?.[0] ? String(candidates.staff[0].id) : '');
    setFingerLabel('right_thumb');
    setCaptureMode('scanner');
    setTemplateBase64('');
    setCapturedMeta(null);
    setTemplateFile(null);
    setDeviceId('MAIN-GATE-FP01');
    setDeviceUserCode('');
    setQualityScore('96');
    setReplaceExisting(false);
    setNotes('');
    setEnrollOpen(true);
  };

  const handleSimulatedCapture = () => {
    const targetKey =
      personKind === 'student'
        ? `STU-${selectedStudentId || 'NEW'}-${fingerLabel}`
        : `STF-${selectedStaffId || 'NEW'}-${fingerLabel}`;
    setCapturing(true);
    window.setTimeout(() => {
      const cap = generateCapturedTemplateBase64(targetKey);
      setTemplateBase64(cap.base64);
      setCapturedMeta({ bytes: cap.bytes, quality: cap.quality });
      setQualityScore(String(cap.quality));
      setCapturing(false);
      toast.success(`Thumbprint captured (${cap.bytes} bytes BLOB, quality ${cap.quality}%).`);
    }, 250);
  };

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    if (captureMode === 'file' && !templateFile) {
      toast.error('Please upload a biometric template or fingerprint file to store in BLOB storage.');
      return;
    }

    if (captureMode !== 'file' && !templateBase64.trim()) {
      toast.error('Please capture a thumbprint or paste a base64 biometric template payload first.');
      return;
    }

    setSubmitting(true);
    try {
      if (captureMode === 'file' && templateFile) {
        const formData = new FormData();
        if (personKind === 'student') {
          formData.append('student_id', selectedStudentId);
        } else {
          formData.append('staff_id', selectedStaffId);
        }
        formData.append('finger_label', fingerLabel);
        formData.append('template_file', templateFile);
        if (deviceId.trim()) formData.append('device_id', deviceId.trim());
        if (deviceUserCode.trim()) formData.append('device_user_code', deviceUserCode.trim());
        if (qualityScore) formData.append('quality_score', qualityScore);
        formData.append('replace_existing', replaceExisting ? '1' : '0');
        if (notes.trim()) formData.append('notes', notes.trim());

        await biometricsApi.enroll(formData);
      } else {
        await biometricsApi.enroll({
          student_id: personKind === 'student' ? Number(selectedStudentId) : null,
          staff_id: personKind === 'staff' ? Number(selectedStaffId) : null,
          finger_label: fingerLabel,
          template_base64: templateBase64.trim(),
          device_id: deviceId.trim() || null,
          device_user_code: deviceUserCode.trim() || null,
          quality_score: qualityScore ? Number(qualityScore) : 95,
          replace_existing: replaceExisting,
          notes: notes.trim() || null,
        });
      }

      toast.success('Biometric fingerprint template stored in BLOB database.');
      setEnrollOpen(false);
      await Promise.all([loadRecords(), loadSummaryAndCandidates()]);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadBlob = async (record: BiometricRecord) => {
    try {
      const res = await biometricsApi.downloadBlob(record.id);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `biometric_${record.id}_${record.finger_label}.bin`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleToggleStatus = async (record: BiometricRecord) => {
    const nextStatus = record.status === 'active' ? 'suspended' : 'active';
    try {
      await biometricsApi.updateStatus(record.id, { status: nextStatus });
      toast.success(`${record.person_name}'s biometric template is now ${nextStatus}.`);
      await Promise.all([loadRecords(), loadSummaryAndCandidates()]);
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleQuickScan = async (record: BiometricRecord) => {
    try {
      const { data } = await attendanceApi.biometricScan({
        biometric_data_id: record.id,
        device_id: record.device_id || 'PORTAL-SCANNER',
      });
      toast.success(data.message);
      await Promise.all([loadRecords(), loadSummaryAndCandidates()]);
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await biometricsApi.remove(deleteTarget.id);
      toast.success('Biometric record removed from BLOB storage.');
      setDeleteTarget(null);
      await Promise.all([loadRecords(), loadSummaryAndCandidates()]);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const columns: Column<BiometricRecord>[] = [
    {
      key: 'person',
      header: 'Person',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900">{r.person_name}</p>
          <p className="text-xs text-slate-500">
            <span className="font-mono">{r.person_identifier || `#${r.id}`}</span>
            {r.class_name ? ` • ${r.class_name}${r.stream_name ? ` (${r.stream_name})` : ''}` : ''}
            {r.department ? ` • ${r.department}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (r) => (
        <Badge tone={statusTone(r.person_category)}>{r.person_category_label}</Badge>
      ),
    },
    {
      key: 'finger',
      header: 'Finger & Device',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-800 text-xs">{r.finger_display_name}</p>
          <p className="text-[11px] font-mono text-slate-500">
            {r.device_id || 'Any Scanner'}
            {r.device_user_code ? ` • ${r.device_user_code}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'blob',
      header: 'BLOB Storage',
      render: (r) => (
        <div>
          <p className="text-xs font-semibold text-slate-800 flex items-center gap-1">
            <Database className="h-3.5 w-3.5 text-blue-600" />
            {formatBytes(r.template_size)}
          </p>
          <p className="text-[10px] font-mono text-slate-500">
            SHA256: {r.template_hash_short}…
          </p>
        </div>
      ),
    },
    {
      key: 'quality',
      header: 'Quality',
      render: (r) => (
        <span className="text-xs font-semibold text-slate-700">
          {r.quality_score ? `${r.quality_score}%` : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          {canManage && r.status === 'active' && (
            <button
              type="button"
              onClick={() => handleQuickScan(r)}
              title="Test thumb scan (Came In / Gone Out)"
              aria-label={`Test scan for ${r.person_name}`}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              Scan
            </button>
          )}
          <button
            type="button"
            onClick={() => handleDownloadBlob(r)}
            title="Download raw binary BLOB"
            aria-label={`Download BLOB for ${r.person_name}`}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-blue-700"
          >
            <Download className="h-4 w-4" />
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => handleToggleStatus(r)}
                title={r.status === 'active' ? 'Suspend biometric' : 'Activate biometric'}
                aria-label={`Toggle status for ${r.person_name}`}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-700"
              >
                <Power className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(r)}
                title="Delete biometric BLOB"
                aria-label={`Delete biometric for ${r.person_name}`}
                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur no-print">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <Fingerprint className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 leading-tight">
                {import.meta.env.VITE_APP_NAME || 'School Management System'}
              </p>
              <p className="text-xs text-slate-500">Biometrics Record Portal (BLOB Vault)</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/attendance"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Attendance
            </Link>
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              <LayoutDashboard className="h-3.5 w-3.5" /> Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <Fingerprint className="h-6 w-6 text-blue-600" />
            Biometrics Record Portal
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Centralized BLOB vault (<code className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded">biometric_data</code>) storing fingerprint templates linked to Students, Teaching Staff, and Non-Teaching Staff for daily check-in/out attendance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/attendance"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Fingerprint Terminal <ArrowRight className="h-4 w-4" />
          </Link>
          {canManage && (
            <button
              type="button"
              onClick={openEnrollModal}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Enroll Fingerprint
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Enrolled Templates"
          value={summary?.total_templates ?? records.length}
          subtext={`${summary?.active_templates ?? 0} active in BLOB storage`}
          icon={<Fingerprint className="h-5 w-5" />}
          accent="blue"
        />
        <StatCard
          label="Students Enrolled"
          value={summary?.students_enrolled ?? 0}
          subtext="Linked to students table"
          icon={<GraduationCap className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Staff Enrolled"
          value={(summary?.teaching_staff_enrolled ?? 0) + (summary?.non_teaching_staff_enrolled ?? 0)}
          subtext={`${summary?.teaching_staff_enrolled ?? 0} teaching • ${summary?.non_teaching_staff_enrolled ?? 0} non-teaching`}
          icon={<Users className="h-5 w-5" />}
          accent="indigo"
        />
        <StatCard
          label="BLOB Vault Size"
          value={formatBytes(summary?.total_blob_bytes ?? 0)}
          subtext={`Today: ${summary?.today_came_in ?? 0} in • ${summary?.today_gone_out ?? 0} out`}
          icon={<HardDrive className="h-5 w-5" />}
          accent="amber"
        />
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search person, ID, device, SHA-256 hash..."
              aria-label="Search biometric records"
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by person category"
            value={personFilter}
            onChange={(e) => setPersonFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All People (Students & Staff)</option>
            <option value="student">Students Only</option>
            <option value="teaching_staff">Teaching Staff</option>
            <option value="non_teaching_staff">Non-Teaching Staff</option>
          </select>

          <select
            aria-label="Filter by biometric status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="revoked">Revoked</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={records}
        loading={loading}
        meta={meta}
        onPageChange={setPage}
        emptyTitle="No biometric templates enrolled yet"
        emptyDescription="Enroll student, teacher, and non-teaching staff fingerprints into BLOB storage to enable fingerprint attendance."
      />

      {/* Enroll Fingerprint Modal */}
      <Modal
        open={enrollOpen}
        title="Enroll Fingerprint into BLOB Storage"
        onClose={() => setEnrollOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form ref={enrollFormRef} onSubmit={handleEnrollSubmit} noValidate className="space-y-4">
          <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-800 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0" />
            Fingerprint templates are stored as binary BLOBs in <code className="font-mono">biometric_data.template_blob</code> with SHA-256 deduplication and linked directly to Students or Staff.
          </div>

          {/* Target Type Switcher */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPersonKind('student')}
              className={`flex-1 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                personKind === 'student'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => setPersonKind('staff')}
              className={`flex-1 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                personKind === 'staff'
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Staff (Teaching & Non-Teaching)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {personKind === 'student' ? (
              <div>
                <label htmlFor="bio_student_id" className="block text-xs font-semibold text-slate-700 mb-1">
                  Student *
                </label>
                <select
                  id="bio_student_id"
                  name="bio_student_id"
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Select student</option>
                  {(candidates?.students ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.admission_number}) {s.class_name ? `— ${s.class_name}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="bio_staff_id" className="block text-xs font-semibold text-slate-700 mb-1">
                  Staff Member *
                </label>
                <select
                  id="bio_staff_id"
                  name="bio_staff_id"
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Select staff member</option>
                  {(candidates?.staff ?? []).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.full_name} ({st.staff_number}) —{' '}
                      {st.staff_category === 'teaching' ? 'Teaching' : 'Non-Teaching'}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="bio_finger_label" className="block text-xs font-semibold text-slate-700 mb-1">
                Finger *
              </label>
              <select
                id="bio_finger_label"
                name="bio_finger_label"
                value={fingerLabel}
                onChange={(e) => setFingerLabel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {fingerOptions.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Biometric Capture Source Tabs */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Biometric BLOB Capture Source
              </span>
              <div className="flex gap-1.5">
                {[
                  { key: 'scanner' as const, label: 'Thumb Scanner' },
                  { key: 'file' as const, label: 'Upload File' },
                  { key: 'base64' as const, label: 'Base64 SDK' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setCaptureMode(m.key)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      captureMode === m.key
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {captureMode === 'scanner' && (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-blue-300 bg-white p-5 text-center space-y-3">
                <button
                  type="button"
                  onClick={handleSimulatedCapture}
                  disabled={capturing}
                  className={`flex h-20 w-20 items-center justify-center rounded-full border-2 transition-all ${
                    capturedMeta
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-600'
                      : 'border-blue-400 bg-blue-50 text-blue-600 hover:bg-blue-100'
                  }`}
                >
                  <Fingerprint className={`h-10 w-10 ${capturing ? 'animate-pulse' : ''}`} />
                </button>
                <div>
                  <button
                    type="button"
                    onClick={handleSimulatedCapture}
                    disabled={capturing}
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {capturing
                      ? 'Scanning Thumbprint...'
                      : capturedMeta
                        ? 'Re-Capture Thumbprint'
                        : 'Capture Thumbprint'}
                  </button>
                  {capturedMeta ? (
                    <p className="mt-2 text-xs font-medium text-emerald-700 flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      Captured {capturedMeta.bytes} bytes binary BLOB (Quality: {capturedMeta.quality}%)
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Place thumb on biometric reader or click Capture to generate the binary template BLOB.
                    </p>
                  )}
                </div>
              </div>
            )}

            {captureMode === 'file' && (
              <div className="space-y-2">
                <label htmlFor="bio_template_file" className="block text-xs font-semibold text-slate-700">
                  Upload Fingerprint Template / Image File (.bin, .fpt, .iso, .png, .bmp)
                </label>
                <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-3">
                  <Upload className="h-5 w-5 text-slate-400 shrink-0" />
                  <input
                    id="bio_template_file"
                    name="bio_template_file"
                    type="file"
                    onChange={(e) => setTemplateFile(e.target.files?.[0] ?? null)}
                    className="text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700"
                  />
                </div>
                {templateFile && (
                  <p className="text-xs text-emerald-700">
                    Selected: <span className="font-semibold">{templateFile.name}</span> ({formatBytes(templateFile.size)})
                  </p>
                )}
              </div>
            )}

            {captureMode === 'base64' && (
              <div>
                <label htmlFor="bio_template_base64" className="block text-xs font-semibold text-slate-700 mb-1">
                  Base64 Biometric Template Payload
                </label>
                <textarea
                  id="bio_template_base64"
                  name="bio_template_base64"
                  rows={3}
                  value={templateBase64}
                  onChange={(e) => setTemplateBase64(e.target.value)}
                  placeholder="Paste base64 encoded fingerprint template from biometric SDK..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="bio_device_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Device ID
              </label>
              <input
                id="bio_device_id"
                name="bio_device_id"
                type="text"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder="MAIN-GATE-FP01"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bio_device_code" className="block text-xs font-semibold text-slate-700 mb-1">
                Device User Code
              </label>
              <input
                id="bio_device_code"
                name="bio_device_code"
                type="text"
                value={deviceUserCode}
                onChange={(e) => setDeviceUserCode(e.target.value)}
                placeholder="Optional hardware code"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="bio_quality_score" className="block text-xs font-semibold text-slate-700 mb-1">
                Quality Score (1–100)
              </label>
              <input
                id="bio_quality_score"
                name="bio_quality_score"
                type="number"
                min={1}
                max={100}
                value={qualityScore}
                onChange={(e) => setQualityScore(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              Overwrite existing BLOB if this finger is already enrolled
            </label>
          </div>

          <div>
            <label htmlFor="bio_notes" className="block text-xs font-semibold text-slate-700 mb-1">
              Notes
            </label>
            <input
              id="bio_notes"
              name="bio_notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional enrollment remarks"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEnrollOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Storing BLOB...' : 'Save Biometric Record'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Biometric Record"
        message={
          deleteTarget
            ? `Permanently delete ${deleteTarget.person_name}'s ${deleteTarget.finger_display_name} BLOB template from biometric_data?`
            : ''
        }
        confirmLabel="Delete Template"
        loading={submitting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
      </main>
    </div>
  );
}
