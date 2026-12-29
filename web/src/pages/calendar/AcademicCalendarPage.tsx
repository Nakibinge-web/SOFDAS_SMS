import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  GraduationCap,
  MapPin,
  Pencil,
  Plus,
  Printer,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import { academicCalendarApi, academicYearsApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type {
  AcademicCalendarEvent,
  AcademicCalendarResponse,
  AcademicYear,
} from '../../types';
import { Badge } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { StatCard } from '../../components/StatCard';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useDebounce } from '../../hooks/useDebounce';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';
import { formatDate } from '../../utils/format';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const DEFAULT_EVENT_TYPES = [
  { value: 'special_event', label: 'Special Event' },
  { value: 'academic', label: 'Academic Milestone' },
  { value: 'examination', label: 'Examination' },
  { value: 'holiday', label: 'Holiday / Break' },
  { value: 'sports', label: 'Sports & Co-Curricular' },
  { value: 'meeting', label: 'Meeting / PTA' },
  { value: 'deadline', label: 'Deadline' },
];

const DEFAULT_AUDIENCES = [
  { value: 'all', label: 'Whole School' },
  { value: 'students', label: 'Students' },
  { value: 'teachers', label: 'Teachers' },
  { value: 'staff', label: 'All Staff' },
  { value: 'parents', label: 'Parents / Guardians' },
];

const COLOR_STYLES: Record<string, { pill: string; dot: string; border: string; swatch: string }> = {
  blue: {
    pill: 'bg-blue-100/90 text-blue-900 border-blue-200 hover:bg-blue-200/80',
    dot: 'bg-blue-600',
    border: 'border-l-blue-600',
    swatch: 'bg-blue-600',
  },
  emerald: {
    pill: 'bg-emerald-100/90 text-emerald-900 border-emerald-200 hover:bg-emerald-200/80',
    dot: 'bg-emerald-600',
    border: 'border-l-emerald-600',
    swatch: 'bg-emerald-600',
  },
  amber: {
    pill: 'bg-amber-100/90 text-amber-950 border-amber-200 hover:bg-amber-200/80',
    dot: 'bg-amber-500',
    border: 'border-l-amber-500',
    swatch: 'bg-amber-500',
  },
  rose: {
    pill: 'bg-rose-100/90 text-rose-900 border-rose-200 hover:bg-rose-200/80',
    dot: 'bg-rose-600',
    border: 'border-l-rose-600',
    swatch: 'bg-rose-600',
  },
  indigo: {
    pill: 'bg-indigo-100/90 text-indigo-900 border-indigo-200 hover:bg-indigo-200/80',
    dot: 'bg-indigo-600',
    border: 'border-l-indigo-600',
    swatch: 'bg-indigo-600',
  },
  violet: {
    pill: 'bg-violet-100/90 text-violet-900 border-violet-200 hover:bg-violet-200/80',
    dot: 'bg-violet-600',
    border: 'border-l-violet-600',
    swatch: 'bg-violet-600',
  },
  slate: {
    pill: 'bg-slate-200/90 text-slate-900 border-slate-300 hover:bg-slate-300/80',
    dot: 'bg-slate-600',
    border: 'border-l-slate-600',
    swatch: 'bg-slate-600',
  },
};

function colorStyle(color?: string | null) {
  return COLOR_STYLES[color || 'blue'] ?? COLOR_STYLES.blue;
}

