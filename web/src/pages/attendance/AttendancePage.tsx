import React, { useEffect, useRef, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { attendanceApi, classesApi, staffApi, studentsApi, subjectsApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { AttendanceRecord, SchoolClass, Staff, Student, Subject } from '../../types';
import { DataTable, type Column } from '../../components/DataTable';
import { Badge, statusTone } from '../../components/Badge';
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

export function AttendancePage() {
  const { hasPermission } = useAuth();
  const canRecord = hasPermission('attendance.record');
  const toast = useToast();

  const rollCallFormRef = useRef<HTMLFormElement>(null);
  const [tab, setTab] = useState<'records' | 'mark' | 'report'>('records');
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterClass, setFilterClass] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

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

  const loadRecords = async () => {
    setLoading(true);
    try {
      const { data } = await attendanceApi.list({
        class_id: filterClass || undefined,
        date: filterDate || undefined,
        status: filterStatus || undefined,
      });
      setRecords(data.data);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'records') loadRecords();
    if (tab === 'report') {
      attendanceApi
        .report({ class_id: filterClass || undefined })
        .then((r) => setReport(r.data.data))
        .catch((e) => toast.error(extractApiError(e)));
    }
  }, [tab, filterClass, filterDate, filterStatus]);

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
  }, [tab, markMode, markClassId, markStreamId]);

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
          <p className="font-medium text-slate-900">{r.user_name || `User #${r.user_id}`}</p>
          <p className="text-xs text-slate-500">
            {r.admission_number ? <span className="font-mono">{r.admission_number}</span> : r.user_roles?.join(', ') || r.user_email}
          </p>
        </div>
      ),
    },
    {
      key: 'stream',
      header: 'Class / Stream',
      render: (r) =>
        r.class_name ? `${r.class_name}${r.stream_name ? ` (${r.stream_name})` : ''}` : <span className="text-slate-400">Staff / General</span>,
    },
    { key: 'session', header: 'Session', render: (r) => <span className="capitalize">{r.session.replace('_', ' ')}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: 'remarks', header: 'Remarks', render: (r) => <span className="text-xs text-slate-500">{r.remarks || '—'}</span> },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Attendance</h1>
        <p className="text-sm text-slate-500">Track daily attendance for students and staff across sessions and streams.</p>
      </div>

      <div className="flex gap-2 border-b border-slate-200">
        <button type="button" onClick={() => setTab('records')} className={`px-4 py-2.5 text-sm font-medium border-b-2 ${tab === 'records' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>Records</button>
        {canRecord && (
          <button type="button" onClick={() => setTab('mark')} className={`px-4 py-2.5 text-sm font-medium border-b-2 ${tab === 'mark' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>Take Roll Call</button>
        )}
        <button type="button" onClick={() => setTab('report')} className={`px-4 py-2.5 text-sm font-medium border-b-2 ${tab === 'report' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}>Reports</button>
      </div>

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
            {(filterClass || filterDate || filterStatus) && (
              <button type="button" onClick={() => { setFilterClass(''); setFilterDate(''); setFilterStatus(''); }} className="text-xs font-medium text-blue-600 hover:underline">
                Reset Filters
              </button>
            )}
          </div>
          <DataTable columns={columns} data={records} loading={loading} emptyTitle="No attendance records" />
        </div>
      )}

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
