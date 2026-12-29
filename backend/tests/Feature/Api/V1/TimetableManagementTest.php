<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Models\SchoolClass;
use App\Models\Stream;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TimetablePeriod;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SchoolCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TimetableManagementTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(SchoolCatalogSeeder::class);
        $this->seed(DemoDataSeeder::class);
    }

    private function actingAsAdmin(): User
    {
        $admin = User::query()->where('email', 'admin@sms.local')->firstOrFail();
        Sanctum::actingAs($admin);

        return $admin;
    }

    public function test_admin_can_define_school_days_and_periods_with_overlap_and_break_guards(): void
    {
        $this->actingAsAdmin();

        // 1. Default seeded config has 7 days (Mon-Fri active) and 10 periods (8 lessons + 2 breaks)
        $cfgRes = $this->getJson('/api/v1/timetables/config')->assertOk();
        $cfgRes->assertJsonCount(7, 'data.days')
            ->assertJsonCount(5, 'data.active_days')
            ->assertJsonCount(10, 'data.periods');

        // 2. Enable Saturday as an active school day
        $daysPayload = collect($cfgRes->json('data.days'))
            ->map(fn ($d) => [
                'day_of_week' => $d['day_of_week'],
                'is_active' => $d['day_of_week'] <= 6,
            ])
            ->values()
            ->all();

        $this->putJson('/api/v1/timetables/days', ['days' => $daysPayload])
            ->assertOk();

        $this->getJson('/api/v1/timetables/days?active_only=1')
            ->assertOk()
            ->assertJsonCount(6, 'data');

        // 3. Disabling all days is rejected (422)
        $allOff = collect($daysPayload)->map(fn ($d) => array_merge($d, ['is_active' => false]))->all();
        $this->putJson('/api/v1/timetables/days', ['days' => $allOff])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['days']);

        // 4. Create a new period after 14:50 -> succeeds (201)
        $createPeriod = $this->postJson('/api/v1/timetables/periods', [
            'name' => 'Period 9',
            'start_time' => '15:00',
            'end_time' => '15:40',
            'sort_order' => 11,
            'is_break' => false,
        ])->assertCreated()
            ->assertJsonPath('data.name', 'Period 9')
            ->assertJsonPath('data.duration_minutes', 40);

        $period9Id = (int) $createPeriod->json('data.id');

        // 5. Overlapping time range is rejected (422)
        $this->postJson('/api/v1/timetables/periods', [
            'name' => 'Overlapping Period',
            'start_time' => '15:20',
            'end_time' => '16:00',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['start_time']);

        // 6. End time <= start time is rejected (422)
        $this->postJson('/api/v1/timetables/periods', [
            'name' => 'Invalid Period',
            'start_time' => '16:30',
            'end_time' => '16:00',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['end_time']);

        // 7. Update Period 9 succeeds
        $this->putJson("/api/v1/timetables/periods/{$period9Id}", [
            'name' => 'Evening Prep',
            'start_time' => '15:00',
            'end_time' => '15:45',
        ])->assertOk()
            ->assertJsonPath('data.name', 'Evening Prep')
            ->assertJsonPath('data.duration_minutes', 45);

        // 8. Cannot mark an occupied period (Period 1) as a break or delete it while lessons exist
        $period1 = TimetablePeriod::query()->where('name', 'Period 1')->firstOrFail();
        $this->putJson("/api/v1/timetables/periods/{$period1->id}", ['is_break' => true])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['is_break']);

        $this->deleteJson("/api/v1/timetables/periods/{$period1->id}")
            ->assertStatus(422);

        // 9. Deleting an unused period succeeds
        $this->deleteJson("/api/v1/timetables/periods/{$period9Id}")
            ->assertOk();
    }

    public function test_admin_can_create_class_timetable_assign_subjects_and_teachers_and_view_by_class_and_teacher(): void
    {
        $this->actingAsAdmin();

        $year = AcademicYear::current();
        $term = AcademicTerm::current();
        $senior2 = SchoolClass::query()->where('code', 'S2')->firstOrFail();
        $s2East = Stream::query()->where('code', 'S2-E')->firstOrFail();
        $math = Subject::query()->where('code', 'MTH101')->firstOrFail();
        $eng = Subject::query()->where('code', 'ENG101')->firstOrFail();
        $teacher1 = Teacher::query()->where('employee_number', 'TCH-2026-0001')->firstOrFail();
        $teacher2 = Teacher::query()->where('employee_number', 'TCH-2026-0002')->firstOrFail();
        $p6 = TimetablePeriod::query()->where('name', 'Period 6')->firstOrFail();
        $p7 = TimetablePeriod::query()->where('name', 'Period 7')->firstOrFail();

        // Single slot creation
        $createRes = $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2East->id,
            'subject_id' => $math->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p6->id,
            'day_of_week' => 1, // Monday
            'room' => 'Room 103',
            'notes' => 'Algebra basics',
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.subject_name', 'Mathematics')
            ->assertJsonPath('data.teacher_name', 'David Kato')
            ->assertJsonPath('data.class_name', 'Senior 2')
            ->assertJsonPath('data.stream_name', 'East');

        $entryId = (int) $createRes->json('data.id');

        // Bulk class timetable creation
        $this->postJson('/api/v1/timetables/bulk', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2East->id,
            'entries' => [
                [
                    'subject_id' => $eng->id,
                    'teacher_id' => $teacher2->id,
                    'period_id' => $p7->id,
                    'day_of_week' => 1,
                    'room' => 'Room 103',
                ],
                [
                    'subject_id' => $math->id,
                    'teacher_id' => $teacher1->id,
                    'period_id' => $p6->id,
                    'day_of_week' => 2,
                    'room' => 'Room 103',
                ],
            ],
        ])->assertCreated()
            ->assertJsonCount(2, 'data');

        // View timetable by class & stream
        $byClass = $this->getJson("/api/v1/timetables/class/{$senior2->id}?stream_id={$s2East->id}&academic_year_id={$year->id}&academic_term_id={$term->id}")
            ->assertOk();

        $byClass->assertJsonPath('data.class.code', 'S2')
            ->assertJsonPath('data.stream.name', 'East')
            ->assertJsonPath('data.summary.total_lessons', 3)
            ->assertJsonPath('data.summary.subjects_count', 2)
            ->assertJsonPath('data.summary.teachers_count', 2)
            ->assertJsonCount(3, 'data.entries');

        // View timetable by teacher
        $byTeacher = $this->getJson("/api/v1/timetables/teacher/{$teacher1->id}?academic_year_id={$year->id}&academic_term_id={$term->id}")
            ->assertOk();

        $byTeacher->assertJsonPath('data.teacher.employee_number', 'TCH-2026-0001')
            ->assertJsonPath('data.teacher.full_name', 'David Kato');
        $this->assertGreaterThanOrEqual(2, $byTeacher->json('data.summary.total_lessons'));

        // Update existing entry (should not conflict with itself)
        $this->putJson("/api/v1/timetables/{$entryId}", [
            'room' => 'Math Lab 2',
            'notes' => 'Updated room',
        ])->assertOk()
            ->assertJsonPath('data.room', 'Math Lab 2');

        // Delete entry
        $this->deleteJson("/api/v1/timetables/{$entryId}")
            ->assertOk();
        $this->assertDatabaseMissing('timetable_entries', ['id' => $entryId]);
    }

    public function test_timetable_prevents_teacher_class_stream_inactive_day_and_break_conflicts(): void
    {
        $this->actingAsAdmin();

        $year = AcademicYear::current();
        $term = AcademicTerm::current();
        $senior2 = SchoolClass::query()->where('code', 'S2')->firstOrFail();
        $senior4 = SchoolClass::query()->where('code', 'S4')->firstOrFail();
        $s2East = Stream::query()->where('code', 'S2-E')->firstOrFail();
        $s2West = Stream::query()->where('code', 'S2-W')->firstOrFail();
        $s4East = Stream::query()->where('code', 'S4-E')->firstOrFail();
        $math = Subject::query()->where('code', 'MTH101')->firstOrFail();
        $eng = Subject::query()->where('code', 'ENG101')->firstOrFail();
        $teacher1 = Teacher::query()->where('employee_number', 'TCH-2026-0001')->firstOrFail();
        $teacher2 = Teacher::query()->where('employee_number', 'TCH-2026-0002')->firstOrFail();
        $p7 = TimetablePeriod::query()->where('name', 'Period 7')->firstOrFail();
        $p8 = TimetablePeriod::query()->where('name', 'Period 8')->firstOrFail();
        $breakPeriod = TimetablePeriod::query()->where('is_break', true)->firstOrFail();

        // Schedule valid slot: Senior 2 East, Math, Teacher 1, Wednesday (3), Period 7
        $first = $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2East->id,
            'subject_id' => $math->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p7->id,
            'day_of_week' => 3,
            'room' => 'Room 103',
        ])->assertCreated();
        $firstId = (int) $first->json('data.id');

        // 1. Same teacher assigned to another stream/class at the same slot -> teacher conflict (422)
        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2West->id,
            'subject_id' => $math->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p7->id,
            'day_of_week' => 3,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['teacher_id']);

        // 2. Same class & stream with a different teacher at the same slot -> class conflict (422)
        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2East->id,
            'subject_id' => $eng->id,
            'teacher_id' => $teacher2->id,
            'period_id' => $p7->id,
            'day_of_week' => 3,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['school_class_id']);

        // 3. Whole-class lesson (stream_id = null) for Senior 2 conflicts with Senior 2 East -> 422
        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => null,
            'subject_id' => $eng->id,
            'teacher_id' => $teacher2->id,
            'period_id' => $p7->id,
            'day_of_week' => 3,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['school_class_id']);

        // 4. Different stream (S2-W) with a DIFFERENT teacher (teacher2) at the same slot -> ALLOWED (201)
        $second = $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2West->id,
            'subject_id' => $eng->id,
            'teacher_id' => $teacher2->id,
            'period_id' => $p7->id,
            'day_of_week' => 3,
        ])->assertCreated();
        $secondId = (int) $second->json('data.id');

        // 5. Updating second entry to use teacher1 (who is busy in first entry) -> teacher conflict (422)
        $this->putJson("/api/v1/timetables/{$secondId}", [
            'teacher_id' => $teacher1->id,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['teacher_id']);

        // 6. Whole-class lesson for Senior 4 succeeds, then scheduling S4-E at same slot conflicts (422)
        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior4->id,
            'stream_id' => null,
            'subject_id' => $math->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p8->id,
            'day_of_week' => 3,
        ])->assertCreated();

        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior4->id,
            'stream_id' => $s4East->id,
            'subject_id' => $eng->id,
            'teacher_id' => $teacher2->id,
            'period_id' => $p8->id,
            'day_of_week' => 3,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['school_class_id']);

        // 7. Scheduling during a break period -> rejected (422)
        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2East->id,
            'subject_id' => $math->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $breakPeriod->id,
            'day_of_week' => 4,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['period_id']);

        // 8. Scheduling on an inactive school day (Sunday = 7) -> rejected (422)
        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2East->id,
            'subject_id' => $math->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p7->id,
            'day_of_week' => 7,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['day_of_week']);

        // 9. Stream belonging to a different class -> rejected (422)
        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s4East->id,
            'subject_id' => $math->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p8->id,
            'day_of_week' => 4,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['stream_id']);

        // 10. Pre-flight check-conflicts endpoint reports both class & teacher conflicts cleanly
        $checkRes = $this->postJson('/api/v1/timetables/check-conflicts', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2East->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p7->id,
            'day_of_week' => 3,
        ])->assertOk()
            ->assertJsonPath('data.has_conflicts', true);

        $conflictTypes = collect($checkRes->json('data.conflicts'))->pluck('type')->all();
        $this->assertContains('class_conflict', $conflictTypes);
        $this->assertContains('teacher_conflict', $conflictTypes);

        // Passing ignore_entry_id clears self-conflict
        $this->postJson('/api/v1/timetables/check-conflicts', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior2->id,
            'stream_id' => $s2East->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p7->id,
            'day_of_week' => 3,
            'ignore_entry_id' => $firstId,
        ])->assertOk()
            ->assertJsonPath('data.has_conflicts', false);
    }

    public function test_role_permissions_and_scoping_for_teachers_and_students(): void
    {
        $year = AcademicYear::current();
        $term = AcademicTerm::current();
        $senior1 = SchoolClass::query()->where('code', 'S1')->firstOrFail();
        $s1East = Stream::query()->where('code', 'S1-E')->firstOrFail();
        $math = Subject::query()->where('code', 'MTH101')->firstOrFail();
        $teacher1 = Teacher::query()->where('employee_number', 'TCH-2026-0001')->firstOrFail();
        $p8 = TimetablePeriod::query()->where('name', 'Period 8')->firstOrFail();

        // Student (Daniel Mukasa in S1-E) sees only S1-E/whole-class S1 entries and cannot create/modify
        $studentUser = User::query()->where('email', 'student@sms.local')->firstOrFail();
        Sanctum::actingAs($studentUser);

        $studentEntries = $this->getJson('/api/v1/timetables')->assertOk()->json('data');
        $this->assertNotEmpty($studentEntries);
        foreach ($studentEntries as $entry) {
            $this->assertSame($senior1->id, $entry['school_class_id']);
            $this->assertTrue($entry['stream_id'] === null || $entry['stream_id'] === $s1East->id);
        }

        $this->postJson('/api/v1/timetables', [
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'school_class_id' => $senior1->id,
            'stream_id' => $s1East->id,
            'subject_id' => $math->id,
            'teacher_id' => $teacher1->id,
            'period_id' => $p8->id,
            'day_of_week' => 5,
        ])->assertStatus(403);

        // Teacher (David Kato) sees own entries on /timetables and cannot create/delete
        $teacherUser = User::query()->where('email', 'teacher@sms.local')->firstOrFail();
        Sanctum::actingAs($teacherUser);

        $teacherEntries = $this->getJson('/api/v1/timetables')->assertOk()->json('data');
        $this->assertNotEmpty($teacherEntries);
        foreach ($teacherEntries as $entry) {
            $this->assertSame($teacher1->id, $entry['teacher_id']);
        }

        $this->getJson("/api/v1/timetables/teacher/{$teacher1->id}")->assertOk();
        $this->postJson('/api/v1/timetables/periods', [
            'name' => 'Unauthorized Period',
            'start_time' => '16:00',
            'end_time' => '16:40',
        ])->assertStatus(403);
    }
}
