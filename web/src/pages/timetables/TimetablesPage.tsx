import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coffee,
  GraduationCap,
  Layers,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Save,
  Settings2,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  academicYearsApi,
  classesApi,
  staffApi,
  subjectsApi,
  timetablesApi,
} from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type {
  AcademicYear,
  ClassTimetableResponse,
  SchoolClass,
  Subject,
  Teacher,
  TeacherTimetableResponse,
  TimetableConflictItem,
  TimetableDay,
  TimetableEntry,
  TimetablePeriod,
} from '../../types';
import { Badge } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { EmptyState } from '../../components/EmptyState';
import { StatCard } from '../../components/StatCard';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';

type TimetableTab = 'class' | 'teacher' | 'setup';

const SUBJECT_PALETTE = [
  'bg-blue-50/90 border-blue-200/90 text-blue-950',
  'bg-indigo-50/90 border-indigo-200/90 text-indigo-950',
  'bg-emerald-50/90 border-emerald-200/90 text-emerald-950',
  'bg-amber-50/90 border-amber-200/90 text-amber-950',
  'bg-violet-50/90 border-violet-200/90 text-violet-950',
  'bg-cyan-50/90 border-cyan-200/90 text-cyan-950',
  'bg-rose-50/90 border-rose-200/90 text-rose-950',
  'bg-teal-50/90 border-teal-200/90 text-teal-950',
];

function subjectCardClasses(subjectId: number): string {
  return SUBJECT_PALETTE[Math.abs(subjectId) % SUBJECT_PALETTE.length];
}

function formatTimeShort(time?: string | null): string {
  if (!time) return '--:--';
  return time.slice(0, 5);
}

function calcDurationMinutes(startTime?: string | null, endTime?: string | null): number {
  if (!startTime || !endTime) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  return Math.max(0, eh * 60 + em - (sh * 60 + sm));
}

