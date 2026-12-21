<?php

namespace App\Services;

use App\Models\AcademicYear;
use App\Models\Role;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class StudentService
{
    public function __construct(private readonly AuditService $audit) {}

    public function generateAdmissionNumber(): string
    {
        $prefix = strtoupper((string) env('SMS_SCHOOL_CODE', 'SMS'));
        $year = now()->format('Y');
        $pattern = "{$prefix}-{$year}-";

        $latest = Student::withTrashed()
            ->where('admission_number', 'like', "{$pattern}%")
            ->orderByDesc('admission_number')
            ->value('admission_number');

        $nextSeq = 1;
        if ($latest) {
            $parts = explode('-', $latest);
            $lastNum = (int) end($parts);
            $nextSeq = $lastNum + 1;
        }

        return sprintf('%s%04d', $pattern, $nextSeq);
    }

    public function create(array $data): Student
    {
        return DB::transaction(function () use ($data): Student {
            $userId = $data['user_id'] ?? null;

            if (! $userId && ! empty($data['create_user_account']) && ! empty($data['email'])) {
                $existing = User::query()->where('email', strtolower($data['email']))->first();
                if ($existing) {
                    throw ValidationException::withMessages([
                        'email' => ['A user account with this email already exists.'],
                    ]);
                }

                $user = User::query()->create([
                    'name' => trim($data['first_name'].' '.$data['last_name']),
                    'email' => strtolower(trim($data['email'])),
                    'phone' => $data['phone'] ?? null,
                    'password' => Hash::make($data['password'] ?? 'Password@123'),
                    'status' => 'active',
                ]);

                $studentRoleId = Role::query()->where('name', Role::STUDENT)->value('id');
                if ($studentRoleId) {
                    $user->roles()->sync([$studentRoleId]);
                }
                $userId = $user->id;
            }

            $admissionNumber = ! empty($data['admission_number'])
                ? strtoupper(trim($data['admission_number']))
                : $this->generateAdmissionNumber();

            $academicYearId = ! empty($data['academic_year_id'])
                ? (int) $data['academic_year_id']
                : AcademicYear::current()?->id;

            $academicYearName = $academicYearId
                ? (AcademicYear::query()->whereKey($academicYearId)->value('name') ?? now()->format('Y'))
                : now()->format('Y');

            $student = Student::query()->create([
                'user_id' => $userId,
                'stream_id' => $data['stream_id'] ?? null,
                'academic_year_id' => $academicYearId,
                'admission_number' => $admissionNumber,
                'first_name' => trim($data['first_name']),
                'middle_name' => ! empty($data['middle_name']) ? trim($data['middle_name']) : null,
                'last_name' => trim($data['last_name']),
                'gender' => $data['gender'],
                'date_of_birth' => $data['date_of_birth'],
                'nationality' => $data['nationality'] ?? null,
                'email' => ! empty($data['email']) ? strtolower(trim($data['email'])) : null,
                'phone' => $data['phone'] ?? null,
                'address' => $data['address'] ?? null,
                'guardian_name' => $data['guardian_name'] ?? null,
                'guardian_phone' => $data['guardian_phone'] ?? null,
                'guardian_email' => $data['guardian_email'] ?? null,
                'guardian_relationship' => $data['guardian_relationship'] ?? null,
                'medical_notes' => $data['medical_notes'] ?? null,
                'enrollment_date' => $data['enrollment_date'] ?? now()->toDateString(),
                'status' => $data['status'] ?? 'active',
            ]);

            if (! empty($data['subject_ids']) && is_array($data['subject_ids'])) {
                $syncData = [];
                foreach ($data['subject_ids'] as $subjectId) {
                    $syncData[(int) $subjectId] = [
                        'academic_year' => $academicYearName,
                        'enrolled_at' => now()->toDateString(),
                        'status' => 'active',
                    ];
                }
                $student->subjects()->sync($syncData);
            }

            $this->audit->log('student.created', $student, null, $student->toArray());

            return $student->load(['stream.schoolClass', 'academicYear', 'subjects', 'user']);
        });
    }

    public function update(Student $student, array $data): Student
    {
        return DB::transaction(function () use ($student, $data): Student {
            $old = $student->toArray();

            $student->fill(array_intersect_key($data, array_flip([
                'first_name',
                'middle_name',
                'last_name',
                'gender',
                'date_of_birth',
                'nationality',
                'email',
                'phone',
                'address',
                'stream_id',
                'academic_year_id',
                'guardian_name',
                'guardian_phone',
                'guardian_email',
                'guardian_relationship',
                'medical_notes',
                'enrollment_date',
                'status',
            ])));
            $student->save();

            if (array_key_exists('subject_ids', $data) && is_array($data['subject_ids'])) {
                $syncData = [];
                foreach ($data['subject_ids'] as $subjectId) {
                    $syncData[(int) $subjectId] = [
                        'academic_year' => now()->format('Y'),
                        'enrolled_at' => now()->toDateString(),
                        'status' => 'active',
                    ];
                }
                $student->subjects()->sync($syncData);
            }

            if ($student->user && array_key_exists('status', $data)) {
                $student->user->update([
                    'status' => $student->status === 'active' ? 'active' : 'inactive',
                ]);
            }

            $this->audit->log('student.updated', $student, $old, $student->toArray());

            return $student->fresh(['stream.schoolClass', 'academicYear', 'subjects', 'user']);
        });
    }

    public function deactivateOrDelete(Student $student, bool $hardDelete = false): void
    {
        DB::transaction(function () use ($student, $hardDelete): void {
            $old = $student->toArray();

            if ($hardDelete) {
                $student->delete();
                $action = 'student.deleted';
            } else {
                $student->update(['status' => 'inactive']);
                $student->user?->update(['status' => 'inactive']);
                $action = 'student.deactivated';
            }

            $this->audit->log($action, $student, $old, $student->toArray());
        });
    }

    public function uploadPhoto(Student $student, UploadedFile $file): Student
    {
        $path = $file->store('students/photos', 'public');

        if ($student->photo_path && Storage::disk('public')->exists($student->photo_path)) {
            Storage::disk('public')->delete($student->photo_path);
        }

        $student->update(['photo_path' => $path]);
        $this->audit->log('student.photo_uploaded', $student, null, ['photo_path' => $path]);

        return $student->fresh(['stream.schoolClass', 'academicYear', 'subjects']);
    }

    /**
     * Imports students from CSV with header row:
     * first_name,last_name,gender,date_of_birth,email,phone,address,stream_id,guardian_name,guardian_phone,enrollment_date
     *
     * @return array{imported: int, failed: int, errors: array<int, array<string, mixed>>}
     */
    public function importCsv(UploadedFile $file): array
    {
        $handle = fopen($file->getRealPath(), 'r');
        if (! $handle) {
            throw ValidationException::withMessages(['file' => ['Unable to read uploaded CSV file.']]);
        }

        $headers = fgetcsv($handle, 0, ',', '"', '\\');
        if (! $headers) {
            fclose($handle);
            throw ValidationException::withMessages(['file' => ['CSV file is empty.']]);
        }

        $headers = array_map(fn ($h) => strtolower(trim((string) $h)), $headers);
        $required = ['first_name', 'last_name', 'gender', 'date_of_birth'];
        $missing = array_diff($required, $headers);
        if ($missing !== []) {
            fclose($handle);
            throw ValidationException::withMessages([
                'file' => ['Missing required CSV columns: '.implode(', ', $missing)],
            ]);
        }

        $imported = 0;
        $errors = [];
        $rowNum = 1;

        while (($row = fgetcsv($handle, 0, ',', '"', '\\')) !== false) {
            $rowNum++;
            if (count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }

            $assoc = [];
            foreach ($headers as $idx => $key) {
                $assoc[$key] = isset($row[$idx]) ? trim((string) $row[$idx]) : null;
            }

            try {
                if (empty($assoc['first_name']) || empty($assoc['last_name'])) {
                    throw new \RuntimeException('First name and last name are required.');
                }

                $gender = strtolower((string) ($assoc['gender'] ?? ''));
                if (! in_array($gender, ['male', 'female', 'other'], true)) {
                    throw new \RuntimeException("Invalid gender '{$gender}'. Expected male, female, or other.");
                }

                $this->create([
                    'first_name' => $assoc['first_name'],
                    'last_name' => $assoc['last_name'],
                    'gender' => $gender,
                    'date_of_birth' => $assoc['date_of_birth'],
                    'email' => ($assoc['email'] ?? null) ?: null,
                    'phone' => ($assoc['phone'] ?? null) ?: null,
                    'address' => ($assoc['address'] ?? null) ?: null,
                    'stream_id' => ! empty($assoc['stream_id']) ? (int) $assoc['stream_id'] : null,
                    'guardian_name' => ($assoc['guardian_name'] ?? null) ?: null,
                    'guardian_phone' => ($assoc['guardian_phone'] ?? null) ?: null,
                    'enrollment_date' => ! empty($assoc['enrollment_date']) ? $assoc['enrollment_date'] : now()->toDateString(),
                    'status' => 'active',
                ]);
                $imported++;
            } catch (\Throwable $e) {
                $errors[] = [
                    'row' => $rowNum,
                    'message' => $e->getMessage(),
                ];
            }
        }

        fclose($handle);

        return [
            'imported' => $imported,
            'failed' => count($errors),
            'errors' => $errors,
        ];
    }
}
