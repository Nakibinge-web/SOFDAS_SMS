import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Award,
  BarChart3,
  BookOpen,
  ClipboardEdit,
  FileSpreadsheet,
  FileText,
  History,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  academicYearsApi,
  classesApi,
  examinationsApi,
  gradingScalesApi,
  resultsApi,
  studentsApi,
  subjectsApi,
} from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type {
  AcademicYear,
  Examination,
  GradingScale,
  GradingScaleBand,
  PerformanceReport,
  ReportCardData,
  SchoolClass,
  Student,
  StudentAcademicHistoryResponse,
  Subject,
} from '../../types';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { EmptyState } from '../../components/EmptyState';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';
import { formatDate } from '../../utils/format';

type ExamTab = 'exams' | 'marks' | 'report-cards' | 'performance' | 'history';

function gradeBadgeTone(grade?: string | null): 'emerald' | 'blue' | 'indigo' | 'amber' | 'rose' | 'slate' {
  const g = (grade || '').trim().toUpperCase();
  if (g.startsWith('A')) return 'emerald';
  if (g.startsWith('B')) return 'blue';
  if (g.startsWith('C')) return 'indigo';
  if (g.startsWith('D')) return 'amber';
  if (g.startsWith('E') || g.startsWith('F')) return 'rose';
  return 'slate';
}

function matchBandForScore(
  scale: GradingScale | null | undefined,
  percentage: number,
): GradingScaleBand | null {
  if (!scale || Number.isNaN(percentage)) return null;
  for (const b of scale.bands) {
    if (percentage >= Number(b.min_score) && percentage <= Number(b.max_score)) {
      return b;
    }
  }
  const rounded = Math.round(percentage);
  for (const b of scale.bands) {
    if (rounded >= Number(b.min_score) && rounded <= Number(b.max_score)) {
      return b;
    }
  }
  return null;
}

