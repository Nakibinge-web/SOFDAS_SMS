<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Admission;
use App\Services\StudentService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdmissionController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly StudentService $studentService) {}

    public function index(Request $request): JsonResponse
    {
        $query = Admission::query()->with(['schoolClass:id,name,code', 'stream:id,name,class_id', 'student:id,admission_number', 'processor:id,name']);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('application_number', 'like', "%{$search}%")
                    ->orWhere('guardian_name', 'like', "%{$search}%")
                    ->orWhere('guardian_phone', 'like', "%{$search}%");
            });
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($classId = $request->query('class_id')) {
            $query->where('class_id', $classId);
        }

        if ($year = $request->query('academic_year')) {
            $query->where('academic_year', $year);
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);
        $paginator = $query->orderByDesc('application_date')->orderByDesc('id')->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Admissions retrieved successfully.',
            'data' => collect($paginator->items())->map(fn (Admission $a) => $this->formatAdmission($a))->values()->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'from' => $paginator->firstItem(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'to' => $paginator->lastItem(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:80'],
            'middle_name' => ['nullable', 'string', 'max:80'],
            'last_name' => ['required', 'string', 'max:80'],
            'gender' => ['required', 'in:male,female,other'],
            'date_of_birth' => ['required', 'date', 'before:today'],
            'email' => ['nullable', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string', 'max:500'],
            'previous_school' => ['nullable', 'string', 'max:150'],
            'class_id' => ['nullable', 'exists:classes,id'],
            'stream_id' => ['nullable', 'exists:streams,id'],
            'guardian_name' => ['required', 'string', 'max:120'],
            'guardian_phone' => ['required', 'string', 'max:30'],
            'guardian_email' => ['nullable', 'email', 'max:150'],
            'guardian_relationship' => ['nullable', 'string', 'max:40'],
            'academic_year' => ['nullable', 'string', 'max:20'],
            'term' => ['nullable', 'string', 'max:30'],
            'application_date' => ['nullable', 'date'],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ]);

        $admission = Admission::query()->create([
            'application_number' => $this->generateApplicationNumber(),
            'class_id' => $validated['class_id'] ?? null,
            'stream_id' => $validated['stream_id'] ?? null,
            'first_name' => trim($validated['first_name']),
            'middle_name' => ! empty($validated['middle_name']) ? trim($validated['middle_name']) : null,
            'last_name' => trim($validated['last_name']),
            'gender' => $validated['gender'],
            'date_of_birth' => $validated['date_of_birth'],
            'email' => ! empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'phone' => $validated['phone'] ?? null,
            'address' => $validated['address'] ?? null,
            'previous_school' => $validated['previous_school'] ?? null,
            'guardian_name' => trim($validated['guardian_name']),
            'guardian_phone' => trim($validated['guardian_phone']),
            'guardian_email' => $validated['guardian_email'] ?? null,
            'guardian_relationship' => $validated['guardian_relationship'] ?? 'guardian',
            'academic_year' => $validated['academic_year'] ?? now()->format('Y'),
            'term' => $validated['term'] ?? 'Term 1',
            'application_date' => $validated['application_date'] ?? now()->toDateString(),
            'status' => 'pending',
            'remarks' => $validated['remarks'] ?? null,
        ]);

        $admission->load(['schoolClass:id,name,code', 'stream:id,name,class_id', 'student:id,admission_number', 'processor:id,name']);

        return $this->successResponse($this->formatAdmission($admission), 'Admission application submitted.', 201);
    }

    public function show(Admission $admission): JsonResponse
    {
        $admission->load(['schoolClass:id,name,code', 'stream:id,name,class_id', 'student:id,admission_number', 'processor:id,name']);

        return $this->successResponse($this->formatAdmission($admission), 'Admission retrieved.');
    }

    public function update(Request $request, Admission $admission): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['sometimes', 'required', 'string', 'max:80'],
            'middle_name' => ['nullable', 'string', 'max:80'],
            'last_name' => ['sometimes', 'required', 'string', 'max:80'],
            'gender' => ['sometimes', 'required', 'in:male,female,other'],
            'date_of_birth' => ['sometimes', 'required', 'date', 'before:today'],
            'email' => ['nullable', 'email', 'max:150'],
            'phone' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string', 'max:500'],
            'previous_school' => ['nullable', 'string', 'max:150'],
            'class_id' => ['nullable', 'exists:classes,id'],
            'stream_id' => ['nullable', 'exists:streams,id'],
            'guardian_name' => ['sometimes', 'required', 'string', 'max:120'],
            'guardian_phone' => ['sometimes', 'required', 'string', 'max:30'],
            'guardian_email' => ['nullable', 'email', 'max:150'],
            'guardian_relationship' => ['nullable', 'string', 'max:40'],
            'academic_year' => ['nullable', 'string', 'max:20'],
            'term' => ['nullable', 'string', 'max:30'],
            'status' => ['sometimes', 'required', 'in:pending,under_review,approved,enrolled,rejected,withdrawn'],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ]);

        $admission->update(array_merge($validated, [
            'processed_by' => $request->user()->id,
        ]));

        $admission->load(['schoolClass:id,name,code', 'stream:id,name,class_id', 'student:id,admission_number', 'processor:id,name']);

        return $this->successResponse($this->formatAdmission($admission), 'Admission updated successfully.');
    }

    public function enroll(Request $request, Admission $admission): JsonResponse
    {
        if ($admission->student_id) {
            return $this->errorResponse('This applicant has already been enrolled as a student.', 422);
        }

        $validated = $request->validate([
            'stream_id' => ['nullable', 'exists:streams,id'],
            'create_user_account' => ['nullable', 'boolean'],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ]);

        $updated = DB::transaction(function () use ($request, $admission, $validated): Admission {
            $streamId = $validated['stream_id'] ?? $admission->stream_id;

            $student = $this->studentService->create([
                'first_name' => $admission->first_name,
                'middle_name' => $admission->middle_name,
                'last_name' => $admission->last_name,
                'gender' => $admission->gender,
                'date_of_birth' => $admission->date_of_birth->toDateString(),
                'email' => $admission->email,
                'phone' => $admission->phone,
                'address' => $admission->address,
                'stream_id' => $streamId,
                'guardian_name' => $admission->guardian_name,
                'guardian_phone' => $admission->guardian_phone,
                'guardian_email' => $admission->guardian_email,
                'guardian_relationship' => $admission->guardian_relationship,
                'enrollment_date' => now()->toDateString(),
                'status' => 'active',
                'create_user_account' => (bool) ($validated['create_user_account'] ?? ! empty($admission->email)),
            ]);

            $admission->update([
                'student_id' => $student->id,
                'stream_id' => $streamId,
                'admission_date' => now()->toDateString(),
                'status' => 'enrolled',
                'remarks' => $validated['remarks'] ?? $admission->remarks,
                'processed_by' => $request->user()->id,
            ]);

            return $admission->fresh(['schoolClass:id,name,code', 'stream:id,name,class_id', 'student:id,admission_number', 'processor:id,name']);
        });

        return $this->successResponse($this->formatAdmission($updated), 'Applicant approved and enrolled as a student.');
    }

    public function destroy(Admission $admission): JsonResponse
    {
        $admission->delete();

        return $this->successResponse(null, 'Admission record deleted.');
    }

    private function generateApplicationNumber(): string
    {
        $year = now()->format('Y');
        $prefix = "ADM-{$year}-";

        $latest = Admission::withTrashed()
            ->where('application_number', 'like', "{$prefix}%")
            ->orderByDesc('application_number')
            ->value('application_number');

        $next = 1;
        if ($latest) {
            $parts = explode('-', $latest);
            $next = ((int) end($parts)) + 1;
        }

        return sprintf('%s%04d', $prefix, $next);
    }

    private function formatAdmission(Admission $a): array
    {
        return [
            'id' => $a->id,
            'application_number' => $a->application_number,
            'student_id' => $a->student_id,
            'student_admission_number' => $a->student?->admission_number,
            'class_id' => $a->class_id,
            'class_name' => $a->schoolClass?->name,
            'stream_id' => $a->stream_id,
            'stream_name' => $a->stream?->name,
            'first_name' => $a->first_name,
            'middle_name' => $a->middle_name,
            'last_name' => $a->last_name,
            'full_name' => $a->full_name,
            'gender' => $a->gender,
            'date_of_birth' => $a->date_of_birth?->toDateString(),
            'email' => $a->email,
            'phone' => $a->phone,
            'address' => $a->address,
            'previous_school' => $a->previous_school,
            'guardian_name' => $a->guardian_name,
            'guardian_phone' => $a->guardian_phone,
            'guardian_email' => $a->guardian_email,
            'guardian_relationship' => $a->guardian_relationship,
            'academic_year' => $a->academic_year,
            'term' => $a->term,
            'application_date' => $a->application_date?->toDateString(),
            'admission_date' => $a->admission_date?->toDateString(),
            'status' => $a->status,
            'remarks' => $a->remarks,
            'processed_by' => $a->processed_by,
            'processed_by_name' => $a->processor?->name,
            'created_at' => $a->created_at?->toISOString(),
        ];
    }
}
