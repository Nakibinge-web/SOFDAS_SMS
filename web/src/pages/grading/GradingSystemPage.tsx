import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Calculator, CheckCircle2, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { gradingScalesApi } from '../../api/endpoints';
import { extractApiError } from '../../api/client';
import type { GradingScale, GradingScaleBand } from '../../types';
import { Badge } from '../../components/Badge';
import { Modal } from '../../components/Modal';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { EmptyState } from '../../components/EmptyState';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import { useJqueryValidation } from '../../hooks/useJqueryValidation';

interface BandDraft {
  id: string;
  grade: string;
  min_score: string;
  max_score: string;
  points: string;
  remark: string;
}

const STANDARD_BANDS_TEMPLATE = (): BandDraft[] => [
  { id: 'b-a', grade: 'A', min_score: '80', max_score: '100', points: '5', remark: 'Excellent' },
  { id: 'b-b', grade: 'B', min_score: '70', max_score: '79', points: '4', remark: 'Very Good' },
  { id: 'b-c', grade: 'C', min_score: '60', max_score: '69', points: '3', remark: 'Good' },
  { id: 'b-d', grade: 'D', min_score: '50', max_score: '59', points: '2', remark: 'Fair' },
  { id: 'b-e', grade: 'E', min_score: '0', max_score: '49', points: '1', remark: 'Needs Improvement' },
];

function gradeAccent(grade: string): {
  badgeTone: 'emerald' | 'blue' | 'indigo' | 'amber' | 'rose' | 'slate';
  barColor: string;
} {
  const g = grade.trim().toUpperCase();
  if (g.startsWith('A')) return { badgeTone: 'emerald', barColor: 'bg-emerald-500' };
  if (g.startsWith('B')) return { badgeTone: 'blue', barColor: 'bg-blue-500' };
  if (g.startsWith('C')) return { badgeTone: 'indigo', barColor: 'bg-indigo-500' };
  if (g.startsWith('D')) return { badgeTone: 'amber', barColor: 'bg-amber-500' };
  if (g.startsWith('E') || g.startsWith('F')) return { badgeTone: 'rose', barColor: 'bg-rose-500' };
  return { badgeTone: 'slate', barColor: 'bg-slate-400' };
}

function matchBandLocally(scale: GradingScale | null, rawScore: string): GradingScaleBand | null {
  if (!scale || rawScore.trim() === '') return null;
  const score = Number(rawScore);
  if (Number.isNaN(score) || score < 0 || score > 100) return null;

  for (const band of scale.bands) {
    if (score >= Number(band.min_score) && score <= Number(band.max_score)) {
      return band;
    }
  }
  const rounded = Math.round(score);
  for (const band of scale.bands) {
    if (rounded >= Number(band.min_score) && rounded <= Number(band.max_score)) {
      return band;
    }
  }
  return null;
}

