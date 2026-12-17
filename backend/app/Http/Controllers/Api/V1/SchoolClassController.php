<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SchoolClass;
use App\Models\Stream;
use App\Models\Student;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SchoolClassController extends Controller
{
    use ApiResponse;

    public function index(): JsonResponse
    {
        $classes = SchoolClass::query()
            ->with(['streams' => fn ($q) => $q->withCount('students')->orderBy('name')])
            ->withCount(['streams', 'students'])
            ->orderBy('level')
            ->orderBy('name')
            ->get();

        return $this->successResponse($classes, 'Classes retrieved successfully.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'code' => ['required', 'string', 'max:30', 'unique:classes,code'],
            'level' => ['nullable', 'integer', 'min:1'],
            'capacity' => ['nullable', 'integer', 'min:1'],
            'description' => ['nullable', 'string', 'max:500'],
            'status' => ['nullable', 'in:active,inactive'],
        ]);

        $class = SchoolClass::query()->create([
            'name' => trim($validated['name']),
            'code' => strtoupper(trim($validated['code'])),
            'level' => $validated['level'] ?? 1,
            'capacity' => $validated['capacity'] ?? null,
            'description' => $validated['description'] ?? null,
            'status' => $validated['status'] ?? 'active',
        ]);

        return $this->successResponse(
            $class->load(['streams' => fn ($q) => $q->withCount('students')])->loadCount(['streams', 'students']),
            'Class created successfully.',
            201
        );
    }

    public function show(SchoolClass $schoolClass): JsonResponse
    {
        $schoolClass->load(['streams' => fn ($q) => $q->withCount('students')->orderBy('name')]);
        $schoolClass->loadCount(['streams', 'students']);

        return $this->successResponse($schoolClass, 'Class details retrieved.');
    }

    public function update(Request $request, SchoolClass $schoolClass): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:80'],
            'code' => ['sometimes', 'required', 'string', 'max:30', 'unique:classes,code,'.$schoolClass->id],
            'level' => ['nullable', 'integer', 'min:1'],
            'capacity' => ['nullable', 'integer', 'min:1'],
            'description' => ['nullable', 'string', 'max:500'],
            'status' => ['sometimes', 'required', 'in:active,inactive'],
        ]);

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }

        $schoolClass->update($validated);

        return $this->successResponse(
            $schoolClass->fresh(['streams' => fn ($q) => $q->withCount('students')])->loadCount(['streams', 'students']),
            'Class updated successfully.'
        );
    }

    public function destroy(SchoolClass $schoolClass): JsonResponse
    {
        $schoolClass->delete();

        return $this->successResponse(null, 'Class deleted successfully.');
    }

    public function addStream(Request $request, SchoolClass $schoolClass): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:50'],
            'code' => ['nullable', 'string', 'max:30', 'unique:streams,code'],
            'capacity' => ['nullable', 'integer', 'min:1'],
            'room' => ['nullable', 'string', 'max:50'],
        ]);

        $name = trim($validated['name']);
        $code = ! empty($validated['code'])
            ? strtoupper(trim($validated['code']))
            : strtoupper($schoolClass->code.'-'.substr(preg_replace('/[^A-Za-z0-9]/', '', $name), 0, 4));

        if (Stream::query()->where('code', $code)->exists()) {
            $code = $code.'-'.random_int(10, 99);
        }

        $stream = $schoolClass->streams()->firstOrCreate(
            ['name' => $name],
            [
                'code' => $code,
                'capacity' => $validated['capacity'] ?? null,
                'room' => $validated['room'] ?? null,
                'status' => 'active',
            ]
        );

        return $this->successResponse($stream->loadCount('students'), 'Stream added successfully.', 201);
    }

    public function deleteStream(Stream $stream): JsonResponse
    {
        $stream->delete();

        return $this->successResponse(null, 'Stream removed.');
    }

    public function enrollStudent(Request $request, SchoolClass $schoolClass): JsonResponse
    {
        $validated = $request->validate([
            'student_id' => ['required', 'exists:students,id'],
            'stream_id' => ['required', 'exists:streams,id'],
        ]);

        $stream = Stream::query()
            ->where('id', $validated['stream_id'])
            ->where('class_id', $schoolClass->id)
            ->firstOrFail();

        $student = Student::query()->findOrFail($validated['student_id']);
        $student->update(['stream_id' => $stream->id]);

        return $this->successResponse($student->fresh(['stream.schoolClass']), 'Student assigned to stream.', 200);
    }
}
