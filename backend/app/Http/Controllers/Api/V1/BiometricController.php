<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\BiometricDataResource;
use App\Models\BiometricData;
use App\Models\Staff;
use App\Models\Student;
use App\Services\BiometricAttendanceService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class BiometricController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly BiometricAttendanceService $biometricService) {}

    public function index(Request $request): JsonResponse
    {
        $query = BiometricData::query()->with(['student.stream.schoolClass', 'staff', 'enroller']);

        if ($personType = $request->query('person_type')) {
            if ($personType === 'teaching_staff') {
                $query->where('person_type', BiometricData::PERSON_STAFF)
                    ->whereHas('staff', fn ($q) => $q->where('staff_category', Staff::CATEGORY_TEACHING));
            } elseif ($personType === 'non_teaching_staff') {
                $query->where('person_type', BiometricData::PERSON_STAFF)
                    ->whereHas('staff', fn ($q) => $q->where('staff_category', Staff::CATEGORY_NON_TEACHING));
            } else {
                $query->where('person_type', $personType);
            }
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($studentId = $request->query('student_id')) {
            $query->where('student_id', $studentId);
        }

        if ($staffId = $request->query('staff_id')) {
            $query->where('staff_id', $staffId);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('finger_label', 'like', "%{$search}%")
                    ->orWhere('device_id', 'like', "%{$search}%")
                    ->orWhere('device_user_code', 'like', "%{$search}%")
                    ->orWhere('template_hash', 'like', "%{$search}%")
                    ->orWhereHas('student', function ($sq) use ($search) {
                        $sq->where('first_name', 'like', "%{$search}%")
                            ->orWhere('last_name', 'like', "%{$search}%")
                            ->orWhere('admission_number', 'like', "%{$search}%");
                    })
                    ->orWhereHas('staff', function ($stq) use ($search) {
                        $stq->where('first_name', 'like', "%{$search}%")
                            ->orWhere('last_name', 'like', "%{$search}%")
                            ->orWhere('staff_number', 'like', "%{$search}%")
                            ->orWhere('department', 'like', "%{$search}%");
                    });
            });
        }

        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);

        return $this->paginatedResponse(
            $query->latest('id')->paginate($perPage),
            BiometricDataResource::class,
            'Biometric records retrieved successfully.'
        );
    }

    public function summary(): JsonResponse
    {
        return $this->successResponse(
            $this->biometricService->summary(),
            'Biometrics portal summary retrieved.'
        );
    }

    public function candidates(): JsonResponse
    {
        $students = Student::query()
            ->with(['stream.schoolClass'])
            ->withCount('biometricData')
            ->where('status', 'active')
            ->orderBy('first_name')
            ->orderBy('last_name')
            ->get()
            ->map(fn (Student $s) => [
                'id' => $s->id,
                'full_name' => $s->full_name,
                'admission_number' => $s->admission_number,
                'class_name' => $s->stream?->schoolClass?->name,
                'stream_name' => $s->stream?->name,
                'biometrics_count' => (int) $s->biometric_data_count,
            ])
            ->values()
            ->all();

        $staff = Staff::query()
            ->withCount('biometricData')
            ->where('status', 'active')
            ->orderBy('first_name')
            ->orderBy('last_name')
            ->get()
            ->map(fn (Staff $st) => [
                'id' => $st->id,
                'full_name' => $st->full_name,
                'staff_number' => $st->staff_number,
                'staff_category' => $st->staff_category,
                'department' => $st->department,
                'designation' => $st->designation,
                'biometrics_count' => (int) $st->biometric_data_count,
            ])
            ->values()
            ->all();

        return $this->successResponse([
            'students' => $students,
            'staff' => $staff,
            'finger_labels' => collect(BiometricData::FINGER_LABELS)
                ->map(fn ($label, $value) => ['value' => $value, 'label' => $label])
                ->values()
                ->all(),
        ], 'Biometric enrollment candidates retrieved.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'student_id' => ['nullable', 'integer', 'exists:students,id'],
            'staff_id' => ['nullable', 'integer', 'exists:staff,id'],
            'finger_label' => ['nullable', 'string', 'max:30', Rule::in(array_keys(BiometricData::FINGER_LABELS))],
            'template_file' => ['nullable', 'file', 'max:5120'],
            'template_base64' => ['nullable', 'string'],
            'template_mime' => ['nullable', 'string', 'max:80'],
            'device_id' => ['nullable', 'string', 'max:80'],
            'device_user_code' => ['nullable', 'string', 'max:60'],
            'quality_score' => ['nullable', 'integer', 'between:1,100'],
            'status' => ['nullable', 'in:active,suspended,revoked'],
            'replace_existing' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $record = $this->biometricService->enroll(
            $validated,
            $request->file('template_file'),
            $request->user()
        );

        return $this->successResponse(
            (new BiometricDataResource($record))->resolve(),
            'Biometric fingerprint BLOB stored successfully.',
            201
        );
    }

    public function show(BiometricData $biometricData): JsonResponse
    {
        $biometricData->load(['student.stream.schoolClass', 'staff', 'enroller']);

        return $this->successResponse(
            (new BiometricDataResource($biometricData))->resolve(),
            'Biometric record retrieved.'
        );
    }

    public function downloadBlob(BiometricData $biometricData): Response
    {
        $bytes = is_resource($biometricData->template_blob)
            ? stream_get_contents($biometricData->template_blob)
            : (string) $biometricData->template_blob;

        $mime = $biometricData->template_mime ?: 'application/octet-stream';
        $ext = match ($mime) {
            'image/png' => 'png',
            'image/jpeg' => 'jpg',
            'image/bmp' => 'bmp',
            default => 'bin',
        };
        $filename = sprintf('biometric_%d_%s.%s', $biometricData->id, $biometricData->finger_label, $ext);

        return response($bytes, 200, [
            'Content-Type' => $mime,
            'Content-Length' => (string) strlen($bytes),
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function updateStatus(Request $request, BiometricData $biometricData): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:active,suspended,revoked'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $biometricData->update([
            'status' => $validated['status'],
            'notes' => array_key_exists('notes', $validated) ? $validated['notes'] : $biometricData->notes,
        ]);

        $biometricData->load(['student.stream.schoolClass', 'staff', 'enroller']);

        return $this->successResponse(
            (new BiometricDataResource($biometricData))->resolve(),
            "Biometric status updated to {$biometricData->status}."
        );
    }

    public function destroy(BiometricData $biometricData): JsonResponse
    {
        $biometricData->delete();

        return $this->successResponse(null, 'Biometric record deleted from BLOB storage.');
    }

    /**
     * Fingerprint attendance scan endpoint (Came In -> Gone Out before 12:00 AM -> resets at 12:00 AM).
     */
    public function scan(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'template_file' => ['nullable', 'file', 'max:5120'],
            'template_base64' => ['nullable', 'string'],
            'biometric_data_id' => ['nullable', 'integer', 'exists:biometric_data,id'],
            'device_user_code' => ['nullable', 'string', 'max:60'],
            'device_id' => ['nullable', 'string', 'max:80'],
            'scanned_at' => ['nullable', 'date'],
        ]);

        if (
            ! $request->hasFile('template_file')
            && empty($validated['template_base64'])
            && empty($validated['biometric_data_id'])
            && empty($validated['device_user_code'])
        ) {
            return $this->errorResponse(
                'Provide a fingerprint template (template_file or template_base64), device_user_code, or biometric_data_id.',
                422
            );
        }

        $result = $this->biometricService->recordThumbScan(
            $validated,
            $request->file('template_file'),
            $request->user()
        );

        $status = $result['http_status'];
        unset($result['http_status']);

        return $this->successResponse($result, $result['message'], $status);
    }

    public function live(Request $request): JsonResponse
    {
        return $this->successResponse(
            $this->biometricService->liveBoard($request->query('date')),
            'Live biometric attendance retrieved.'
        );
    }

    public function resetMidnight(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'reference_time' => ['nullable', 'date'],
        ]);

        $reference = ! empty($validated['reference_time'])
            ? \Illuminate\Support\Carbon::parse((string) $validated['reference_time'])
            : null;

        $count = $this->biometricService->resetExpiredSessions($reference);

        return $this->successResponse([
            'reset_count' => $count,
        ], $count > 0 ? "Reset {$count} open attendance session(s) from prior days." : 'No open prior-day attendance sessions to reset.');
    }
}
