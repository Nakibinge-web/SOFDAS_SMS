<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\StudentFeeResource;
use App\Models\FeeStructure;
use App\Models\Student;
use App\Models\StudentFee;
use App\Services\FeeService;
use App\Support\ApiResponse;
use App\Support\Money;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FeeController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly FeeService $feeService) {}

    public function structures(Request $request): JsonResponse
    {
        $query = FeeStructure::query()->with(['academicYear', 'academicTerm', 'schoolClass']);
        if ($yearId = $request->query('academic_year_id')) {
            $query->where('academic_year_id', $yearId);
        }
        if ($classId = $request->query('class_id')) {
            $query->where('school_class_id', $classId);
        }

        return $this->successResponse($query->latest('id')->get(), 'Fee structures retrieved.');
    }

    public function storeStructure(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'academic_year_id' => ['required', 'exists:academic_years,id'],
            'academic_term_id' => ['nullable', 'exists:academic_terms,id'],
            'school_class_id' => ['nullable', 'exists:school_classes,id'],
            'amount' => ['required', 'regex:/^\d+(\.\d{1,2})?$/'],
            'due_date' => ['nullable', 'date'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_mandatory' => ['nullable', 'boolean'],
        ]);

        $structure = $this->feeService->createStructure($validated);

        return $this->successResponse($structure, 'Fee structure created.', 201);
    }

    public function updateStructure(Request $request, FeeStructure $feeStructure): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'amount' => ['sometimes', 'required', 'regex:/^\d+(\.\d{1,2})?$/'],
            'due_date' => ['nullable', 'date'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_mandatory' => ['nullable', 'boolean'],
        ]);

        if (isset($validated['amount'])) {
            $validated['amount'] = Money::normalize($validated['amount']);
        }

        $feeStructure->update($validated);

        return $this->successResponse($feeStructure->fresh(['academicYear', 'academicTerm', 'schoolClass']), 'Fee structure updated.');
    }

    public function destroyStructure(FeeStructure $feeStructure): JsonResponse
    {
        $feeStructure->delete();

        return $this->successResponse(null, 'Fee structure deleted.');
    }

    public function assign(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'fee_structure_id' => ['nullable', 'exists:fee_structures,id'],
            'student_id' => ['nullable', 'exists:students,id'],
            'school_class_id' => ['nullable', 'exists:school_classes,id'],
            'academic_year_id' => ['nullable', 'exists:academic_years,id'],
            'academic_term_id' => ['nullable', 'exists:academic_terms,id'],
            'description' => ['nullable', 'string', 'max:160'],
            'amount_due' => ['nullable', 'regex:/^\d+(\.\d{1,2})?$/'],
            'discount' => ['nullable', 'regex:/^\d+(\.\d{1,2})?$/'],
            'due_date' => ['nullable', 'date'],
        ]);

        $created = $this->feeService->assignFee($validated);

        return $this->successResponse(
            StudentFeeResource::collection($created)->resolve(),
            "Fee assigned to {$created->count()} student(s).",
            201
        );
    }

    public function studentFees(Request $request): JsonResponse
    {
        $query = StudentFee::query()->with(['student.currentClass', 'academicYear', 'academicTerm']);

        $scopedIds = $request->user()->scopedStudentIds();
        if ($scopedIds !== null) {
            $query->whereIn('student_id', $scopedIds);
        }

        if ($studentId = $request->query('student_id')) {
            $query->where('student_id', $studentId);
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        if ($classId = $request->query('class_id')) {
            $query->whereHas('student', fn ($q) => $q->where('current_class_id', $classId));
        }

        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);

        return $this->paginatedResponse($query->latest('id')->paginate($perPage), StudentFeeResource::class, 'Student fees retrieved.');
    }

    public function studentLedger(Student $student): JsonResponse
    {
        $this->authorize('view', $student);

        $fees = StudentFee::query()
            ->with(['academicYear', 'academicTerm', 'payments'])
            ->where('student_id', $student->id)
            ->latest('id')
            ->get();

        $totalBilled = '0.00';
        $totalPaid = '0.00';
        $totalBalance = '0.00';

        foreach ($fees as $fee) {
            $totalBilled = Money::add($totalBilled, Money::sub($fee->amount_due, $fee->discount));
            $totalPaid = Money::add($totalPaid, $fee->amount_paid);
            $totalBalance = Money::add($totalBalance, $fee->balance);
        }

        return $this->successResponse([
            'student_id' => $student->id,
            'student_name' => $student->full_name,
            'admission_number' => $student->admission_number,
            'summary' => [
                'total_billed' => $totalBilled,
                'total_paid' => $totalPaid,
                'outstanding_balance' => $totalBalance,
            ],
            'fees' => StudentFeeResource::collection($fees)->resolve(),
        ], 'Student fee ledger retrieved.');
    }
}
