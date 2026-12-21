<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\RecordMarksRequest;
use App\Http\Resources\ExamResultResource;
use App\Models\Examination;
use App\Models\ExamResult;
use App\Models\Student;
use App\Services\ExaminationService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ExamResultController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly ExaminationService $examinationService) {}

    public function index(Request $request): JsonResponse
    {
        $query = ExamResult::query()->with(['examination', 'student', 'schoolClass', 'subject']);

        $scopedIds = $request->user()->scopedStudentIds();
        if ($scopedIds !== null) {
            $query->whereIn('student_id', $scopedIds);
        }

        if ($examId = $request->query('examination_id')) {
            $query->where('examination_id', $examId);
        }
        if ($classId = $request->query('class_id')) {
            $query->where('school_class_id', $classId);
        }
        if ($subjectId = $request->query('subject_id')) {
            $query->where('subject_id', $subjectId);
        }
        if ($studentId = $request->query('student_id')) {
            $query->where('student_id', $studentId);
        }

        $perPage = min(max((int) $request->query('per_page', 50), 1), 200);

        return $this->paginatedResponse($query->latest('id')->paginate($perPage), ExamResultResource::class, 'Examination results retrieved.');
    }

    public function store(RecordMarksRequest $request): JsonResponse
    {
        $saved = $this->examinationService->recordMarks($request->user(), $request->validated());

        return $this->successResponse(
            ExamResultResource::collection($saved)->resolve(),
            'Examination marks recorded and graded successfully.',
            201
        );
    }

    public function reportCard(Examination $examination, Student $student): JsonResponse
    {
        $this->authorize('view', $student);

        $reportCard = $this->examinationService->generateReportCard($examination, $student);

        return $this->successResponse($reportCard, 'Student report card generated.');
    }

    public function performance(Request $request): JsonResponse
    {
        $report = $this->examinationService->buildPerformanceReport($request->user(), [
            'examination_id' => $request->query('examination_id'),
            'class_id' => $request->query('class_id'),
            'subject_id' => $request->query('subject_id'),
        ]);

        return $this->successResponse($report, 'Academic performance overview retrieved.');
    }
}
