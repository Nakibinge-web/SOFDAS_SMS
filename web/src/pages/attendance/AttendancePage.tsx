import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Fingerprint,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  attendanceApi,
  biometricsApi,
  classesApi,
  staffApi,
  studentsApi,
  subjectsApi,
} from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type {
  AttendanceRecord,
  BiometricLiveBoard,
  BiometricRecord,
  BiometricScanResult,
  SchoolClass,
  Staff,
  Student,
  Subject,
} from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
import { StatCard } from '../../components/StatCard';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';
import { formatDate } from '../../utils/format';

interface RosterEntry {
  key: number;
  user_id: number;
  label: string;
  sublabel: string;
  stream_id?: number | null;
}

function formatClockTime(time?: string | null): string {
  if (!time) return '—';
  const parts = time.split(':').map(Number);
  if (parts.length < 2 || parts.some((n) => Number.isNaN(n))) return time;
  const h = parts[0];
  const m = String(parts[1]).padStart(2, '0');
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${m} ${suffix}`;
}

export function AttendancePage() {
  const { hasPermission, hasAnyPermission } = useAuth();
  const canRecord = hasPermission('attendance.record');
  const canAccessBiometrics = hasAnyPermission(['biometrics.view', 'biometrics.manage', 'attendance.record']);
  const canScanBiometric = hasAnyPermission(['attendance.record', 'biometrics.manage']);
  const toast = useToast();

  const rollCallFormRef = useRef<HTMLFormElement>(null);
  const [tab, setTab] = useState<'fingerprint' | 'records' | 'mark' | 'report'>('fingerprint');
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterClass, setFilterClass] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterSource, setFilterSource] = useState('');

  // Fingerprint biometric terminal state
  const [liveBoard, setLiveBoard] = useState<BiometricLiveBoard | null>(null);
  const [enrolledTemplates, setEnrolledTemplates] = useState<BiometricRecord[]>([]);
  const [loadingBiometric, setLoadingBiometric] = useState(false);
  const [scanMode, setScanMode] = useState<'enrolled' | 'blob'>('enrolled');
  const [selectedBiometricId, setSelectedBiometricId] = useState('');
  const [scanDeviceId, setScanDeviceId] = useState('MAIN-GATE-FP01');
  const [scanTemplateFile, setScanTemplateFile] = useState<File | null>(null);
  const [scanTemplateBase64, setScanTemplateBase64] = useState('');
  const [scanning, setScanning] = useState(false);
  const [lastScanResult, setLastScanResult] = useState<BiometricScanResult | null>(null);
  const [lastScanError, setLastScanError] = useState<string | null>(null);

  // Mark attendance state
  const [markMode, setMarkMode] = useState<'students' | 'staff'>('students');
  const [markClassId, setMarkClassId] = useState('');
  const [markStreamId, setMarkStreamId] = useState('');
  const [markSubjectId, setMarkSubjectId] = useState('');
  const [markDate, setMarkDate] = useState(new Date().toISOString().slice(0, 10));
  const [markSession, setMarkSession] = useState<'full_day' | 'morning' | 'afternoon' | 'lesson'>('full_day');
  const [allowUpdate, setAllowUpdate] = useState(true);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [statuses, setStatuses] = useState<Record<number, { status: string; remarks: string }>>({});
  const [saving, setSaving] = useState(false);

  // Report state
  const [report, setReport] = useState<any>(null);

  useEffect(() => {
    classesApi.list().then((r) => setClasses(r.data.data)).catch(() => {});
    subjectsApi.list().then((r) => setSubjects(r.data.data)).catch(() => {});
  }, []);

  const loadBiometricTerminal = useCallback(async () => {
    setLoadingBiometric(true);
    try {
      const [liveRes, bioRes] = await Promise.all([
        attendanceApi.biometricLive(),
        canAccessBiometrics
          ? biometricsApi.list({ status: 'active', per_page: 100 }).catch(() => null)
          : Promise.resolve(null),
      ]);
      setLiveBoard(liveRes.data.data);
      if (bioRes) {
        const list = bioRes.data.data ?? [];
        setEnrolledTemplates(list);
        if (list.length > 0) {
          setSelectedBiometricId((prev) => prev || String(list[0].id));
        }
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoadingBiometric(false);
    }
  }, [canAccessBiometrics, toast]);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await attendanceApi.list({
        class_id: filterClass || undefined,
        date: filterDate || undefined,
        status: filterStatus || undefined,
        source: filterSource || undefined,
      });
      setRecords(data.data);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [filterClass, filterDate, filterStatus, filterSource, toast]);

  useEffect(() => {
    if (tab === 'fingerprint') loadBiometricTerminal();
    if (tab === 'records') loadRecords();
    if (tab === 'report') {
      attendanceApi
        .report({ class_id: filterClass || undefined })
        .then((r) => setReport(r.data.data))
        .catch((e) => toast.error(extractApiError(e)));
    }
  }, [tab, filterClass, filterDate, filterStatus, filterSource, loadBiometricTerminal, loadRecords, toast]);

  useEffect(() => {
    if (tab !== 'mark') return;

    if (markMode === 'staff') {
      staffApi
        .list({ status: 'active', per_page: 100 })
        .then((r) => {
          const entries: RosterEntry[] = r.data.data.map((m: Staff) => ({
            key: m.user_id,
            user_id: m.user_id,
            label: m.full_name,
            sublabel: `${m.staff_number} • ${m.staff_category === 'teaching' ? 'Teaching' : 'Non-Teaching'}`,
            stream_id: null,
          }));
          setRoster(entries);
          const init: Record<number, { status: string; remarks: string }> = {};
          entries.forEach((e) => { init[e.key] = { status: 'present', remarks: '' }; });
          setStatuses(init);
        })
        .catch((e) => toast.error(extractApiError(e)));
      return;
    }

    if (!markClassId && !markStreamId) {
      setRoster([]);
      return;
    }

    studentsApi
      .list({
        class_id: markClassId || undefined,
        stream_id: markStreamId || undefined,
        status: 'active',
        per_page: 100,
      })
      .then((r) => {
        const entries: RosterEntry[] = r.data.data
          .filter((s: Student) => Boolean(s.user_id))
          .map((s: Student) => ({
            key: s.user_id as number,
            user_id: s.user_id as number,
            label: s.full_name,
            sublabel: `${s.admission_number}${s.stream ? ` • ${s.stream.name}` : ''}`,
            stream_id: s.stream_id,
          }));
        setRoster(entries);
        const init: Record<number, { status: string; remarks: string }> = {};
        entries.forEach((e) => { init[e.key] = { status: 'present', remarks: '' }; });
        setStatuses(init);
      })
      .catch((e) => toast.error(extractApiError(e)));
  }, [tab, markMode, markClassId, markStreamId, toast]);

  const { validate: validateRollCall } = useJqueryValidation(rollCallFormRef, {
    enabled: tab === 'mark' && canRecord,
    resetKey: markMode,
    rules: {
      class_id: { required: true },
      attendance_date: { required: true, dateISO: true },
      session: { required: true },
    },
    messages: {
      class_id: { required: 'Please select a class for student roll call.' },
      attendance_date: { required: 'Please select an attendance date.' },
      session: { required: 'Please select a session.' },
    },
  });

  const handleThumbScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLastScanError(null);
    setLastScanResult(null);

    if (scanMode === 'enrolled' && !selectedBiometricId) {
      toast.error('Select an enrolled student or staff member to scan.');
      return;
    }
    if (scanMode === 'blob' && !scanTemplateFile && !scanTemplateBase64.trim()) {
      toast.error('Upload a fingerprint template file or paste a base64 BLOB payload.');
      return;
    }

    setScanning(true);
    try {
      let response;
      if (scanMode === 'blob' && scanTemplateFile) {
        const formData = new FormData();
        formData.append('template_file', scanTemplateFile);
        if (scanDeviceId.trim()) formData.append('device_id', scanDeviceId.trim());
        response = await attendanceApi.biometricScan(formData);
      } else if (scanMode === 'blob') {
        response = await attendanceApi.biometricScan({
          template_base64: scanTemplateBase64.trim(),
          device_id: scanDeviceId.trim() || undefined,
        });
      } else {
        response = await attendanceApi.biometricScan({
          biometric_data_id: Number(selectedBiometricId),
          device_id: scanDeviceId.trim() || undefined,
        });
      }

      const result = response.data.data;
      setLastScanResult(result);
      toast.success(result.message);
      await loadBiometricTerminal();
    } catch (err) {
      const msg = extractApiError(err);
      setLastScanError(msg);
      toast.error(msg);
      await loadBiometricTerminal();
    } finally {
      setScanning(false);
    }
  };

  const handleSubmitRollCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateRollCall() || roster.length === 0) return;
    setSaving(true);
    try {
      await attendanceApi.record({
        stream_id: markMode === 'students' && markStreamId ? Number(markStreamId) : null,
        subject_id: markMode === 'students' && markSubjectId ? Number(markSubjectId) : null,
        attendance_date: markDate,
        session: markSession,
        allow_update: allowUpdate,
        records: roster.map((entry) => ({
          user_id: entry.user_id,
          stream_id: entry.stream_id ?? null,
          status: statuses[entry.key]?.status || 'present',
          remarks: statuses[entry.key]?.remarks || null,
        })),
      });
      toast.success(`Saved attendance for ${roster.length} user(s).`);
      setTab('records');
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const selectedMarkClass = classes.find((c) => String(c.id) === markClassId);

  const columns: Column<AttendanceRecord>[] = [
    { key: 'date', header: 'Date', render: (r) => formatDate(r.attendance_date) },
    {
      key: 'user',
      header: 'Person',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900">{r.person_name || r.user_name || `User #${r.user_id}`}</p>
          <p className="text-xs text-slate-500">
            {r.person_identifier ? (
              <span className="font-mono">{r.person_identifier}</span>
            ) : (
              r.user_roles?.join(', ') || r.user_email
            )}
          </p>
        </div>
      ),
    },
    {
      key: 'stream',
      header: 'Group / Class',
      render: (r) =>
        r.class_name ? (
          `${r.class_name}${r.stream_name ? ` (${r.stream_name})` : ''}`
        ) : (
          <Badge tone={statusTone(r.person_category || 'slate')}>
            {r.person_category === 'teaching_staff'
              ? 'Teaching Staff'
              : r.person_category === 'non_teaching_staff'
                ? 'Non-Teaching Staff'
                : 'Staff / General'}
          </Badge>
        ),
    },
    {
      key: 'times',
      header: 'Came In / Gone Out',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-emerald-700">In: {formatClockTime(r.check_in_time)}</p>
          <p className="text-slate-600">Out: {formatClockTime(r.check_out_time)}</p>
        </div>
      ),
    },
    {
      key: 'gate',
      header: 'Gate / Status',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1">
          {r.biometric_state ? (
            <Badge tone={statusTone(r.biometric_state)}>
              {r.biometric_state_label || r.biometric_state.replace(/_/g, ' ')}
            </Badge>
          ) : (
            <Badge tone={statusTone(r.status)}>{r.status}</Badge>
          )}
          {r.source === 'biometric' && <Badge tone="blue">Fingerprint</Badge>}
        </div>
      ),
    },
    { key: 'remarks', header: 'Remarks', render: (r) => <span className="text-xs text-slate-500">{r.remarks || '—'}</span> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Attendance &amp; Fingerprint Terminal</h1>
          <p className="text-sm text-slate-500">
            Biometric thumb check-in/check-out with automatic 12:00 AM daily reset, plus manual roll call and attendance reports.
          </p>
        </div>
        {canAccessBiometrics && (
          <Link
            to="/biometrics"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
          >
            <Fingerprint className="h-4 w-4" />
            Biometrics Record Portal
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('fingerprint')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 ${
            tab === 'fingerprint' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
          }`}
        >
          <Fingerprint className="h-4 w-4" />
          Fingerprint Attendance
        </button>
        <button
          type="button"
          onClick={() => setTab('records')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 ${
            tab === 'records' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
          }`}
        >
          Records
        </button>
        {canRecord && (
          <button
            type="button"
            onClick={() => setTab('mark')}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 ${
              tab === 'mark' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
            }`}
          >
            Take Roll Call
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('report')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 ${
            tab === 'report' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
          }`}
        >
          Reports
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: FINGERPRINT ATTENDANCE TERMINAL                            */}
      {/* ================================================================= */}
      {tab === 'fingerprint' && (
        <div className="space-y-5">
          {/* Midnight Reset Info Banner */}
          <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-indigo-50/70 to-white p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-blue-600 p-2.5 text-white shrink-0">
                <Clock className="h-5 w-5" />
              </div>
              <div className="text-xs text-slate-700 space-y-0.5">
                <p className="text-sm font-bold text-slate-900">
                  Daily Fingerprint Check-In / Check-Out Rules (Auto-Resets at 12:00 AM)
                </p>
                <p>
                  <strong>1st thumb scan</strong> of the day records <strong>Came In</strong>.{' '}
                  <strong>2nd thumb scan before 12:00 AM</strong> records <strong>Gone Out</strong>. If someone forgets to scan out, the system automatically resets at <strong>12:00 AM</strong> so the next morning&apos;s scan records cleanly as <strong>Came In</strong>.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadBiometricTerminal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh Live Feed
            </button>
          </div>

          {/* Live Counters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Currently Came In"
              value={liveBoard?.counts.came_in ?? 0}
              subtext="On campus today (not yet out)"
              icon={<LogIn className="h-5 w-5" />}
              accent="emerald"
            />
            <StatCard
              label="Gone Out Today"
              value={liveBoard?.counts.gone_out ?? 0}
              subtext="Completed check-in & check-out"
              icon={<LogOut className="h-5 w-5" />}
              accent="blue"
            />
            <StatCard
              label="Total Biometric Scans"
              value={liveBoard?.counts.total ?? 0}
              subtext={`Date: ${liveBoard?.date || new Date().toISOString().slice(0, 10)}`}
              icon={<Fingerprint className="h-5 w-5" />}
              accent="indigo"
            />
            <StatCard
              label="Midnight Reset Cycle"
              value="12:00 AM"
              subtext="Daily automatic session reset"
              icon={<RotateCcw className="h-5 w-5" />}
              accent="amber"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Scanner Console */}
            {canScanBiometric && (
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Fingerprint className="h-5 w-5 text-blue-600" />
                      Biometric Thumb Scanner
                    </h2>
                    <p className="text-xs text-slate-500">
                      Accepts live device BLOB templates or enrolled thumb scans.
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setScanMode('enrolled')}
                    className={`flex-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      scanMode === 'enrolled'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    Enrolled Person Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => setScanMode('blob')}
                    className={`flex-1 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      scanMode === 'blob'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    Match Raw BLOB / File
                  </button>
                </div>

                <form onSubmit={handleThumbScan} className="space-y-3">
                  <div>
                    <label htmlFor="scan_device_id" className="block text-xs font-semibold text-slate-700 mb-1">
                      Scanner Device ID
                    </label>
                    <input
                      id="scan_device_id"
                      type="text"
                      value={scanDeviceId}
                      onChange={(e) => setScanDeviceId(e.target.value)}
                      placeholder="MAIN-GATE-FP01"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  {scanMode === 'enrolled' ? (
                    <div>
                      <label htmlFor="scan_biometric_id" className="block text-xs font-semibold text-slate-700 mb-1">
                        Enrolled Student / Teaching / Non-Teaching Staff
                      </label>
                      <select
                        id="scan_biometric_id"
                        value={selectedBiometricId}
                        onChange={(e) => setSelectedBiometricId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">Select enrolled fingerprint...</option>
                        {enrolledTemplates.map((tpl) => (
                          <option key={tpl.id} value={tpl.id}>
                            {tpl.person_name} ({tpl.person_identifier}) — {tpl.person_category_label} [{tpl.finger_display_name}]
                          </option>
                        ))}
                      </select>
                      {enrolledTemplates.length === 0 && (
                        <p className="mt-1.5 text-xs text-amber-700">
                          No active biometric templates enrolled yet.{' '}
                          <Link to="/biometrics" className="font-semibold underline">
                            Enroll in Biometrics Portal
                          </Link>
                          .
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div>
                        <label htmlFor="scan_blob_file" className="block text-xs font-semibold text-slate-700 mb-1">
                          Upload Biometric BLOB File
                        </label>
                        <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 p-2.5">
                          <Upload className="h-4 w-4 text-slate-400 shrink-0" />
                          <input
                            id="scan_blob_file"
                            type="file"
                            onChange={(e) => setScanTemplateFile(e.target.files?.[0] ?? null)}
                            className="text-xs text-slate-700 file:mr-2 file:rounded-lg file:border-0 file:bg-blue-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-blue-700"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="scan_blob_base64" className="block text-xs font-semibold text-slate-700 mb-1">
                          Or Paste Base64 Fingerprint Template
                        </label>
                        <textarea
                          id="scan_blob_base64"
                          rows={2}
                          value={scanTemplateBase64}
                          onChange={(e) => setScanTemplateBase64(e.target.value)}
                          placeholder="Base64 fingerprint template payload..."
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs focus:border-blue-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={scanning}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 transition-colors"
                  >
                    <Fingerprint className={`h-5 w-5 ${scanning ? 'animate-pulse' : ''}`} />
                    {scanning ? 'Verifying Thumbprint...' : 'Place Thumb on Scanner'}
                  </button>
                </form>

                {lastScanResult && (
                  <div
                    role="status"
                    className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                      lastScanResult.action === 'came_in'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-sky-200 bg-sky-50 text-sky-900'
                    }`}
                  >
                    <p className="font-bold flex items-center gap-1.5 text-sm">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {lastScanResult.action_label.toUpperCase()} — {lastScanResult.biometric.person_name}
                    </p>
                    <p>{lastScanResult.message}</p>
                    <p className="opacity-80">
                      In: {formatClockTime(lastScanResult.attendance.check_in_time)} • Out:{' '}
                      {formatClockTime(lastScanResult.attendance.check_out_time)}
                    </p>
                  </div>
                )}

                {lastScanError && (
                  <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">
                    {lastScanError}
                  </div>
                )}
              </div>
            )}

            {/* Right: Today's Live Presence & Scan Log */}
            <div className={`${canScanBiometric ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-4`}>
              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="border-b border-slate-200 px-5 py-3.5 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900">
                    Today&apos;s Fingerprint Presence ({liveBoard?.date || 'Today'})
                  </h2>
                  <span className="text-xs text-slate-500">
                    {liveBoard?.entries.length ?? 0} person(s) scanned
                  </span>
                </div>

                {loadingBiometric && !liveBoard ? (
                  <div className="p-6">
                    <LoadingSpinner label="Loading live biometric board..." />
                  </div>
                ) : liveBoard?.entries?.length ? (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5 text-left">Person</th>
                          <th className="px-4 py-2.5 text-left">Category</th>
                          <th className="px-4 py-2.5 text-left">Came In</th>
                          <th className="px-4 py-2.5 text-left">Gone Out</th>
                          <th className="px-4 py-2.5 text-left">State</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {liveBoard.entries.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5">
                              <p className="font-semibold text-slate-900 text-xs">
                                {row.person_name || row.user_name}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500">
                                {row.person_identifier || '—'}
                              </p>
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge tone={statusTone(row.person_category || 'slate')}>
                                {row.person_category === 'student'
                                  ? 'Student'
                                  : row.person_category === 'teaching_staff'
                                    ? 'Teaching Staff'
                                    : 'Non-Teaching Staff'}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-xs font-medium text-emerald-700">
                              {formatClockTime(row.check_in_time)}
                            </td>
                            <td className="px-4 py-2.5 text-xs font-medium text-blue-700">
                              {formatClockTime(row.check_out_time)}
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge tone={statusTone(row.biometric_state || 'present')}>
                                {row.biometric_state_label || row.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No fingerprint scans recorded yet today. Place a thumb on the scanner to record Came In.
                  </div>
                )}
              </div>

              {/* Recent Event Logs */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Recent Biometric Scan Events
                </h3>
                {liveBoard?.recent_logs?.length ? (
                  <ul className="divide-y divide-slate-100 text-xs">
                    {liveBoard.recent_logs.slice(0, 8).map((log) => (
                      <li key={log.id} className="py-2 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">{log.message}</p>
                          <p className="text-[11px] text-slate-400">
                            {log.device_id || 'Scanner'} • {log.attendance_date}
                          </p>
                        </div>
                        <Badge tone={statusTone(log.event_type)}>
                          {log.event_type.replace(/_/g, ' ')}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400">No scan events logged yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: ALL ATTENDANCE RECORDS                                     */}
      {/* ================================================================= */}
      {tab === 'records' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
            <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">All Classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="date" value={filterDate} onChange={(e) => setFilterDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">All Statuses</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="excused">Excused</option>
            </select>
            <select value={filterSource} onChange={(e) => setFilterSource(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="">All Sources</option>
              <option value="biometric">Fingerprint Biometric</option>
              <option value="manual">Manual Roll Call</option>
            </select>
            {(filterClass || filterDate || filterStatus || filterSource) && (
              <button
                type="button"
                onClick={() => { setFilterClass(''); setFilterDate(''); setFilterStatus(''); setFilterSource(''); }}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Reset Filters
              </button>
            )}
          </div>
          <DataTable columns={columns} data={records} loading={loading} emptyTitle="No attendance records" />
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: MANUAL ROLL CALL                                           */}
      {/* ================================================================= */}
      {tab === 'mark' && canRecord && (
        <form ref={rollCallFormRef} onSubmit={handleSubmitRollCall} noValidate className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMarkMode('students')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${markMode === 'students' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-300'}`}
              >
                Student Roll Call
              </button>
              <button
                type="button"
                onClick={() => setMarkMode('staff')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${markMode === 'staff' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 border-slate-300'}`}
              >
                Staff &amp; Teachers Check-In
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {markMode === 'students' && (
                <>
                  <div>
                    <select
                      name="class_id"
                      value={markClassId}
                      onChange={(e) => { setMarkClassId(e.target.value); setMarkStreamId(''); }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">Select Class *</option>
                      {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <select
                      name="stream_id"
                      value={markStreamId}
                      onChange={(e) => setMarkStreamId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">All Streams</option>
                      {selectedMarkClass?.streams?.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <select
                      name="subject_id"
                      value={markSubjectId}
                      onChange={(e) => setMarkSubjectId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">Subject (Optional)</option>
                      {subjects.map((sub) => <option key={sub.id} value={sub.id}>{sub.name}</option>)}
                    </select>
                  </div>
                </>
              )}
              <div>
                <input name="attendance_date" type="date" value={markDate} onChange={(e) => setMarkDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <select name="session" value={markSession} onChange={(e) => setMarkSession(e.target.value as any)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  <option value="full_day">Full Day</option>
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="lesson">Lesson</option>
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600">
              <input name="allow_update" type="checkbox" checked={allowUpdate} onChange={(e) => setAllowUpdate(e.target.checked)} />
              Update existing attendance records if already marked for this date &amp; session
            </label>
          </div>

          {roster.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-50">
                  <tr className="text-left text-xs uppercase text-slate-500">
                    <th className="px-4 py-3">Person</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {roster.map((entry) => (
                    <tr key={entry.key}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{entry.label}</p>
                        <p className="text-xs text-slate-500">{entry.sublabel}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {(['present', 'absent', 'late', 'excused'] as const).map((status) => (
                            <button
                              key={status}
                              type="button"
                              onClick={() => setStatuses((prev) => ({ ...prev, [entry.key]: { ...prev[entry.key], status } }))}
                              className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize border ${
                                statuses[entry.key]?.status === status
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          name={`remarks_${entry.key}`}
                          placeholder="Optional note"
                          value={statuses[entry.key]?.remarks || ''}
                          onChange={(e) => setStatuses((prev) => ({ ...prev, [entry.key]: { ...prev[entry.key], remarks: e.target.value } }))}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 flex justify-end">
                <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  <ClipboardCheck className="h-4 w-4" /> {saving ? 'Submitting...' : 'Save Attendance'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              {markMode === 'students'
                ? 'Select a class above to load students with user accounts for roll call.'
                : 'No active staff members found.'}
            </div>
          )}
        </form>
      )}

      {/* ================================================================= */}
      {/* TAB 4: REPORTS                                                    */}
      {/* ================================================================= */}
      {tab === 'report' && report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">Total Logs</p><p className="text-xl font-bold">{report.summary.total}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-emerald-600">Present</p><p className="text-xl font-bold text-emerald-700">{report.summary.present}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-rose-600">Absent</p><p className="text-xl font-bold text-rose-700">{report.summary.absent}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-amber-600">Late</p><p className="text-xl font-bold text-amber-700">{report.summary.late}</p></div>
            <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-blue-600">Rate</p><p className="text-xl font-bold text-blue-700">{report.summary.attendance_rate}%</p></div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left text-xs uppercase text-slate-500">
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Present</th>
                  <th className="px-4 py-3">Absent</th>
                  <th className="px-4 py-3">Late</th>
                  <th className="px-4 py-3">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.by_class?.length ? (
                  report.by_class.map((row: any) => (
                    <tr key={row.class_id}>
                      <td className="px-4 py-3 font-medium">{row.class_name}</td>
                      <td className="px-4 py-3">{row.total}</td>
                      <td className="px-4 py-3 text-emerald-700">{row.present}</td>
                      <td className="px-4 py-3 text-rose-700">{row.absent}</td>
                      <td className="px-4 py-3 text-amber-700">{row.late}</td>
                      <td className="px-4 py-3 font-semibold">{row.rate}%</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                      No class-linked attendance data available yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