function toIsoDate(year: number, monthIndex0: number, day: number): string {
  const m = String(monthIndex0 + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatTime12(time?: string | null): string {
  if (!time) return '';
  const parts = time.split(':').map(Number);
  if (parts.length < 2 || parts.some((n) => Number.isNaN(n))) return time;
  const h = parts[0];
  const m = String(parts[1]).padStart(2, '0');
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${m} ${suffix}`;
}

function formatFullDayLabel(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

interface CalendarCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

interface EventFormState {
  title: string;
  description: string;
  event_date: string;
  end_date: string;
  is_all_day: boolean;
  start_time: string;
  end_time: string;
  event_type: string;
  color: string;
  location: string;
  audience: string;
  is_school_closed: boolean;
  academic_year_id: string;
  academic_term_id: string;
}

export function AcademicCalendarPage() {
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission(['calendar.manage', 'academic.manage']);
  const toast = useToast();

  const todayObj = useMemo(() => new Date(), []);
  const todayIso = useMemo(
    () => toIsoDate(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate()),
    [todayObj],
  );

  const [currentYear, setCurrentYear] = useState(todayObj.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(todayObj.getMonth() + 1); // 1..12
  const [selectedDate, setSelectedDate] = useState(todayIso);

  const [calendarData, setCalendarData] = useState<AcademicCalendarResponse | null>(null);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [typeFilter, setTypeFilter] = useState('');
  const [audienceFilter, setAudienceFilter] = useState('');

  // Modals
  const formRef = useRef<HTMLFormElement>(null);
  const [viewingEvent, setViewingEvent] = useState<AcademicCalendarEvent | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AcademicCalendarEvent | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AcademicCalendarEvent | null>(null);

  const [form, setForm] = useState<EventFormState>({
    title: '',
    description: '',
    event_date: todayIso,
    end_date: '',
    is_all_day: true,
    start_time: '09:00',
    end_time: '12:00',
    event_type: 'special_event',
    color: 'blue',
    location: '',
    audience: 'all',
    is_school_closed: false,
    academic_year_id: '',
    academic_term_id: '',
  });

  useEffect(() => {
    academicYearsApi
      .list()
      .then((res) => setYears(res.data.data ?? []))
      .catch(() => {});
  }, []);

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await academicCalendarApi.month({
        year: currentYear,
        month: currentMonth,
        event_type: typeFilter || undefined,
        audience: audienceFilter || undefined,
        search: debouncedSearch || undefined,
      });
      setCalendarData(data.data);
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [currentYear, currentMonth, typeFilter, audienceFilter, debouncedSearch, toast]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  // Build 35 or 42 day grid cells starting on Monday
  const calendarCells = useMemo<CalendarCell[]>(() => {
    const firstOfMonth = new Date(currentYear, currentMonth - 1, 1);
    const daysInMonth = new Date(currentYear, currentMonth, 0).getDate();
    // JS getDay(): 0=Sun..6=Sat -> convert to Mon=0..Sun=6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const prevMonthLastDate = new Date(currentYear, currentMonth - 1, 0);
    const prevYear = prevMonthLastDate.getFullYear();
    const prevMonthIdx = prevMonthLastDate.getMonth();
    const prevDaysCount = prevMonthLastDate.getDate();

    const cells: CalendarCell[] = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const dayNum = prevDaysCount - i;
      const iso = toIsoDate(prevYear, prevMonthIdx, dayNum);
      const col = cells.length % 7;
      cells.push({
        isoDate: iso,
        dayNumber: dayNum,
        inCurrentMonth: false,
        isToday: iso === todayIso,
        isWeekend: col >= 5,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toIsoDate(currentYear, currentMonth - 1, d);
      const col = cells.length % 7;
      cells.push({
        isoDate: iso,
        dayNumber: d,
        inCurrentMonth: true,
        isToday: iso === todayIso,
        isWeekend: col >= 5,
      });
    }

    const totalSlots = cells.length <= 35 ? 35 : 42;
    const nextMonthDate = new Date(currentYear, currentMonth, 1);
    const nextYear = nextMonthDate.getFullYear();
    const nextMonthIdx = nextMonthDate.getMonth();

    let nextDay = 1;
    while (cells.length < totalSlots) {
      const iso = toIsoDate(nextYear, nextMonthIdx, nextDay);
      const col = cells.length % 7;
      cells.push({
        isoDate: iso,
        dayNumber: nextDay,
        inCurrentMonth: false,
        isToday: iso === todayIso,
        isWeekend: col >= 5,
      });
      nextDay++;
    }

    return cells;
  }, [currentYear, currentMonth, todayIso]);

  const eventsByDate = calendarData?.events_by_date ?? {};
  const selectedDayEvents = useMemo(
    () => eventsByDate[selectedDate] ?? [],
    [eventsByDate, selectedDate],
  );

  const formSelectedYear = useMemo(
    () => years.find((y) => String(y.id) === form.academic_year_id) ?? null,
    [years, form.academic_year_id],
  );

  const { validate } = useJqueryValidation(formRef, {
    enabled: modalOpen,
    resetKey: editingEvent?.id ?? (modalOpen ? `new-${form.event_date}` : 'closed'),
    rules: {
      cal_title: { required: true, maxlength: 160 },
      cal_event_date: { required: true, dateISO: true },
      cal_end_date: { dateISO: true, dateOnOrAfter: '#cal_event_date' },
      cal_event_type: { required: true },
      cal_end_time: {
        timeAfter: '#cal_start_time',
      },
      cal_location: { maxlength: 120 },
    },
    messages: {
      cal_title: { required: 'Please enter the event title.' },
      cal_event_date: { required: 'Please choose the event date.' },
      cal_end_date: { dateOnOrAfter: 'End date must be on or after the start date.' },
      cal_end_time: { timeAfter: 'End time must be after the start time.' },
    },
  });

  const goPrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setCurrentYear(todayObj.getFullYear());
    setCurrentMonth(todayObj.getMonth() + 1);
    setSelectedDate(todayIso);
  };

  const openCreateModal = (dateIso?: string) => {
    const targetDate = dateIso || selectedDate || todayIso;
    const defaultYear = years.find((y) => y.is_current) ?? years[0];
    const defaultTerm = defaultYear?.terms?.find((t) => t.is_current) ?? defaultYear?.terms?.[0];

    setEditingEvent(null);
    setForm({
      title: '',
      description: '',
      event_date: targetDate,
      end_date: '',
      is_all_day: true,
      start_time: '09:00',
      end_time: '12:00',
      event_type: 'special_event',
      color: 'blue',
      location: '',
      audience: 'all',
      is_school_closed: false,
      academic_year_id: defaultYear ? String(defaultYear.id) : '',
      academic_term_id: defaultTerm ? String(defaultTerm.id) : '',
    });
    setModalOpen(true);
  };

  const openEditModal = (ev: AcademicCalendarEvent) => {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      description: ev.description ?? '',
      event_date: ev.event_date,
      end_date: ev.end_date ?? '',
      is_all_day: ev.is_all_day,
      start_time: ev.start_time ? ev.start_time.slice(0, 5) : '09:00',
      end_time: ev.end_time ? ev.end_time.slice(0, 5) : '12:00',
      event_type: ev.event_type,
      color: ev.color || 'blue',
      location: ev.location ?? '',
      audience: ev.audience || 'all',
      is_school_closed: ev.is_school_closed,
      academic_year_id: ev.academic_year_id ? String(ev.academic_year_id) : '',
      academic_term_id: ev.academic_term_id ? String(ev.academic_term_id) : '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        event_date: form.event_date,
        end_date: form.end_date || null,
        is_all_day: form.is_all_day,
        start_time: form.is_all_day ? null : form.start_time || null,
        end_time: form.is_all_day ? null : form.end_time || null,
        event_type: form.event_type,
        color: form.color,
        location: form.location.trim() || null,
        audience: form.audience,
        is_school_closed: form.is_school_closed,
        academic_year_id: form.academic_year_id ? Number(form.academic_year_id) : null,
        academic_term_id: form.academic_term_id ? Number(form.academic_term_id) : null,
      };

      if (editingEvent) {
        await academicCalendarApi.update(editingEvent.id, payload);
        toast.success('Calendar event updated successfully.');
      } else {
        await academicCalendarApi.create(payload);
        toast.success('Special event added to academic calendar.');
      }

      setSelectedDate(form.event_date);
      const savedDate = new Date(`${form.event_date}T00:00:00`);
      if (!Number.isNaN(savedDate.getTime())) {
        setCurrentYear(savedDate.getFullYear());
        setCurrentMonth(savedDate.getMonth() + 1);
      }
      setModalOpen(false);
      await loadCalendar();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await academicCalendarApi.remove(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.title}" from the calendar.`);
      if (viewingEvent?.id === deleteTarget.id) {
        setViewingEvent(null);
      }
      setDeleteTarget(null);
      await loadCalendar();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const eventTypeOptions = calendarData?.options?.event_types ?? DEFAULT_EVENT_TYPES;
  const audienceOptions = calendarData?.options?.audiences ?? DEFAULT_AUDIENCES;

  const yearPickerValues = useMemo(() => {
    const base = todayObj.getFullYear();
    return [base - 2, base - 1, base, base + 1, base + 2, base + 3];
  }, [todayObj]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2.5">
            <CalendarDays className="h-6 w-6 text-blue-600" />
            Academic Calendar
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Explore every day of the month to see school activities, holidays, exams, and manage special events.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Printer className="h-4 w-4" />
            Print Calendar
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => openCreateModal(selectedDate)}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add Special Event
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <StatCard
          label="Activities This Month"
          value={calendarData?.summary.total_events ?? 0}
          subtext={`${MONTH_NAMES[currentMonth - 1]} ${currentYear}`}
          icon={<CalendarIcon className="h-5 w-5" />}
          accent="blue"
        />
        <StatCard
          label="Special Events & Sports"
          value={(calendarData?.summary.special_events ?? 0) + (calendarData?.summary.sports ?? 0)}
          subtext="School ceremonies, galas & activities"
          icon={<Sparkles className="h-5 w-5" />}
          accent="emerald"
        />
        <StatCard
          label="Holidays & Closed Days"
          value={calendarData?.summary.holidays ?? 0}
          subtext={`${calendarData?.summary.school_closed_days ?? 0} campus-closed event(s)`}
          icon={<Sun className="h-5 w-5" />}
          accent="rose"
        />
        <StatCard
          label="Academic & Exams"
          value={(calendarData?.summary.academic ?? 0) + (calendarData?.summary.examinations ?? 0)}
          subtext={`${calendarData?.summary.meetings ?? 0} meetings • ${calendarData?.summary.deadlines ?? 0} deadlines`}
          icon={<GraduationCap className="h-5 w-5" />}
          accent="indigo"
        />
      </div>

      {/* Navigation & Filter Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Previous month"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="min-w-[175px] text-center text-base font-bold text-slate-900">
              {MONTH_NAMES[currentMonth - 1]} {currentYear}
            </h2>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Next month"
              className="rounded-xl border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-50"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goToday}
              className="ml-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Today
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select month"
              value={currentMonth}
              onChange={(e) => setCurrentMonth(Number(e.target.value))}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx + 1}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Select year"
              value={currentYear}
              onChange={(e) => setCurrentYear(Number(e.target.value))}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
            >
              {yearPickerValues.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search activities, events, locations..."
              aria-label="Search calendar events"
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by event type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Activity Types</option>
            {eventTypeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by audience"
            value={audienceFilter}
            onChange={(e) => setAudienceFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Audiences</option>
            {audienceOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content: Monthly Calendar Grid + Selected Day Agenda */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Monthly Grid */}
        <div className="xl:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-900 text-white text-xs font-semibold uppercase tracking-wider">
            {WEEKDAYS.map((day) => (
              <div key={day} className="px-2 py-3 text-center border-r border-slate-800 last:border-r-0">
                {day}
              </div>
            ))}
          </div>

          {loading && !calendarData ? (
            <div className="p-10">
              <LoadingSpinner label="Loading monthly calendar..." />
            </div>
          ) : (
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
              {calendarCells.map((cell) => {
                const dayEvents = eventsByDate[cell.isoDate] ?? [];
                const isSelected = cell.isoDate === selectedDate;
                const hasClosedHoliday = dayEvents.some((ev) => ev.is_school_closed);

                return (
                  <div
                    key={cell.isoDate}
                    onClick={() => setSelectedDate(cell.isoDate)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDate(cell.isoDate);
                      }
                    }}
                    aria-label={`Select ${cell.isoDate} (${dayEvents.length} events)`}
                    className={`group min-h-[108px] p-1.5 sm:p-2 text-left transition-colors cursor-pointer relative ${
                      !cell.inCurrentMonth
                        ? 'bg-slate-50/90 text-slate-400'
                        : hasClosedHoliday
                          ? 'bg-rose-50/40'
                          : cell.isWeekend
                            ? 'bg-slate-50/50'
                            : 'bg-white'
                    } ${isSelected ? 'ring-2 ring-inset ring-blue-600 bg-blue-50/30' : 'hover:bg-blue-50/20'}`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          cell.isToday
                            ? 'bg-blue-600 text-white'
                            : cell.inCurrentMonth
                              ? 'text-slate-800'
                              : 'text-slate-400'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      {canManage && cell.inCurrentMonth && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(cell.isoDate);
                            openCreateModal(cell.isoDate);
                          }}
                          title={`Add event on ${cell.isoDate}`}
                          aria-label={`Add event on ${cell.isoDate}`}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded-md p-0.5 text-slate-400 hover:bg-blue-100 hover:text-blue-700 transition-opacity no-print"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map((ev) => {
                        const cs = colorStyle(ev.color);
                        return (
                          <button
                            key={`${cell.isoDate}-${ev.id}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDate(cell.isoDate);
                              setViewingEvent(ev);
                            }}
                            title={ev.title}
                            className={`w-full truncate rounded-md border px-1.5 py-0.5 text-left text-[11px] font-semibold transition-colors ${cs.pill}`}
                          >
                            {!ev.is_all_day && ev.start_time ? `${ev.start_time.slice(0, 5)} ` : ''}
                            {ev.title}
                          </button>
                        );
                      })}
                      {dayEvents.length > 3 && (
                        <p className="px-1 text-[10px] font-semibold text-blue-600">
                          +{dayEvents.length - 3} more
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Day Details Panel */}
        <div className="xl:col-span-4 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                  Selected Day Schedule
                </p>
                <h3 className="mt-0.5 text-base font-bold text-slate-900">
                  {formatFullDayLabel(selectedDate)}
                </h3>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => openCreateModal(selectedDate)}
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 shrink-0 no-print"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Event
                </button>
              )}
            </div>

            {selectedDayEvents.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center space-y-2">
                <CalendarIcon className="mx-auto h-7 w-7 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No special activities on this day</p>
                <p className="text-xs text-slate-500">
                  Regular school day schedule applies unless an event or holiday is added.
                </p>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => openCreateModal(selectedDate)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline no-print"
                  >
                    <Plus className="h-3.5 w-3.5" /> Schedule an event for this day
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {selectedDayEvents.map((ev) => {
                  const cs = colorStyle(ev.color);
                  return (
                    <div
                      key={ev.id}
                      className={`rounded-xl border border-slate-200 border-l-4 ${cs.border} bg-white p-3.5 shadow-2xs space-y-2`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm text-slate-900 leading-snug">{ev.title}</h4>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Badge tone="blue">{ev.event_type_label}</Badge>
                            {ev.is_school_closed && <Badge tone="rose">School Closed</Badge>}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 no-print">
                          <button
                            type="button"
                            onClick={() => setViewingEvent(ev)}
                            title="View event details"
                            aria-label={`View ${ev.title}`}
                            className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(ev)}
                                title="Edit event"
                                aria-label={`Edit ${ev.title}`}
                                className="rounded-lg border border-slate-200 p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(ev)}
                                title="Delete event"
                                aria-label={`Delete ${ev.title}`}
                                className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1 text-xs text-slate-600">
                        <p className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          {ev.is_all_day
                            ? 'All Day'
                            : `${formatTime12(ev.start_time)}${ev.end_time ? ` – ${formatTime12(ev.end_time)}` : ''}`}
                          {ev.is_multi_day ? ` • Through ${formatDate(ev.end_date)}` : ''}
                        </p>
                        {ev.location && (
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            {ev.location}
                          </p>
                        )}
                        <p className="flex items-center gap-1.5">
                          <Users className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          {ev.audience_label}
                        </p>
                      </div>

                      {ev.description && (
                        <p className="text-xs text-slate-600 line-clamp-2 pt-1 border-t border-slate-100">
                          {ev.description}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Month Events List */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              All {MONTH_NAMES[currentMonth - 1]} Activities ({calendarData?.events.length ?? 0})
            </h3>
            {calendarData?.events?.length ? (
              <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
                {calendarData.events.map((ev) => {
                  const cs = colorStyle(ev.color);
                  return (
                    <li key={ev.id} className="py-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDate(ev.event_date);
                          setViewingEvent(ev);
                        }}
                        className="w-full text-left flex items-start gap-2.5 rounded-lg p-1 -mx-1 hover:bg-slate-50"
                      >
                        <span className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${cs.dot}`} />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 truncate">{ev.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {formatDate(ev.event_date)}
                            {ev.is_multi_day ? ` – ${formatDate(ev.end_date)}` : ''}
                            {` • ${ev.event_type_label}`}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">No activities scheduled in this month.</p>
            )}
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* VIEW EVENT DETAILS MODAL                                          */}
      {/* ================================================================= */}
      <Modal
        open={Boolean(viewingEvent)}
        title="Event Details"
        onClose={() => setViewingEvent(null)}
        maxWidth="max-w-xl"
      >
        {viewingEvent && (
          <div className="space-y-4">
            <div className={`rounded-2xl border border-slate-200 border-l-4 ${colorStyle(viewingEvent.color).border} bg-slate-50/70 p-4 space-y-2`}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="blue">{viewingEvent.event_type_label}</Badge>
                <Badge tone="slate">{viewingEvent.audience_label}</Badge>
                {viewingEvent.is_school_closed && <Badge tone="rose">School Closed</Badge>}
              </div>
              <h3 className="text-lg font-bold text-slate-900">{viewingEvent.title}</h3>
              <p className="text-xs text-slate-600 flex items-center gap-1.5">
                <CalendarIcon className="h-3.5 w-3.5 text-slate-400" />
                {formatFullDayLabel(viewingEvent.event_date)}
                {viewingEvent.is_multi_day ? ` → ${formatFullDayLabel(viewingEvent.end_date!)}` : ''}
              </p>
              <p className="text-xs text-slate-600 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {viewingEvent.is_all_day
                  ? 'All Day Event'
                  : `${formatTime12(viewingEvent.start_time)}${viewingEvent.end_time ? ` – ${formatTime12(viewingEvent.end_time)}` : ''}`}
              </p>
              {viewingEvent.location && (
                <p className="text-xs text-slate-600 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {viewingEvent.location}
                </p>
              )}
            </div>

            {viewingEvent.description && (
              <div className="rounded-xl border border-slate-200 p-4 text-sm text-slate-700 whitespace-pre-wrap">
                {viewingEvent.description}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
              <span>
                {viewingEvent.academic_year_name ? `Year ${viewingEvent.academic_year_name}` : ''}
                {viewingEvent.academic_term_name ? ` • ${viewingEvent.academic_term_name}` : ''}
                {viewingEvent.created_by_name ? ` • Added by ${viewingEvent.created_by_name}` : ''}
              </span>

              {canManage && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingEvent;
                      setViewingEvent(null);
                      openEditModal(target);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Event
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(viewingEvent)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* ================================================================= */}
      {/* CREATE / EDIT SPECIAL EVENT MODAL                                 */}
      {/* ================================================================= */}
      <Modal
        open={modalOpen}
        title={editingEvent ? 'Edit Calendar Event' : 'Add Special Event'}
        onClose={() => setModalOpen(false)}
        maxWidth="max-w-2xl"
      >
        <form ref={formRef} onSubmit={handleSave} noValidate className="space-y-4">
          <div>
            <label htmlFor="cal_title" className="block text-xs font-semibold text-slate-700 mb-1">
              Event / Activity Title *
            </label>
            <input
              id="cal_title"
              name="cal_title"
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Parents' Visitation Day, Science Fair, Public Holiday"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cal_event_date" className="block text-xs font-semibold text-slate-700 mb-1">
                Event Date *
              </label>
              <input
                id="cal_event_date"
                name="cal_event_date"
                type="date"
                value={form.event_date}
                onChange={(e) => setForm((f) => ({ ...f, event_date: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="cal_end_date" className="block text-xs font-semibold text-slate-700 mb-1">
                End Date (Optional, for multi-day)
              </label>
              <input
                id="cal_end_date"
                name="cal_end_date"
                type="date"
                value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_all_day}
                onChange={(e) => setForm((f) => ({ ...f, is_all_day: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-blue-600"
              />
              All-day activity
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_school_closed}
                onChange={(e) => setForm((f) => ({ ...f, is_school_closed: e.target.checked }))}
                className="h-4 w-4 rounded border-slate-300 text-rose-600"
              />
              School Closed / Holiday
            </label>
          </div>

          {!form.is_all_day && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="cal_start_time" className="block text-xs font-semibold text-slate-700 mb-1">
                  Start Time
                </label>
                <input
                  id="cal_start_time"
                  name="cal_start_time"
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="cal_end_time" className="block text-xs font-semibold text-slate-700 mb-1">
                  End Time
                </label>
                <input
                  id="cal_end_time"
                  name="cal_end_time"
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cal_event_type" className="block text-xs font-semibold text-slate-700 mb-1">
                Activity Type *
              </label>
              <select
                id="cal_event_type"
                name="cal_event_type"
                value={form.event_type}
                onChange={(e) => {
                  const nextType = e.target.value;
                  setForm((f) => ({
                    ...f,
                    event_type: nextType,
                    is_school_closed: nextType === 'holiday' ? true : f.is_school_closed,
                  }));
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {eventTypeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cal_audience" className="block text-xs font-semibold text-slate-700 mb-1">
                Audience
              </label>
              <select
                id="cal_audience"
                name="cal_audience"
                value={form.audience}
                onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                {audienceOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cal_academic_year_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Academic Year
              </label>
              <select
                id="cal_academic_year_id"
                name="cal_academic_year_id"
                value={form.academic_year_id}
                onChange={(e) => {
                  const yId = e.target.value;
                  const y = years.find((yr) => String(yr.id) === yId);
                  const defTerm = y?.terms?.find((t) => t.is_current) ?? y?.terms?.[0];
                  setForm((f) => ({
                    ...f,
                    academic_year_id: yId,
                    academic_term_id: defTerm ? String(defTerm.id) : '',
                  }));
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">Not linked</option>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.name} {y.is_current ? '(Current)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cal_academic_term_id" className="block text-xs font-semibold text-slate-700 mb-1">
                Academic Term
              </label>
              <select
                id="cal_academic_term_id"
                name="cal_academic_term_id"
                value={form.academic_term_id}
                onChange={(e) => setForm((f) => ({ ...f, academic_term_id: e.target.value }))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Terms</option>
                {(formSelectedYear?.terms ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label htmlFor="cal_location" className="block text-xs font-semibold text-slate-700 mb-1">
                Location / Venue
              </label>
              <input
                id="cal_location"
                name="cal_location"
                type="text"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="e.g. Main Hall, Sports Ground"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">Tag Color</span>
              <div className="flex items-center gap-2">
                {Object.entries(COLOR_STYLES).map(([key, style]) => (
                  <button
                    key={key}
                    type="button"
                    aria-label={`Color ${key}`}
                    onClick={() => setForm((f) => ({ ...f, color: key }))}
                    className={`h-7 w-7 rounded-full ${style.swatch} transition-transform ${
                      form.color === key ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'opacity-70 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="cal_description" className="block text-xs font-semibold text-slate-700 mb-1">
              Description / Activity Details
            </label>
            <textarea
              id="cal_description"
              name="cal_description"
              rows={3}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Add schedule details, instructions, or notes for this special event..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editingEvent ? 'Save Changes' : 'Create Event'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Calendar Event"
        message={
          deleteTarget
            ? `Delete "${deleteTarget.title}" scheduled for ${formatDate(deleteTarget.event_date)}?`
            : ''
        }
        confirmLabel="Delete Event"
        loading={submitting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
