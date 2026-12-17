<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTimetableEntryRequest;
use App\Http\Resources\TimetableEntryResource;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\TimetableEntry;
use App\Models\TimetablePeriod;
use App\Services\TimetableService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TimetableController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly TimetableService $timetableService) {}

    public function periods(): JsonResponse
    {
        return $this->successResponse(
            TimetablePeriod::query()->orderBy('sort_order')->get(),
            'Timetable periods retrieved.'
        );
    }

    public function storePeriod(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
            'sort_order' => ['nullable', 'integer', 'min:1'],
            'is_break' => ['nullable', 'boolean'],
        ]);

        $period = TimetablePeriod::query()->create([
            'name' => trim($validated['name']),
            'start_time' => $validated['start_time'].':00',
            'end_time' => $validated['end_time'].':00',
            'sort_order' => $validated['sort_order'] ?? (TimetablePeriod::query()->max('sort_order') + 1),
            'is_break' => (bool) ($validated['is_break'] ?? false),
        ]);

        return $this->successResponse($period, 'Timetable period created.', 201);
    }

    public function deletePeriod(TimetablePeriod $period): JsonResponse
    {
        $period->delete();

        return $this->successResponse(null, 'Timetable period deleted.');
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = TimetableEntry::query()
            ->with(['schoolClass', 'stream', 'subject', 'teacher', 'period']);

        if ($user->hasRole(Role::STUDENT) && ! $user->isAdmin()) {
            $classId = $user->student?->current_class_id;
            $query->where('school_class_id', $classId ?? 0);
        } elseif ($user->hasRole(Role::PARENT) && ! $user->isAdmin()) {
            $classIds = $user->guardian?->students()->pluck('current_class_id')->filter()->unique()->all() ?? [];
            $query->whereIn('school_class_id', $classIds ?: [0]);
        } elseif ($user->hasRole(Role::TEACHER) && ! $user->isAdmin() && ! $request->query('class_id')) {
            $query->where('teacher_id', $user->staff?->id ?? 0);
        }

        if ($classId = $request->query('class_id')) {
            $query->where('school_class_id', $classId);
        }
        if ($streamId = $request->query('stream_id')) {
            $query->where('stream_id', $streamId);
        }
        if ($teacherId = $request->query('teacher_id')) {
            $query->where('teacher_id', $teacherId);
        }
        if ($yearId = $request->query('academic_year_id')) {
            $query->where('academic_year_id', $yearId);
        }
        if ($day = $request->query('day_of_week')) {
            $query->where('day_of_week', $day);
        }

        $entries = $query->get()->sortBy(fn ($e) => ($e->day_of_week * 100) + ($e->period?->sort_order ?? 0))->values();

        return $this->successResponse(
            TimetableEntryResource::collection($entries)->resolve(),
            'Timetable entries retrieved.'
        );
    }

    public function store(StoreTimetableEntryRequest $request): JsonResponse
    {
        $entry = $this->timetableService->createEntry($request->validated());

        return $this->successResponse(new TimetableEntryResource($entry), 'Timetable entry scheduled.', 201);
    }

    public function update(Request $request, TimetableEntry $timetable): JsonResponse
    {
        $validated = $request->validate([
            'school_class_id' => ['sometimes', 'exists:school_classes,id'],
            'stream_id' => ['nullable', 'exists:streams,id'],
            'subject_id' => ['sometimes', 'exists:subjects,id'],
            'teacher_id' => ['sometimes', 'exists:staff,id'],
            'period_id' => ['sometimes', 'exists:timetable_periods,id'],
            'day_of_week' => ['sometimes', 'integer', 'between:1,7'],
            'room' => ['nullable', 'string', 'max:50'],
        ]);

        $updated = $this->timetableService->updateEntry($timetable, $validated);

        return $this->successResponse(new TimetableEntryResource($updated), 'Timetable entry updated.');
    }

    public function destroy(TimetableEntry $timetable): JsonResponse
    {
        $timetable->delete();

        return $this->successResponse(null, 'Timetable entry removed.');
    }

    public function byClass(SchoolClass $schoolClass, Request $request): JsonResponse
    {
        $entries = TimetableEntry::query()
            ->with(['schoolClass', 'stream', 'subject', 'teacher', 'period'])
            ->where('school_class_id', $schoolClass->id)
            ->when($request->query('stream_id'), fn ($q, $sid) => $q->where('stream_id', $sid))
            ->get()
            ->sortBy(fn ($e) => ($e->day_of_week * 100) + ($e->period?->sort_order ?? 0))
            ->values();

        return $this->successResponse([
            'class' => $schoolClass->only(['id', 'name', 'code']),
            'periods' => TimetablePeriod::query()->orderBy('sort_order')->get(),
            'entries' => TimetableEntryResource::collection($entries)->resolve(),
        ], 'Class timetable retrieved.');
    }

    public function byTeacher(Staff $teacher): JsonResponse
    {
        $entries = TimetableEntry::query()
            ->with(['schoolClass', 'stream', 'subject', 'teacher', 'period'])
            ->where('teacher_id', $teacher->id)
            ->get()
            ->sortBy(fn ($e) => ($e->day_of_week * 100) + ($e->period?->sort_order ?? 0))
            ->values();

        return $this->successResponse([
            'teacher' => ['id' => $teacher->id, 'full_name' => $teacher->full_name, 'staff_number' => $teacher->staff_number],
            'periods' => TimetablePeriod::query()->orderBy('sort_order')->get(),
            'entries' => TimetableEntryResource::collection($entries)->resolve(),
        ], 'Teacher timetable retrieved.');
    }
}
