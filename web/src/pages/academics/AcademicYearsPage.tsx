import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Calendar,
  CalendarRange,
  CheckCircle2,
  Layers,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Users,
} from 'lucide-react';
import { academicTermsApi, academicYearsApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { AcademicStructureOverview, AcademicTerm, AcademicYear } from '../../types';
import { Badge, statusTone } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { EmptyState } from '../../components/EmptyState';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';
import { formatDate } from '../../utils/format';

interface YearFormState {
  name: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  status: 'active' | 'completed' | 'archived';
  customize_terms: boolean;
  term1_start: string;
  term1_end: string;
  term2_start: string;
  term2_end: string;
  term3_start: string;
  term3_end: string;
}

const buildDefaultYearForm = (): YearFormState => {
  const nextYear = new Date().getFullYear() + 1;
  return {
    name: String(nextYear),
    start_date: `${nextYear}-01-01`,
    end_date: `${nextYear}-12-31`,
    is_current: false,
    status: 'active',
    customize_terms: false,
    term1_start: `${nextYear}-02-02`,
    term1_end: `${nextYear}-05-01`,
    term2_start: `${nextYear}-05-25`,
    term2_end: `${nextYear}-08-21`,
    term3_start: `${nextYear}-09-14`,
    term3_end: `${nextYear}-12-18`,
  };
};

export function AcademicYearsPage() {
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission(['academic.manage', 'classes.manage']);
  const toast = useToast();

  const [tab, setTab] = useState<'years' | 'structure'>('years');
  const [structure, setStructure] = useState<AcademicStructureOverview | null>(null);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const yearFormRef = useRef<HTMLFormElement>(null);
  const termFormRef = useRef<HTMLFormElement>(null);
  const attachFormRef = useRef<HTMLFormElement>(null);

  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [editingYear, setEditingYear] = useState<AcademicYear | null>(null);
  const [yearForm, setYearForm] = useState<YearFormState>(buildDefaultYearForm);
  const [deleteYearTarget, setDeleteYearTarget] = useState<AcademicYear | null>(null);

  const [editingTerm, setEditingTerm] = useState<AcademicTerm | null>(null);
  const [termForm, setTermForm] = useState({ start_date: '', end_date: '', is_current: false });

  // Bulk student academic year assignment form state
  const [attachYearId, setAttachYearId] = useState('');
  const [attachScope, setAttachScope] = useState<'unassigned' | 'class' | 'all_active'>('unassigned');
  const [attachClassId, setAttachClassId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await academicYearsApi.structure();
      setStructure(data.data);
      setYears(data.data.academic_years ?? []);
      if (!attachYearId && data.data.current_academic_year) {
        setAttachYearId(String(data.data.current_academic_year.id));
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [attachYearId, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const isCustomizingTerms = () =>
    Boolean(
      yearFormRef.current?.querySelector<HTMLInputElement>('input[name="customize_terms"]')?.checked,
    );

  const { validate: validateYearForm } = useJqueryValidation(yearFormRef, {
    enabled: yearModalOpen,
    rules: {
      name: { required: true, maxlength: 50 },
      start_date: { required: true, dateISO: true },
      end_date: { required: true, dateISO: true, dateAfter: '#ay-start-date' },
      term1_start: { required: { depends: isCustomizingTerms }, dateISO: true },
      term1_end: {
        required: { depends: isCustomizingTerms },
        dateISO: true,
        dateAfter: '#ay-t1-start',
      },
      term2_start: { required: { depends: isCustomizingTerms }, dateISO: true },
      term2_end: {
        required: { depends: isCustomizingTerms },
        dateISO: true,
        dateAfter: '#ay-t2-start',
      },
      term3_start: { required: { depends: isCustomizingTerms }, dateISO: true },
      term3_end: {
        required: { depends: isCustomizingTerms },
        dateISO: true,
        dateAfter: '#ay-t3-start',
      },
    },
    messages: {
      name: { required: 'Please enter an academic year name (e.g. 2027).' },
      start_date: { required: 'Please enter the start date.' },
      end_date: {
        required: 'Please enter the end date.',
        dateAfter: 'End date must be after the start date.',
      },
    },
  });

  const { validate: validateTermForm } = useJqueryValidation(termFormRef, {
    enabled: Boolean(editingTerm),
    rules: {
      start_date: { required: true, dateISO: true },
      end_date: { required: true, dateISO: true, dateAfter: '#term-start-date' },
    },
    messages: {
      start_date: { required: 'Please enter the term start date.' },
      end_date: {
        required: 'Please enter the term end date.',
        dateAfter: 'Term end date must be after the start date.',
      },
    },
  });

  const { validate: validateAttachForm } = useJqueryValidation(attachFormRef, {
    enabled: tab === 'structure' && canManage,
    rules: {
      attach_year_id: { required: true },
      attach_class_id: {
        required: {
          depends: () =>
            attachFormRef.current?.querySelector<HTMLSelectElement>('select[name="attach_scope"]')
              ?.value === 'class',
        },
      },
    },
    messages: {
      attach_year_id: { required: 'Please select an academic year.' },
      attach_class_id: { required: 'Please select a class to attach.' },
    },
  });

  const openCreateYear = () => {
    setEditingYear(null);
    setYearForm(buildDefaultYearForm());
    setYearModalOpen(true);
  };

  const openEditYear = (yr: AcademicYear) => {
    setEditingYear(yr);
    setYearForm({
      ...buildDefaultYearForm(),
      name: yr.name,
      start_date: yr.start_date?.slice(0, 10) || '',
      end_date: yr.end_date?.slice(0, 10) || '',
      is_current: yr.is_current,
      status: yr.status || 'active',
      customize_terms: false,
    });
    setYearModalOpen(true);
  };

  const handleSaveYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateYearForm()) return;
    setSubmitting(true);
    try {
      if (editingYear) {
        await academicYearsApi.update(editingYear.id, {
          name: yearForm.name.trim(),
          start_date: yearForm.start_date,
          end_date: yearForm.end_date,
          is_current: yearForm.is_current,
          status: yearForm.status,
        });
        toast.success(`Academic year "${yearForm.name.trim()}" updated.`);
      } else {
        const payload: Parameters<typeof academicYearsApi.create>[0] = {
          name: yearForm.name.trim(),
          start_date: yearForm.start_date,
          end_date: yearForm.end_date,
          is_current: yearForm.is_current,
          status: 'active',
        };
        if (yearForm.customize_terms) {
          payload.terms = [
            { term_number: 1, start_date: yearForm.term1_start, end_date: yearForm.term1_end },
            { term_number: 2, start_date: yearForm.term2_start, end_date: yearForm.term2_end },
            { term_number: 3, start_date: yearForm.term3_start, end_date: yearForm.term3_end },
          ];
        }
        await academicYearsApi.create(payload);
        toast.success(
          `Academic year "${yearForm.name.trim()}" created with First Term, Second Term, and Third Term.`,
        );
      }
      setYearModalOpen(false);
      setEditingYear(null);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetCurrentYear = async (yr: AcademicYear) => {
    setSubmitting(true);
    try {
      await academicYearsApi.setCurrent(yr.id);
      toast.success(`${yr.name} is now the active academic year.`);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteYear = async () => {
    if (!deleteYearTarget) return;
    setSubmitting(true);
    try {
      await academicYearsApi.remove(deleteYearTarget.id);
      toast.success(`Academic year "${deleteYearTarget.name}" deleted.`);
      setDeleteYearTarget(null);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const openEditTerm = (term: AcademicTerm) => {
    setEditingTerm(term);
    setTermForm({
      start_date: term.start_date?.slice(0, 10) || '',
      end_date: term.end_date?.slice(0, 10) || '',
      is_current: term.is_current,
    });
  };

  const handleSaveTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateTermForm() || !editingTerm) return;
    setSubmitting(true);
    try {
      await academicTermsApi.update(editingTerm.id, termForm);
      toast.success(`${editingTerm.name} updated.`);
      setEditingTerm(null);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetCurrentTerm = async (term: AcademicTerm) => {
    setSubmitting(true);
    try {
      await academicTermsApi.setCurrent(term.id);
      toast.success(`${term.name} is now the active term.`);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkAttachStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateAttachForm() || !attachYearId) return;
    setSubmitting(true);
    try {
      const { data } = await academicYearsApi.assignStudents(Number(attachYearId), {
        scope: attachScope,
        class_id: attachScope === 'class' && attachClassId ? Number(attachClassId) : undefined,
      });
      toast.success(data.message);
      loadData();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const summary = structure?.summary;
  const currentYear = structure?.current_academic_year;
  const currentTerm = structure?.current_term;
  const defaultScale = structure?.default_grading_scale;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Academic Years &amp; Structure</h1>
          <p className="text-sm text-slate-500">
            Configure academic years, manage the 3 school terms (First Term, Second Term, Third Term), and organize the school&apos;s academic structure.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreateYear}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-xs"
          >
            <Plus className="h-4 w-4" /> Add Academic Year
          </button>
        )}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <CalendarRange className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Current Academic Year</p>
            <p className="text-lg font-bold text-slate-900 truncate">
              {currentYear?.name ?? 'Not Set'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Calendar className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Active Term (3-Term System)</p>
            <p className="text-lg font-bold text-slate-900 truncate">
              {currentTerm?.name ?? 'First Term'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Layers className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Classes &amp; Streams</p>
            <p className="text-lg font-bold text-slate-900">
              {summary?.classes_count ?? 0} Classes • {summary?.streams_count ?? 0} Streams
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Users className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Students Linked to Year</p>
            <p className="text-lg font-bold text-slate-900">
              {summary?.students_attached_to_year ?? 0} / {summary?.students_total ?? 0}
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('years')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            tab === 'years'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Academic Years &amp; 3 Terms
        </button>
        <button
          type="button"
          onClick={() => setTab('structure')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            tab === 'structure'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Settings2 className="h-4 w-4" /> Academic Structure Configuration
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading academic calendar & structure..." />
      ) : tab === 'years' ? (
        years.length === 0 ? (
          <EmptyState
            title="No academic years configured"
            description="Create your first academic year. First Term, Second Term, and Third Term are set up automatically."
          />
        ) : (
          <div className="space-y-4">
            {years.map((yr) => {
              const orderedTerms = [...(yr.terms ?? [])].sort(
                (a, b) => a.term_number - b.term_number,
              );
              return (
                <div
                  key={yr.id}
                  className={`rounded-2xl border bg-white p-5 space-y-4 ${
                    yr.is_current ? 'border-blue-300 ring-1 ring-blue-100' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-slate-900">
                          Academic Year {yr.name}
                        </h2>
                        {yr.is_current && <Badge tone="emerald">Current Year</Badge>}
                        {yr.status && !yr.is_current && (
                          <Badge tone={statusTone(yr.status)}>{yr.status}</Badge>
                        )}
                        <Badge tone="blue">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" /> {yr.students_count ?? 0} students
                          </span>
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500">
                        {formatDate(yr.start_date)} — {formatDate(yr.end_date)} • Strictly 3 Academic Terms
                      </p>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!yr.is_current && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleSetCurrentYear(yr)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Set Current
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditYear(yr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700"
                        >
                          <Pencil className="h-3.5 w-3.5" /> Edit
                        </button>
                        {years.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setDeleteYearTarget(yr)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* The 3 Academic Terms */}
                  <div className="border-t border-slate-100 pt-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                      Academic Terms ({orderedTerms.length}/3)
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {orderedTerms.map((term) => (
                        <div
                          key={term.id}
                          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                            term.is_current
                              ? 'border-emerald-300 bg-emerald-50/60'
                              : 'border-slate-200 bg-slate-50/70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-bold text-slate-900">{term.name}</p>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {formatDate(term.start_date)} – {formatDate(term.end_date)}
                              </p>
                            </div>
                            {term.is_current ? (
                              <Badge tone="emerald">Active</Badge>
                            ) : (
                              <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                Term {term.term_number}
                              </span>
                            )}
                          </div>
                          {canManage && (
                            <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-200/60">
                              <button
                                type="button"
                                onClick={() => openEditTerm(term)}
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                              >
                                Edit Dates
                              </button>
                              {!term.is_current && (
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => handleSetCurrentTerm(term)}
                                  className="rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                                >
                                  Set Active
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Tab 2: Academic Structure Configuration */
        <div className="space-y-5">
          {/* Bulk Attach Students to Academic Year */}
          {canManage && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Attach Students to an Academic Year
                  </h2>
                  <p className="text-xs text-slate-500">
                    Ensure every student in a class is attached to the right academic year.
                  </p>
                </div>
                {(summary?.students_unassigned_year ?? 0) > 0 && (
                  <Badge tone="amber">
                    {summary?.students_unassigned_year} student(s) without an academic year
                  </Badge>
                )}
              </div>

              <form
                ref={attachFormRef}
                onSubmit={handleBulkAttachStudents}
                noValidate
                className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-start"
              >
                <div>
                  <label htmlFor="attach-year-id" className="block text-xs font-medium text-slate-700 mb-1">
                    Target Academic Year *
                  </label>
                  <select
                    id="attach-year-id"
                    name="attach_year_id"
                    value={attachYearId}
                    onChange={(e) => setAttachYearId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select year *</option>
                    {years.map((yr) => (
                      <option key={yr.id} value={yr.id}>
                        {yr.name}{yr.is_current ? ' (Current)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="attach-scope" className="block text-xs font-medium text-slate-700 mb-1">
                    Students Scope
                  </label>
                  <select
                    id="attach-scope"
                    name="attach_scope"
                    value={attachScope}
                    onChange={(e) =>
                      setAttachScope(e.target.value as 'unassigned' | 'class' | 'all_active')
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="unassigned">Students without an academic year</option>
                    <option value="class">All students in a specific class</option>
                    <option value="all_active">All active students</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="attach-class-id" className="block text-xs font-medium text-slate-700 mb-1">
                    Class {attachScope === 'class' ? '*' : '(Optional)'}
                  </label>
                  <select
                    id="attach-class-id"
                    name="attach_class_id"
                    disabled={attachScope !== 'class'}
                    value={attachClassId}
                    onChange={(e) => setAttachClassId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    <option value="">Select class</option>
                    {(structure?.classes ?? []).map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.name} ({cls.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:pt-5">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {submitting ? 'Updating...' : 'Attach Students'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Classes & Streams Academic Structure */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Classes &amp; Streams Hierarchy
                </h2>
                <p className="text-xs text-slate-500">
                  Overview of school classes, streams, and current student placement.
                </p>
              </div>
              <Link
                to="/classes"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Layers className="h-3.5 w-3.5" /> Configure Classes &amp; Streams
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(structure?.classes ?? []).map((cls) => (
                <div key={cls.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-slate-900 text-sm">{cls.name}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {cls.code} • Level {cls.level}
                      </p>
                    </div>
                    <Badge tone="blue">{cls.students_count ?? 0} students</Badge>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {cls.streams?.length ? (
                      cls.streams.map((st) => (
                        <span
                          key={st.id}
                          className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] text-slate-700"
                        >
                          {st.name} ({st.students_count ?? 0})
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-slate-400">No streams configured</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Subjects & Active Grading System Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-blue-600" />
                  <h2 className="text-base font-semibold text-slate-900">Subjects &amp; Curriculum</h2>
                </div>
                <Link
                  to="/subjects"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Configure Subjects →
                </Link>
              </div>
              <p className="text-xs text-slate-600">
                <strong>{summary?.subjects_count ?? 0}</strong> subjects configured (
                <strong>{summary?.core_subjects_count ?? 0}</strong> compulsory core subjects).
              </p>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-emerald-600" />
                  <h2 className="text-base font-semibold text-slate-900">
                    Active Grading System
                  </h2>
                </div>
                <Link
                  to="/grading"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Configure Grading →
                </Link>
              </div>
              {defaultScale ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-700">{defaultScale.name}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {defaultScale.bands.map((b) => (
                      <Badge key={b.grade} tone="indigo">
                        {b.grade}: {Number(b.min_score)}–{Number(b.max_score)}%
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">No default grading scale configured.</p>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Add / Edit Academic Year Modal */}
      <Modal
        open={yearModalOpen}
        title={editingYear ? `Edit Academic Year — ${editingYear.name}` : 'Add Academic Year'}
        onClose={() => {
          setYearModalOpen(false);
          setEditingYear(null);
        }}
        maxWidth="max-w-xl"
      >
        <form ref={yearFormRef} onSubmit={handleSaveYear} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="ay-name" className="block text-xs font-medium text-slate-700 mb-1">
                Academic Year Name *
              </label>
              <input
                id="ay-name"
                name="name"
                placeholder="e.g. 2027 or 2026/2027"
                value={yearForm.name}
                onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="ay-start-date" className="block text-xs font-medium text-slate-700 mb-1">
                Start Date *
              </label>
              <input
                id="ay-start-date"
                name="start_date"
                type="date"
                value={yearForm.start_date}
                onChange={(e) => setYearForm({ ...yearForm, start_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="ay-end-date" className="block text-xs font-medium text-slate-700 mb-1">
                End Date *
              </label>
              <input
                id="ay-end-date"
                name="end_date"
                type="date"
                value={yearForm.end_date}
                onChange={(e) => setYearForm({ ...yearForm, end_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {editingYear && (
              <div className="sm:col-span-2">
                <label htmlFor="ay-status" className="block text-xs font-medium text-slate-700 mb-1">
                  Status
                </label>
                <select
                  id="ay-status"
                  name="status"
                  value={yearForm.status}
                  onChange={(e) =>
                    setYearForm({
                      ...yearForm,
                      status: e.target.value as 'active' | 'completed' | 'archived',
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              name="is_current"
              type="checkbox"
              checked={yearForm.is_current}
              onChange={(e) => setYearForm({ ...yearForm, is_current: e.target.checked })}
            />
            Set as current active academic year
          </label>

          {!editingYear && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    3 Academic Terms (First Term, Second Term, Third Term)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    All 3 terms are automatically created for every academic year.
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 cursor-pointer">
                  <input
                    name="customize_terms"
                    type="checkbox"
                    checked={yearForm.customize_terms}
                    onChange={(e) =>
                      setYearForm({ ...yearForm, customize_terms: e.target.checked })
                    }
                  />
                  Custom Dates
                </label>
              </div>

              {yearForm.customize_terms && (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="ay-t1-start" className="block text-[11px] font-medium text-slate-700 mb-1">
                        First Term Start *
                      </label>
                      <input
                        id="ay-t1-start"
                        name="term1_start"
                        type="date"
                        value={yearForm.term1_start}
                        onChange={(e) => setYearForm({ ...yearForm, term1_start: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="ay-t1-end" className="block text-[11px] font-medium text-slate-700 mb-1">
                        First Term End *
                      </label>
                      <input
                        id="ay-t1-end"
                        name="term1_end"
                        type="date"
                        value={yearForm.term1_end}
                        onChange={(e) => setYearForm({ ...yearForm, term1_end: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="ay-t2-start" className="block text-[11px] font-medium text-slate-700 mb-1">
                        Second Term Start *
                      </label>
                      <input
                        id="ay-t2-start"
                        name="term2_start"
                        type="date"
                        value={yearForm.term2_start}
                        onChange={(e) => setYearForm({ ...yearForm, term2_start: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="ay-t2-end" className="block text-[11px] font-medium text-slate-700 mb-1">
                        Second Term End *
                      </label>
                      <input
                        id="ay-t2-end"
                        name="term2_end"
                        type="date"
                        value={yearForm.term2_end}
                        onChange={(e) => setYearForm({ ...yearForm, term2_end: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="ay-t3-start" className="block text-[11px] font-medium text-slate-700 mb-1">
                        Third Term Start *
                      </label>
                      <input
                        id="ay-t3-start"
                        name="term3_start"
                        type="date"
                        value={yearForm.term3_start}
                        onChange={(e) => setYearForm({ ...yearForm, term3_start: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label htmlFor="ay-t3-end" className="block text-[11px] font-medium text-slate-700 mb-1">
                        Third Term End *
                      </label>
                      <input
                        id="ay-t3-end"
                        name="term3_end"
                        type="date"
                        value={yearForm.term3_end}
                        onChange={(e) => setYearForm({ ...yearForm, term3_end: e.target.value })}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setYearModalOpen(false);
                setEditingYear(null);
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
              {submitting ? 'Saving...' : editingYear ? 'Save Changes' : 'Create Academic Year'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Term Dates Modal */}
      <Modal
        open={!!editingTerm}
        title={`Edit Term Schedule — ${editingTerm?.name}`}
        onClose={() => setEditingTerm(null)}
        maxWidth="max-w-md"
      >
        <form ref={termFormRef} onSubmit={handleSaveTerm} noValidate className="space-y-4">
          <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            Term: <strong className="text-slate-900">{editingTerm?.name}</strong> (Term{' '}
            {editingTerm?.term_number} of 3)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="term-start-date" className="block text-xs font-medium text-slate-700 mb-1">
                Start Date *
              </label>
              <input
                id="term-start-date"
                name="start_date"
                type="date"
                value={termForm.start_date}
                onChange={(e) => setTermForm({ ...termForm, start_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="term-end-date" className="block text-xs font-medium text-slate-700 mb-1">
                End Date *
              </label>
              <input
                id="term-end-date"
                name="end_date"
                type="date"
                value={termForm.end_date}
                onChange={(e) => setTermForm({ ...termForm, end_date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              name="is_current"
              type="checkbox"
              checked={termForm.is_current}
              onChange={(e) => setTermForm({ ...termForm, is_current: e.target.checked })}
            />
            Set as active school term
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingTerm(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Save Term'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteYearTarget}
        title="Delete Academic Year"
        message={`Delete academic year "${deleteYearTarget?.name}" and its 3 terms? Attached students will become unassigned until linked to another academic year.`}
        confirmLabel="Delete"
        destructive
        loading={submitting}
        onConfirm={handleDeleteYear}
        onCancel={() => setDeleteYearTarget(null)}
      />
    </div>
  );
}
