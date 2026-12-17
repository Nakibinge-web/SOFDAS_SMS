import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  ClipboardCheck,
  GraduationCap,
  Layers,
  UserPlus,
  Users,
} from 'lucide-react';
import { reportsApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import { StatCard } from '../../components/StatCard';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { Badge, statusTone } from '../../components/Badge';
import { formatDate } from '../../utils/format';
import { useAuth } from '../../contexts/AuthContext';

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await reportsApi.dashboard();
        if (active) setData(res.data.data);
      } catch (err) {
        if (active) setError(extractApiError(err));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSpinner label="Loading your dashboard..." />;
  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
        {error}
      </div>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">
              School Overview
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">
              Welcome back, {user?.name}
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Manage students, staff, classes, subjects, attendance, and admissions from one place.
            </p>
          </div>
          <Link
            to="/profile"
            className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-semibold text-white border border-white/15 transition-colors"
          >
            Profile Settings <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {data.role === 'admin' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <StatCard
              label="Active Students"
              value={data.metrics.total_students}
              subtext="Enrolled across all streams"
              icon={<Users className="h-5 w-5" />}
              accent="blue"
            />
            <StatCard
              label="Staff & Teachers"
              value={data.metrics.total_staff}
              subtext={`${data.metrics.teaching_staff} teaching • ${data.metrics.non_teaching_staff} non-teaching`}
              icon={<Briefcase className="h-5 w-5" />}
              accent="indigo"
            />
            <StatCard
              label="Classes & Streams"
              value={data.metrics.total_classes}
              subtext={`${data.metrics.total_streams} active streams`}
              icon={<Layers className="h-5 w-5" />}
              accent="amber"
            />
            <StatCard
              label="Subjects"
              value={data.metrics.total_subjects}
              subtext="Active curriculum subjects"
              icon={<BookOpen className="h-5 w-5" />}
              accent="blue"
            />
            <StatCard
              label="Pending Admissions"
              value={data.metrics.pending_admissions}
              subtext={`${data.metrics.total_admissions} total applications`}
              icon={<UserPlus className="h-5 w-5" />}
              accent="rose"
            />
            <StatCard
              label="Attendance Rate (30d)"
              value={`${data.attendance_overview?.attendance_rate ?? 0}%`}
              subtext={`${data.attendance_overview?.present ?? 0} present / ${data.attendance_overview?.total ?? 0} records`}
              icon={<ClipboardCheck className="h-5 w-5" />}
              accent="emerald"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-slate-900">Recent Admissions</h2>
                <Link to="/admissions" className="text-xs font-semibold text-blue-600 hover:underline">
                  View all
                </Link>
              </div>
              {data.recent_admissions?.length ? (
                <ul className="divide-y divide-slate-100 text-sm">
                  {data.recent_admissions.map((item: any) => (
                    <li key={item.id} className="flex items-center justify-between py-2.5 gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">{item.full_name}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono">{item.application_number}</span>
                          {item.class_name ? ` • ${item.class_name}` : ''}
                          {item.stream_name ? ` (${item.stream_name})` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge tone={statusTone(item.status)}>{item.status.replace('_', ' ')}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No admission applications recorded yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-semibold text-slate-900">Recently Enrolled Students</h2>
                <Link to="/students" className="text-xs font-semibold text-blue-600 hover:underline">
                  View all
                </Link>
              </div>
              {data.recent_students?.length ? (
                <ul className="divide-y divide-slate-100 text-sm">
                  {data.recent_students.map((st: any) => (
                    <li key={st.id} className="flex items-center justify-between py-2.5 gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">{st.full_name}</p>
                        <p className="text-xs text-slate-500">
                          <span className="font-mono">{st.admission_number}</span> •{' '}
                          {st.class_name || 'Unassigned'}
                          {st.stream_name ? ` (${st.stream_name})` : ''}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 shrink-0">
                        {formatDate(st.enrollment_date)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No students enrolled yet.</p>
              )}
            </div>
          </div>
        </>
      )}

      {data.role === 'teacher' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Assigned Streams"
              value={data.metrics?.assigned_streams ?? 0}
              icon={<Layers className="h-5 w-5" />}
              accent="blue"
            />
            <StatCard
              label="Assigned Subjects"
              value={data.metrics?.assigned_subjects ?? 0}
              icon={<BookOpen className="h-5 w-5" />}
              accent="indigo"
            />
            <StatCard
              label="Students in Streams"
              value={data.metrics?.assigned_students ?? 0}
              icon={<Users className="h-5 w-5" />}
              accent="amber"
            />
            <StatCard
              label="Attendance (30d)"
              value={`${data.attendance_overview?.attendance_rate ?? 0}%`}
              icon={<ClipboardCheck className="h-5 w-5" />}
              accent="emerald"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">My Streams</h2>
              {data.assigned_streams?.length ? (
                <ul className="divide-y divide-slate-100 text-sm">
                  {data.assigned_streams.map((st: any) => (
                    <li key={st.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-medium text-slate-900">
                          {st.class_name} — {st.name}
                        </p>
                        <p className="text-xs text-slate-500">{st.room || st.class_code}</p>
                      </div>
                      {st.is_class_teacher && <Badge tone="emerald">Class Teacher</Badge>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No streams assigned yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">My Subjects</h2>
              {data.assigned_subjects?.length ? (
                <div className="flex flex-wrap gap-2">
                  {data.assigned_subjects.map((s: any) => (
                    <Badge key={s.id} tone="indigo">
                      {s.name} ({s.code})
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No subjects assigned yet.</p>
              )}
            </div>
          </div>
        </>
      )}

      {data.role === 'student' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label="Class & Stream"
              value={data.student?.class_name || 'Unassigned'}
              subtext={data.student?.stream_name ? `Stream: ${data.student.stream_name}` : data.student?.admission_number}
              icon={<GraduationCap className="h-5 w-5" />}
              accent="blue"
            />
            <StatCard
              label="My Subjects"
              value={data.subjects?.length ?? 0}
              subtext="Enrolled subjects"
              icon={<BookOpen className="h-5 w-5" />}
              accent="indigo"
            />
            <StatCard
              label="Attendance Rate"
              value={`${data.attendance_summary?.attendance_rate ?? 0}%`}
              subtext={`${data.attendance_summary?.present ?? 0} present / ${data.attendance_summary?.total ?? 0} logs`}
              icon={<ClipboardCheck className="h-5 w-5" />}
              accent="emerald"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">Enrolled Subjects</h2>
              {data.subjects?.length ? (
                <div className="flex flex-wrap gap-2">
                  {data.subjects.map((s: any) => (
                    <Badge key={s.id} tone="blue">
                      {s.name} ({s.code})
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No subjects enrolled yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-base font-semibold text-slate-900 mb-3">Recent Attendance</h2>
              {data.recent_attendance?.length ? (
                <ul className="divide-y divide-slate-100 text-sm">
                  {data.recent_attendance.map((a: any) => (
                    <li key={a.id} className="flex items-center justify-between py-2">
                      <div>
                        <p className="font-medium text-slate-800">{formatDate(a.attendance_date)}</p>
                        <p className="text-xs text-slate-500 capitalize">
                          {a.session.replace('_', ' ')} {a.subject_name ? `• ${a.subject_name}` : ''}
                        </p>
                      </div>
                      <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No attendance records yet.</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
