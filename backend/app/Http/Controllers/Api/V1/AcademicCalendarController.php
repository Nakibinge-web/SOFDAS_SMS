<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreAcademicCalendarEventRequest;
use App\Http\Requests\UpdateAcademicCalendarEventRequest;
use App\Http\Resources\AcademicCalendarEventResource;
use App\Models\AcademicCalendarEvent;
use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Services\AuditService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

class AcademicCalendarController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AuditService $audit) {}

    public function index(Request $request): JsonResponse
    {
        $now = Carbon::now();
        $year = $request->filled('year') ? (int) $request->query('year') : $now->year;
        $month = $request->filled('month') ? min(max((int) $request->query('month'), 1), 12) : $now->month;

        $monthStart = Carbon::createFromDate($year, $month, 1)->startOfDay();
        $monthEnd = $monthStart->copy()->endOfMonth()->startOfDay();

        $rangeStart = $request->query('date')
            ? Carbon::parse((string) $request->query('date'))->toDateString()
            : ($request->query('date_from') ?: $monthStart->toDateString());
        $rangeEnd = $request->query('date')
            ? Carbon::parse((string) $request->query('date'))->toDateString()
            : ($request->query('date_to') ?: $monthEnd->toDateString());

        $query = AcademicCalendarEvent::query()
            ->with(['academicYear:id,name', 'academicTerm:id,name,term_number', 'creator:id,name'])
            ->overlappingRange($rangeStart, $rangeEnd);

        if ($eventType = $request->query('event_type')) {
            $query->where('event_type', $eventType);
        }

        if ($audience = $request->query('audience')) {
            $query->where('audience', $audience);
        }

        if ($yearId = $request->query('academic_year_id')) {
            $query->where('academic_year_id', $yearId);
        }

        if ($termId = $request->query('academic_term_id')) {
            $query->where('academic_term_id', $termId);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%")
                    ->orWhere('location', 'like', "%{$search}%");
            });
        }

        $events = $query
            ->orderBy('event_date')
            ->orderByDesc('is_all_day')
            ->orderBy('start_time')
            ->orderBy('id')
            ->get();

        $resolvedEvents = AcademicCalendarEventResource::collection($events)->resolve();

        // Expand multi-day events across every day within [rangeStart, rangeEnd] for monthly grid rendering
        $eventsByDate = [];
        $clampStart = Carbon::parse($rangeStart);
        $clampEnd = Carbon::parse($rangeEnd);

        foreach ($events as $idx => $event) {
            $evStart = $event->event_date->copy()->startOfDay();
            $evEnd = ($event->end_date ?? $event->event_date)->copy()->startOfDay();

            $cursor = $evStart->greaterThan($clampStart) ? $evStart->copy() : $clampStart->copy();
            $stop = $evEnd->lessThan($clampEnd) ? $evEnd->copy() : $clampEnd->copy();

            while ($cursor->lessThanOrEqualTo($stop)) {
                $dateKey = $cursor->toDateString();
                $eventsByDate[$dateKey][] = $resolvedEvents[$idx];
                $cursor->addDay();
            }
        }
        ksort($eventsByDate);

        $summary = [
            'total_events' => $events->count(),
            'special_events' => $events->where('event_type', 'special_event')->count(),
            'holidays' => $events->where('event_type', 'holiday')->count(),
            'examinations' => $events->where('event_type', 'examination')->count(),
            'academic' => $events->where('event_type', 'academic')->count(),
            'sports' => $events->where('event_type', 'sports')->count(),
            'meetings' => $events->where('event_type', 'meeting')->count(),
            'deadlines' => $events->where('event_type', 'deadline')->count(),
            'school_closed_days' => $events->where('is_school_closed', true)->count(),
        ];

        return $this->successResponse([
            'year' => $year,
            'month' => $month,
            'month_name' => $monthStart->format('F'),
            'month_start' => $monthStart->toDateString(),
            'month_end' => $monthEnd->toDateString(),
            'days_in_month' => $monthStart->daysInMonth,
            'events' => $resolvedEvents,
            'events_by_date' => $eventsByDate,
            'summary' => $summary,
            'options' => [
                'event_types' => collect(AcademicCalendarEvent::EVENT_TYPES)
                    ->map(fn ($label, $value) => ['value' => $value, 'label' => $label])
                    ->values()
                    ->all(),
                'audiences' => collect(AcademicCalendarEvent::AUDIENCES)
                    ->map(fn ($label, $value) => ['value' => $value, 'label' => $label])
                    ->values()
                    ->all(),
                'colors' => AcademicCalendarEvent::COLORS,
            ],
        ], 'Academic calendar retrieved successfully.');
    }

    public function upcoming(Request $request): JsonResponse
    {
        $limit = min(max((int) $request->query('limit', 10), 1), 50);
        $today = Carbon::now()->toDateString();

        $events = AcademicCalendarEvent::query()
            ->with(['academicYear:id,name', 'academicTerm:id,name,term_number', 'creator:id,name'])
            ->where(function ($q) use ($today) {
                $q->whereDate('end_date', '>=', $today)
                    ->orWhere(function ($single) use ($today) {
                        $single->whereNull('end_date')
                            ->whereDate('event_date', '>=', $today);
                    });
            })
            ->orderBy('event_date')
            ->orderBy('start_time')
            ->limit($limit)
            ->get();

        return $this->successResponse(
            AcademicCalendarEventResource::collection($events)->resolve(),
            'Upcoming academic calendar events retrieved.'
        );
    }

    public function store(StoreAcademicCalendarEventRequest $request): JsonResponse
    {
        $data = $request->validated();
        $payload = $this->prepareEventPayload($data, $request->user()?->id, true);

        $event = AcademicCalendarEvent::query()->create($payload)
            ->load(['academicYear:id,name', 'academicTerm:id,name,term_number', 'creator:id,name']);

        $this->audit->log('academic_calendar.created', $event, null, $event->toArray());

        return $this->successResponse(
            (new AcademicCalendarEventResource($event))->resolve(),
            'Academic calendar event created successfully.',
            201
        );
    }

    public function show(AcademicCalendarEvent $academicCalendarEvent): JsonResponse
    {
        $academicCalendarEvent->load(['academicYear:id,name', 'academicTerm:id,name,term_number', 'creator:id,name']);

        return $this->successResponse(
            (new AcademicCalendarEventResource($academicCalendarEvent))->resolve(),
            'Academic calendar event retrieved.'
        );
    }

    public function update(UpdateAcademicCalendarEventRequest $request, AcademicCalendarEvent $academicCalendarEvent): JsonResponse
    {
        $merged = array_merge($academicCalendarEvent->only([
            'academic_year_id',
            'academic_term_id',
            'title',
            'description',
            'event_date',
            'end_date',
            'start_time',
            'end_time',
            'is_all_day',
            'event_type',
            'color',
            'location',
            'audience',
            'is_school_closed',
        ]), $request->validated());

        $payload = $this->prepareEventPayload($merged, $request->user()?->id, false);

        $old = $academicCalendarEvent->toArray();
        $academicCalendarEvent->update($payload);
        $fresh = $academicCalendarEvent->fresh(['academicYear:id,name', 'academicTerm:id,name,term_number', 'creator:id,name']);

        $this->audit->log('academic_calendar.updated', $fresh, $old, $fresh->toArray());

        return $this->successResponse(
            (new AcademicCalendarEventResource($fresh))->resolve(),
            'Academic calendar event updated successfully.'
        );
    }

    public function destroy(AcademicCalendarEvent $academicCalendarEvent): JsonResponse
    {
        $old = $academicCalendarEvent->toArray();
        $academicCalendarEvent->delete();

        $this->audit->log('academic_calendar.deleted', $academicCalendarEvent, $old, null);

        return $this->successResponse(null, 'Academic calendar event deleted successfully.');
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function prepareEventPayload(array $data, ?int $actorId, bool $isCreate): array
    {
        $yearId = ! empty($data['academic_year_id']) ? (int) $data['academic_year_id'] : null;
        $termId = ! empty($data['academic_term_id']) ? (int) $data['academic_term_id'] : null;

        if ($isCreate && $yearId === null) {
            $yearId = AcademicYear::current()?->id;
        }

        if ($termId !== null && $yearId !== null) {
            $term = AcademicTerm::query()->find($termId);
            if ($term && (int) $term->academic_year_id !== $yearId) {
                throw ValidationException::withMessages([
                    'academic_term_id' => ['Selected academic term does not belong to the selected academic year.'],
                ]);
            }
        }

        $eventDate = Carbon::parse((string) $data['event_date'])->toDateString();
        $endDate = ! empty($data['end_date']) ? Carbon::parse((string) $data['end_date'])->toDateString() : null;
        if ($endDate !== null && $endDate < $eventDate) {
            throw ValidationException::withMessages([
                'end_date' => ['End date must be on or after the event start date.'],
            ]);
        }
        if ($endDate === $eventDate) {
            $endDate = null;
        }

        $isAllDay = array_key_exists('is_all_day', $data) ? (bool) $data['is_all_day'] : true;
        $startTime = $isAllDay ? null : $this->normalizeTime($data['start_time'] ?? null);
        $endTime = $isAllDay ? null : $this->normalizeTime($data['end_time'] ?? null);

        if (! $isAllDay && $startTime && $endTime && $endTime <= $startTime) {
            throw ValidationException::withMessages([
                'end_time' => ['End time must be after start time.'],
            ]);
        }

        $eventType = (string) ($data['event_type'] ?? 'special_event');
        $defaultColor = match ($eventType) {
            'holiday' => 'rose',
            'examination' => 'amber',
            'academic' => 'indigo',
            'sports' => 'emerald',
            'meeting' => 'violet',
            'deadline' => 'slate',
            default => 'blue',
        };

        $payload = [
            'academic_year_id' => $yearId,
            'academic_term_id' => $termId,
            'title' => trim((string) $data['title']),
            'description' => isset($data['description']) && trim((string) $data['description']) !== ''
                ? trim((string) $data['description'])
                : null,
            'event_date' => $eventDate,
            'end_date' => $endDate,
            'is_all_day' => $isAllDay,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'event_type' => $eventType,
            'color' => ! empty($data['color']) ? (string) $data['color'] : $defaultColor,
            'location' => isset($data['location']) && trim((string) $data['location']) !== ''
                ? trim((string) $data['location'])
                : null,
            'audience' => ! empty($data['audience']) ? (string) $data['audience'] : 'all',
            'is_school_closed' => (bool) ($data['is_school_closed'] ?? ($eventType === 'holiday')),
            'updated_by' => $actorId,
        ];

        if ($isCreate) {
            $payload['created_by'] = $actorId;
        }

        return $payload;
    }

    private function normalizeTime(mixed $value): ?string
    {
        if (! is_string($value) || trim($value) === '') {
            return null;
        }
        $trimmed = trim($value);
        if (preg_match('/^\d{2}:\d{2}$/', $trimmed) === 1) {
            return $trimmed.':00';
        }

        return $trimmed;
    }
}
