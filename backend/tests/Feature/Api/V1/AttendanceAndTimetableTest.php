<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TimetablePeriod;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SchoolCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AttendanceAndTimetableTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(SchoolCatalogSeeder::class);
        $this->seed(DemoDataSeeder::class);
    }

    public function test_attendance_prevents_duplicates_and_enforces_teacher_assignment(): void
    {
        $teacher = User::query()->where('email', 'teacher@sms.local')->firstOrFail();
        $grade1 = SchoolClass::query()->where('code', 'G1')->firstOrFail();
        $grade2 = SchoolClass::query()->where('code', 'G2')->firstOrFail();
        $student1 = Student::query()->where('admission_number', 'SMS-2026-0001')->firstOrFail();

        $date = '2026-10-12';

        // Teacher CAN record for assigned class G1
        $this->actingAs($teacher, 'sanctum')
            ->postJson('/api/v1/attendance', [
                'school_class_id' => $grade1->id,
                'attendance_date' => $date,
                'session' => 'morning',
                'records' => [
                    ['student_id' => $student1->id, 'status' => 'present'],
                ],
            ])
            ->assertStatus(201);

        // Duplicate for same student + date + session MUST be rejected (422)
        $this->actingAs($teacher, 'sanctum')
            ->postJson('/api/v1/attendance', [
                'school_class_id' => $grade1->id,
                'attendance_date' => $date,
                'session' => 'morning',
                'records' => [
                    ['student_id' => $student1->id, 'status' => 'absent'],
                ],
            ])
            ->assertStatus(422);

        // Teacher CANNOT record attendance for unassigned class G2 (403)
        $this->actingAs($teacher, 'sanctum')
            ->postJson('/api/v1/attendance', [
                'school_class_id' => $grade2->id,
                'attendance_date' => $date,
                'session' => 'morning',
                'records' => [
                    ['student_id' => $student1->id, 'status' => 'present'],
                ],
            ])
            ->assertStatus(403);

        // Attendance report works
        $this->actingAs($teacher, 'sanctum')
            ->getJson('/api/v1/attendance/report?class_id='.$grade1->id)
            ->assertOk()
            ->assertJsonStructure(['data' => ['summary' => ['total', 'present', 'attendance_rate'], 'by_class']]);
    }

    public function test_timetable_prevents_teacher_class_and_break_conflicts(): void
    {
        $admin = User::query()->where('email', 'admin@sms.local')->firstOrFail();
        $year = AcademicYear::current();
        $term = AcademicTerm::current();
        $senior1 = SchoolClass::query()->where('code', 'S1')->firstOrFail();
        $senior2 = SchoolClass::query()->where('code', 'S2')->firstOrFail();
        $math = Subject::query()->where('code', 'MTH101')->firstOrFail();
        $eng = Subject::query()->where('code', 'ENG101')->firstOrFail();
        $teacher1 = Teacher::query()->where('employee_number', 'TCH-2026-0001')->firstOrFail();
        $teacher2 = Teacher::query()->where('employee_number', 'TCH-2026-0002')->firstOrFail();
        $p6 = TimetablePeriod::query()->where('name', 'Period 6')->firstOrFail();
        $breakPeriod = TimetablePeriod::query()->where('is_break', true)->firstOrFail();

        // Schedule valid entry on Wednesday (3), Period 6
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/timetables', [
                'academic_year_id' => $year->id,
                'academic_term_id' => $term->id,
                'school_class_id' => $senior2->id,
                'subject_id' => $math->id,
                'teacher_id' => $teacher1->id,
                'period_id' => $p6->id,
                'day_of_week' => 3,
                'room' => 'Room 202',
            ])
            ->assertStatus(201);

        // Same teacher in another class at the same slot -> conflict (422)
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/timetables', [
                'academic_year_id' => $year->id,
                'academic_term_id' => $term->id,
                'school_class_id' => $senior1->id,
                'subject_id' => $math->id,
                'teacher_id' => $teacher1->id,
                'period_id' => $p6->id,
                'day_of_week' => 3,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['teacher_id']);

        // Same class with different teacher at the same slot -> conflict (422)
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/timetables', [
                'academic_year_id' => $year->id,
                'academic_term_id' => $term->id,
                'school_class_id' => $senior2->id,
                'subject_id' => $eng->id,
                'teacher_id' => $teacher2->id,
                'period_id' => $p6->id,
                'day_of_week' => 3,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['school_class_id']);

        // Break period -> rejected (422)
        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/timetables', [
                'academic_year_id' => $year->id,
                'academic_term_id' => $term->id,
                'school_class_id' => $senior2->id,
                'subject_id' => $eng->id,
                'teacher_id' => $teacher2->id,
                'period_id' => $breakPeriod->id,
                'day_of_week' => 4,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['period_id']);
    }
}