export function TimetablesPage() {
  const { user, hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission(['timetables.manage', 'academic.manage']);
  const isTeacherOnly =
    !canManage &&
    Boolean(user?.roles?.some((r) => r.name === 'teacher' || r.name === 'class_teacher'));
  const toast = useToast();

  const [tab, setTab] = useState<TimetableTab>(isTeacherOnly ? 'teacher' : 'class');

  // Shared configuration & catalogs
  const [loadingInit, setLoadingInit] = useState(true);
  const [days, setDays] = useState<TimetableDay[]>([]);
  const [daysDraft, setDaysDraft] = useState<TimetableDay[]>([]);
  const [periods, setPeriods] = useState<TimetablePeriod[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);

  // Global academic year/term filters
  const [selectedYearId, setSelectedYearId] = useState('');
  const [selectedTermId, setSelectedTermId] = useState('');

  // Class Timetable view state
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedStreamId, setSelectedStreamId] = useState('');
  const [classTimetable, setClassTimetable] = useState<ClassTimetableResponse | null>(null);
  const [loadingClassGrid, setLoadingClassGrid] = useState(false);

  // Teacher Timetable view state
  const [selectedTeacherId, setSelectedTeacherId] = useState(
    user?.teacher_id ? String(user.teacher_id) : '',
  );
  const [teacherTimetable, setTeacherTimetable] = useState<TeacherTimetableResponse | null>(null);
  const [loadingTeacherGrid, setLoadingTeacherGrid] = useState(false);

  // Slot Create / Edit modal state
  const entryFormRef = useRef<HTMLFormElement>(null);
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimetableEntry | null>(null);
  const [deleteEntryTarget, setDeleteEntryTarget] = useState<TimetableEntry | null>(null);
  const [entryForm, setEntryForm] = useState({
    academic_year_id: '',
    academic_term_id: '',
    school_class_id: '',
    stream_id: '',
    subject_id: '',
    teacher_id: '',
    period_id: '',
    day_of_week: '',
    room: '',
    notes: '',
  });
  const [entryError, setEntryError] = useState<string | null>(null);
  const [liveConflicts, setLiveConflicts] = useState<TimetableConflictItem[]>([]);
  const [checkingConflicts, setCheckingConflicts] = useState(false);

  // Period Create / Edit modal state
  const periodFormRef = useRef<HTMLFormElement>(null);
  const [periodModalOpen, setPeriodModalOpen] = useState(false);
  const [editingPeriod, setEditingPeriod] = useState<TimetablePeriod | null>(null);
  const [deletePeriodTarget, setDeletePeriodTarget] = useState<TimetablePeriod | null>(null);
  const [periodForm, setPeriodForm] = useState({
    name: '',
    start_time: '08:00',
    end_time: '08:40',
    sort_order: '1',
    is_break: false,
  });

  const [submitting, setSubmitting] = useState(false);

  const activeDays = useMemo(
    () => days.filter((d) => d.is_active).sort((a, b) => a.sort_order - b.sort_order),
    [days],
  );

  const teachingPeriods = useMemo(
    () => periods.filter((p) => !p.is_break),
    [periods],
  );

  const selectedYear = useMemo(
    () => years.find((y) => String(y.id) === selectedYearId) ?? null,
    [years, selectedYearId],
  );

  const selectedClass = useMemo(
    () => classes.find((c) => String(c.id) === selectedClassId) ?? null,
    [classes, selectedClassId],
  );

  const entryYear = useMemo(
    () => years.find((y) => String(y.id) === entryForm.academic_year_id) ?? null,
    [years, entryForm.academic_year_id],
  );

  const entryClass = useMemo(
    () => classes.find((c) => String(c.id) === entryForm.school_class_id) ?? null,
    [classes, entryForm.school_class_id],
  );

  const loadConfig = useCallback(async () => {
    const { data } = await timetablesApi.config();
    const cfg = data.data;
    setDays(cfg.days);
    setDaysDraft(cfg.days);
    setPeriods(cfg.periods);
    return cfg;
  }, []);

  const loadInitialData = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [cfgRes, yearsRes, classesRes, subjectsRes, teachersRes] = await Promise.all([
        timetablesApi.config(),
        academicYearsApi.list(),
        classesApi.list(),
        subjectsApi.list(),
        staffApi.teachers({ per_page: 100 }).catch(() => ({ data: { data: [] as Teacher[] } })),
      ]);

      const cfg = cfgRes.data.data;
      const yearsList = yearsRes.data.data ?? [];
      const classesList = classesRes.data.data ?? [];
      const subjectsList = subjectsRes.data.data ?? [];
      const teachersList = teachersRes.data.data ?? [];

      setDays(cfg.days);
      setDaysDraft(cfg.days);
      setPeriods(cfg.periods);
      setYears(yearsList);
      setClasses(classesList);
      setSubjects(subjectsList);
      setTeachers(teachersList);

      const defaultYear =
        yearsList.find((y) => y.is_current) ??
        (cfg.current_academic_year
          ? yearsList.find((y) => y.id === cfg.current_academic_year?.id)
          : undefined) ??
        yearsList[0];

      if (defaultYear) {
        setSelectedYearId((prev) => prev || String(defaultYear.id));
        const defaultTerm =
          defaultYear.terms?.find((t) => t.is_current) ??
          (cfg.current_term ? defaultYear.terms?.find((t) => t.id === cfg.current_term?.id) : undefined);
        if (defaultTerm) {
          setSelectedTermId((prev) => prev || String(defaultTerm.id));
        }
      }

      if (classesList.length > 0) {
        setSelectedClassId((prev) => prev || String(classesList[0].id));
      }

      if (teachersList.length > 0) {
        setSelectedTeacherId((prev) => {
          if (prev) return prev;
          if (user?.teacher_id) return String(user.teacher_id);
          return String(teachersList[0].id);
        });
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoadingInit(false);
    }
  }, [toast, user?.teacher_id]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const loadClassTimetable = useCallback(async () => {
    if (!selectedClassId) {
      setClassTimetable(null);
      return;
    }
    setLoadingClassGrid(true);
    try {
      const { data } = await timetablesApi.byClass(Number(selectedClassId), {
        stream_id: selectedStreamId || undefined,
        academic_year_id: selectedYearId || undefined,
        academic_term_id: selectedTermId || undefined,
      });
      setClassTimetable(data.data);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoadingClassGrid(false);
    }
  }, [selectedClassId, selectedStreamId, selectedYearId, selectedTermId, toast]);

  const loadTeacherTimetable = useCallback(async () => {
    if (!selectedTeacherId) {
      setTeacherTimetable(null);
      return;
    }
    setLoadingTeacherGrid(true);
    try {
      const { data } = await timetablesApi.byTeacher(Number(selectedTeacherId), {
        academic_year_id: selectedYearId || undefined,
        academic_term_id: selectedTermId || undefined,
      });
      setTeacherTimetable(data.data);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoadingTeacherGrid(false);
    }
  }, [selectedTeacherId, selectedYearId, selectedTermId, toast]);

  useEffect(() => {
    if (!loadingInit && tab === 'class' && selectedClassId) {
      loadClassTimetable();
    }
  }, [loadingInit, tab, selectedClassId, selectedStreamId, selectedYearId, selectedTermId, loadClassTimetable]);

  useEffect(() => {
    if (!loadingInit && tab === 'teacher' && selectedTeacherId) {
      loadTeacherTimetable();
    }
  }, [loadingInit, tab, selectedTeacherId, selectedYearId, selectedTermId, loadTeacherTimetable]);

  // Live conflict check while editing/creating a timetable slot
  useEffect(() => {
    if (!entryModalOpen) {
      setLiveConflicts([]);
      return;
    }
    const {
      academic_year_id,
      academic_term_id,
      school_class_id,
      stream_id,
      teacher_id,
      period_id,
      day_of_week,
    } = entryForm;

    if (!academic_year_id || !school_class_id || !teacher_id || !period_id || !day_of_week) {
      setLiveConflicts([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCheckingConflicts(true);
      try {
        const { data } = await timetablesApi.checkConflicts({
          academic_year_id: Number(academic_year_id),
          academic_term_id: academic_term_id ? Number(academic_term_id) : null,
          school_class_id: Number(school_class_id),
          stream_id: stream_id ? Number(stream_id) : null,
          teacher_id: Number(teacher_id),
          period_id: Number(period_id),
          day_of_week: Number(day_of_week),
          ignore_entry_id: editingEntry?.id ?? null,
        });
        if (!cancelled) {
          setLiveConflicts(data.data.conflicts ?? []);
        }
      } catch {
        if (!cancelled) {
          setLiveConflicts([]);
        }
      } finally {
        if (!cancelled) {
          setCheckingConflicts(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    entryModalOpen,
    entryForm.academic_year_id,
    entryForm.academic_term_id,
    entryForm.school_class_id,
    entryForm.stream_id,
    entryForm.teacher_id,
    entryForm.period_id,
    entryForm.day_of_week,
    editingEntry?.id,
  ]);

  const { validate: validateEntryForm } = useJqueryValidation(entryFormRef, {
    enabled: entryModalOpen,
    resetKey: editingEntry?.id ?? (entryModalOpen ? 'new' : 'closed'),
    rules: {
      entry_academic_year_id: { required: true },
      entry_class_id: { required: true },
      entry_day_of_week: { required: true },
      entry_period_id: { required: true },
      entry_subject_id: { required: true },
      entry_teacher_id: { required: true },
      entry_room: { maxlength: 50 },
      entry_notes: { maxlength: 255 },
    },
    messages: {
      entry_academic_year_id: { required: 'Please select an academic year.' },
      entry_class_id: { required: 'Please select a class.' },
      entry_day_of_week: { required: 'Please select a school day.' },
      entry_period_id: { required: 'Please select a period.' },
      entry_subject_id: { required: 'Please select a subject.' },
      entry_teacher_id: { required: 'Please assign a teacher.' },
    },
  });

  const { validate: validatePeriodForm } = useJqueryValidation(periodFormRef, {
    enabled: periodModalOpen,
    resetKey: editingPeriod?.id ?? (periodModalOpen ? 'new' : 'closed'),
    rules: {
      period_name: { required: true, maxlength: 60 },
      period_start_time: { required: true },
      period_end_time: { required: true, timeAfter: '#period_start_time' },
      period_sort_order: { required: true, digits: true, min: 1 },
    },
    messages: {
      period_name: { required: 'Please enter a period name (e.g. Period 1).' },
      period_start_time: { required: 'Please choose a start time.' },
      period_end_time: {
        required: 'Please choose an end time.',
        timeAfter: 'End time must be after start time.',
      },
      period_sort_order: {
        required: 'Enter a display order.',
        digits: 'Order must be a whole number.',
      },
    },
  });

  const openCreateEntry = (prefill?: {
    day_of_week?: number;
    period_id?: number;
    school_class_id?: string;
    stream_id?: string;
    teacher_id?: string;
  }) => {
    setEditingEntry(null);
    setEntryError(null);
    setLiveConflicts([]);

    const classId = prefill?.school_class_id ?? selectedClassId ?? (classes[0] ? String(classes[0].id) : '');
    const streamId = prefill?.stream_id ?? (tab === 'class' ? selectedStreamId : '');
    const matchedClass = classes.find((c) => String(c.id) === classId);
    const matchedStream = matchedClass?.streams?.find((s) => String(s.id) === streamId);

    setEntryForm({
      academic_year_id: selectedYearId || (years[0] ? String(years[0].id) : ''),
      academic_term_id: selectedTermId || '',
      school_class_id: classId,
      stream_id: streamId,
      subject_id: subjects[0] ? String(subjects[0].id) : '',
      teacher_id: prefill?.teacher_id ?? (tab === 'teacher' ? selectedTeacherId : teachers[0] ? String(teachers[0].id) : ''),
      period_id: prefill?.period_id
        ? String(prefill.period_id)
        : teachingPeriods[0]
          ? String(teachingPeriods[0].id)
          : '',
      day_of_week: prefill?.day_of_week
        ? String(prefill.day_of_week)
        : activeDays[0]
          ? String(activeDays[0].day_of_week)
          : '1',
      room: matchedStream?.room ?? '',
      notes: '',
    });
    setEntryModalOpen(true);
  };

  const openEditEntry = (entry: TimetableEntry) => {
    setEditingEntry(entry);
    setEntryError(null);
    setLiveConflicts([]);
    setEntryForm({
      academic_year_id: String(entry.academic_year_id),
      academic_term_id: entry.academic_term_id ? String(entry.academic_term_id) : '',
      school_class_id: String(entry.school_class_id),
      stream_id: entry.stream_id ? String(entry.stream_id) : '',
      subject_id: String(entry.subject_id),
      teacher_id: String(entry.teacher_id),
      period_id: String(entry.period_id),
      day_of_week: String(entry.day_of_week),
      room: entry.room ?? '',
      notes: entry.notes ?? '',
    });
    setEntryModalOpen(true);
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setEntryError(null);
    if (!validateEntryForm()) return;

    setSubmitting(true);
    try {
      const payload = {
        academic_year_id: Number(entryForm.academic_year_id),
        academic_term_id: entryForm.academic_term_id ? Number(entryForm.academic_term_id) : null,
        school_class_id: Number(entryForm.school_class_id),
        stream_id: entryForm.stream_id ? Number(entryForm.stream_id) : null,
        subject_id: Number(entryForm.subject_id),
        teacher_id: Number(entryForm.teacher_id),
        period_id: Number(entryForm.period_id),
        day_of_week: Number(entryForm.day_of_week),
        room: entryForm.room.trim() || null,
        notes: entryForm.notes.trim() || null,
      };

      if (editingEntry) {
        await timetablesApi.update(editingEntry.id, payload);
        toast.success('Timetable lesson updated.');
      } else {
        await timetablesApi.create(payload);
        toast.success('Lesson scheduled successfully.');
      }

      setEntryModalOpen(false);
      await Promise.all([
        loadConfig(),
        tab === 'class' ? loadClassTimetable() : Promise.resolve(),
        tab === 'teacher' ? loadTeacherTimetable() : Promise.resolve(),
      ]);
    } catch (err) {
      const message = extractApiError(err);
      setEntryError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async () => {
    if (!deleteEntryTarget) return;
    setSubmitting(true);
    try {
      await timetablesApi.remove(deleteEntryTarget.id);
      toast.success('Timetable lesson removed.');
      setDeleteEntryTarget(null);
      await Promise.all([
        loadConfig(),
        tab === 'class' ? loadClassTimetable() : Promise.resolve(),
        tab === 'teacher' ? loadTeacherTimetable() : Promise.resolve(),
      ]);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // School Days handlers
  const toggleDayDraft = (dayOfWeek: number) => {
    setDaysDraft((prev) =>
      prev.map((d) => (d.day_of_week === dayOfWeek ? { ...d, is_active: !d.is_active } : d)),
    );
  };

  const applyDaysPreset = (activeNumbers: number[]) => {
    setDaysDraft((prev) =>
      prev.map((d) => ({ ...d, is_active: activeNumbers.includes(d.day_of_week) })),
    );
  };

  const handleSaveDays = async () => {
    const activeCount = daysDraft.filter((d) => d.is_active).length;
    if (activeCount < 1) {
      toast.error('At least one school day must remain active.');
      return;
    }

    setSubmitting(true);
    try {
      const { data } = await timetablesApi.syncDays(
        daysDraft.map((d) => ({
          day_of_week: d.day_of_week,
          is_active: d.is_active,
          name: d.name,
          short_name: d.short_name,
          sort_order: d.sort_order,
        })),
      );
      setDays(data.data);
      setDaysDraft(data.data);
      toast.success('School days configuration saved.');
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Period modal handlers
  const openCreatePeriod = () => {
    setEditingPeriod(null);
    const lastPeriod = periods[periods.length - 1];
    const nextStart = lastPeriod ? formatTimeShort(lastPeriod.end_time) : '08:00';
    const [hh, mm] = nextStart.split(':').map(Number);
    const totalEnd = Math.min(23 * 60 + 50, hh * 60 + mm + 40);
    const nextEnd = `${String(Math.floor(totalEnd / 60)).padStart(2, '0')}:${String(totalEnd % 60).padStart(2, '0')}`;

    setPeriodForm({
      name: `Period ${teachingPeriods.length + 1}`,
      start_time: nextStart,
      end_time: nextEnd,
      sort_order: String(periods.length + 1),
      is_break: false,
    });
    setPeriodModalOpen(true);
  };

  const openEditPeriod = (period: TimetablePeriod) => {
    setEditingPeriod(period);
    setPeriodForm({
      name: period.name,
      start_time: formatTimeShort(period.start_time),
      end_time: formatTimeShort(period.end_time),
      sort_order: String(period.sort_order),
      is_break: period.is_break,
    });
    setPeriodModalOpen(true);
  };

  const handleSavePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatePeriodForm()) return;

    setSubmitting(true);
    try {
      const payload = {
        name: periodForm.name.trim(),
        start_time: periodForm.start_time,
        end_time: periodForm.end_time,
        sort_order: Number(periodForm.sort_order),
        is_break: periodForm.is_break,
      };

      if (editingPeriod) {
        await timetablesApi.updatePeriod(editingPeriod.id, payload);
        toast.success('Timetable period updated.');
      } else {
        await timetablesApi.createPeriod(payload);
        toast.success('Timetable period created.');
      }

      setPeriodModalOpen(false);
      await loadConfig();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePeriod = async () => {
    if (!deletePeriodTarget) return;
    setSubmitting(true);
    try {
      await timetablesApi.deletePeriod(deletePeriodTarget.id);
      toast.success('Timetable period deleted.');
      setDeletePeriodTarget(null);
      await loadConfig();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Build lookup map (day_of_week -> period_id -> entries[]) for Class & Teacher grids
  const buildCellMap = (entries: TimetableEntry[]) => {
    const map = new Map<string, TimetableEntry[]>();
    for (const entry of entries) {
      const key = `${entry.day_of_week}-${entry.period_id}`;
      const existing = map.get(key);
      if (existing) {
        existing.push(entry);
      } else {
        map.set(key, [entry]);
      }
    }
    return map;
  };

  const classCellMap = useMemo(
    () => buildCellMap(classTimetable?.entries ?? []),
    [classTimetable?.entries],
  );

  const teacherCellMap = useMemo(
    () => buildCellMap(teacherTimetable?.entries ?? []),
    [teacherTimetable?.entries],
  );

  const daysDirty = useMemo(() => {
    if (days.length !== daysDraft.length) return true;
    return days.some((d, idx) => d.is_active !== daysDraft[idx]?.is_active);
  }, [days, daysDraft]);

  if (loadingInit) {
    return <LoadingSpinner label="Loading timetable management..." />;
  }

  const breakPeriodsCount = periods.filter((p) => p.is_break).length;
  const activeDayRange =
    activeDays.length > 0
      ? `${activeDays[0].short_name}–${activeDays[activeDays.length - 1].short_name}`
      : 'None';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <CalendarClock className="h-6 w-6 text-blue-600" />
            Timetable Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Configure school days and bell periods, build conflict-free class timetables, and inspect weekly teacher schedules.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {tab !== 'setup' && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Printer className="h-4 w-4" />
              Print Timetable
            </button>
          )}
          {canManage && tab !== 'setup' && (
            <button
              type="button"
              onClick={() => openCreateEntry()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Schedule Lesson
            </button>
          )}
          {canManage && tab === 'setup' && (
            <button
              type="button"
              onClick={openCreatePeriod}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add Period
            </button>
          )}
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <StatCard
          label="Active School Days"
          value={activeDays.length}
          subtext={`Schedule: ${activeDayRange}`}
          icon={<CalendarDays className="h-5 w-5" />}
          accent="blue"
        />
        <StatCard
          label="Daily Periods"
          value={teachingPeriods.length}
          subtext={`${breakPeriodsCount} scheduled break${breakPeriodsCount === 1 ? '' : 's'}`}
          icon={<Clock className="h-5 w-5" />}
          accent="indigo"
        />
        <StatCard
          label={tab === 'teacher' ? 'Teacher Lessons' : 'Class Lessons'}
          value={
            tab === 'teacher'
              ? teacherTimetable?.summary.total_lessons ?? 0
              : classTimetable?.summary.total_lessons ?? 0
          }
          subtext={
            tab === 'teacher'
              ? `${teacherTimetable?.summary.weekly_hours ?? 0} hrs / week`
              : `${classTimetable?.summary.weekly_hours ?? 0} hrs / week`
          }
          icon={<BookOpen className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Active Teachers"
          value={teachers.length}
          subtext={`${classes.length} classes • ${subjects.length} subjects`}
          icon={<Users className="h-5 w-5" />}
          accent="amber"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 no-print">
        <button
          type="button"
          onClick={() => setTab('class')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
            tab === 'class'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Layers className="h-4 w-4" />
          Class Timetable
        </button>
        <button
          type="button"
          onClick={() => setTab('teacher')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
            tab === 'teacher'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <UserCheck className="h-4 w-4" />
          Teacher Timetable
        </button>
        <button
          type="button"
          onClick={() => setTab('setup')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
            tab === 'setup'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Settings2 className="h-4 w-4" />
          School Days & Periods
        </button>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: CLASS TIMETABLE                                            */}
      {/* ================================================================= */}
      {tab === 'class' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs no-print">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="filter_class_year" className="block text-xs font-semibold text-slate-600 mb-1">
                  Academic Year
                </label>
                <select
                  id="filter_class_year"
                  value={selectedYearId}
                  onChange={(e) => {
                    const nextYearId = e.target.value;
                    setSelectedYearId(nextYearId);
                    const y = years.find((yr) => String(yr.id) === nextYearId);
                    const defTerm = y?.terms?.find((t) => t.is_current) ?? y?.terms?.[0];
                    setSelectedTermId(defTerm ? String(defTerm.id) : '');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">All Academic Years</option>
                  {years.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name} {y.is_current ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter_class_term" className="block text-xs font-semibold text-slate-600 mb-1">
                  Academic Term
                </label>
                <select
                  id="filter_class_term"
                  value={selectedTermId}
                  onChange={(e) => setSelectedTermId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">All Terms</option>
                  {(selectedYear?.terms ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.is_current ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter_class_id" className="block text-xs font-semibold text-slate-600 mb-1">
                  Class
                </label>
                <select
                  id="filter_class_id"
                  value={selectedClassId}
                  onChange={(e) => {
                    setSelectedClassId(e.target.value);
                    setSelectedStreamId('');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter_stream_id" className="block text-xs font-semibold text-slate-600 mb-1">
                  Stream
                </label>
                <select
                  id="filter_stream_id"
                  value={selectedStreamId}
                  onChange={(e) => setSelectedStreamId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">All Streams</option>
                  {(selectedClass?.streams ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.room ? `(${s.room})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Class Timetable Card */}
          {loadingClassGrid ? (
            <LoadingSpinner label="Loading class timetable..." />
          ) : !classTimetable ? (
            <EmptyState
              title="Select a class to view its timetable"
              description="Choose a class and stream above to inspect or manage weekly subject schedules."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <GraduationCap className="h-5 w-5 text-blue-600" />
                    {classTimetable.class.name}
                    {classTimetable.stream ? ` — ${classTimetable.stream.name} Stream` : ' — All Streams'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedYear ? `Academic Year ${selectedYear.name}` : 'All Years'}
                    {selectedTermId
                      ? ` • ${selectedYear?.terms?.find((t) => String(t.id) === selectedTermId)?.name ?? ''}`
                      : ''}
                    {classTimetable.stream?.room ? ` • Homeroom: ${classTimetable.stream.room}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="blue">{classTimetable.summary.total_lessons} Lessons</Badge>
                  <Badge tone="indigo">{classTimetable.summary.subjects_count} Subjects</Badge>
                  <Badge tone="emerald">{classTimetable.summary.teachers_count} Teachers</Badge>
                  <Badge tone="slate">{classTimetable.summary.weekly_hours} hrs/wk</Badge>
                </div>
              </div>

              {classTimetable.periods.length === 0 || classTimetable.days.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    title="School days or periods not configured"
                    description="Define active school days and bell schedule periods in the School Days & Periods tab first."
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="sticky left-0 z-10 bg-slate-900 px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[145px] border-r border-slate-800">
                          Period / Time
                        </th>
                        {classTimetable.days.map((day) => (
                          <th
                            key={day.day_of_week}
                            className="px-3 py-3 text-xs font-semibold uppercase tracking-wider min-w-[175px] border-r border-slate-800 last:border-r-0"
                          >
                            {day.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {classTimetable.periods.map((period) => {
                        if (period.is_break) {
                          return (
                            <tr key={period.id} className="bg-amber-50/70">
                              <td className="sticky left-0 z-10 bg-amber-50 px-4 py-2.5 border-r border-amber-200/80">
                                <p className="font-semibold text-amber-900 flex items-center gap-1.5 text-xs">
                                  <Coffee className="h-3.5 w-3.5 text-amber-600" />
                                  {period.name}
                                </p>
                                <p className="text-[11px] text-amber-700 font-mono">
                                  {formatTimeShort(period.start_time)} – {formatTimeShort(period.end_time)}
                                </p>
                              </td>
                              <td
                                colSpan={classTimetable.days.length}
                                className="px-4 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-amber-800"
                              >
                                {period.name} ({formatTimeShort(period.start_time)} – {formatTimeShort(period.end_time)} •{' '}
                                {period.duration_minutes ?? calcDurationMinutes(period.start_time, period.end_time)} min)
                              </td>
                            </tr>
                          );
                        }

                        return (
                          <tr key={period.id} className="hover:bg-slate-50/40">
                            <td className="sticky left-0 z-10 bg-white px-4 py-3 align-top border-r border-slate-200">
                              <p className="font-semibold text-slate-900 text-xs">{period.name}</p>
                              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                                {formatTimeShort(period.start_time)} – {formatTimeShort(period.end_time)}
                              </p>
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                {period.duration_minutes ?? calcDurationMinutes(period.start_time, period.end_time)} min
                              </p>
                            </td>

                            {classTimetable.days.map((day) => {
                              const cellEntries = classCellMap.get(`${day.day_of_week}-${period.id}`) ?? [];

                              return (
                                <td
                                  key={`${day.day_of_week}-${period.id}`}
                                  className="p-2 align-top border-r border-slate-100 last:border-r-0 min-h-[82px]"
                                >
                                  <div className="space-y-1.5">
                                    {cellEntries.map((entry) => (
                                      <div
                                        key={entry.id}
                                        className={`group rounded-xl border p-2.5 transition-shadow hover:shadow-xs ${subjectCardClasses(entry.subject_id)}`}
                                      >
                                        <div className="flex items-start justify-between gap-1.5">
                                          <div className="min-w-0">
                                            <p className="font-bold text-xs leading-snug truncate">
                                              {entry.subject_name}
                                            </p>
                                            <p className="text-[10px] font-mono opacity-75">
                                              {entry.subject_code}
                                              {!selectedStreamId && entry.stream_name ? ` • ${entry.stream_name}` : ''}
                                              {!entry.stream_id ? ' • Whole Class' : ''}
                                            </p>
                                          </div>
                                          {canManage && (
                                            <div className="flex items-center gap-0.5 shrink-0 no-print">
                                              <button
                                                type="button"
                                                onClick={() => openEditEntry(entry)}
                                                title="Edit lesson"
                                                aria-label={`Edit ${entry.subject_name} on ${day.name} ${period.name}`}
                                                className="rounded-md p-1 hover:bg-white/80 text-slate-600 hover:text-blue-700"
                                              >
                                                <Pencil className="h-3.5 w-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setDeleteEntryTarget(entry)}
                                                title="Remove lesson"
                                                aria-label={`Remove ${entry.subject_name} on ${day.name} ${period.name}`}
                                                className="rounded-md p-1 hover:bg-white/80 text-slate-600 hover:text-rose-700"
                                              >
                                                <Trash2 className="h-3.5 w-3.5" />
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                        <p className="mt-1.5 text-[11px] font-medium truncate">
                                          {entry.teacher_name}
                                        </p>
                                        {entry.room && (
                                          <p className="mt-0.5 flex items-center gap-1 text-[10px] opacity-75 truncate">
                                            <MapPin className="h-3 w-3 shrink-0" />
                                            {entry.room}
                                          </p>
                                        )}
                                      </div>
                                    ))}

                                    {canManage && (cellEntries.length === 0 || !selectedStreamId) && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openCreateEntry({
                                            day_of_week: day.day_of_week,
                                            period_id: period.id,
                                            school_class_id: selectedClassId,
                                            stream_id: selectedStreamId,
                                          })
                                        }
                                        aria-label={`Assign slot for ${day.name} ${period.name}`}
                                        className={`w-full rounded-xl border border-dashed border-slate-200 text-slate-400 hover:border-blue-400 hover:bg-blue-50/50 hover:text-blue-600 transition-colors flex items-center justify-center gap-1 text-xs font-medium no-print ${
                                          cellEntries.length === 0 ? 'py-5' : 'py-1.5 text-[11px]'
                                        }`}
                                      >
                                        <Plus className="h-3.5 w-3.5" />
                                        {cellEntries.length === 0 ? 'Assign' : 'Add stream'}
                                      </button>
                                    )}

                                    {!canManage && cellEntries.length === 0 && (
                                      <div className="py-5 text-center text-xs text-slate-300">—</div>
                                    )}
                                  </div>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: TEACHER TIMETABLE                                          */}
      {/* ================================================================= */}
      {tab === 'teacher' && (
        <div className="space-y-5">
          {/* Filter Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs no-print">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="filter_teacher_year" className="block text-xs font-semibold text-slate-600 mb-1">
                  Academic Year
                </label>
                <select
                  id="filter_teacher_year"
                  value={selectedYearId}
                  onChange={(e) => {
                    const nextYearId = e.target.value;
                    setSelectedYearId(nextYearId);
                    const y = years.find((yr) => String(yr.id) === nextYearId);
                    const defTerm = y?.terms?.find((t) => t.is_current) ?? y?.terms?.[0];
                    setSelectedTermId(defTerm ? String(defTerm.id) : '');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">All Academic Years</option>
                  {years.map((y) => (
                    <option key={y.id} value={y.id}>
                      {y.name} {y.is_current ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter_teacher_term" className="block text-xs font-semibold text-slate-600 mb-1">
                  Academic Term
                </label>
                <select
                  id="filter_teacher_term"
                  value={selectedTermId}
                  onChange={(e) => setSelectedTermId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">All Terms</option>
                  {(selectedYear?.terms ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.is_current ? '(Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="filter_teacher_id" className="block text-xs font-semibold text-slate-600 mb-1">
                  Teacher
                </label>
                <select
                  id="filter_teacher_id"
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} ({t.employee_number})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {loadingTeacherGrid ? (
            <LoadingSpinner label="Loading teacher timetable..." />
          ) : !teacherTimetable ? (
            <EmptyState
              title="Select a teacher to view their timetable"
              description="Choose a teacher above to inspect their weekly teaching schedule and workload."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <UserCheck className="h-5 w-5 text-blue-600" />
                    {teacherTimetable.teacher.full_name}
                    <span className="text-xs font-mono font-normal text-slate-500">
                      ({teacherTimetable.teacher.employee_number})
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {teacherTimetable.teacher.department || 'Teaching Staff'}
                    {teacherTimetable.teacher.specialization ? ` • ${teacherTimetable.teacher.specialization}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="blue">{teacherTimetable.summary.total_lessons} Lessons</Badge>
                  <Badge tone="indigo">{teacherTimetable.summary.classes_count} Classes</Badge>
                  <Badge tone="emerald">{teacherTimetable.summary.subjects_count} Subjects</Badge>
                  <Badge tone="slate">{teacherTimetable.summary.weekly_hours} hrs/wk</Badge>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="sticky left-0 z-10 bg-slate-900 px-4 py-3 text-xs font-semibold uppercase tracking-wider min-w-[145px] border-r border-slate-800">
                        Period / Time
                      </th>
                      {teacherTimetable.days.map((day) => (
                        <th
                          key={day.day_of_week}
                          className="px-3 py-3 text-xs font-semibold uppercase tracking-wider min-w-[175px] border-r border-slate-800 last:border-r-0"
                        >
                          {day.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {teacherTimetable.periods.map((period) => {
                      if (period.is_break) {
                        return (
                          <tr key={period.id} className="bg-amber-50/70">
                            <td className="sticky left-0 z-10 bg-amber-50 px-4 py-2.5 border-r border-amber-200/80">
                              <p className="font-semibold text-amber-900 flex items-center gap-1.5 text-xs">
                                <Coffee className="h-3.5 w-3.5 text-amber-600" />
                                {period.name}
                              </p>
                              <p className="text-[11px] text-amber-700 font-mono">
                                {formatTimeShort(period.start_time)} – {formatTimeShort(period.end_time)}
                              </p>
                            </td>
                            <td
                              colSpan={teacherTimetable.days.length}
                              className="px-4 py-2.5 text-center text-xs font-semibold uppercase tracking-wider text-amber-800"
                            >
                              {period.name} ({formatTimeShort(period.start_time)} – {formatTimeShort(period.end_time)})
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr key={period.id} className="hover:bg-slate-50/40">
                          <td className="sticky left-0 z-10 bg-white px-4 py-3 align-top border-r border-slate-200">
                            <p className="font-semibold text-slate-900 text-xs">{period.name}</p>
                            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                              {formatTimeShort(period.start_time)} – {formatTimeShort(period.end_time)}
                            </p>
                          </td>
                          {teacherTimetable.days.map((day) => {
                            const cellEntries = teacherCellMap.get(`${day.day_of_week}-${period.id}`) ?? [];

                            return (
                              <td
                                key={`${day.day_of_week}-${period.id}`}
                                className="p-2 align-top border-r border-slate-100 last:border-r-0"
                              >
                                {cellEntries.length > 0 ? (
                                  <div className="space-y-1.5">
                                    {cellEntries.map((entry) => (
                                      <div
                                        key={entry.id}
                                        className={`rounded-xl border p-2.5 ${subjectCardClasses(entry.subject_id)}`}
                                      >
                                        <div className="flex items-start justify-between gap-1.5">
                                          <div className="min-w-0">
                                            <p className="font-bold text-xs leading-snug truncate">
                                              {entry.subject_name}
                                            </p>
                                            <p className="text-[11px] font-semibold mt-0.5 truncate">
                                              {entry.class_name}
                                              {entry.stream_name ? ` (${entry.stream_name})` : ' (All Streams)'}
                                            </p>
                                          </div>
                                          {canManage && (
                                            <div className="flex items-center gap-0.5 shrink-0 no-print">
                                              <button
                                                type="button"
                                                onClick={() => openEditEntry(entry)}
                                                title="Edit lesson"
                                                className="rounded-md p-1 hover:bg-white/80 text-slate-600 hover:text-blue-700"
                                              >
                                                <Pencil className="h-3.5 w-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setDeleteEntryTarget(entry)}
                                                title="Remove lesson"
                                                className="rounded-md p-1 hover:bg-white/80 text-slate-600 hover:text-rose-700"
                                              >
                                                <Trash2 className="h-3.5 w-3.5" />
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                        {entry.room && (
                                          <p className="mt-1 flex items-center gap-1 text-[10px] opacity-75 truncate">
                                            <MapPin className="h-3 w-3 shrink-0" />
                                            {entry.room}
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                ) : canManage ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openCreateEntry({
                                        day_of_week: day.day_of_week,
                                        period_id: period.id,
                                        teacher_id: selectedTeacherId,
                                      })
                                    }
                                    className="w-full py-5 rounded-xl border border-dashed border-slate-200 text-slate-400 hover:border-blue-400 hover:bg-blue-50/50 hover:text-blue-600 transition-colors flex items-center justify-center gap-1 text-xs font-medium no-print"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    Assign
                                  </button>
                                ) : (
                                  <div className="py-5 text-center text-xs text-slate-300">Free</div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: SCHOOL DAYS & PERIODS SETUP                                */}
      {/* ================================================================= */}
      {tab === 'setup' && (
        <div className="space-y-6">
          {/* School Days Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-blue-600" />
                  School Days
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose which days of the week are active teaching days. Lessons can only be scheduled on active school days.
                </p>
              </div>
              {canManage && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyDaysPreset([1, 2, 3, 4, 5])}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Mon–Fri Standard
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDaysPreset([1, 2, 3, 4, 5, 6])}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Mon–Sat Extended
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !daysDirty}
                    onClick={handleSaveDays}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save School Days
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {daysDraft.map((day) => (
                <button
                  key={day.day_of_week}
                  type="button"
                  disabled={!canManage}
                  onClick={() => canManage && toggleDayDraft(day.day_of_week)}
                  aria-pressed={day.is_active}
                  className={`rounded-xl border p-3.5 text-left transition-all ${
                    day.is_active
                      ? 'border-blue-300 bg-blue-50/70 ring-1 ring-blue-200'
                      : 'border-slate-200 bg-slate-50/70 opacity-75'
                  } ${canManage ? 'cursor-pointer hover:shadow-xs' : 'cursor-default'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {day.short_name}
                    </span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        day.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                    />
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">{day.name}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span className={day.is_active ? 'font-semibold text-blue-700' : 'text-slate-400'}>
                      {day.is_active ? 'Active' : 'Off Day'}
                    </span>
                    <span className="text-slate-400">{day.entries_count ?? 0} slots</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Bell Schedule / Periods Card */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  Daily Periods & Breaks
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Define lesson periods and break intervals. Overlapping time ranges and lessons during breaks are automatically blocked.
                </p>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={openCreatePeriod}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="h-4 w-4" />
                  Add Period
                </button>
              )}
            </div>

            {periods.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title="No periods defined yet"
                  description="Add teaching periods and breaks to build your daily bell schedule."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3 font-semibold">#</th>
                      <th className="px-5 py-3 font-semibold">Period Name</th>
                      <th className="px-5 py-3 font-semibold">Time Range</th>
                      <th className="px-5 py-3 font-semibold">Duration</th>
                      <th className="px-5 py-3 font-semibold">Type</th>
                      <th className="px-5 py-3 font-semibold">Scheduled Lessons</th>
                      {canManage && <th className="px-5 py-3 font-semibold text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {periods.map((period) => (
                      <tr key={period.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-mono text-xs text-slate-500">{period.sort_order}</td>
                        <td className="px-5 py-3 font-semibold text-slate-900 flex items-center gap-2">
                          {period.is_break && <Coffee className="h-4 w-4 text-amber-600" />}
                          {period.name}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-700">
                          {formatTimeShort(period.start_time)} – {formatTimeShort(period.end_time)}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">
                          {period.duration_minutes ?? calcDurationMinutes(period.start_time, period.end_time)} min
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone={period.is_break ? 'amber' : 'blue'}>
                            {period.is_break ? 'Break' : 'Lesson'}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-600">{period.entries_count ?? 0}</td>
                        {canManage && (
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditPeriod(period)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletePeriodTarget(period)}
                                className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CREATE / EDIT TIMETABLE ENTRY                              */}
      {/* ================================================================= */}
      <Modal
        open={entryModalOpen}
        title={editingEntry ? 'Edit Timetable Lesson' : 'Schedule Timetable Lesson'}
        onClose={() => setEntryModalOpen(false)}
      >
        <form ref={entryFormRef} onSubmit={handleSaveEntry} noValidate className="space-y-4">
          {liveConflicts.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 space-y-1.5"
            >
              <p className="font-bold flex items-center gap-1.5 text-rose-900">
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                Scheduling Conflict Detected
              </p>
              <ul className="list-disc pl-5 space-y-1">
                {liveConflicts.map((c, idx) => (
                  <li key={`${c.field}-${idx}`}>{c.message}</li>
                ))}
              </ul>
            </div>
          )}

          {liveConflicts.length === 0 &&
            !checkingConflicts &&
            entryForm.school_class_id &&
            entryForm.teacher_id &&
            entryForm.period_id &&
            entryForm.day_of_week && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                No teacher or class conflicts detected for this time slot.
              </div>
            )}

          {entryError && (
            <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-medium text-rose-800">
              {entryError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="entry_academic_year_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Academic Year *
              </label>
              <select
                id="entry_academic_year_id"
                name="entry_academic_year_id"
                value={entryForm.academic_year_id}
                onChange={(e) => {
                  const yId = e.target.value;
                  const y = years.find((yr) => String(yr.id) === yId);
                  const defTerm = y?.terms?.find((t) => t.is_current) ?? y?.terms?.[0];
                  setEntryForm((f) => ({
                    ...f,
                    academic_year_id: yId,
                    academic_term_id: defTerm ? String(defTerm.id) : '',
                  }));
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select academic year</option>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.is_current ? '(Current)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="entry_academic_term_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Academic Term
              </label>
              <select
                id="entry_academic_term_id"
                name="entry_academic_term_id"
                value={entryForm.academic_term_id}
                onChange={(e) => setEntryForm((f) => ({ ...f, academic_term_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Terms (Full Year)</option>
                {(entryYear?.terms ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="entry_class_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Class *
              </label>
              <select
                id="entry_class_id"
                name="entry_class_id"
                value={entryForm.school_class_id}
                onChange={(e) =>
                  setEntryForm((f) => ({ ...f, school_class_id: e.target.value, stream_id: '' }))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select class</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="entry_stream_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Stream
              </label>
              <select
                id="entry_stream_id"
                name="entry_stream_id"
                value={entryForm.stream_id}
                onChange={(e) => {
                  const sid = e.target.value;
                  const streamObj = entryClass?.streams?.find((s) => String(s.id) === sid);
                  setEntryForm((f) => ({
                    ...f,
                    stream_id: sid,
                    room: f.room || streamObj?.room || '',
                  }));
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Streams (Whole Class)</option>
                {(entryClass?.streams ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.room ? `(${s.room})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="entry_day_of_week" className="block text-xs font-semibold text-slate-700 mb-1">
                School Day *
              </label>
              <select
                id="entry_day_of_week"
                name="entry_day_of_week"
                value={entryForm.day_of_week}
                onChange={(e) => setEntryForm((f) => ({ ...f, day_of_week: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select school day</option>
                {activeDays.map((d) => (
                  <option key={d.day_of_week} value={d.day_of_week}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="entry_period_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Period *
              </label>
              <select
                id="entry_period_id"
                name="entry_period_id"
                value={entryForm.period_id}
                onChange={(e) => setEntryForm((f) => ({ ...f, period_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select period</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id} disabled={p.is_break}>
                    {p.name} ({formatTimeShort(p.start_time)}–{formatTimeShort(p.end_time)})
                    {p.is_break ? ' [Break]' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="entry_subject_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Subject *
              </label>
              <select
                id="entry_subject_id"
                name="entry_subject_id"
                value={entryForm.subject_id}
                onChange={(e) => setEntryForm((f) => ({ ...f, subject_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select subject</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="entry_teacher_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Teacher *
              </label>
              <select
                id="entry_teacher_id"
                name="entry_teacher_id"
                value={entryForm.teacher_id}
                onChange={(e) => setEntryForm((f) => ({ ...f, teacher_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select teacher</option>
                {teachers.map((t) => {
                  const teachesSelected =
                    entryForm.subject_id &&
                    t.subjects?.some((sub) => String(sub.id) === entryForm.subject_id);
                  return (
                    <option key={t.id} value={t.id}>
                      {t.full_name} ({t.employee_number}){teachesSelected ? ' ★ Subject Teacher' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="entry_room" className="block text-xs font-semibold text-slate-700 mb-1">
                Room / Lab
              </label>
              <input
                id="entry_room"
                name="entry_room"
                type="text"
                value={entryForm.room}
                onChange={(e) => setEntryForm((f) => ({ ...f, room: e.target.value }))}
                placeholder="e.g. Room 101 or Physics Lab"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="entry_notes" className="block text-xs font-semibold text-slate-700 mb-1">
                Notes
              </label>
              <input
                id="entry_notes"
                name="entry_notes"
                type="text"
                value={entryForm.notes}
                onChange={(e) => setEntryForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Optional note (e.g. Practical session)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEntryModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingEntry ? 'Save Changes' : 'Schedule Lesson'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ================================================================= */}
      {/* MODAL: CREATE / EDIT PERIOD                                       */}
      {/* ================================================================= */}
      <Modal
        open={periodModalOpen}
        title={editingPeriod ? 'Edit Period' : 'Add Timetable Period'}
        onClose={() => setPeriodModalOpen(false)}
        maxWidth="max-w-lg"
      >
        <form ref={periodFormRef} onSubmit={handleSavePeriod} noValidate className="space-y-4">
          <div>
            <label htmlFor="period_name" className="block text-xs font-semibold text-slate-700 mb-1">
              Period Name *
            </label>
            <input
              id="period_name"
              name="period_name"
              type="text"
              value={periodForm.name}
              onChange={(e) => setPeriodForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. Period 1 or Morning Break"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="period_start_time" className="block text-xs font-semibold text-slate-700 mb-1">
                Start Time *
              </label>
              <input
                id="period_start_time"
                name="period_start_time"
                type="time"
                value={periodForm.start_time}
                onChange={(e) => setPeriodForm((f) => ({ ...f, start_time: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="period_end_time" className="block text-xs font-semibold text-slate-700 mb-1">
                End Time *
              </label>
              <input
                id="period_end_time"
                name="period_end_time"
                type="time"
                value={periodForm.end_time}
                onChange={(e) => setPeriodForm((f) => ({ ...f, end_time: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label htmlFor="period_sort_order" className="block text-xs font-semibold text-slate-700 mb-1">
                Display Order *
              </label>
              <input
                id="period_sort_order"
                name="period_sort_order"
                type="number"
                min={1}
                value={periodForm.sort_order}
                onChange={(e) => setPeriodForm((f) => ({ ...f, sort_order: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <label className="mt-4 flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={periodForm.is_break}
                onChange={(e) => setPeriodForm((f) => ({ ...f, is_break: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Mark as Break / Assembly
            </label>
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setPeriodModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingPeriod ? 'Update Period' : 'Create Period'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Confirm Delete Entry */}
      <ConfirmDialog
        open={Boolean(deleteEntryTarget)}
        title="Remove Timetable Lesson"
        message={
          deleteEntryTarget
            ? `Remove ${deleteEntryTarget.subject_name} (${deleteEntryTarget.class_name}${deleteEntryTarget.stream_name ? ` - ${deleteEntryTarget.stream_name}` : ''}) on ${deleteEntryTarget.day_name} during ${deleteEntryTarget.period_name}?`
            : ''
        }
        confirmLabel="Remove Lesson"
        loading={submitting}
        onCancel={() => setDeleteEntryTarget(null)}
        onConfirm={handleDeleteEntry}
      />

      {/* Confirm Delete Period */}
      <ConfirmDialog
        open={Boolean(deletePeriodTarget)}
        title="Delete Timetable Period"
        message={
          deletePeriodTarget
            ? `Delete "${deletePeriodTarget.name}" (${formatTimeShort(deletePeriodTarget.start_time)}–${formatTimeShort(deletePeriodTarget.end_time)})? Periods that have scheduled lessons must be cleared first.`
            : ''
        }
        confirmLabel="Delete Period"
        loading={submitting}
        onCancel={() => setDeletePeriodTarget(null)}
        onConfirm={handleDeletePeriod}
      />
    </div>
  );
}
