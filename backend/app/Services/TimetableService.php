<?php

namespace App\Services;

use App\Http\Resources\TimetableEntryResource;
use App\Models\AcademicTerm;
use App\Models\Stream;
use App\Models\TimetableDay;
use App\Models\TimetableEntry;
use App\Models\TimetablePeriod;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TimetableService
{
    public function __construct(private readonly AuditService $audit) {}

    public function normalizeTime(string $time): string
    {
        $trimmed = trim($time);
        if (preg_match('/^\d{2}:\d{2}$/', $trimmed) === 1) {
            return $trimmed.':00';
        }

        return $trimmed;
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    public function listDays(bool $activeOnly = false): Collection
    {
        TimetableDay::ensureDefaults();

        $counts = TimetableEntry::query()
            ->selectRaw('day_of_week, COUNT(*) as total')
            ->groupBy('day_of_week')
            ->pluck('total', 'day_of_week')
            ->map(fn ($v) => (int) $v)
            ->all();

        $query = TimetableDay::query()->orderBy('sort_order')->orderBy('day_of_week');
        if ($activeOnly) {
            $query->where('is_active', true);
        }

        return $query->get()->map(fn (TimetableDay $day) => [
            'id' => $day->id,
            'day_of_week' => (int) $day->day_of_week,
            'name' => $day->name,
            'short_name' => $day->short_name,
            'is_active' => (bool) $day->is_active,
            'sort_order' => (int) $day->sort_order,
            'entries_count' => $counts[(int) $day->day_of_week] ?? 0,
        ]);
    }

    /**
     * @param  array<int, array<string, mixed>>  $daysData
     * @return Collection<int, array<string, mixed>>
     */
    public function syncDays(array $daysData): Collection
    {
        TimetableDay::ensureDefaults();

        $activeCount = collect($daysData)->filter(fn ($d) => (bool) ($d['is_active'] ?? false))->count();
        if ($activeCount < 1) {
            throw ValidationException::withMessages([
                'days' => ['At least one school day must remain active.'],
            ]);
        }

        DB::transaction(function () use ($daysData): void {
            foreach ($daysData as $item) {
                $dayOfWeek = (int) $item['day_of_week'];
                $defaults = TimetableDay::DEFAULT_DAYS[$dayOfWeek] ?? null;
                if (! $defaults) {
                    continue;
                }

                $day = TimetableDay::query()->firstOrCreate(
                    ['day_of_week' => $dayOfWeek],
                    $defaults
                );

                $day->update([
                    'name' => isset($item['name']) ? trim((string) $item['name']) : $day->name,
                    'short_name' => isset($item['short_name']) ? trim((string) $item['short_name']) : $day->short_name,
                    'is_active' => (bool) ($item['is_active'] ?? false),
                    'sort_order' => isset($item['sort_order']) ? (int) $item['sort_order'] : $day->sort_order,
                ]);
            }

            $this->audit->log('timetable.days_updated', null, null, ['days' => $daysData]);
        });

        return $this->listDays(false);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function updateDay(TimetableDay $day, array $data): array
    {
        $newActive = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : $day->is_active;

        if (! $newActive) {
            $otherActive = TimetableDay::query()
                ->where('id', '!=', $day->id)
                ->where('is_active', true)
                ->exists();

            if (! $otherActive) {
                throw ValidationException::withMessages([
                    'is_active' => ['At least one school day must remain active.'],
                ]);
            }
        }

        $old = $day->toArray();
        $day->update([
            'name' => isset($data['name']) ? trim((string) $data['name']) : $day->name,
            'short_name' => isset($data['short_name']) ? trim((string) $data['short_name']) : $day->short_name,
            'is_active' => $newActive,
            'sort_order' => isset($data['sort_order']) ? (int) $data['sort_order'] : $day->sort_order,
        ]);

        $this->audit->log('timetable.day_updated', $day, $old, $day->toArray());

        $entriesCount = TimetableEntry::query()->where('day_of_week', $day->day_of_week)->count();

        return [
            'id' => $day->id,
            'day_of_week' => (int) $day->day_of_week,
            'name' => $day->name,
            'short_name' => $day->short_name,
            'is_active' => (bool) $day->is_active,
            'sort_order' => (int) $day->sort_order,
            'entries_count' => $entriesCount,
        ];
    }

    /**
     * @return Collection<int, array<string, mixed>>
     */
    public function listPeriods(): Collection
    {
        return TimetablePeriod::query()
            ->withCount('entries')
            ->orderBy('sort_order')
            ->orderBy('start_time')
            ->get()
            ->map(fn (TimetablePeriod $period) => $this->formatPeriod($period));
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createPeriod(array $data): array
    {
        $startTime = $this->normalizeTime((string) $data['start_time']);
        $endTime = $this->normalizeTime((string) $data['end_time']);

        if ($endTime <= $startTime) {
            throw ValidationException::withMessages([
                'end_time' => ['End time must be after start time.'],
            ]);
        }

        $this->assertNoPeriodOverlap($startTime, $endTime);

        $maxOrder = (int) (TimetablePeriod::query()->max('sort_order') ?? 0);

        $period = TimetablePeriod::query()->create([
            'name' => trim((string) $data['name']),
            'start_time' => $startTime,
            'end_time' => $endTime,
            'sort_order' => isset($data['sort_order']) ? (int) $data['sort_order'] : ($maxOrder + 1),
            'is_break' => (bool) ($data['is_break'] ?? false),
        ]);

        $this->audit->log('timetable.period_created', $period, null, $period->toArray());

        return $this->formatPeriod($period->loadCount('entries'));
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function updatePeriod(TimetablePeriod $period, array $data): array
    {
        $startTime = isset($data['start_time']) ? $this->normalizeTime((string) $data['start_time']) : (string) $period->start_time;
        $endTime = isset($data['end_time']) ? $this->normalizeTime((string) $data['end_time']) : (string) $period->end_time;

        if ($endTime <= $startTime) {
            throw ValidationException::withMessages([
                'end_time' => ['End time must be after start time.'],
            ]);
        }

        $this->assertNoPeriodOverlap($startTime, $endTime, $period->id);

        $isBreak = array_key_exists('is_break', $data) ? (bool) $data['is_break'] : $period->is_break;
        if ($isBreak && ! $period->is_break && $period->entries()->exists()) {
            throw ValidationException::withMessages([
                'is_break' => ["Cannot mark '{$period->name}' as a break while lessons are scheduled in it."],
            ]);
        }

        $old = $period->toArray();
        $period->update([
            'name' => isset($data['name']) ? trim((string) $data['name']) : $period->name,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'sort_order' => isset($data['sort_order']) ? (int) $data['sort_order'] : $period->sort_order,
            'is_break' => $isBreak,
        ]);

        $this->audit->log('timetable.period_updated', $period, $old, $period->toArray());

        return $this->formatPeriod($period->fresh()->loadCount('entries'));
    }

    public function deletePeriod(TimetablePeriod $period): void
    {
        $entriesCount = $period->entries()->count();
        if ($entriesCount > 0) {
            throw ValidationException::withMessages([
                'period' => ["Cannot delete '{$period->name}' because {$entriesCount} scheduled lesson(s) use this period. Remove those lessons first."],
            ]);
        }

        $old = $period->toArray();
        $period->delete();
        $this->audit->log('timetable.period_deleted', $period, $old, null);
    }

    /**
     * @return array<string, mixed>
     */
    public function formatPeriod(TimetablePeriod $period): array
    {
        return [
            'id' => $period->id,
            'name' => $period->name,
            'start_time' => $period->start_time,
            'end_time' => $period->end_time,
            'sort_order' => (int) $period->sort_order,
            'is_break' => (bool) $period->is_break,
            'duration_minutes' => $period->durationMinutes(),
            'entries_count' => (int) ($period->entries_count ?? $period->entries()->count()),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function createEntry(array $data): TimetableEntry
    {
        return DB::transaction(function () use ($data): TimetableEntry {
            $this->assertNoConflicts($data);

            $entry = TimetableEntry::query()->create([
                'academic_year_id' => $data['academic_year_id'],
                'academic_term_id' => $data['academic_term_id'] ?? null,
                'school_class_id' => $data['school_class_id'],
                'stream_id' => $data['stream_id'] ?? null,
                'subject_id' => $data['subject_id'],
                'teacher_id' => $data['teacher_id'],
                'period_id' => $data['period_id'],
                'day_of_week' => $data['day_of_week'],
                'room' => ! empty($data['room']) ? trim((string) $data['room']) : null,
                'notes' => ! empty($data['notes']) ? trim((string) $data['notes']) : null,
            ]);

            $this->audit->log('timetable.entry_created', $entry, null, $entry->toArray());

            return $entry->load(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm']);
        });
    }

    /**
     * @param  array<string, mixed>  $shared
     * @param  array<int, array<string, mixed>>  $entries
     * @return Collection<int, TimetableEntry>
     */
    public function createBulkEntries(array $shared, array $entries): Collection
    {
        return DB::transaction(function () use ($shared, $entries): Collection {
            $created = collect();

            foreach ($entries as $item) {
                $payload = array_merge($shared, $item);
                $this->assertNoConflicts($payload);

                $entry = TimetableEntry::query()->create([
                    'academic_year_id' => $payload['academic_year_id'],
                    'academic_term_id' => $payload['academic_term_id'] ?? null,
                    'school_class_id' => $payload['school_class_id'],
                    'stream_id' => $payload['stream_id'] ?? null,
                    'subject_id' => $payload['subject_id'],
                    'teacher_id' => $payload['teacher_id'],
                    'period_id' => $payload['period_id'],
                    'day_of_week' => $payload['day_of_week'],
                    'room' => ! empty($payload['room']) ? trim((string) $payload['room']) : null,
                    'notes' => ! empty($payload['notes']) ? trim((string) $payload['notes']) : null,
                ]);

                $this->audit->log('timetable.entry_created', $entry, null, $entry->toArray());
                $created->push($entry->load(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm']));
            }

            return $created;
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function updateEntry(TimetableEntry $entry, array $data): TimetableEntry
    {
        return DB::transaction(function () use ($entry, $data): TimetableEntry {
            $merged = array_merge($entry->only([
                'academic_year_id',
                'academic_term_id',
                'school_class_id',
                'stream_id',
                'subject_id',
                'teacher_id',
                'period_id',
                'day_of_week',
                'room',
                'notes',
            ]), $data);

            $this->assertNoConflicts($merged, $entry->id);

            $old = $entry->toArray();
            $entry->update([
                'academic_year_id' => $merged['academic_year_id'],
                'academic_term_id' => $merged['academic_term_id'] ?? null,
                'school_class_id' => $merged['school_class_id'],
                'stream_id' => $merged['stream_id'] ?? null,
                'subject_id' => $merged['subject_id'],
                'teacher_id' => $merged['teacher_id'],
                'period_id' => $merged['period_id'],
                'day_of_week' => $merged['day_of_week'],
                'room' => ! empty($merged['room']) ? trim((string) $merged['room']) : null,
                'notes' => ! empty($merged['notes']) ? trim((string) $merged['notes']) : null,
            ]);

            $this->audit->log('timetable.entry_updated', $entry, $old, $entry->toArray());

            return $entry->fresh(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm']);
        });
    }

    public function deleteEntry(TimetableEntry $entry): void
    {
        $old = $entry->toArray();
        $entry->delete();
        $this->audit->log('timetable.entry_deleted', $entry, $old, null);
    }

    /**
     * Inspect all scheduling conflicts (inactive day, break period, mismatched stream/term, class conflict, teacher conflict).
     *
     * @param  array<string, mixed>  $data
     * @return array{has_conflicts: bool, conflicts: array<int, array<string, mixed>>, errors: array<string, array<int, string>>}
     */
    public function checkConflicts(array $data, ?int $ignoreEntryId = null): array
    {
        TimetableDay::ensureDefaults();

        $conflicts = [];
        $errors = [];

        $addConflict = static function (string $field, string $type, string $message, ?TimetableEntry $existing = null) use (&$conflicts, &$errors): void {
            $errors[$field][] = $message;
            $conflicts[] = [
                'field' => $field,
                'type' => $type,
                'message' => $message,
                'conflicting_entry' => $existing ? (new TimetableEntryResource($existing))->resolve() : null,
            ];
        };

        $dayOfWeek = (int) $data['day_of_week'];
        $dayName = TimetableEntryResource::DAY_NAMES[$dayOfWeek] ?? "Day {$dayOfWeek}";

        // 1. Active school day check
        $schoolDay = TimetableDay::query()->where('day_of_week', $dayOfWeek)->first();
        if ($schoolDay && ! $schoolDay->is_active) {
            $addConflict(
                'day_of_week',
                'inactive_day',
                "Cannot schedule lessons on {$schoolDay->name} because it is not configured as an active school day."
            );
        }

        // 2. Period check (exists & not a break)
        $period = TimetablePeriod::query()->find($data['period_id']);
        if (! $period) {
            $addConflict('period_id', 'invalid_period', 'The selected timetable period does not exist.');

            return [
                'has_conflicts' => true,
                'conflicts' => $conflicts,
                'errors' => $errors,
            ];
        }

        if ($period->is_break) {
            $addConflict(
                'period_id',
                'break_period',
                "Cannot schedule a lesson during break period '{$period->name}'."
            );
        }

        // 3. Stream belongs to class check
        if (! empty($data['stream_id'])) {
            $stream = Stream::query()->find($data['stream_id']);
            if ($stream && (int) $stream->class_id !== (int) $data['school_class_id']) {
                $addConflict(
                    'stream_id',
                    'stream_mismatch',
                    "Stream '{$stream->name}' does not belong to the selected class."
                );
            }
        }

        // 4. Academic term belongs to academic year check
        if (! empty($data['academic_term_id'])) {
            $term = AcademicTerm::query()->find($data['academic_term_id']);
            if ($term && (int) $term->academic_year_id !== (int) $data['academic_year_id']) {
                $addConflict(
                    'academic_term_id',
                    'term_mismatch',
                    "Academic term '{$term->name}' does not belong to the selected academic year."
                );
            }
        }

        // Find the target period plus any time-overlapping periods
        $overlappingPeriodIds = TimetablePeriod::query()
            ->where(function ($q) use ($period) {
                $q->whereKey($period->id)
                    ->orWhere(function ($overlap) use ($period) {
                        $overlap->where('start_time', '<', $period->end_time)
                            ->where('end_time', '>', $period->start_time);
                    });
            })
            ->pluck('id')
            ->all();

        $baseQuery = TimetableEntry::query()
            ->with(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm'])
            ->where('academic_year_id', $data['academic_year_id'])
            ->where('day_of_week', $dayOfWeek)
            ->whereIn('period_id', $overlappingPeriodIds);

        // Term conflict scope:
        // - If scheduling for a specific term, conflicts with same term OR full-year (null) entries.
        // - If scheduling for full-year (null), conflicts with ANY term in that academic year.
        if (! empty($data['academic_term_id'])) {
            $baseQuery->where(function ($q) use ($data) {
                $q->where('academic_term_id', $data['academic_term_id'])
                    ->orWhereNull('academic_term_id');
            });
        }

        if ($ignoreEntryId) {
            $baseQuery->whereKeyNot($ignoreEntryId);
        }

        // 5. Class / Stream Conflict
        $classConflictQuery = (clone $baseQuery)->where('school_class_id', $data['school_class_id']);
        if (! empty($data['stream_id'])) {
            $classConflictQuery->where(function ($q) use ($data) {
                $q->where('stream_id', $data['stream_id'])
                    ->orWhereNull('stream_id');
            });
        }

        $classConflict = $classConflictQuery->first();
        if ($classConflict) {
            $targetLabel = trim(
                ($classConflict->schoolClass?->name ?? 'Class')
                .($classConflict->stream ? " ({$classConflict->stream->name})" : ' (All Streams)')
            );
            $subjectLabel = $classConflict->subject?->name ?? 'a subject';
            $teacherLabel = $classConflict->teacher?->full_name ?? 'a teacher';

            $addConflict(
                'school_class_id',
                'class_conflict',
                "Timetable conflict: {$targetLabel} already has {$subjectLabel} with {$teacherLabel} during {$period->name} on {$dayName}.",
                $classConflict
            );
        }

        // 6. Teacher Conflict
        $teacherConflict = (clone $baseQuery)
            ->where('teacher_id', $data['teacher_id'])
            ->first();

        if ($teacherConflict) {
            $teacherName = $teacherConflict->teacher?->full_name ?? 'This teacher';
            $classLabel = trim(
                ($teacherConflict->schoolClass?->name ?? 'another class')
                .($teacherConflict->stream ? " ({$teacherConflict->stream->name})" : '')
            );
            $subjectLabel = $teacherConflict->subject?->name ?? 'a lesson';

            $addConflict(
                'teacher_id',
                'teacher_conflict',
                "Timetable conflict: {$teacherName} is already assigned to {$classLabel} ({$subjectLabel}) during {$period->name} on {$dayName}.",
                $teacherConflict
            );
        }

        return [
            'has_conflicts' => count($conflicts) > 0,
            'conflicts' => $conflicts,
            'errors' => $errors,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function assertNoConflicts(array $data, ?int $ignoreEntryId = null): void
    {
        $result = $this->checkConflicts($data, $ignoreEntryId);
        if ($result['has_conflicts']) {
            throw ValidationException::withMessages($result['errors']);
        }
    }

    private function assertNoPeriodOverlap(string $startTime, string $endTime, ?int $ignorePeriodId = null): void
    {
        $overlapQuery = TimetablePeriod::query()
            ->where('start_time', '<', $endTime)
            ->where('end_time', '>', $startTime);

        if ($ignorePeriodId) {
            $overlapQuery->whereKeyNot($ignorePeriodId);
        }

        $overlapping = $overlapQuery->first();
        if ($overlapping) {
            $existingStart = substr((string) $overlapping->start_time, 0, 5);
            $existingEnd = substr((string) $overlapping->end_time, 0, 5);

            throw ValidationException::withMessages([
                'start_time' => ["Time range overlaps with existing period '{$overlapping->name}' ({$existingStart}–{$existingEnd})."],
            ]);
        }
    }

    /**
     * @param  Collection<int, TimetableEntry>  $entries
     * @return array<string, mixed>
     */
    public function summarizeEntries(Collection $entries): array
    {
        $totalMinutes = (int) $entries->sum(fn (TimetableEntry $entry) => $entry->period?->durationMinutes() ?? 0);

        return [
            'total_lessons' => $entries->count(),
            'subjects_count' => $entries->pluck('subject_id')->filter()->unique()->count(),
            'teachers_count' => $entries->pluck('teacher_id')->filter()->unique()->count(),
            'classes_count' => $entries->pluck('school_class_id')->filter()->unique()->count(),
            'total_minutes' => $totalMinutes,
            'weekly_hours' => round($totalMinutes / 60, 1),
        ];
    }
}
