<?php

namespace App\Services;

use App\Models\Examination;
use App\Models\ExamResult;
use App\Models\GradingScale;
use App\Models\Role;
use App\Models\Student;
use App\Models\User;
use App\Support\Money;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ExaminationService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly AttendanceService $attendanceService
    ) {}

    public function createGradingScale(array $data): GradingScale
    {
        return DB::transaction(function () use ($data): GradingScale {
            if (! empty($data['is_default'])) {
                GradingScale::query()->update(['is_default' => false]);
            }

            $scale = GradingScale::query()->create([
                'name' => trim($data['name']),
                'is_default' => (bool) ($data['is_default'] ?? false),
                'description' => $data['description'] ?? null,
            ]);

            foreach ($data['bands'] as $band) {
                $scale->bands()->create([
                    'grade' => strtoupper(trim($band['grade'])),
                    'min_score' => Money::normalize($band['min_score']),
                    'max_score' => Money::normalize($band['max_score']),
                    'points' => isset($band['points']) && $band['points'] !== '' ? Money::normalize($band['points']) : null,
                    'remark' => $band['remark'] ?? null,
                ]);
            }

            $this->audit->log('grading_scale.created', $scale, null, $scale->load('bands')->toArray());

            return $scale->load('bands');
        });
    }

    /**
     * Records single or bulk student marks, calculating percentage and assigning grade/points/remark
     * from the examination's configured grading scale.
     *
     * @return Collection<int, ExamResult>
     */
    public function recordMarks(User $actor, array $payload): Collection
    {
        /** @var Examination $exam */
        $exam = Examination::query()->with('gradingScale.bands')->findOrFail($payload['examination_id']);
        $classId = (int) $payload['school_class_id'];
        $subjectId = (int) $payload['subject_id'];

        if ($actor->hasAnyRole([Role::TEACHER, Role::CLASS_TEACHER]) && ! $actor->isAdmin()) {
            $assignedClassIds = $actor->teacherClassIds();
            $assignedSubjectIds = $actor->teacherSubjectIds();

            $canRecordClass = in_array($classId, $assignedClassIds, true);
            $canRecordSubject = in_array($subjectId, $assignedSubjectIds, true);

            if (! $canRecordClass && ! $canRecordSubject) {
                throw new AuthorizationException('You are not assigned to record marks for this class and subject.');
            }
        }

        $entries = $payload['entries'] ?? [[
            'student_id' => $payload['student_id'],
            'marks' => $payload['marks'],
            'max_marks' => $payload['max_marks'] ?? '100.00',
            'remark' => $payload['remark'] ?? null,
        ]];

        $scale = $exam->gradingScale
            ?? GradingScale::query()->with('bands')->where('is_default', true)->first()
            ?? GradingScale::query()->with('bands')->first();

        return DB::transaction(function () use ($exam, $scale, $classId, $subjectId, $entries, $actor): Collection {
            $saved = collect();

            foreach ($entries as $entry) {
                $marks = Money::normalize($entry['marks']);
                $maxMarks = Money::normalize($entry['max_marks'] ?? '100.00');

                if (! Money::isPositive($maxMarks) || Money::compare($marks, '0.00') < 0 || Money::compare($marks, $maxMarks) > 0) {
                    throw ValidationException::withMessages([
                        'entries' => ["Invalid marks ({$marks}) for max marks ({$maxMarks})."],
                    ]);
                }

                $percentage = Money::mul(Money::div($marks, $maxMarks), '100');
                $matched = $this->resolveBand($scale, $percentage);

                $remarkText = isset($entry['remark']) && trim((string) $entry['remark']) !== ''
                    ? trim((string) $entry['remark'])
                    : $matched['remark'];

                $result = ExamResult::query()->updateOrCreate(
                    [
                        'examination_id' => $exam->id,
                        'student_id' => (int) $entry['student_id'],
                        'subject_id' => $subjectId,
                    ],
                    [
                        'school_class_id' => $classId,
                        'marks' => $marks,
                        'max_marks' => $maxMarks,
                        'percentage' => $percentage,
                        'grade' => $matched['grade'],
                        'points' => $matched['points'],
                        'remark' => $remarkText,
                        'recorded_by' => $actor->id,
                    ]
                );

                $saved->push($result->load(['examination', 'student', 'subject', 'schoolClass']));
            }

            $this->audit->log('exam_results.recorded', $exam, null, [
                'school_class_id' => $classId,
                'subject_id' => $subjectId,
                'count' => $saved->count(),
            ], $actor->id);

            return $saved;
        });
    }

    /**
     * Recalculates stored grades, points, and default remarks for an examination
     * after its grading scale or grade boundaries change.
     */
    public function recalculateExamGrades(Examination $exam): int
    {
        $exam->load('gradingScale.bands');
        $scale = $exam->gradingScale;
        if (! $scale) {
            return 0;
        }

        $updated = 0;
        ExamResult::query()
            ->where('examination_id', $exam->id)
            ->chunkById(100, function (Collection $rows) use ($scale, &$updated): void {
                foreach ($rows as $row) {
                    $matched = $this->resolveBand($scale, (string) $row->percentage);
                    $row->update([
                        'grade' => $matched['grade'],
                        'points' => $matched['points'],
                        'remark' => $matched['remark'],
                    ]);
                    $updated++;
                }
            });

        return $updated;
    }

    public function generateReportCard(Examination $exam, Student $student): array
    {
        $exam->load(['academicYear', 'academicTerm', 'gradingScale.bands']);
        $student->load(['stream.schoolClass', 'academicYear']);

        $results = ExamResult::query()
            ->with('subject')
            ->where('examination_id', $exam->id)
            ->where('student_id', $student->id)
            ->orderBy('subject_id')
            ->get();

        $totalMarks = '0.00';
        $totalMaxMarks = '0.00';
        $percentageSum = '0.00';
        $pointsSum = '0.00';
        $pointsCount = 0;

        foreach ($results as $r) {
            $totalMarks = Money::add($totalMarks, (string) $r->marks);
            $totalMaxMarks = Money::add($totalMaxMarks, (string) $r->max_marks);
            $percentageSum = Money::add($percentageSum, (string) $r->percentage);
            if ($r->points !== null) {
                $pointsSum = Money::add($pointsSum, (string) $r->points);
                $pointsCount++;
            }
        }

        $subjectCount = $results->count();
        $average = $subjectCount > 0 ? Money::div($percentageSum, (string) $subjectCount) : '0.00';
        $averagePoints = $pointsCount > 0 ? Money::div($pointsSum, (string) $pointsCount) : null;
        $overallBand = $subjectCount > 0
            ? $this->resolveBand($exam->gradingScale, $average)
            : ['grade' => 'N/A', 'points' => null, 'remark' => 'No results recorded'];

        $classId = $results->first()?->school_class_id ?? $student->stream?->class_id;
        [$rank, $classTotalStudents] = $this->computeClassRank($exam->id, $classId ? (int) $classId : null, $student->id);

        $attendanceSummary = $this->attendanceService->buildReport(
            [],
            $student->user_id ? [$student->user_id] : []
        )['summary'];

        return [
            'school_name' => config('app.name', 'School Management System'),
            'generated_at' => now()->toISOString(),
            'examination' => [
                'id' => $exam->id,
                'name' => $exam->name,
                'academic_year' => $exam->academicYear?->name,
                'academic_term' => $exam->academicTerm?->name,
                'start_date' => $exam->start_date?->toDateString(),
                'end_date' => $exam->end_date?->toDateString(),
                'status' => $exam->status,
            ],
            'grading_scale' => $exam->gradingScale ? [
                'id' => $exam->gradingScale->id,
                'name' => $exam->gradingScale->name,
                'bands' => $exam->gradingScale->bands->map(fn ($b) => [
                    'grade' => $b->grade,
                    'min_score' => (string) $b->min_score,
                    'max_score' => (string) $b->max_score,
                    'points' => $b->points !== null ? (string) $b->points : null,
                    'remark' => $b->remark,
                ])->values()->all(),
            ] : null,
            'student' => [
                'id' => $student->id,
                'admission_number' => $student->admission_number,
                'full_name' => $student->full_name,
                'gender' => $student->gender,
                'class_id' => $student->stream?->class_id,
                'class_name' => $student->stream?->schoolClass?->name,
                'stream_name' => $student->stream?->name,
                'academic_year' => $student->academicYear?->name,
                'guardian_name' => $student->guardian_name,
                'guardian_phone' => $student->guardian_phone,
            ],
            'subjects' => $results->map(fn (ExamResult $r) => [
                'subject_id' => $r->subject_id,
                'subject_code' => $r->subject?->code,
                'subject_name' => $r->subject?->name,
                'marks' => (string) $r->marks,
                'max_marks' => (string) $r->max_marks,
                'percentage' => (string) $r->percentage,
                'grade' => $r->grade,
                'points' => $r->points !== null ? (string) $r->points : null,
                'remark' => $r->remark,
            ])->values()->all(),
            'summary' => [
                'subjects_count' => $subjectCount,
                'total_marks' => $totalMarks,
                'total_max_marks' => $totalMaxMarks,
                'average_percentage' => $average,
                'average_points' => $averagePoints,
                'overall_grade' => $overallBand['grade'],
                'overall_remark' => $overallBand['remark'],
                'class_rank' => $rank,
                'class_size' => $classTotalStudents,
            ],
            'attendance_summary' => $attendanceSummary,
        ];
    }

    /**
     * Builds full longitudinal academic history for an individual student across all examinations.
     *
     * @return array{exam_history: array<int, array<string, mixed>>, academic_summary: array<string, mixed>}
     */
    public function buildStudentAcademicHistory(Student $student): array
    {
        $results = ExamResult::query()
            ->with(['examination.academicYear', 'examination.academicTerm', 'examination.gradingScale.bands', 'subject', 'schoolClass'])
            ->where('student_id', $student->id)
            ->orderByDesc('examination_id')
            ->orderBy('subject_id')
            ->get();

        $defaultScale = GradingScale::query()->with('bands')->where('is_default', true)->first()
            ?? GradingScale::query()->with('bands')->first();

        $grouped = $results->groupBy('examination_id');
        $examHistory = [];
        $cumulativeAvgSum = '0.00';
        $bestAverage = null;
        $bestExamName = null;

        foreach ($grouped as $examId => $examResults) {
            /** @var Examination|null $exam */
            $exam = $examResults->first()?->examination;
            if (! $exam) {
                continue;
            }

            $totalMarks = '0.00';
            $totalMaxMarks = '0.00';
            $pctSum = '0.00';
            foreach ($examResults as $r) {
                $totalMarks = Money::add($totalMarks, (string) $r->marks);
                $totalMaxMarks = Money::add($totalMaxMarks, (string) $r->max_marks);
                $pctSum = Money::add($pctSum, (string) $r->percentage);
            }

            $count = $examResults->count();
            $average = $count > 0 ? Money::div($pctSum, (string) $count) : '0.00';
            $scale = $exam->gradingScale ?? $defaultScale;
            $overallBand = $this->resolveBand($scale, $average);

            $classId = $examResults->first()?->school_class_id;
            $className = $examResults->first()?->schoolClass?->name;
            [$rank, $classSize] = $this->computeClassRank((int) $examId, $classId ? (int) $classId : null, $student->id);

            $cumulativeAvgSum = Money::add($cumulativeAvgSum, $average);
            if ($bestAverage === null || Money::compare($average, $bestAverage) > 0) {
                $bestAverage = $average;
                $bestExamName = $exam->name;
            }

            $examHistory[] = [
                'examination_id' => $exam->id,
                'examination_name' => $exam->name,
                'academic_year' => $exam->academicYear?->name,
                'academic_term' => $exam->academicTerm?->name,
                'start_date' => $exam->start_date?->toDateString(),
                'status' => $exam->status,
                'class_name' => $className,
                'subjects_count' => $count,
                'total_marks' => $totalMarks,
                'total_max_marks' => $totalMaxMarks,
                'average_percentage' => $average,
                'overall_grade' => $overallBand['grade'],
                'overall_remark' => $overallBand['remark'],
                'class_rank' => $rank,
                'class_size' => $classSize,
                'results' => $examResults->map(fn (ExamResult $r) => [
                    'id' => $r->id,
                    'subject_id' => $r->subject_id,
                    'subject_code' => $r->subject?->code,
                    'subject_name' => $r->subject?->name,
                    'marks' => (string) $r->marks,
                    'max_marks' => (string) $r->max_marks,
                    'percentage' => (string) $r->percentage,
                    'grade' => $r->grade,
                    'points' => $r->points !== null ? (string) $r->points : null,
                    'remark' => $r->remark,
                ])->values()->all(),
            ];
        }

        usort($examHistory, fn (array $a, array $b) => strcmp((string) ($b['start_date'] ?? ''), (string) ($a['start_date'] ?? '')));

        $examsTaken = count($examHistory);
        $cumulativeAverage = $examsTaken > 0 ? Money::div($cumulativeAvgSum, (string) $examsTaken) : '0.00';
        $overallBand = $examsTaken > 0
            ? $this->resolveBand($defaultScale, $cumulativeAverage)
            : ['grade' => 'N/A', 'points' => null, 'remark' => 'No exams recorded'];

        return [
            'exam_history' => $examHistory,
            'academic_summary' => [
                'exams_taken' => $examsTaken,
                'total_subject_entries' => $results->count(),
                'cumulative_average_percentage' => $cumulativeAverage,
                'best_average_percentage' => $bestAverage ?? '0.00',
                'best_exam_name' => $bestExamName,
                'overall_grade' => $overallBand['grade'],
                'overall_remark' => $overallBand['remark'],
            ],
        ];
    }

    /**
     * Builds performance analytics grouped by class, subject, class+subject, and top students.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function buildPerformanceReport(User $actor, array $filters = []): array
    {
        $query = ExamResult::query()
            ->with(['student.stream.schoolClass', 'schoolClass', 'subject', 'examination.gradingScale.bands']);

        $scopedIds = $actor->scopedStudentIds();
        if ($scopedIds !== null) {
            $query->whereIn('student_id', $scopedIds);
        }

        if (! empty($filters['examination_id'])) {
            $query->where('examination_id', (int) $filters['examination_id']);
        }
        if (! empty($filters['class_id'])) {
            $query->where('school_class_id', (int) $filters['class_id']);
        }
        if (! empty($filters['subject_id'])) {
            $query->where('subject_id', (int) $filters['subject_id']);
        }

        $rows = $query->get();

        $scale = null;
        if (! empty($filters['examination_id'])) {
            $scale = Examination::query()->with('gradingScale.bands')->find((int) $filters['examination_id'])?->gradingScale;
        }
        $scale = $scale
            ?? GradingScale::query()->with('bands')->where('is_default', true)->first()
            ?? GradingScale::query()->with('bands')->first();

        $gradeDistribution = [];
        if ($scale) {
            foreach ($scale->bands as $band) {
                $gradeDistribution[$band->grade] = 0;
            }
        }
        foreach ($rows as $row) {
            $g = (string) $row->grade;
            $gradeDistribution[$g] = ($gradeDistribution[$g] ?? 0) + 1;
        }

        $totalEntries = $rows->count();
        $passEntries = $rows->filter(fn (ExamResult $r) => (float) $r->percentage >= (float) ($r->subject?->pass_mark ?? 50))->count();
        $overallAvg = $totalEntries > 0 ? round((float) $rows->avg(fn (ExamResult $r) => (float) $r->percentage), 2) : 0.0;
        $overallBand = $totalEntries > 0
            ? $this->resolveBand($scale, number_format($overallAvg, 2, '.', ''))
            : ['grade' => 'N/A', 'points' => null, 'remark' => 'No data'];

        $byClass = $rows
            ->groupBy('school_class_id')
            ->map(function (Collection $group, $classId) use ($scale): array {
                $first = $group->first();
                $avg = round((float) $group->avg(fn (ExamResult $r) => (float) $r->percentage), 2);
                $passCount = $group->filter(fn (ExamResult $r) => (float) $r->percentage >= (float) ($r->subject?->pass_mark ?? 50))->count();
                $band = $this->resolveBand($scale, number_format($avg, 2, '.', ''));

                return [
                    'class_id' => (int) $classId,
                    'class_name' => $first?->schoolClass?->name ?? "Class #{$classId}",
                    'students_count' => $group->pluck('student_id')->unique()->count(),
                    'entries' => $group->count(),
                    'total_marks' => round((float) $group->sum(fn (ExamResult $r) => (float) $r->marks), 2),
                    'average_percentage' => $avg,
                    'highest_percentage' => round((float) $group->max(fn (ExamResult $r) => (float) $r->percentage), 2),
                    'lowest_percentage' => round((float) $group->min(fn (ExamResult $r) => (float) $r->percentage), 2),
                    'pass_rate' => $group->count() > 0 ? round(($passCount / $group->count()) * 100, 1) : 0.0,
                    'overall_grade' => $band['grade'],
                ];
            })
            ->sortByDesc('average_percentage')
            ->values()
            ->all();

        $bySubject = $rows
            ->groupBy('subject_id')
            ->map(function (Collection $group, $subjectId) use ($scale): array {
                $first = $group->first();
                $avg = round((float) $group->avg(fn (ExamResult $r) => (float) $r->percentage), 2);
                $passMark = (float) ($first?->subject?->pass_mark ?? 50);
                $passCount = $group->filter(fn (ExamResult $r) => (float) $r->percentage >= $passMark)->count();
                $band = $this->resolveBand($scale, number_format($avg, 2, '.', ''));

                return [
                    'subject_id' => (int) $subjectId,
                    'subject_code' => $first?->subject?->code ?? '',
                    'subject_name' => $first?->subject?->name ?? "Subject #{$subjectId}",
                    'entries' => $group->count(),
                    'average_percentage' => $avg,
                    'highest_percentage' => round((float) $group->max(fn (ExamResult $r) => (float) $r->percentage), 2),
                    'lowest_percentage' => round((float) $group->min(fn (ExamResult $r) => (float) $r->percentage), 2),
                    'pass_rate' => $group->count() > 0 ? round(($passCount / $group->count()) * 100, 1) : 0.0,
                    'overall_grade' => $band['grade'],
                ];
            })
            ->sortByDesc('average_percentage')
            ->values()
            ->all();

        $byClassAndSubject = $rows
            ->groupBy(fn (ExamResult $r) => "{$r->school_class_id}:{$r->subject_id}")
            ->map(function (Collection $group) use ($scale): array {
                $first = $group->first();
                $avg = round((float) $group->avg(fn (ExamResult $r) => (float) $r->percentage), 2);
                $passMark = (float) ($first?->subject?->pass_mark ?? 50);
                $passCount = $group->filter(fn (ExamResult $r) => (float) $r->percentage >= $passMark)->count();
                $band = $this->resolveBand($scale, number_format($avg, 2, '.', ''));

                return [
                    'class_id' => (int) $first->school_class_id,
                    'class_name' => $first->schoolClass?->name ?? "Class #{$first->school_class_id}",
                    'subject_id' => (int) $first->subject_id,
                    'subject_code' => $first->subject?->code ?? '',
                    'subject_name' => $first->subject?->name ?? "Subject #{$first->subject_id}",
                    'entries' => $group->count(),
                    'average_percentage' => $avg,
                    'highest_percentage' => round((float) $group->max(fn (ExamResult $r) => (float) $r->percentage), 2),
                    'lowest_percentage' => round((float) $group->min(fn (ExamResult $r) => (float) $r->percentage), 2),
                    'pass_rate' => $group->count() > 0 ? round(($passCount / $group->count()) * 100, 1) : 0.0,
                    'overall_grade' => $band['grade'],
                ];
            })
            ->sortBy(['class_name', 'subject_name'])
            ->values()
            ->all();

        $topStudents = $rows
            ->groupBy('student_id')
            ->map(function (Collection $group, $studentId) use ($scale): array {
                $first = $group->first();
                $student = $first?->student;
                $totalMarks = round((float) $group->sum(fn (ExamResult $r) => (float) $r->marks), 2);
                $totalMax = round((float) $group->sum(fn (ExamResult $r) => (float) $r->max_marks), 2);
                $avg = round((float) $group->avg(fn (ExamResult $r) => (float) $r->percentage), 2);
                $band = $this->resolveBand($scale, number_format($avg, 2, '.', ''));

                return [
                    'student_id' => (int) $studentId,
                    'admission_number' => $student?->admission_number ?? '',
                    'full_name' => $student?->full_name ?? "Student #{$studentId}",
                    'class_name' => $first?->schoolClass?->name ?? $student?->stream?->schoolClass?->name ?? 'Unassigned',
                    'stream_name' => $student?->stream?->name,
                    'subjects_count' => $group->count(),
                    'total_marks' => $totalMarks,
                    'total_max_marks' => $totalMax,
                    'average_percentage' => $avg,
                    'overall_grade' => $band['grade'],
                ];
            })
            ->sortByDesc('average_percentage')
            ->values()
            ->map(fn (array $row, int $index) => array_merge($row, ['rank' => $index + 1]))
            ->take(20)
            ->all();

        return [
            'overall_summary' => [
                'total_entries' => $totalEntries,
                'students_assessed' => $rows->pluck('student_id')->unique()->count(),
                'average_percentage' => $overallAvg,
                'highest_percentage' => $totalEntries > 0 ? round((float) $rows->max(fn (ExamResult $r) => (float) $r->percentage), 2) : 0.0,
                'lowest_percentage' => $totalEntries > 0 ? round((float) $rows->min(fn (ExamResult $r) => (float) $r->percentage), 2) : 0.0,
                'pass_rate' => $totalEntries > 0 ? round(($passEntries / $totalEntries) * 100, 1) : 0.0,
                'overall_grade' => $overallBand['grade'],
                'grade_distribution' => $gradeDistribution,
            ],
            'by_class' => $byClass,
            'by_subject' => $bySubject,
            'by_class_and_subject' => $byClassAndSubject,
            'top_students' => $topStudents,
        ];
    }

    /**
     * @return array{0: ?int, 1: int}
     */
    private function computeClassRank(int $examId, ?int $classId, int $studentId): array
    {
        if (! $classId) {
            return [null, 0];
        }

        $classTotals = ExamResult::query()
            ->where('examination_id', $examId)
            ->where('school_class_id', $classId)
            ->selectRaw('student_id, AVG(percentage) as avg_pct')
            ->groupBy('student_id')
            ->orderByDesc('avg_pct')
            ->get();

        $total = $classTotals->count();
        $position = $classTotals->search(fn ($row) => (int) $row->student_id === $studentId);

        return [$position !== false ? $position + 1 : null, $total];
    }

    /**
     * @return array{grade: string, points: ?string, remark: ?string}
     */
    public function resolveBand(?GradingScale $scale, string $percentage): array
    {
        if (! $scale) {
            return ['grade' => 'N/A', 'points' => null, 'remark' => null];
        }

        $score = (float) $percentage;

        foreach ($scale->bands as $band) {
            if ($score >= (float) $band->min_score && $score <= (float) $band->max_score) {
                return [
                    'grade' => $band->grade,
                    'points' => $band->points !== null ? (string) $band->points : null,
                    'remark' => $band->remark,
                ];
            }
        }

        // Handle decimal percentages sitting between integer boundaries (e.g. 79.6% -> 80% -> A)
        $rounded = (float) round($score);
        foreach ($scale->bands as $band) {
            if ($rounded >= (float) $band->min_score && $rounded <= (float) $band->max_score) {
                return [
                    'grade' => $band->grade,
                    'points' => $band->points !== null ? (string) $band->points : null,
                    'remark' => $band->remark,
                ];
            }
        }

        return ['grade' => 'N/A', 'points' => null, 'remark' => 'Unclassified'];
    }
}