export function ExaminationsPage() {
  const { hasAnyPermission } = useAuth();
  const canManageExams = hasAnyPermission(['exams.manage', 'academic.manage']);
  const canRecordMarks = hasAnyPermission(['results.record', 'exams.manage']);
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const initialTabParam = searchParams.get('tab') as ExamTab | null;
  const [tab, setTab] = useState<ExamTab>(
    initialTabParam && ['exams', 'marks', 'report-cards', 'performance', 'history'].includes(initialTabParam)
      ? initialTabParam
      : 'exams',
  );

  // Catalog data
  const [exams, setExams] = useState<Examination[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [gradingScales, setGradingScales] = useState<GradingScale[]>([]);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [loadingExams, setLoadingExams] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filters on Exams tab
  const [examYearFilter, setExamYearFilter] = useState('');
  const [examStatusFilter, setExamStatusFilter] = useState('');

  // Create / Edit Examination modal
  const examFormRef = useRef<HTMLFormElement>(null);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<Examination | null>(null);
  const [deleteExamTarget, setDeleteExamTarget] = useState<Examination | null>(null);
  const [examForm, setExamForm] = useState({
    name: '',
    academic_year_id: '',
    academic_term_id: '',
    grading_scale_id: '',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    status: 'scheduled' as 'scheduled' | 'ongoing' | 'completed' | 'published',
    description: '',
  });

  // Tab 2: Record Marks state
  const marksFormRef = useRef<HTMLFormElement>(null);
  const [markExamId, setMarkExamId] = useState(searchParams.get('examId') || '');
  const [markClassId, setMarkClassId] = useState('');
  const [markStreamId, setMarkStreamId] = useState('');
  const [markSubjectId, setMarkSubjectId] = useState('');
  const [maxMarks, setMaxMarks] = useState('100');
  const [classStudents, setClassStudents] = useState<Student[]>([]);
  const [marksDraft, setMarksDraft] = useState<Record<number, { marks: string; remark: string }>>({});
  const [loadingMarksRoster, setLoadingMarksRoster] = useState(false);

  // Tab 3: Report Card state
  const [rcExamId, setRcExamId] = useState(searchParams.get('examId') || '');
  const [rcClassId, setRcClassId] = useState('');
  const [rcStudentId, setRcStudentId] = useState(searchParams.get('studentId') || '');
  const [reportCard, setReportCard] = useState<ReportCardData | null>(null);
  const [loadingRc, setLoadingRc] = useState(false);

  // Tab 4: Performance state
  const [perfExamId, setPerfExamId] = useState(searchParams.get('examId') || '');
  const [perfClassId, setPerfClassId] = useState('');
  const [performance, setPerformance] = useState<PerformanceReport | null>(null);
  const [loadingPerf, setLoadingPerf] = useState(false);

  // Tab 5: Student Academic History state
  const [histClassId, setHistClassId] = useState('');
  const [histStudentId, setHistStudentId] = useState(searchParams.get('studentId') || '');
  const [studentHistory, setStudentHistory] = useState<StudentAcademicHistoryResponse | null>(null);
  const [loadingHist, setLoadingHist] = useState(false);

  const loadExams = useCallback(async () => {
    setLoadingExams(true);
    try {
      const { data } = await examinationsApi.list({
        academic_year_id: examYearFilter || undefined,
        status: examStatusFilter || undefined,
      });
      setExams(data.data);
      if (data.data.length > 0) {
        const firstId = String(data.data[0].id);
        setMarkExamId((prev) => prev || firstId);
        setRcExamId((prev) => prev || firstId);
        setPerfExamId((prev) => prev || firstId);
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoadingExams(false);
    }
  }, [examYearFilter, examStatusFilter, toast]);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  useEffect(() => {
    academicYearsApi.list().then((r) => setYears(r.data.data)).catch(() => {});
    classesApi.list().then((r) => setClasses(r.data.data)).catch(() => {});
    subjectsApi.list().then((r) => setSubjects(r.data.data)).catch(() => {});
    gradingScalesApi.list().then((r) => setGradingScales(r.data.data)).catch(() => {});
    studentsApi.list({ per_page: 100 }).then((r) => setAllStudents(r.data.data)).catch(() => {});
  }, []);

  // Load students & existing marks whenever Mark Exam + Class + Subject are selected
  useEffect(() => {
    if (tab !== 'marks' || !markClassId) {
      setClassStudents([]);
      setMarksDraft({});
      return;
    }

    let active = true;
    setLoadingMarksRoster(true);

    Promise.all([
      studentsApi.list({
        class_id: markClassId,
        stream_id: markStreamId || undefined,
        status: 'active',
        per_page: 100,
      }),
      markExamId && markSubjectId
        ? resultsApi.list({
            examination_id: markExamId,
            class_id: markClassId,
            subject_id: markSubjectId,
            per_page: 200,
          })
        : Promise.resolve({ data: { data: [] } }),
    ])
      .then(([studentsRes, resultsRes]) => {
        if (!active) return;
        const studentsList = studentsRes.data.data;
        setClassStudents(studentsList);

        const existingMap: Record<number, { marks: string; remark: string }> = {};
        const existingResults = (resultsRes as any).data?.data ?? [];
        existingResults.forEach((r: any) => {
          existingMap[r.student_id] = {
            marks: String(Number(r.marks)),
            remark: r.remark || '',
          };
        });

        const draft: Record<number, { marks: string; remark: string }> = {};
        studentsList.forEach((s) => {
          draft[s.id] = existingMap[s.id] ?? { marks: '', remark: '' };
        });
        setMarksDraft(draft);
      })
      .catch((err) => {
        if (active) toast.error(extractApiError(err));
      })
      .finally(() => {
        if (active) setLoadingMarksRoster(false);
      });

    return () => {
      active = false;
    };
  }, [tab, markExamId, markClassId, markStreamId, markSubjectId, toast]);

  // Load Report Card when Exam + Student selected
  useEffect(() => {
    if (tab !== 'report-cards' || !rcExamId || !rcStudentId) {
      setReportCard(null);
      return;
    }

    let active = true;
    setLoadingRc(true);
    resultsApi
      .reportCard(Number(rcExamId), Number(rcStudentId))
      .then((r) => {
        if (active) setReportCard(r.data.data);
      })
      .catch((err) => {
        if (active) {
          setReportCard(null);
          toast.error(extractApiError(err));
        }
      })
      .finally(() => {
        if (active) setLoadingRc(false);
      });

    return () => {
      active = false;
    };
  }, [tab, rcExamId, rcStudentId, toast]);

  // Load Performance Analytics when Performance tab is active
  useEffect(() => {
    if (tab !== 'performance') return;

    let active = true;
    setLoadingPerf(true);
    resultsApi
      .performance({
        examination_id: perfExamId || undefined,
        class_id: perfClassId || undefined,
      })
      .then((r) => {
        if (active) setPerformance(r.data.data);
      })
      .catch((err) => {
        if (active) toast.error(extractApiError(err));
      })
      .finally(() => {
        if (active) setLoadingPerf(false);
      });

    return () => {
      active = false;
    };
  }, [tab, perfExamId, perfClassId, toast]);

  // Load Individual Student Academic History when History tab + Student selected
  useEffect(() => {
    if (tab !== 'history' || !histStudentId) {
      setStudentHistory(null);
      return;
    }

    let active = true;
    setLoadingHist(true);
    studentsApi
      .academicHistory(Number(histStudentId))
      .then((r) => {
        if (active) setStudentHistory(r.data.data);
      })
      .catch((err) => {
        if (active) {
          setStudentHistory(null);
          toast.error(extractApiError(err));
        }
      })
      .finally(() => {
        if (active) setLoadingHist(false);
      });

    return () => {
      active = false;
    };
  }, [tab, histStudentId, toast]);

  // jQuery Validation: Create / Edit Examination form
  const { validate: validateExamForm } = useJqueryValidation(examFormRef, {
    enabled: examModalOpen,
    rules: {
      name: { required: true, maxlength: 120 },
      academic_year_id: { required: true },
      academic_term_id: { required: true },
      grading_scale_id: { required: true },
      start_date: { required: true, dateISO: true },
      end_date: { required: true, dateISO: true, dateOnOrAfter: '#exam-start-date' },
      description: { maxlength: 500 },
    },
    messages: {
      name: { required: 'Please enter an examination name.' },
      academic_year_id: { required: 'Please select an academic year.' },
      academic_term_id: { required: 'Please select an academic term.' },
      grading_scale_id: { required: 'Please select a grading scale.' },
      start_date: { required: 'Please enter the exam start date.' },
      end_date: {
        required: 'Please enter the exam end date.',
        dateOnOrAfter: 'End date must be on or after the start date.',
      },
    },
  });

  // jQuery Validation: Record Marks form
  const { validate: validateMarksForm } = useJqueryValidation(marksFormRef, {
    enabled: tab === 'marks' && canRecordMarks,
    rules: {
      examination_id: { required: true },
      school_class_id: { required: true },
      subject_id: { required: true },
      max_marks: { required: true, number: true, min: 1, max: 1000 },
    },
    messages: {
      examination_id: { required: 'Please select an examination.' },
      school_class_id: { required: 'Please select a class.' },
      subject_id: { required: 'Please select a subject.' },
      max_marks: {
        required: 'Enter max marks.',
        min: 'Max marks must be greater than 0.',
      },
    },
  });

  const selectedFormYear = years.find((y) => String(y.id) === examForm.academic_year_id);
  const selectedFormTerms = selectedFormYear?.terms ?? [];
  const defaultScale = gradingScales.find((s) => s.is_default) ?? gradingScales[0];

  const openCreateExam = () => {
    const activeYear = years.find((y) => y.is_current) ?? years[0];
    const activeTerm = activeYear?.terms?.find((t) => t.is_current) ?? activeYear?.terms?.[0];
    setEditingExam(null);
    setExamForm({
      name: '',
      academic_year_id: activeYear ? String(activeYear.id) : '',
      academic_term_id: activeTerm ? String(activeTerm.id) : '',
      grading_scale_id: defaultScale ? String(defaultScale.id) : '',
      start_date: new Date().toISOString().slice(0, 10),
      end_date: new Date().toISOString().slice(0, 10),
      status: 'scheduled',
      description: '',
    });
    setExamModalOpen(true);
  };

  const openEditExam = (exam: Examination) => {
    setEditingExam(exam);
    setExamForm({
      name: exam.name,
      academic_year_id: String(exam.academic_year_id),
      academic_term_id: String(exam.academic_term_id),
      grading_scale_id: String(exam.grading_scale_id),
      start_date: exam.start_date?.slice(0, 10) || '',
      end_date: exam.end_date?.slice(0, 10) || '',
      status: exam.status,
      description: exam.description || '',
    });
    setExamModalOpen(true);
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateExamForm()) return;
    setSubmitting(true);
    try {
      const payload = {
        name: examForm.name.trim(),
        academic_year_id: Number(examForm.academic_year_id),
        academic_term_id: Number(examForm.academic_term_id),
        grading_scale_id: examForm.grading_scale_id ? Number(examForm.grading_scale_id) : undefined,
        start_date: examForm.start_date,
        end_date: examForm.end_date,
        status: examForm.status,
        description: examForm.description.trim() || null,
      };
      if (editingExam) {
        await examinationsApi.update(editingExam.id, payload);
        toast.success(`Examination "${payload.name}" updated.`);
      } else {
        await examinationsApi.create(payload);
        toast.success(`Examination "${payload.name}" created.`);
      }
      setExamModalOpen(false);
      setEditingExam(null);
      loadExams();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteExam = async () => {
    if (!deleteExamTarget) return;
    setSubmitting(true);
    try {
      await examinationsApi.remove(deleteExamTarget.id);
      toast.success(`Examination "${deleteExamTarget.name}" deleted.`);
      setDeleteExamTarget(null);
      loadExams();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Active exam + grading scale for live mark calculations
  const activeMarkExam = exams.find((e) => String(e.id) === markExamId);
  const activeMarkScale = activeMarkExam?.grading_scale ?? defaultScale ?? null;
  const selectedMarkClass = classes.find((c) => String(c.id) === markClassId);
  const numericMaxMarks = Math.max(1, Number(maxMarks) || 100);

  // Live totals & averages for Record Marks sheet
  const liveMarksStats = useMemo(() => {
    const scored: number[] = [];
    const percentages: number[] = [];
    for (const s of classStudents) {
      const raw = marksDraft[s.id]?.marks?.trim();
      if (!raw) continue;
      const val = Number(raw);
      if (Number.isNaN(val) || val < 0 || val > numericMaxMarks) continue;
      scored.push(val);
      percentages.push((val / numericMaxMarks) * 100);
    }
    const count = scored.length;
    const total = scored.reduce((a, b) => a + b, 0);
    const avgPct = count > 0 ? percentages.reduce((a, b) => a + b, 0) / count : 0;
    const avgBand = count > 0 ? matchBandForScore(activeMarkScale, avgPct) : null;

    return {
      count,
      total,
      totalMax: count * numericMaxMarks,
      avgPct,
      highestPct: count > 0 ? Math.max(...percentages) : 0,
      lowestPct: count > 0 ? Math.min(...percentages) : 0,
      avgGrade: avgBand?.grade ?? '—',
    };
  }, [classStudents, marksDraft, numericMaxMarks, activeMarkScale]);

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateMarksForm()) return;

    const entries: Array<{ student_id: number; marks: number; max_marks: number; remark?: string | null }> = [];
    for (const student of classStudents) {
      const row = marksDraft[student.id];
      if (!row || row.marks.trim() === '') continue;
      const val = Number(row.marks);
      if (Number.isNaN(val) || val < 0 || val > numericMaxMarks) {
        toast.error(`Invalid marks for ${student.full_name}. Enter a value between 0 and ${numericMaxMarks}.`);
        return;
      }
      entries.push({
        student_id: student.id,
        marks: val,
        max_marks: numericMaxMarks,
        remark: row.remark.trim() || null,
      });
    }

    if (entries.length === 0) {
      toast.error('Enter marks for at least one student before saving.');
      return;
    }

    setSubmitting(true);
    try {
      await resultsApi.recordMarks({
        examination_id: Number(markExamId),
        school_class_id: Number(markClassId),
        subject_id: Number(markSubjectId),
        entries,
      });
      toast.success(`Recorded and graded marks for ${entries.length} student(s).`);
      loadExams();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const filteredRcStudents = useMemo(
    () => (rcClassId ? allStudents.filter((s) => String(s.class_id ?? '') === rcClassId) : allStudents),
    [allStudents, rcClassId],
  );

  const filteredHistStudents = useMemo(
    () => (histClassId ? allStudents.filter((s) => String(s.class_id ?? '') === histClassId) : allStudents),
    [allStudents, histClassId],
  );

  const openReportCardFor = (examId: number, studentId: number) => {
    setRcExamId(String(examId));
    setRcStudentId(String(studentId));
    setTab('report-cards');
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Examinations &amp; Results</h1>
          <p className="text-sm text-slate-500">
            Create exams, record student marks, auto-calculate grades, totals &amp; averages, generate report cards, and inspect class, subject, and individual academic history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/grading"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Award className="h-4 w-4 text-emerald-600" /> Configure Grading Scales
          </Link>
          {canManageExams && (
            <button
              type="button"
              onClick={openCreateExam}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-xs"
            >
              <Plus className="h-4 w-4" /> Create Examination
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 no-print">
        {[
          { id: 'exams' as const, label: 'Examinations', icon: <FileSpreadsheet className="h-4 w-4" /> },
          ...(canRecordMarks
            ? [{ id: 'marks' as const, label: 'Record Marks', icon: <ClipboardEdit className="h-4 w-4" /> }]
            : []),
          { id: 'report-cards' as const, label: 'Report Cards', icon: <FileText className="h-4 w-4" /> },
          { id: 'performance' as const, label: 'Class & Subject Performance', icon: <BarChart3 className="h-4 w-4" /> },
          { id: 'history' as const, label: 'Student Academic History', icon: <History className="h-4 w-4" /> },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === item.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: EXAMINATIONS */}
      {tab === 'exams' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
            <select
              aria-label="Filter exams by academic year"
              value={examYearFilter}
              onChange={(e) => setExamYearFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All Academic Years</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.name}{y.is_current ? ' (Current)' : ''}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter exams by status"
              value={examStatusFilter}
              onChange={(e) => setExamStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
              <option value="published">Published</option>
            </select>
          </div>

          {loadingExams ? (
            <LoadingSpinner label="Loading examinations..." />
          ) : exams.length === 0 ? (
            <EmptyState
              title="No examinations created yet"
              description="Click 'Create Examination' to schedule a term exam and begin recording student marks."
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {exams.map((exam) => (
                <div
                  key={exam.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4 hover:border-blue-200 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-slate-900">{exam.name}</h2>
                        <p className="text-xs text-slate-500">
                          {exam.academic_year?.name ?? 'Year'} • {exam.academic_term?.name ?? 'Term'} •{' '}
                          {formatDate(exam.start_date)} – {formatDate(exam.end_date)}
                        </p>
                      </div>
                      <Badge tone={statusTone(exam.status)}>{exam.status}</Badge>
                    </div>

                    {exam.description && (
                      <p className="text-xs text-slate-600">{exam.description}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge tone="indigo">
                        Scale: {exam.grading_scale?.name ?? 'Default'}
                      </Badge>
                      <Badge tone="blue">{exam.results_count ?? 0} mark entries</Badge>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canRecordMarks && (
                        <button
                          type="button"
                          onClick={() => {
                            setMarkExamId(String(exam.id));
                            setTab('marks');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <ClipboardEdit className="h-3.5 w-3.5" /> Record Marks
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRcExamId(String(exam.id));
                          setTab('report-cards');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <FileText className="h-3.5 w-3.5" /> Report Cards
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPerfExamId(String(exam.id));
                          setTab('performance');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <BarChart3 className="h-3.5 w-3.5" /> Performance
                      </button>
                    </div>

                    {canManageExams && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditExam(exam)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600"
                          title="Edit Examination"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteExamTarget(exam)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete Examination"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RECORD MARKS */}
      {tab === 'marks' && canRecordMarks && (
        <form ref={marksFormRef} onSubmit={handleSaveMarks} noValidate className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label htmlFor="mark-exam-id" className="block text-xs font-medium text-slate-700 mb-1">
                  Examination *
                </label>
                <select
                  id="mark-exam-id"
                  name="examination_id"
                  value={markExamId}
                  onChange={(e) => setMarkExamId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select exam *</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mark-class-id" className="block text-xs font-medium text-slate-700 mb-1">
                  Class *
                </label>
                <select
                  id="mark-class-id"
                  name="school_class_id"
                  value={markClassId}
                  onChange={(e) => {
                    setMarkClassId(e.target.value);
                    setMarkStreamId('');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select class *</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mark-stream-id" className="block text-xs font-medium text-slate-700 mb-1">
                  Stream (Optional)
                </label>
                <select
                  id="mark-stream-id"
                  name="stream_id"
                  value={markStreamId}
                  onChange={(e) => setMarkStreamId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">All Streams</option>
                  {selectedMarkClass?.streams?.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mark-subject-id" className="block text-xs font-medium text-slate-700 mb-1">
                  Subject *
                </label>
                <select
                  id="mark-subject-id"
                  name="subject_id"
                  value={markSubjectId}
                  onChange={(e) => setMarkSubjectId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select subject *</option>
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name} ({sub.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mark-max" className="block text-xs font-medium text-slate-700 mb-1">
                  Max Marks *
                </label>
                <input
                  id="mark-max"
                  name="max_marks"
                  type="number"
                  min={1}
                  max={1000}
                  value={maxMarks}
                  onChange={(e) => setMaxMarks(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            {activeMarkScale && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">
                  Active Grading Scale ({activeMarkScale.name}):
                </span>
                {activeMarkScale.bands.map((b) => (
                  <Badge key={b.grade} tone={gradeBadgeTone(b.grade)}>
                    {b.grade}: {Number(b.min_score)}–{Number(b.max_score)}%
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {loadingMarksRoster ? (
            <LoadingSpinner label="Loading class roster and existing marks..." />
          ) : !markClassId || !markSubjectId || !markExamId ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Select an <strong>Examination</strong>, <strong>Class</strong>, and <strong>Subject</strong> above to record student marks and automatically calculate grades.
            </div>
          ) : classStudents.length === 0 ? (
            <EmptyState
              title="No active students found in this class"
              description="Enroll or assign students to this class/stream before recording marks."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              {/* Live Totals & Averages Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 border-b border-slate-200 bg-slate-50 p-4 text-xs">
                <div>
                  <p className="text-slate-500">Graded Students</p>
                  <p className="text-base font-bold text-slate-900">
                    {liveMarksStats.count} / {classStudents.length}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Total Marks</p>
                  <p className="text-base font-bold font-mono text-slate-900">
                    {liveMarksStats.total.toFixed(1)} / {liveMarksStats.totalMax}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Class Average</p>
                  <p className="text-base font-bold text-blue-700">
                    {liveMarksStats.avgPct.toFixed(2)}% ({liveMarksStats.avgGrade})
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Highest %</p>
                  <p className="text-base font-bold text-emerald-700">
                    {liveMarksStats.highestPct.toFixed(1)}%
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Lowest %</p>
                  <p className="text-base font-bold text-rose-700">
                    {liveMarksStats.lowestPct.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3 w-36">Marks (/{numericMaxMarks})</th>
                      <th className="px-4 py-3 w-28">Percentage</th>
                      <th className="px-4 py-3 w-24">Grade</th>
                      <th className="px-4 py-3">Remark</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classStudents.map((s) => {
                      const entry = marksDraft[s.id] ?? { marks: '', remark: '' };
                      const raw = entry.marks.trim();
                      const val = raw !== '' ? Number(raw) : NaN;
                      const valid = !Number.isNaN(val) && val >= 0 && val <= numericMaxMarks;
                      const pct = valid ? (val / numericMaxMarks) * 100 : null;
                      const matched = pct !== null ? matchBandForScore(activeMarkScale, pct) : null;

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5">
                            <p className="font-semibold text-slate-900">{s.full_name}</p>
                            <p className="text-xs font-mono text-slate-500">
                              {s.admission_number}{s.stream ? ` • ${s.stream.name}` : ''}
                            </p>
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              aria-label={`Marks for ${s.full_name}`}
                              name={`marks_${s.id}`}
                              type="number"
                              min={0}
                              max={numericMaxMarks}
                              step="0.5"
                              placeholder={`0–${numericMaxMarks}`}
                              value={entry.marks}
                              onChange={(e) =>
                                setMarksDraft((prev) => ({
                                  ...prev,
                                  [s.id]: { ...entry, marks: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
                            />
                          </td>
                          <td className="px-4 py-2.5 font-mono font-semibold text-slate-800">
                            {pct !== null ? `${pct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="px-4 py-2.5">
                            {matched ? (
                              <Badge tone={gradeBadgeTone(matched.grade)}>{matched.grade}</Badge>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              aria-label={`Remark for ${s.full_name}`}
                              name={`remark_${s.id}`}
                              placeholder={matched?.remark || 'Auto remark from grade'}
                              value={entry.remark}
                              onChange={(e) =>
                                setMarksDraft((prev) => ({
                                  ...prev,
                                  [s.id]: { ...entry, remark: e.target.value },
                                }))
                              }
                              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-4 py-3">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {submitting ? 'Saving Marks...' : 'Save Marks & Calculate Grades'}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* TAB 3: STUDENT REPORT CARDS */}
      {tab === 'report-cards' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-white p-4 no-print">
            <div>
              <label htmlFor="rc-exam-id" className="block text-xs font-medium text-slate-700 mb-1">
                Examination
              </label>
              <select
                id="rc-exam-id"
                value={rcExamId}
                onChange={(e) => setRcExamId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select examination</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rc-class-id" className="block text-xs font-medium text-slate-700 mb-1">
                Filter by Class
              </label>
              <select
                id="rc-class-id"
                value={rcClassId}
                onChange={(e) => {
                  setRcClassId(e.target.value);
                  setRcStudentId('');
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rc-student-id" className="block text-xs font-medium text-slate-700 mb-1">
                Student
              </label>
              <select
                id="rc-student-id"
                value={rcStudentId}
                onChange={(e) => setRcStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select student</option>
                {filteredRcStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.admission_number})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingRc ? (
            <LoadingSpinner label="Generating student report card..." />
          ) : !reportCard ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Select an <strong>Examination</strong> and a <strong>Student</strong> above to generate a printable report card.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 shadow-xs">
              {/* Report Card Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">
                    Official Academic Report Card
                  </p>
                  <h2 className="text-2xl font-extrabold text-slate-900">{reportCard.school_name}</h2>
                  <p className="text-sm text-slate-600">
                    {reportCard.examination.name} • {reportCard.examination.academic_year || '—'} •{' '}
                    {reportCard.examination.academic_term || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 no-print"
                >
                  <Printer className="h-4 w-4" /> Print Report Card
                </button>
              </div>

              {/* Student Details */}
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
                <div>
                  <dt className="text-slate-500">Student Name</dt>
                  <dd className="mt-0.5 font-bold text-slate-900">{reportCard.student.full_name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Admission Number</dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                    {reportCard.student.admission_number}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Class &amp; Stream</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {reportCard.student.class_name || 'Unassigned'}
                    {reportCard.student.stream_name ? ` (${reportCard.student.stream_name})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Academic Year</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900">
                    {reportCard.student.academic_year || reportCard.examination.academic_year || '—'}
                  </dd>
                </div>
              </dl>

              {/* Subjects Marks Table */}
              {reportCard.subjects.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Subject</th>
                        <th className="px-4 py-2.5 text-right">Marks</th>
                        <th className="px-4 py-2.5 text-right">Out Of</th>
                        <th className="px-4 py-2.5 text-right">Percentage</th>
                        <th className="px-4 py-2.5 text-center">Grade</th>
                        <th className="px-4 py-2.5">Remark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportCard.subjects.map((row) => (
                        <tr key={row.subject_id}>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-500">
                            {row.subject_code || '—'}
                          </td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {row.subject_name}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                            {Number(row.marks).toFixed(1)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                            {Number(row.max_marks).toFixed(0)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-blue-700">
                            {Number(row.percentage).toFixed(1)}%
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            <Badge tone={gradeBadgeTone(row.grade)}>{row.grade}</Badge>
                          </td>
                          <td className="px-4 py-2.5 text-xs text-slate-600">{row.remark || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 font-semibold text-slate-900 border-t-2 border-slate-200">
                      <tr>
                        <td colSpan={2} className="px-4 py-2.5">
                          Total ({reportCard.summary.subjects_count} Subjects)
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {Number(reportCard.summary.total_marks).toFixed(1)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {Number(reportCard.summary.total_max_marks).toFixed(0)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-blue-700">
                          {Number(reportCard.summary.average_percentage).toFixed(2)}%
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <Badge tone={gradeBadgeTone(reportCard.summary.overall_grade)}>
                            {reportCard.summary.overall_grade}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-xs">{reportCard.summary.overall_remark}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <p className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800">
                  No marks have been recorded yet for this student in {reportCard.examination.name}.
                </p>
              )}

              {/* Totals, Averages, Rank & Attendance Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-[11px] text-slate-500">Total Marks</p>
                  <p className="mt-0.5 text-lg font-bold font-mono text-slate-900">
                    {Number(reportCard.summary.total_marks).toFixed(1)} /{' '}
                    {Number(reportCard.summary.total_max_marks).toFixed(0)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-blue-50/60 p-3.5">
                  <p className="text-[11px] text-blue-700">Average Score</p>
                  <p className="mt-0.5 text-lg font-bold text-blue-900">
                    {Number(reportCard.summary.average_percentage).toFixed(2)}%
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-emerald-50/60 p-3.5">
                  <p className="text-[11px] text-emerald-700">Overall Grade</p>
                  <p className="mt-0.5 text-lg font-bold text-emerald-900">
                    {reportCard.summary.overall_grade}{' '}
                    <span className="text-xs font-medium">
                      ({reportCard.summary.overall_remark || '—'})
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-indigo-50/60 p-3.5">
                  <p className="text-[11px] text-indigo-700">Class Position</p>
                  <p className="mt-0.5 text-lg font-bold text-indigo-900">
                    {reportCard.summary.class_rank
                      ? `#${reportCard.summary.class_rank} of ${reportCard.summary.class_size}`
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Grading Key & Signature Lines */}
              {reportCard.grading_scale && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-1.5">
                  <p className="font-semibold text-slate-700">
                    Grading Key — {reportCard.grading_scale.name}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {reportCard.grading_scale.bands.map((b) => (
                      <span key={b.grade} className="rounded-md bg-white border border-slate-200 px-2 py-0.5 font-mono">
                        <strong>{b.grade}:</strong> {Number(b.min_score)}–{Number(b.max_score)}%
                        {b.remark ? ` (${b.remark})` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6 text-xs text-slate-500">
                <div className="border-t border-slate-300 pt-2 text-center">Class Teacher&apos;s Signature</div>
                <div className="border-t border-slate-300 pt-2 text-center">Head Teacher / Principal</div>
                <div className="border-t border-slate-300 pt-2 text-center">Parent / Guardian</div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CLASS & SUBJECT PERFORMANCE */}
      {tab === 'performance' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <select
              aria-label="Filter performance by examination"
              value={perfExamId}
              onChange={(e) => setPerfExamId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All Examinations</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter performance by class"
              value={perfClassId}
              onChange={(e) => setPerfClassId(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All Classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {loadingPerf ? (
            <LoadingSpinner label="Calculating class and subject performance..." />
          ) : !performance || performance.overall_summary.total_entries === 0 ? (
            <EmptyState
              title="No examination results found"
              description="Record student marks for an examination to view class and subject performance analytics."
            />
          ) : (
            <>
              {/* Overall Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Overall Average</p>
                  <p className="mt-1 text-2xl font-bold text-blue-700">
                    {performance.overall_summary.average_percentage}%
                  </p>
                  <Badge tone={gradeBadgeTone(performance.overall_summary.overall_grade)}>
                    Grade {performance.overall_summary.overall_grade}
                  </Badge>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Pass Rate</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    {performance.overall_summary.pass_rate}%
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Students Assessed</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">
                    {performance.overall_summary.students_assessed}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Highest Score</p>
                  <p className="mt-1 text-2xl font-bold text-emerald-700">
                    {performance.overall_summary.highest_percentage}%
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs text-slate-500">Lowest Score</p>
                  <p className="mt-1 text-2xl font-bold text-rose-700">
                    {performance.overall_summary.lowest_percentage}%
                  </p>
                </div>
              </div>

              {/* Grade Distribution */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-base font-semibold text-slate-900">Grade Distribution</h2>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {Object.entries(performance.overall_summary.grade_distribution).map(([grade, count]) => {
                    const pct = performance.overall_summary.total_entries
                      ? Math.round((count / performance.overall_summary.total_entries) * 100)
                      : 0;
                    return (
                      <div key={grade} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
                        <Badge tone={gradeBadgeTone(grade)}>Grade {grade}</Badge>
                        <p className="mt-1.5 text-xl font-bold text-slate-900">{count}</p>
                        <p className="text-[11px] text-slate-500">{pct}% of entries</p>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Performance by Class & Performance by Subject */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="border-b border-slate-200 px-5 py-3.5">
                    <h2 className="text-base font-semibold text-slate-900">Performance by Class</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                      <thead className="bg-slate-50 text-left uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5">Class</th>
                          <th className="px-4 py-2.5 text-right">Students</th>
                          <th className="px-4 py-2.5 text-right">Avg %</th>
                          <th className="px-4 py-2.5 text-right">Pass Rate</th>
                          <th className="px-4 py-2.5 text-center">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {performance.by_class.map((row) => (
                          <tr key={row.class_id}>
                            <td className="px-4 py-2.5 font-semibold text-slate-900">{row.class_name}</td>
                            <td className="px-4 py-2.5 text-right">{row.students_count}</td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-blue-700">
                              {row.average_percentage}%
                            </td>
                            <td className="px-4 py-2.5 text-right">{row.pass_rate}%</td>
                            <td className="px-4 py-2.5 text-center">
                              <Badge tone={gradeBadgeTone(row.overall_grade)}>{row.overall_grade}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="border-b border-slate-200 px-5 py-3.5">
                    <h2 className="text-base font-semibold text-slate-900">Performance by Subject</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                      <thead className="bg-slate-50 text-left uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5">Subject</th>
                          <th className="px-4 py-2.5 text-right">Avg %</th>
                          <th className="px-4 py-2.5 text-right">High / Low</th>
                          <th className="px-4 py-2.5 text-right">Pass Rate</th>
                          <th className="px-4 py-2.5 text-center">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {performance.by_subject.map((row) => (
                          <tr key={row.subject_id}>
                            <td className="px-4 py-2.5">
                              <span className="font-semibold text-slate-900">{row.subject_name}</span>{' '}
                              <span className="font-mono text-slate-400">({row.subject_code})</span>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-blue-700">
                              {row.average_percentage}%
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-slate-600">
                              {row.highest_percentage}% / {row.lowest_percentage}%
                            </td>
                            <td className="px-4 py-2.5 text-right">{row.pass_rate}%</td>
                            <td className="px-4 py-2.5 text-center">
                              <Badge tone={gradeBadgeTone(row.overall_grade)}>{row.overall_grade}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>

              {/* Class × Subject Detailed Breakdown */}
              <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div className="border-b border-slate-200 px-5 py-3.5 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-blue-600" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Class &amp; Subject Breakdown
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-xs">
                    <thead className="bg-slate-50 text-left uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Class</th>
                        <th className="px-4 py-2.5">Subject</th>
                        <th className="px-4 py-2.5 text-right">Entries</th>
                        <th className="px-4 py-2.5 text-right">Average %</th>
                        <th className="px-4 py-2.5 text-right">Highest</th>
                        <th className="px-4 py-2.5 text-right">Lowest</th>
                        <th className="px-4 py-2.5 text-right">Pass Rate</th>
                        <th className="px-4 py-2.5 text-center">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {performance.by_class_and_subject.map((row) => (
                        <tr key={`${row.class_id}-${row.subject_id}`}>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">{row.class_name}</td>
                          <td className="px-4 py-2.5">{row.subject_name}</td>
                          <td className="px-4 py-2.5 text-right">{row.entries}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-blue-700">
                            {row.average_percentage}%
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-emerald-700">
                            {row.highest_percentage}%
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-rose-700">
                            {row.lowest_percentage}%
                          </td>
                          <td className="px-4 py-2.5 text-right">{row.pass_rate}%</td>
                          <td className="px-4 py-2.5 text-center">
                            <Badge tone={gradeBadgeTone(row.overall_grade)}>{row.overall_grade}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Top Performing Students */}
              {performance.top_students.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="border-b border-slate-200 px-5 py-3.5 flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-500" />
                    <h2 className="text-base font-semibold text-slate-900">Student Rankings (Totals &amp; Averages)</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                      <thead className="bg-slate-50 text-left uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5">Rank</th>
                          <th className="px-4 py-2.5">Student</th>
                          <th className="px-4 py-2.5">Class</th>
                          <th className="px-4 py-2.5 text-right">Subjects</th>
                          <th className="px-4 py-2.5 text-right">Total Marks</th>
                          <th className="px-4 py-2.5 text-right">Average %</th>
                          <th className="px-4 py-2.5 text-center">Grade</th>
                          <th className="px-4 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {performance.top_students.map((st) => (
                          <tr key={st.student_id}>
                            <td className="px-4 py-2.5 font-bold text-slate-900">#{st.rank}</td>
                            <td className="px-4 py-2.5">
                              <p className="font-semibold text-slate-900">{st.full_name}</p>
                              <p className="font-mono text-[11px] text-slate-500">{st.admission_number}</p>
                            </td>
                            <td className="px-4 py-2.5">
                              {st.class_name}{st.stream_name ? ` (${st.stream_name})` : ''}
                            </td>
                            <td className="px-4 py-2.5 text-right">{st.subjects_count}</td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold">
                              {st.total_marks} / {st.total_max_marks}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-semibold text-blue-700">
                              {st.average_percentage}%
                            </td>
                            <td className="px-4 py-2.5 text-center">
                              <Badge tone={gradeBadgeTone(st.overall_grade)}>{st.overall_grade}</Badge>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setHistStudentId(String(st.student_id));
                                  setTab('history');
                                }}
                                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                              >
                                History
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 5: INDIVIDUAL STUDENT ACADEMIC HISTORY */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div>
              <label htmlFor="hist-class-id" className="block text-xs font-medium text-slate-700 mb-1">
                Filter by Class
              </label>
              <select
                id="hist-class-id"
                value={histClassId}
                onChange={(e) => {
                  setHistClassId(e.target.value);
                  setHistStudentId('');
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="hist-student-id" className="block text-xs font-medium text-slate-700 mb-1">
                Select Student
              </label>
              <select
                id="hist-student-id"
                value={histStudentId}
                onChange={(e) => setHistStudentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Choose a student to inspect academic history</option>
                {filteredHistStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.admission_number})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingHist ? (
            <LoadingSpinner label="Loading student academic history..." />
          ) : !studentHistory ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Select a <strong>Student</strong> above to inspect their longitudinal examination history, cumulative average, subjects, and attendance.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Student Profile & Cumulative Summary */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {studentHistory.student.full_name}
                    </h2>
                    <p className="text-xs text-slate-500 font-mono">
                      {studentHistory.student.admission_number} •{' '}
                      {studentHistory.student.school_class?.name || 'Unassigned'}
                      {studentHistory.student.stream ? ` (${studentHistory.student.stream.name})` : ''}
                      {studentHistory.student.academic_year
                        ? ` • Academic Year ${studentHistory.student.academic_year.name}`
                        : ''}
                    </p>
                  </div>
                  <Badge tone={statusTone(studentHistory.student.status)}>
                    {studentHistory.student.status}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <p className="text-slate-500">Examinations Taken</p>
                    <p className="mt-0.5 text-xl font-bold text-slate-900">
                      {studentHistory.academic_summary?.exams_taken ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl bg-blue-50/70 p-3.5">
                    <p className="text-blue-700">Cumulative Average</p>
                    <p className="mt-0.5 text-xl font-bold text-blue-900">
                      {studentHistory.academic_summary?.cumulative_average_percentage ?? '0.00'}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50/70 p-3.5">
                    <p className="text-emerald-700">Overall Grade</p>
                    <p className="mt-0.5 text-xl font-bold text-emerald-900">
                      {studentHistory.academic_summary?.overall_grade ?? 'N/A'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-indigo-50/70 p-3.5">
                    <p className="text-indigo-700">Attendance Rate</p>
                    <p className="mt-0.5 text-xl font-bold text-indigo-900">
                      {studentHistory.attendance_summary.attendance_rate}%
                    </p>
                  </div>
                </div>
              </div>

              {/* Exam-by-exam history */}
              {studentHistory.exam_history && studentHistory.exam_history.length > 0 ? (
                <div className="space-y-4">
                  {studentHistory.exam_history.map((examEntry) => (
                    <section
                      key={examEntry.examination_id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-base font-bold text-slate-900">
                            {examEntry.examination_name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {examEntry.academic_year || '—'} • {examEntry.academic_term || '—'} •{' '}
                            {examEntry.class_name || 'Class'}
                            {examEntry.class_rank
                              ? ` • Rank #${examEntry.class_rank} of ${examEntry.class_size}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone="blue">
                            Total: {Number(examEntry.total_marks).toFixed(1)}/{Number(examEntry.total_max_marks).toFixed(0)}
                          </Badge>
                          <Badge tone="indigo">Avg: {Number(examEntry.average_percentage).toFixed(2)}%</Badge>
                          <Badge tone={gradeBadgeTone(examEntry.overall_grade)}>
                            Grade {examEntry.overall_grade}
                          </Badge>
                          <button
                            type="button"
                            onClick={() =>
                              openReportCardFor(examEntry.examination_id, studentHistory.student.id)
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <FileText className="h-3.5 w-3.5" /> Report Card
                          </button>
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-slate-200">
                        <table className="min-w-full divide-y divide-slate-200 text-xs">
                          <thead className="bg-slate-50 text-left uppercase text-slate-500">
                            <tr>
                              <th className="px-3.5 py-2">Subject</th>
                              <th className="px-3.5 py-2 text-right">Marks</th>
                              <th className="px-3.5 py-2 text-right">Percentage</th>
                              <th className="px-3.5 py-2 text-center">Grade</th>
                              <th className="px-3.5 py-2">Remark</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {examEntry.results.map((r) => (
                              <tr key={r.id}>
                                <td className="px-3.5 py-2 font-medium text-slate-900">
                                  {r.subject_name}{' '}
                                  <span className="font-mono text-slate-400">({r.subject_code})</span>
                                </td>
                                <td className="px-3.5 py-2 text-right font-mono">
                                  {Number(r.marks).toFixed(1)} / {Number(r.max_marks).toFixed(0)}
                                </td>
                                <td className="px-3.5 py-2 text-right font-mono font-semibold text-blue-700">
                                  {Number(r.percentage).toFixed(1)}%
                                </td>
                                <td className="px-3.5 py-2 text-center">
                                  <Badge tone={gradeBadgeTone(r.grade)}>{r.grade}</Badge>
                                </td>
                                <td className="px-3.5 py-2 text-slate-600">{r.remark || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No examination history recorded yet"
                  description="Marks recorded for this student across terms and academic years will appear here."
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* CREATE / EDIT EXAMINATION MODAL */}
      <Modal
        open={examModalOpen}
        title={editingExam ? `Edit Examination — ${editingExam.name}` : 'Create Examination'}
        onClose={() => {
          setExamModalOpen(false);
          setEditingExam(null);
        }}
        maxWidth="max-w-lg"
      >
        <form ref={examFormRef} onSubmit={handleSaveExam} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="exam-name" className="block text-xs font-medium text-slate-700 mb-1">
                Examination Name *
              </label>
              <input
                id="exam-name"
                name="name"
                placeholder="e.g. Mid-Term 1 Examinations 2026"
                value={examForm.name}
                onChange={(e) => setExamForm({ ...examForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="exam-year-id" className="block text-xs font-medium text-slate-700 mb-1">
                Academic Year *
              </label>
              <select
                id="exam-year-id"
                name="academic_year_id"
                value={examForm.academic_year_id}
                onChange={(e) => {
                  const yr = years.find((y) => String(y.id) === e.target.value);
                  const firstTerm = yr?.terms?.[0];
                  setExamForm({
                    ...examForm,
                    academic_year_id: e.target.value,
                    academic_term_id: firstTerm ? String(firstTerm.id) : '',
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select year *</option>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name}{y.is_current ? ' (Current)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exam-term-id" className="block text-xs font-medium text-slate-700 mb-1">
                Academic Term *
              </label>
              <select
                id="exam-term-id"
                name="academic_term_id"
                value={examForm.academic_term_id}
                onChange={(e) => setExamForm({ ...examForm, academic_term_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select term *</option>
                {selectedFormTerms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="exam-scale-id" className="block text-xs font-medium text-slate-700 mb-1">
                Grading Scale *
              </label>
              <select
                id="exam-scale-id"
                name="grading_scale_id"
                value={examForm.grading_scale_id}
                onChange={(e) => setExamForm({ ...examForm, grading_scale_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select grading scale *</option>
                {gradingScales.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}{sc.is_default ? ' (Default)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exam-start-date" className="block text-xs font-medium text-slate-700 mb-1">
                Start Date *
              </label>
              <input
                id="exam-start-date"
                name="start_date"
                type="date"
                value={examForm.start_date}
                onChange={(e) => setExamForm({ ...examForm, start_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="exam-end-date" className="block text-xs font-medium text-slate-700 mb-1">
                End Date *
              </label>
              <input
                id="exam-end-date"
                name="end_date"
                type="date"
                value={examForm.end_date}
                onChange={(e) => setExamForm({ ...examForm, end_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="exam-status" className="block text-xs font-medium text-slate-700 mb-1">
                Status
              </label>
              <select
                id="exam-status"
                name="status"
                value={examForm.status}
                onChange={(e) =>
                  setExamForm({
                    ...examForm,
                    status: e.target.value as 'scheduled' | 'ongoing' | 'completed' | 'published',
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="scheduled">Scheduled</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="published">Published</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="exam-description" className="block text-xs font-medium text-slate-700 mb-1">
                Description (Optional)
              </label>
              <textarea
                id="exam-description"
                name="description"
                rows={2}
                value={examForm.description}
                onChange={(e) => setExamForm({ ...examForm, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setExamModalOpen(false);
                setEditingExam(null);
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
              {submitting ? 'Saving...' : editingExam ? 'Save Changes' : 'Create Examination'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteExamTarget}
        title="Delete Examination"
        message={`Delete "${deleteExamTarget?.name}" and all recorded marks under it?`}
        confirmLabel="Delete"
        destructive
        loading={submitting}
        onConfirm={handleDeleteExam}
        onCancel={() => setDeleteExamTarget(null)}
      />
    </div>
  );
}
