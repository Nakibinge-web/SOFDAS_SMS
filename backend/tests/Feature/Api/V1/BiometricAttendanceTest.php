<?php

namespace Tests\Feature\Api\V1;

use App\Models\Attendance;
use App\Models\BiometricData;
use App\Models\Staff;
use App\Models\Stream;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SchoolCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BiometricAttendanceTest extends TestCase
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

    public function test_biometrics_portal_stores_blob_in_biometric_data_for_students_teaching_and_non_teaching_staff(): void
    {
        $this->actingAsAdmin();

        $student = Student::query()->where('admission_number', 'SMS-2026-0003')->firstOrFail();
        $teachingStaff = Staff::query()->where('staff_number', 'STF-2026-0004')->firstOrFail();
        $nonTeachingStaff = Staff::query()->where('staff_number', 'STF-2026-0001')->firstOrFail();

        // 1. Enroll Student using raw binary uploaded file -> stored as BLOB in biometric_data
        $rawStudentBytes = "FMR\x00 20\x00".random_bytes(96);
        $uploadFile = UploadedFile::fake()->createWithContent('brian_thumb.fpt', $rawStudentBytes);

        $stuRes = $this->post('/api/v1/biometrics', [
            'student_id' => $student->id,
            'finger_label' => 'right_thumb',
            'template_file' => $uploadFile,
            'device_id' => 'GATE-SCANNER-01',
            'quality_score' => 97,
        ], ['Accept' => 'application/json']);

        $stuRes->assertCreated()
            ->assertJsonPath('data.person_type', 'student')
            ->assertJsonPath('data.person_category', 'student')
            ->assertJsonPath('data.student_id', $student->id)
            ->assertJsonPath('data.staff_id', null)
            ->assertJsonPath('data.template_size', strlen($rawStudentBytes))
            ->assertJsonPath('data.has_blob', true);

        $studentBioId = (int) $stuRes->json('data.id');

        // Verify raw BLOB download returns byte-for-byte identical binary payload
        $blobDownload = $this->get("/api/v1/biometrics/{$studentBioId}/blob")->assertOk();
        $this->assertSame($rawStudentBytes, $blobDownload->getContent());

        // 2. Enroll Teaching Staff via base64 BLOB payload
        $teachingBytes = "FMR\x00 20\x00".random_bytes(80);
        $this->postJson('/api/v1/biometrics', [
            'staff_id' => $teachingStaff->id,
            'finger_label' => 'right_thumb',
            'template_base64' => base64_encode($teachingBytes),
            'device_id' => 'STAFF-SCANNER-02',
            'quality_score' => 95,
        ])->assertCreated()
            ->assertJsonPath('data.person_type', 'staff')
            ->assertJsonPath('data.person_category', 'teaching_staff')
            ->assertJsonPath('data.staff_id', $teachingStaff->id);

        // 3. Enroll Non-Teaching Staff via base64 BLOB payload
        $nonTeachingBytes = "FMR\x00 20\x00".random_bytes(80);
        $this->postJson('/api/v1/biometrics', [
            'staff_id' => $nonTeachingStaff->id,
            'finger_label' => 'right_thumb',
            'template_base64' => base64_encode($nonTeachingBytes),
            'device_id' => 'ADMIN-SCANNER-03',
            'quality_score' => 93,
        ])->assertCreated()
            ->assertJsonPath('data.person_type', 'staff')
            ->assertJsonPath('data.person_category', 'non_teaching_staff')
            ->assertJsonPath('data.staff_id', $nonTeachingStaff->id);

        // 4. Duplicate BLOB for another person is rejected (422)
        $this->postJson('/api/v1/biometrics', [
            'staff_id' => $nonTeachingStaff->id,
            'finger_label' => 'left_thumb',
            'template_base64' => base64_encode($teachingBytes),
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['template_base64']);

        // 5. Specifying both student_id and staff_id is rejected (422)
        $this->postJson('/api/v1/biometrics', [
            'student_id' => $student->id,
            'staff_id' => $teachingStaff->id,
            'finger_label' => 'left_thumb',
            'template_base64' => base64_encode(random_bytes(64)),
        ])->assertStatus(422);

        // 6. Portal summary & candidates endpoints succeed
        $this->getJson('/api/v1/biometrics/summary')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'total_templates',
                    'students_enrolled',
                    'teaching_staff_enrolled',
                    'non_teaching_staff_enrolled',
                    'total_blob_bytes',
                ],
            ]);

        $this->getJson('/api/v1/biometrics/candidates')
            ->assertOk()
            ->assertJsonStructure(['data' => ['students', 'staff', 'finger_labels']]);
    }

    public function test_fingerprint_scan_records_came_in_then_gone_out_before_midnight_and_blocks_third_scan(): void
    {
        $this->actingAsAdmin();

        $student = Student::query()->where('admission_number', 'SMS-2026-0003')->firstOrFail();
        $rawTemplate = "FMR\x00 20\x00".random_bytes(96);
        $templateB64 = base64_encode($rawTemplate);

        $this->postJson('/api/v1/biometrics', [
            'student_id' => $student->id,
            'finger_label' => 'right_thumb',
            'template_base64' => $templateB64,
            'device_id' => 'GATE-01',
        ])->assertCreated();

        // 1st thumb scan at 7:00 AM -> Came In
        $scanIn = $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => $templateB64,
            'device_id' => 'GATE-01',
            'scanned_at' => '2027-01-10 07:00:00',
        ]);

        $scanIn->assertCreated()
            ->assertJsonPath('data.action', 'came_in')
            ->assertJsonPath('data.action_label', 'Came In')
            ->assertJsonPath('data.attendance.attendance_date', '2027-01-10')
            ->assertJsonPath('data.attendance.check_in_time', '07:00:00')
            ->assertJsonPath('data.attendance.check_out_time', null)
            ->assertJsonPath('data.attendance.biometric_state', 'came_in')
            ->assertJsonPath('data.attendance.source', 'biometric');

        // 2nd thumb scan before 12:00 AM (at 11:55 PM) -> Gone Out
        $scanOut = $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => $templateB64,
            'device_id' => 'GATE-01',
            'scanned_at' => '2027-01-10 23:55:00',
        ]);

        $scanOut->assertOk()
            ->assertJsonPath('data.action', 'gone_out')
            ->assertJsonPath('data.action_label', 'Gone Out')
            ->assertJsonPath('data.attendance.check_in_time', '07:00:00')
            ->assertJsonPath('data.attendance.check_out_time', '23:55:00')
            ->assertJsonPath('data.attendance.biometric_state', 'gone_out');

        // 3rd thumb scan on the same day before 12:00 AM -> rejected with clear reset notice
        $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => $templateB64,
            'device_id' => 'GATE-01',
            'scanned_at' => '2027-01-10 23:58:00',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['fingerprint']);
    }

    public function test_system_resets_at_12am_so_forgotten_checkout_records_next_day_7am_as_came_in(): void
    {
        $this->actingAsAdmin();

        $staff = Staff::query()->where('staff_number', 'STF-2026-0001')->firstOrFail(); // Non-teaching staff
        $rawTemplate = "FMR\x00 20\x00".random_bytes(88);
        $templateB64 = base64_encode($rawTemplate);

        $this->postJson('/api/v1/biometrics', [
            'staff_id' => $staff->id,
            'finger_label' => 'right_thumb',
            'template_base64' => $templateB64,
            'device_id' => 'ADMIN-FP-01',
        ])->assertCreated();

        // Day 1 at 7:00 AM -> Came In (person FORGETS to scan out before 12:00 AM)
        $day1 = $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => $templateB64,
            'device_id' => 'ADMIN-FP-01',
            'scanned_at' => '2027-01-12 07:00:00',
        ])->assertCreated()
            ->assertJsonPath('data.action', 'came_in');

        $day1AttendanceId = (int) $day1->json('data.attendance.id');

        // Day 2 at 7:00 AM (after 12:00 AM midnight reset) -> Must record as Came In!
        $day2In = $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => $templateB64,
            'device_id' => 'ADMIN-FP-01',
            'scanned_at' => '2027-01-13 07:00:00',
        ]);

        $day2In->assertCreated()
            ->assertJsonPath('data.action', 'came_in')
            ->assertJsonPath('data.action_label', 'Came In')
            ->assertJsonPath('data.reset_previous_day_count', 1)
            ->assertJsonPath('data.attendance.attendance_date', '2027-01-13')
            ->assertJsonPath('data.attendance.check_in_time', '07:00:00')
            ->assertJsonPath('data.attendance.check_out_time', null)
            ->assertJsonPath('data.attendance.biometric_state', 'came_in');

        // Confirm Day 1's missed check-out record was automatically closed at 12:00 AM
        $day1Record = Attendance::query()->findOrFail($day1AttendanceId);
        $this->assertSame(Attendance::STATE_AUTO_RESET, $day1Record->biometric_state);
        $this->assertNull($day1Record->check_out_time);
        $this->assertSame('2027-01-13 00:00:00', $day1Record->auto_reset_at?->format('Y-m-d H:i:s'));

        // Day 2 at 4:30 PM -> Gone Out
        $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => $templateB64,
            'device_id' => 'ADMIN-FP-01',
            'scanned_at' => '2027-01-13 16:30:00',
        ])->assertOk()
            ->assertJsonPath('data.action', 'gone_out')
            ->assertJsonPath('data.attendance.check_out_time', '16:30:00');

        // Artisan midnight reset command runs cleanly
        $this->artisan('attendance:reset-biometric-midnight')->assertExitCode(0);
    }

    public function test_student_without_user_account_can_record_biometric_attendance_and_unmatched_or_suspended_fails(): void
    {
        $this->actingAsAdmin();

        $stream = Stream::query()->firstOrFail();
        $studentNoAccount = Student::query()->create([
            'user_id' => null,
            'stream_id' => $stream->id,
            'admission_number' => 'SMS-2026-9999',
            'first_name' => 'Noel',
            'last_name' => 'Wasswa',
            'gender' => 'male',
            'date_of_birth' => '2012-02-14',
            'enrollment_date' => '2026-02-02',
            'status' => 'active',
        ]);

        $rawTemplate = "FMR\x00 20\x00".random_bytes(80);
        $templateB64 = base64_encode($rawTemplate);

        $enroll = $this->postJson('/api/v1/biometrics', [
            'student_id' => $studentNoAccount->id,
            'finger_label' => 'right_thumb',
            'template_base64' => $templateB64,
        ])->assertCreated();

        $bioId = (int) $enroll->json('data.id');

        // Student without user_id scans in and out cleanly
        $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => $templateB64,
            'scanned_at' => '2026-12-29 07:15:00',
        ])->assertCreated()
            ->assertJsonPath('data.action', 'came_in')
            ->assertJsonPath('data.attendance.student_id', $studentNoAccount->id)
            ->assertJsonPath('data.attendance.person_name', 'Noel Wasswa');

        // Unrecognized fingerprint template -> 422
        $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => base64_encode("FMR\x00 20\x00".random_bytes(80)),
            'scanned_at' => '2026-12-29 07:20:00',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['fingerprint']);

        // Suspend biometric record -> subsequent scan rejected (422)
        $this->patchJson("/api/v1/biometrics/{$bioId}/status", ['status' => 'suspended'])
            ->assertOk()
            ->assertJsonPath('data.status', 'suspended');

        $this->postJson('/api/v1/attendance/biometric/scan', [
            'template_base64' => $templateB64,
            'scanned_at' => '2026-12-29 16:00:00',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['fingerprint']);

        // Live board endpoint returns structured summary & logs
        $this->getJson('/api/v1/attendance/biometric/live?date=2026-12-29')
            ->assertOk()
            ->assertJsonStructure([
                'data' => ['date', 'next_reset_at', 'counts' => ['came_in', 'gone_out', 'total'], 'entries', 'recent_logs'],
            ]);
    }
}
