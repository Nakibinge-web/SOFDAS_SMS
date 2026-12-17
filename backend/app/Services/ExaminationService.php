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
    public function __construct(private readonly AuditService $audit) {}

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
                    'points' => isset($band['points']) ? Money::normalize($band['points']) : null,
                    'remark' => $band['remark'] ?? null,
                ]);
            }

            $this->audit->log('grading_scale.created', $scale, null, $scale->load('bands')->toArray());

            return $scale->load('bands');
        });
    }

    /**
     * Records single or bulk student marks, calculating percentage and assigning grade/points/remark from the exam's grading scale.
     *
     * @return Collection<int, ExamResult>
     */
    public function recordMarks(User $actor, array $payload): Collection
    {
        /** @var Examination $exam */
        $exam = Examination::query()->with('gradingScale.bands')->findOrFail($payload['examination_id']);
        $classId = (int) $payload['school_class_id'];
        $subjectId = (int) $payload['subject_id'];

        if ($actor->hasRole(Role::TEACHER) && ! $actor->isAdmin()) {
            $assigned = $actor->staff?->teacherAssignments()
                ->where('school_class_id', $classId)
                ->where(function ($q) use ($subjectId) {
                    $q->where('subject_id', $subjectId)->orWhere('is_class_teacher', true);
                })
                ->exists();

            if (! $assigned) {
                throw new AuthorizationException('You are not assigned to record marks for this class and subject.');
            }
        }

        $entries = $payload['entries'] ?? [[
            'student_id' => $payload['student_id'],
            'marks' => $payload['marks'],
            'max_marks' => $payload['max_marks'] ?? '100.00',
            'remark' => $payload['remark'] ?? null,
        ]];

        return DB::transaction(function () use ($exam, $classId, $subjectId, $entries, $actor): Collection {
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
                $matched = $this->resolveBand($exam->gradingScale, $percentage);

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
                        'remark' => $entry['remark'] ?? $matched['remark'],
                        'recorded_by' => $actor->id,
                    ]
                );

                $saved->push($result->load(['student', 'subject', 'schoolClass']));
            }

            $this->audit->log('exam_results.recorded', $exam, null, [
                'school_class_id' => $classId,
                'subject_id' => $subjectId,
                'count' => $saved->count(),
            ], $actor->id);

            return $saved;
        });
    }

    public function generateReportCard(Examination $exam, Student $student): array
    {
        $exam->load(['academicYear', 'academicTerm', 'gradingScale.bands']);
        $student->load(['currentClass', 'currentStream', 'guardians']);

        $results = ExamResult::query()
            ->with('subject')
            ->where('examination_id', $exam->id)
            ->where('student_id', $student->id)
            ->orderBy('subject_id')
            ->get();

        $totalMarks = '0.00';
        $totalMaxMarks = '0.00';
        $percentageSum = '0.00';

        foreach ($results as $r) {
            $totalMarks = Money::add($totalMarks, $r->marks);
            $totalMaxMarks = Money::add($totalMaxMarks, $r->max_marks);
            $percentageSum = Money::add($percentageSum, $r->percentage);
        }

        $subjectCount = $results->count();
        $average = $subjectCount > 0 ? Money::div($percentageSum, (string) $subjectCount) : '0.00';
        $overallBand = $subjectCount > 0 ? $this->resolveBand($exam->gradingScale, $average) : ['grade' => 'N/A', 'points' => null, 'remark' => 'No results'];

        // Class rank computation based on average percentage across classmates in this exam
        $classId = $results->first()?->school_class_id ?? $student->current_class_id;
        $rank = null;
        $classTotalStudents = 0;

        if ($classId && $subjectCount > 0) {
            $classTotals = ExamResult::query()
                ->where('examination_id', $exam->id)
                ->where('school_class_id', $classId)
                ->selectRaw('student_id, AVG(percentage) as avg_pct')
                ->groupBy('student_id')
                ->orderByDesc('avg_pct')
                ->get();

            $classTotalStudents = $classTotals->count();
            $position = $classTotals->search(fn ($row) => (int) $row->student_id === $student->id);
            $rank = $position !== false ? $position + 1 : null;
        }

        return [
            'examination' => [
                'id' => $exam->id,
                'name' => $exam->name,
                'academic_year' => $exam->academicYear?->name,
                'academic_term' => $exam->academicTerm?->name,
                'status' => $exam->status,
            ],
            'student' => [
                'id' => $student->id,
                'admission_number' => $student->admission_number,
                'full_name' => $student->full_name,
                'class_name' => $student->currentClass?->name,
                'stream_name' => $student->currentStream?->name,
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
                'overall_grade' => $overallBand['grade'],
                'overall_remark' => $overallBand['remark'],
                'class_rank' => $rank,
                'class_size' => $classTotalStudents,
            ],
        ];
    }

    /**
     * @return array{grade: string, points: ?string, remark: ?string}
     */
    private function resolveBand(?GradingScale $scale, string $percentage): array
    {
        if (! $scale) {
            return ['grade' => 'N/A', 'points' => null, 'remark' => null];
        }

        foreach ($scale->bands as $band) {
            if (Money::compare($percentage, $band->min_score) >= 0 && Money::compare($percentage, $band->max_score) <= 0) {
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
