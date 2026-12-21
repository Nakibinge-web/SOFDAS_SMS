<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Models\Admission;
use App\Models\SchoolClass;
use App\Models\Stream;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use App\Services\StudentService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class AdmissionController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly StudentService $studentService) {}

    public function portalOptions(): JsonResponse
    {
        $classes = SchoolClass::query()
            ->where('status', 'active')
            ->with(['streams' => fn ($q) => $q->where('status', 'active')->orderBy('name')])
            ->orderBy('level')
            ->orderBy('name')
            ->get()
            ->map(fn (SchoolClass $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'code' => $c->code,
                'level' => $c->level,
                'description' => $c->description,
                'streams' => $c->streams->map(fn (Stream $st) => [
                    'id' => $st->id,
                    'class_id' => $st->class_id,
                    'name' => $st->name,
                    'code' => $st->code,
                ])->values()->all(),
            ])
            ->values()
            ->all();

        $currentYear = AcademicYear::current();

        return $this->successResponse([
            'school_name' => config('app.name', 'School Management System'),
            'default_academic_year' => $currentYear?->name ?? now()->format('Y'),
            'terms' => array_values(AcademicTerm::CANONICAL_TERMS),
            'classes' => $classes,
        ], 'Admission portal options retrieved.');
    }

    public function submitPortal(Request $request): JsonResponse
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
            'class_id' => ['required', 'exists:classes,id'],
            'stream_id' => ['nullable', 'exists:streams,id'],
            'guardian_name' => ['required', 'string', 'max:120'],
            'guardian_phone' => ['required', 'string', 'max:30'],
            'guardian_email' => ['nullable', 'email', 'max:150'],
            'guardian_relationship' => ['nullable', 'in:mother,father,guardian,other'],
            'academic_year' => ['nullable', 'string', 'max:20'],
            'term' => ['nullable', 'string', 'max:30'],
            'remarks' => ['nullable', 'string', 'max:1000'],
            'documents' => ['nullable', 'array', 'max:10'],
            'documents.*' => ['file', 'mimes:pdf,jpg,jpeg,png,webp,doc,docx', 'max:5120'],
            'document_labels' => ['nullable', 'array'],
            'document_labels.*' => ['nullable', 'string', 'max:100'],
        ]);

        if (! empty($validated['stream_id'])) {
            $streamBelongsToClass = Stream::query()
                ->where('id', $validated['stream_id'])
                ->where('class_id', $validated['class_id'])
                ->exists();

            if (! $streamBelongsToClass) {
                throw ValidationException::withMessages([
                    'stream_id' => ['The selected stream does not belong to the chosen class.'],
                ]);
            }
        }

        $applicationNumber = $this->generateApplicationNumber();
        $storedDocuments = $this->storeUploadedDocuments(
            $request->file('documents', []),
            $request->input('document_labels', []),
            $applicationNumber
        );

        $admission = Admission::query()->create([
            'application_number' => $applicationNumber,
            'class_id' => (int) $validated['class_id'],
            'stream_id' => ! empty($validated['stream_id']) ? (int) $validated['stream_id'] : null,
            'first_name' => trim($validated['first_name']),
            'middle_name' => ! empty($validated['middle_name']) ? trim($validated['middle_name']) : null,
            'last_name' => trim($validated['last_name']),
            'gender' => $validated['gender'],
            'date_of_birth' => $validated['date_of_birth'],
            'email' => ! empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'phone' => ! empty($validated['phone']) ? trim($validated['phone']) : null,
            'address' => ! empty($validated['address']) ? trim($validated['address']) : null,
            'previous_school' => ! empty($validated['previous_school']) ? trim($validated['previous_school']) : null,
            'guardian_name' => trim($validated['guardian_name']),
            'guardian_phone' => trim($validated['guardian_phone']),
            'guardian_email' => ! empty($validated['guardian_email']) ? strtolower(trim($validated['guardian_email'])) : null,
            'guardian_relationship' => $validated['guardian_relationship'] ?? 'guardian',
            'academic_year' => ! empty($validated['academic_year']) ? trim($validated['academic_year']) : (AcademicYear::current()?->name ?? now()->format('Y')),
            'term' => ! empty($validated['term']) ? trim($validated['term']) : 'First Term',
            'application_date' => now()->toDateString(),
            'status' => 'pending',
            'remarks' => ! empty($validated['remarks']) ? trim($validated['remarks']) : null,
            'documents' => $storedDocuments,
        ]);

        $admission->load(['schoolClass:id,name,code', 'stream:id,name,class_id', 'student:id,admission_number', 'processor:id,name']);

        return $this->successResponse(
            $this->formatAdmission($admission),
            'Your admission application has been submitted successfully.',
            201
        );
    }

    public function pendingCount(): JsonResponse
    {
        $count = Admission::query()
            ->whereIn('status', ['pending', 'under_review'])
            ->count();

        return $this->successResponse([
            'pending_count' => $count,
        ], 'Pending admissions count retrieved.');
    }

    public function document(Request $request, Admission $admission, int $index): Response
    {
        $documents = is_array($admission->documents) ? $admission->documents : [];

        if (! isset($documents[$index]) || empty($documents[$index]['path'])) {
            return $this->errorResponse('Document not found.', 404);
        }

        $doc = $documents[$index];
        $disk = Storage::disk('public');

        if (! $disk->exists($doc['path'])) {
            return $this->errorResponse('Document file is no longer available on disk.', 404);
        }

        $filename = $doc['original_name'] ?? basename($doc['path']);
        $mimeType = $doc['mime_type'] ?? ($disk->mimeType($doc['path']) ?: 'application/octet-stream');

        if ($request->boolean('download')) {
            return $disk->download($doc['path'], $filename, [
                'Content-Type' => $mimeType,
            ]);
        }

        return $disk->response($doc['path'], $filename, [
            'Content-Type' => $mimeType,
        ]);
    }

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

        $updated = DB::transaction(function () use ($request, $admission, $validated): Admission {
            $admission->update(array_merge($validated, [
                'processed_by' => $request->user()->id,
            ]));

            $targetStatus = $validated['status'] ?? $admission->status;
            if (in_array($targetStatus, ['approved', 'enrolled'], true)) {
                return $this->ensureStudentEnrolled(
                    $admission->fresh(),
                    $request->user()->id,
                    $targetStatus,
                    isset($validated['stream_id']) ? (int) $validated['stream_id'] : null,
                    ! empty($admission->email),
                    $validated['remarks'] ?? null
                );
            }

            return $admission->fresh(['schoolClass:id,name,code', 'stream:id,name,class_id', 'student:id,admission_number', 'processor:id,name']);
        });

        $message = in_array($updated->status, ['approved', 'enrolled'], true)
            ? 'Admission approved and active student record created.'
            : 'Admission updated successfully.';

        return $this->successResponse($this->formatAdmission($updated), $message);
    }

    public function enroll(Request $request, Admission $admission): JsonResponse
    {
        if ($admission->status === 'enrolled' && $admission->student_id) {
            return $this->errorResponse('This applicant has already been enrolled as a student.', 422);
        }

        $validated = $request->validate([
            'stream_id' => ['nullable', 'exists:streams,id'],
            'create_user_account' => ['nullable', 'boolean'],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ]);

        $updated = DB::transaction(function () use ($request, $admission, $validated): Admission {
            return $this->ensureStudentEnrolled(
                $admission,
                $request->user()->id,
                'enrolled',
                ! empty($validated['stream_id']) ? (int) $validated['stream_id'] : null,
                (bool) ($validated['create_user_account'] ?? ! empty($admission->email)),
                $validated['remarks'] ?? null
            );
        });

        return $this->successResponse($this->formatAdmission($updated), 'Applicant approved and enrolled as an active student.');
    }

    /**
     * Automatically creates (or activates/updates) the corresponding Student record
     * with status = 'active' whenever an admission is approved or enrolled.
     */
    private function ensureStudentEnrolled(
        Admission $admission,
        int $actorId,
        string $targetStatus,
        ?int $requestedStreamId = null,
        bool $createUserAccount = true,
        ?string $remarks = null
    ): Admission {
        $streamId = $requestedStreamId ?? $admission->stream_id;

        if (! $streamId && $admission->class_id) {
            $streamId = Stream::query()
                ->where('class_id', $admission->class_id)
                ->where('status', 'active')
                ->orderBy('id')
                ->value('id');
        }

        $classId = $admission->class_id;
        if ($streamId) {
            $streamClassId = Stream::query()->where('id', $streamId)->value('class_id');
            if ($streamClassId) {
                $classId = (int) $streamClassId;
            }
        }

        $academicYearId = null;
        if (! empty($admission->academic_year)) {
            $academicYearId = AcademicYear::query()
                ->where('name', trim((string) $admission->academic_year))
                ->value('id');
        }
        $academicYearId = $academicYearId ? (int) $academicYearId : AcademicYear::current()?->id;

        if ($admission->student_id) {
            $student = Student::withTrashed()->find($admission->student_id);
            if ($student) {
                if ($student->trashed()) {
                    $student->restore();
                }
                $student->update([
                    'stream_id' => $streamId ?? $student->stream_id,
                    'academic_year_id' => $academicYearId ?? $student->academic_year_id,
                    'status' => 'active',
                ]);
            }
        } else {
            $shouldCreateAccount = $createUserAccount
                && ! empty($admission->email)
                && ! User::withTrashed()->where('email', strtolower(trim($admission->email)))->exists();

            $compulsorySubjectIds = Subject::query()
                ->where('status', 'active')
                ->where('is_compulsory', true)
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->all();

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
                'academic_year_id' => $academicYearId,
                'guardian_name' => $admission->guardian_name,
                'guardian_phone' => $admission->guardian_phone,
                'guardian_email' => $admission->guardian_email,
                'guardian_relationship' => $admission->guardian_relationship,
                'enrollment_date' => now()->toDateString(),
                'status' => 'active',
                'create_user_account' => $shouldCreateAccount,
                'subject_ids' => $compulsorySubjectIds,
            ]);
        }

        $admission->update([
            'student_id' => $student->id ?? $admission->student_id,
            'class_id' => $classId,
            'stream_id' => $streamId,
            'admission_date' => $admission->admission_date ?? now()->toDateString(),
            'status' => $targetStatus,
            'remarks' => $remarks ?? $admission->remarks,
            'processed_by' => $actorId,
        ]);

        return $admission->fresh(['schoolClass:id,name,code', 'stream:id,name,class_id', 'student:id,admission_number', 'processor:id,name']);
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
            'documents' => collect(is_array($a->documents) ? $a->documents : [])->values()->map(function (array $doc, int $idx) use ($a): array {
                return [
                    'index' => $idx,
                    'label' => $doc['label'] ?? 'Supporting Document',
                    'original_name' => $doc['original_name'] ?? basename((string) ($doc['path'] ?? 'document')),
                    'mime_type' => $doc['mime_type'] ?? 'application/octet-stream',
                    'size' => (int) ($doc['size'] ?? 0),
                    'uploaded_at' => $doc['uploaded_at'] ?? null,
                    'url' => ! empty($doc['path']) ? Storage::disk('public')->url($doc['path']) : null,
                    'endpoint' => "/admissions/{$a->id}/documents/{$idx}",
                ];
            })->all(),
            'processed_by' => $a->processed_by,
            'processed_by_name' => $a->processor?->name,
            'created_at' => $a->created_at?->toISOString(),
        ];
    }

    /**
     * @param  array<int, UploadedFile>|UploadedFile|null  $files
     * @param  array<int, mixed>  $labels
     * @return array<int, array<string, mixed>>
     */
    private function storeUploadedDocuments(mixed $files, array $labels, string $applicationNumber): array
    {
        if (! $files) {
            return [];
        }

        $fileList = is_array($files) ? $files : [$files];
        $year = now()->format('Y');
        $directory = "admissions/documents/{$year}/{$applicationNumber}";
        $stored = [];

        foreach (array_values($fileList) as $idx => $file) {
            if (! $file instanceof UploadedFile || ! $file->isValid()) {
                continue;
            }

            $path = $file->store($directory, 'public');
            $label = isset($labels[$idx]) && is_string($labels[$idx]) && trim($labels[$idx]) !== ''
                ? trim($labels[$idx])
                : 'Supporting Document';

            $stored[] = [
                'label' => $label,
                'original_name' => $file->getClientOriginalName(),
                'path' => $path,
                'mime_type' => $file->getClientMimeType() ?: 'application/octet-stream',
                'size' => (int) ($file->getSize() ?: 0),
                'uploaded_at' => now()->toISOString(),
            ];
        }

        return $stored;
    }
}
