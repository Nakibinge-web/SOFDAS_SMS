<?php

namespace App\Services;

use App\Models\TimetableEntry;
use App\Models\TimetablePeriod;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TimetableService
{
    public function __construct(private readonly AuditService $audit) {}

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
                'room' => $data['room'] ?? null,
            ]);

            $this->audit->log('timetable.entry_created', $entry, null, $entry->toArray());

            return $entry->load(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm']);
        });
    }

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
            ]), $data);

            $this->assertNoConflicts($merged, $entry->id);

            $old = $entry->toArray();
            $entry->update($merged);

            $this->audit->log('timetable.entry_updated', $entry, $old, $entry->toArray());

            return $entry->fresh(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm']);
        });
    }

    private function assertNoConflicts(array $data, ?int $ignoreEntryId = null): void
    {
        $period = TimetablePeriod::query()->findOrFail($data['period_id']);
        if ($period->is_break) {
            throw ValidationException::withMessages([
                'period_id' => ["Cannot schedule a lesson during break period '{$period->name}'."],
            ]);
        }

        $baseQuery = TimetableEntry::query()
            ->where('academic_year_id', $data['academic_year_id'])
            ->where('day_of_week', $data['day_of_week'])
            ->where('period_id', $data['period_id']);

        if (! empty($data['academic_term_id'])) {
            $baseQuery->where(function ($q) use ($data) {
                $q->where('academic_term_id', $data['academic_term_id'])->orWhereNull('academic_term_id');
            });
        }

        if ($ignoreEntryId) {
            $baseQuery->whereKeyNot($ignoreEntryId);
        }

        // 1. Class / Stream Conflict
        $classConflictQuery = (clone $baseQuery)->where('school_class_id', $data['school_class_id']);
        if (! empty($data['stream_id'])) {
            $classConflictQuery->where(function ($q) use ($data) {
                $q->where('stream_id', $data['stream_id'])->orWhereNull('stream_id');
            });
        }

        if ($classConflictQuery->exists()) {
            throw ValidationException::withMessages([
                'school_class_id' => ['Timetable conflict: this class/stream already has a subject scheduled in this period.'],
            ]);
        }

        // 2. Teacher Conflict
        $teacherConflict = (clone $baseQuery)->where('teacher_id', $data['teacher_id'])->exists();
        if ($teacherConflict) {
            throw ValidationException::withMessages([
                'teacher_id' => ['Timetable conflict: this teacher is already assigned to another class during this period.'],
            ]);
        }
    }
}