export function GradingSystemPage() {
  const { hasAnyPermission } = useAuth();
  const canManage = hasAnyPermission(['grading.manage', 'academic.manage', 'classes.manage']);
  const toast = useToast();

  const [scales, setScales] = useState<GradingScale[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const scaleFormRef = useRef<HTMLFormElement>(null);
  const calcFormRef = useRef<HTMLFormElement>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingScale, setEditingScale] = useState<GradingScale | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GradingScale | null>(null);

  const [scaleName, setScaleName] = useState('');
  const [scaleDescription, setScaleDescription] = useState('');
  const [scaleIsDefault, setScaleIsDefault] = useState(false);
  const [bands, setBands] = useState<BandDraft[]>(STANDARD_BANDS_TEMPLATE);
  const [bandError, setBandError] = useState<string | null>(null);

  // Live Score-to-Grade Calculator state
  const [testScore, setTestScore] = useState('84');
  const [selectedCalcScaleId, setSelectedCalcScaleId] = useState('');
  const [evaluatedResult, setEvaluatedResult] = useState<{
    score: number;
    grade: string;
    min_score: string | null;
    max_score: string | null;
    points: string | null;
    remark: string;
  } | null>(null);

  const loadScales = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await gradingScalesApi.list();
      setScales(data.data);
      const def = data.data.find((s) => s.is_default) ?? data.data[0];
      if (def && !selectedCalcScaleId) {
        setSelectedCalcScaleId(String(def.id));
      }
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [selectedCalcScaleId, toast]);

  useEffect(() => {
    loadScales();
  }, [loadScales]);

  const defaultScale = useMemo(
    () => scales.find((s) => s.is_default) ?? scales[0] ?? null,
    [scales],
  );

  const activeCalcScale = useMemo(
    () => scales.find((s) => String(s.id) === selectedCalcScaleId) ?? defaultScale,
    [scales, selectedCalcScaleId, defaultScale],
  );

  const instantMatchedBand = useMemo(
    () => matchBandLocally(activeCalcScale, testScore),
    [activeCalcScale, testScore],
  );

  const { validate: validateScaleForm } = useJqueryValidation(scaleFormRef, {
    enabled: modalOpen,
    rules: {
      scale_name: { required: true, maxlength: 100 },
      scale_description: { maxlength: 500 },
    },
    messages: {
      scale_name: { required: 'Please enter a grading scale name.' },
    },
  });

  const { validate: validateCalcForm } = useJqueryValidation(calcFormRef, {
    enabled: scales.length > 0,
    rules: {
      test_score: { required: true, number: true, min: 0, max: 100 },
    },
    messages: {
      test_score: {
        required: 'Enter a score between 0 and 100.',
        number: 'Enter a valid percentage score.',
        min: 'Score must be at least 0%.',
        max: 'Score cannot exceed 100%.',
      },
    },
  });

  const openCreate = () => {
    setEditingScale(null);
    setScaleName('');
    setScaleDescription('');
    setScaleIsDefault(scales.length === 0);
    setBands(STANDARD_BANDS_TEMPLATE());
    setBandError(null);
    setModalOpen(true);
  };

  const openEdit = (scale: GradingScale) => {
    setEditingScale(scale);
    setScaleName(scale.name);
    setScaleDescription(scale.description || '');
    setScaleIsDefault(scale.is_default);
    setBands(
      scale.bands.map((b, i) => ({
        id: `band-${b.id ?? i}-${Date.now()}`,
        grade: b.grade,
        min_score: String(Number(b.min_score)),
        max_score: String(Number(b.max_score)),
        points: b.points !== null && b.points !== undefined ? String(Number(b.points)) : '',
        remark: b.remark || '',
      })),
    );
    setBandError(null);
    setModalOpen(true);
  };

  const addBandRow = () => {
    setBands((prev) => [
      ...prev,
      { id: `band-${Date.now()}-${prev.length}`, grade: '', min_score: '', max_score: '', points: '', remark: '' },
    ]);
  };

  const updateBandRow = (id: string, field: keyof BandDraft, value: string) => {
    setBandError(null);
    setBands((prev) => prev.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
  };

  const removeBandRow = (id: string) => {
    setBands((prev) => prev.filter((b) => b.id !== id));
  };

  const validateBandsLocally = (): boolean => {
    if (bands.length === 0) {
      setBandError('Add at least one grade band.');
      return false;
    }

    const seen = new Set<string>();
    const parsed: Array<{ grade: string; min: number; max: number }> = [];

    for (const row of bands) {
      const grade = row.grade.trim().toUpperCase();
      if (!grade) {
        setBandError('Every grade band must have a grade letter (e.g. A, B, C, D, E).');
        return false;
      }
      if (seen.has(grade)) {
        setBandError(`Duplicate grade "${grade}" is not allowed.`);
        return false;
      }
      seen.add(grade);

      const min = Number(row.min_score);
      const max = Number(row.max_score);
      if (row.min_score === '' || row.max_score === '' || Number.isNaN(min) || Number.isNaN(max)) {
        setBandError(`Enter valid min and max percentage scores for grade ${grade}.`);
        return false;
      }
      if (min < 0 || max > 100 || min > max) {
        setBandError(`Grade ${grade} must have 0 ≤ Min ≤ Max ≤ 100.`);
        return false;
      }
      parsed.push({ grade, min, max });
    }

    parsed.sort((a, b) => a.min - b.min);
    for (let i = 1; i < parsed.length; i++) {
      if (parsed[i].min <= parsed[i - 1].max) {
        setBandError(
          `Ranges overlap between grade ${parsed[i - 1].grade} (${parsed[i - 1].min}–${parsed[i - 1].max}%) and grade ${parsed[i].grade} (${parsed[i].min}–${parsed[i].max}%).`,
        );
        return false;
      }
    }

    setBandError(null);
    return true;
  };

  const handleSaveScale = async (e: React.FormEvent) => {
    e.preventDefault();
    const formOk = validateScaleForm();
    const bandsOk = validateBandsLocally();
    if (!formOk || !bandsOk) return;

    setSubmitting(true);
    try {
      const payload = {
        name: scaleName.trim(),
        description: scaleDescription.trim() || null,
        is_default: scaleIsDefault,
        bands: bands.map((b) => ({
          grade: b.grade.trim().toUpperCase(),
          min_score: Number(b.min_score),
          max_score: Number(b.max_score),
          points: b.points.trim() !== '' ? Number(b.points) : null,
          remark: b.remark.trim() || null,
        })),
      };

      if (editingScale) {
        await gradingScalesApi.update(editingScale.id, payload);
        toast.success(`Grading scale "${payload.name}" updated.`);
      } else {
        await gradingScalesApi.create(payload);
        toast.success(`Grading scale "${payload.name}" created.`);
      }
      setModalOpen(false);
      setEditingScale(null);
      loadScales();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetDefault = async (scale: GradingScale) => {
    setSubmitting(true);
    try {
      await gradingScalesApi.setDefault(scale.id);
      toast.success(`"${scale.name}" is now the default school grading system.`);
      loadScales();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteScale = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await gradingScalesApi.remove(deleteTarget.id);
      toast.success(`Grading scale "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      loadScales();
    } catch (err) {
      toast.error(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEvaluateScore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCalcForm()) return;
    try {
      const { data } = await gradingScalesApi.evaluate({
        score: Number(testScore),
        grading_scale_id: activeCalcScale?.id,
      });
      setEvaluatedResult(data.data);
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Grading System</h1>
          <p className="text-sm text-slate-500">
            Configure percentage grade boundaries (A: 80–100%, B: 70–79%, C: 60–69%, D: 50–59%, E: 0–49%) and test score evaluations.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-xs"
          >
            <Plus className="h-4 w-4" /> New Grading Scale
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSpinner label="Loading grading system..." />
      ) : scales.length === 0 ? (
        <EmptyState
          title="No grading scales configured"
          description="Create a grading scale to define how student percentage scores map to grades."
        />
      ) : (
        <>
          {/* Active Default Grading Scale + Live Calculator */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {defaultScale && (
              <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                      <Award className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900">{defaultScale.name}</h2>
                        <Badge tone="emerald">Active Default</Badge>
                      </div>
                      {defaultScale.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{defaultScale.description}</p>
                      )}
                    </div>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEdit(defaultScale)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-amber-50 hover:text-amber-700"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit Scale
                    </button>
                  )}
                </div>

                {/* Visual Percentage Band Strip */}
                <div className="space-y-1.5">
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    {[...defaultScale.bands]
                      .sort((a, b) => Number(a.min_score) - Number(b.min_score))
                      .map((band) => {
                        const width = Math.max(
                          4,
                          Number(band.max_score) - Number(band.min_score) + 1,
                        );
                        const accent = gradeAccent(band.grade);
                        return (
                          <div
                            key={band.grade}
                            style={{ width: `${width}%` }}
                            className={`${accent.barColor} h-full border-r border-white/60 last:border-r-0`}
                            title={`${band.grade}: ${Number(band.min_score)}–${Number(band.max_score)}%`}
                          />
                        );
                      })}
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>0%</span>
                    <span>50%</span>
                    <span>60%</span>
                    <span>70%</span>
                    <span>80%</span>
                    <span>100%</span>
                  </div>
                </div>

                {/* Grade Bands Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">Grade</th>
                        <th className="px-4 py-2.5">Score Range</th>
                        <th className="px-4 py-2.5">Points</th>
                        <th className="px-4 py-2.5">Remark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {defaultScale.bands.map((band) => {
                        const accent = gradeAccent(band.grade);
                        return (
                          <tr key={band.grade} className="hover:bg-slate-50/70">
                            <td className="px-4 py-2.5">
                              <Badge tone={accent.badgeTone}>{band.grade}</Badge>
                            </td>
                            <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                              {Number(band.min_score)}–{Number(band.max_score)}%
                            </td>
                            <td className="px-4 py-2.5 text-slate-700">
                              {band.points !== null && band.points !== undefined
                                ? Number(band.points).toFixed(1)
                                : '—'}
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">{band.remark || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Live Grade Calculator */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Calculator className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Grade Calculator</h2>
                  <p className="text-xs text-slate-500">Preview how any score (0–100%) is graded.</p>
                </div>
              </div>

              <form ref={calcFormRef} onSubmit={handleEvaluateScore} noValidate className="space-y-3">
                {scales.length > 1 && (
                  <div>
                    <label htmlFor="calc-scale-id" className="block text-xs font-medium text-slate-700 mb-1">
                      Grading Scale
                    </label>
                    <select
                      id="calc-scale-id"
                      name="calc_scale_id"
                      value={selectedCalcScaleId}
                      onChange={(e) => {
                        setSelectedCalcScaleId(e.target.value);
                        setEvaluatedResult(null);
                      }}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {scales.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.name}{sc.is_default ? ' (Default)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="test-score" className="block text-xs font-medium text-slate-700 mb-1">
                    Percentage Score (0–100%)
                  </label>
                  <input
                    id="test-score"
                    name="test_score"
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={testScore}
                    onChange={(e) => {
                      setTestScore(e.target.value);
                      setEvaluatedResult(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Verify via Grading API
                </button>
              </form>

              {(evaluatedResult || instantMatchedBand) && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center space-y-1.5">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">
                    Computed Grade
                  </p>
                  <p className="text-4xl font-extrabold text-slate-900">
                    {evaluatedResult ? evaluatedResult.grade : instantMatchedBand?.grade}
                  </p>
                  <p className="text-xs font-medium text-slate-700">
                    {evaluatedResult ? evaluatedResult.remark : instantMatchedBand?.remark || '—'}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    Range:{' '}
                    {evaluatedResult
                      ? `${Number(evaluatedResult.min_score)}–${Number(evaluatedResult.max_score)}%`
                      : `${Number(instantMatchedBand?.min_score)}–${Number(instantMatchedBand?.max_score)}%`}
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* All Grading Scales List */}
          {scales.length > 1 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">All Grading Scales</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {scales.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-slate-900 text-sm">{sc.name}</h3>
                          {sc.is_default && <Badge tone="emerald">Default</Badge>}
                        </div>
                        {sc.description && (
                          <p className="mt-0.5 text-xs text-slate-500">{sc.description}</p>
                        )}
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1">
                          {!sc.is_default && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleSetDefault(sc)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Set Default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(sc)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                            title="Edit Scale"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(sc)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete Scale"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {sc.bands.map((b) => (
                        <Badge key={b.grade} tone={gradeAccent(b.grade).badgeTone}>
                          {b.grade}: {Number(b.min_score)}–{Number(b.max_score)}%
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Create / Edit Grading Scale Modal */}
      <Modal
        open={modalOpen}
        title={editingScale ? `Edit Grading Scale — ${editingScale.name}` : 'Create Grading Scale'}
        onClose={() => {
          setModalOpen(false);
          setEditingScale(null);
        }}
        maxWidth="max-w-2xl"
      >
        <form ref={scaleFormRef} onSubmit={handleSaveScale} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="scale-name" className="block text-xs font-medium text-slate-700 mb-1">
                Grading Scale Name *
              </label>
              <input
                id="scale-name"
                name="scale_name"
                placeholder="e.g. Standard School Grading System"
                value={scaleName}
                onChange={(e) => setScaleName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="scale-description" className="block text-xs font-medium text-slate-700 mb-1">
                Description
              </label>
              <input
                id="scale-description"
                name="scale_description"
                placeholder="Optional description of how this scale is used"
                value={scaleDescription}
                onChange={(e) => setScaleDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              name="is_default"
              type="checkbox"
              checked={scaleIsDefault}
              onChange={(e) => setScaleIsDefault(e.target.checked)}
            />
            Set as active default school grading system
          </label>

          <div className="space-y-2.5 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                Grade Boundaries (0–100%)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBands(STANDARD_BANDS_TEMPLATE());
                    setBandError(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3 w-3" /> Standard A–E
                </button>
                <button
                  type="button"
                  onClick={addBandRow}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" /> Add Band
                </button>
              </div>
            </div>

            {bandError && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {bandError}
              </p>
            )}

            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {bands.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                >
                  <div className="col-span-2">
                    <input
                      aria-label={`Grade ${idx + 1}`}
                      name={`band_grade_${idx}`}
                      placeholder="A"
                      value={row.grade}
                      onChange={(e) => updateBandRow(row.id, 'grade', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold uppercase"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      aria-label={`Min % ${idx + 1}`}
                      name={`band_min_${idx}`}
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Min %"
                      value={row.min_score}
                      onChange={(e) => updateBandRow(row.id, 'min_score', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      aria-label={`Max % ${idx + 1}`}
                      name={`band_max_${idx}`}
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Max %"
                      value={row.max_score}
                      onChange={(e) => updateBandRow(row.id, 'max_score', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      aria-label={`Points ${idx + 1}`}
                      name={`band_points_${idx}`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      placeholder="Pts"
                      value={row.points}
                      onChange={(e) => updateBandRow(row.id, 'points', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      aria-label={`Remark ${idx + 1}`}
                      name={`band_remark_${idx}`}
                      placeholder="Remark"
                      value={row.remark}
                      onChange={(e) => updateBandRow(row.id, 'remark', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      disabled={bands.length <= 1}
                      onClick={() => removeBandRow(row.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      title="Remove band"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
                setEditingScale(null);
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
              {submitting ? 'Saving...' : editingScale ? 'Save Grading Scale' : 'Create Grading Scale'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete Grading Scale"
        message={`Delete grading scale "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        destructive
        loading={submitting}
        onConfirm={handleDeleteScale}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
