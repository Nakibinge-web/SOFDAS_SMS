<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreStudentRequest;
use App\Http\Requests\UpdateStudentRequest;
use App\Http\Resources\StudentResource;
use App\Models\Student;
use App\Services\AttendanceService;
use App\Services\ExaminationService;
use App\Services\StudentService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StudentController extends Controller
{
    use ApiResponse;

    public function __construct(
        private readonly StudentService $studentService,
        private readonly AttendanceService $attendanceService,
        private readonly ExaminationService $examinationService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Student::class);

        $query = Student::query()->with(['stream.schoolClass', 'academicYear', 'subjects']);

        $scopedIds = $request->user()->scopedStudentIds();
        if ($scopedIds !== null) {
            $query->whereIn('id', $scopedIds);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('admission_number', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('guardian_name', 'like', "%{$search}%");
            });
        }

        if ($classId = $request->query('class_id')) {
            $query->whereHas('stream', fn ($q) => $q->where('class_id', $classId));
        }

        if ($streamId = $request->query('stream_id')) {
            $query->where('stream_id', $streamId);
        }

        if ($academicYearId = $request->query('academic_year_id')) {
            $query->where('academic_year_id', $academicYearId);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($gender = $request->query('gender')) {
            $query->where('gender', $gender);
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);
        $paginator = $query->orderByDesc('id')->paginate($perPage);

        return $this->paginatedResponse($paginator, StudentResource::class, 'Students retrieved successfully.');
    }

    public function store(StoreStudentRequest $request): JsonResponse
    {
        $this->authorize('create', Student::class);

        $student = $this->studentService->create($request->validated());

        return $this->successResponse(new StudentResource($student), 'Student registered successfully.', 201);
    }

    public function show(Student $student): JsonResponse
    {
        $this->authorize('view', $student);

        $student->load(['stream.schoolClass', 'academicYear', 'subjects']);

        return $this->successResponse(new StudentResource($student), 'Student retrieved successfully.');
    }

    public function update(UpdateStudentRequest $request, Student $student): JsonResponse
    {
        $this->authorize('update', $student);

        $updated = $this->studentService->update($student, $request->validated());

        return $this->successResponse(new StudentResource($updated), 'Student updated successfully.');
    }

    public function destroy(Request $request, Student $student): JsonResponse
    {
        $this->authorize('delete', $student);

        $hardDelete = filter_var($request->query('hard', false), FILTER_VALIDATE_BOOLEAN);
        $this->studentService->deactivateOrDelete($student, $hardDelete);

        return $this->successResponse(
            null,
            $hardDelete ? 'Student record deleted successfully.' : 'Student deactivated successfully.'
        );
    }

    public function uploadPhoto(Request $request, Student $student): JsonResponse
    {
        $this->authorize('update', $student);

        $request->validate([
            'photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        $updated = $this->studentService->uploadPhoto($student, $request->file('photo'));

        return $this->successResponse(new StudentResource($updated), 'Student profile photo updated.');
    }

    public function academicHistory(Student $student): JsonResponse
    {
        $this->authorize('view', $student);

        $student->load(['stream.schoolClass', 'academicYear', 'subjects']);

        $attendanceSummary = $this->attendanceService->buildReport(
            [],
            $student->user_id ? [$student->user_id] : []
        )['summary'];

        $examHistory = $this->examinationService->buildStudentAcademicHistory($student);

        return $this->successResponse([
            'student' => (new StudentResource($student))->resolve(),
            'subjects' => $student->subjects->map(fn ($s) => [
                'id' => $s->id,
                'name' => $s->name,
                'code' => $s->code,
                'department' => $s->department,
                'academic_year' => $s->pivot?->academic_year,
                'term' => $s->pivot?->term,
                'status' => $s->pivot?->status,
            ])->values()->all(),
            'attendance_summary' => $attendanceSummary,
            'academic_summary' => $examHistory['academic_summary'],
            'exam_history' => $examHistory['exam_history'],
        ], 'Student academic history retrieved.');
    }

    public function importCsv(Request $request): JsonResponse
    {
        $this->authorize('create', Student::class);

        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:5120'],
        ]);

        $result = $this->studentService->importCsv($request->file('file'));

        return $this->successResponse($result, "CSV import finished: {$result['imported']} imported, {$result['failed']} failed.");
    }
}
