<?php

namespace Tests\Feature\Api\V1;

use App\Models\Employee;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SchoolCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EmployeeManagementTest extends TestCase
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

    public function test_admin_can_create_employees_with_nullable_tin_and_without_creating_system_users(): void
    {
        $this->actingAsAdmin();

        $initialUserCount = User::withTrashed()->count();

        // 1. Full-time employee WITH TIN and full personal info
        $resWithTin = $this->postJson('/api/v1/employees', [
            'first_name' => 'Samuel',
            'middle_name' => 'Peter',
            'last_name' => 'Kiggundu',
            'gender' => 'male',
            'date_of_birth' => '1987-04-12',
            'national_id' => 'CM87012109988Z',
            'nationality' => 'Ugandan',
            'marital_status' => 'married',
            'phone' => '+256772900001',
            'email' => 'samuel.kiggundu@example.com',
            'address' => 'Plot 12 Gayaza Road',
            'emergency_contact_name' => 'Ruth Kiggundu',
            'emergency_contact_phone' => '+256772900002',
            'emergency_contact_relationship' => 'Spouse',
            'tin' => '1099887766',
            'employee_type' => 'lab_technician',
            'department' => 'Sciences',
            'job_title' => 'Senior Chemistry Lab Technician',
            'qualification' => 'Diploma in Laboratory Technology',
            'employment_type' => 'full_time',
            'salary' => 560000.50,
            'salary_currency' => 'UGX',
            'pay_frequency' => 'monthly',
            'hire_date' => '2026-02-01',
            'status' => 'active',
        ]);

        $resWithTin->assertCreated()
            ->assertJsonPath('data.full_name', 'Samuel Peter Kiggundu')
            ->assertJsonPath('data.tin', '1099887766')
            ->assertJsonPath('data.employee_type', 'lab_technician')
            ->assertJsonPath('data.employment_type', 'full_time')
            ->assertJsonPath('data.salary', '560000.50')
            ->assertJsonPath('data.salary_currency', 'UGX');

        // 2. Part-time employee with NULL TIN
        $resNoTin1 = $this->postJson('/api/v1/employees', [
            'first_name' => 'Lydia',
            'last_name' => 'Namazzi',
            'phone' => '+256701900010',
            'tin' => null,
            'employee_type' => 'cleaner',
            'department' => 'Facilities',
            'employment_type' => 'part_time',
            'salary' => 250,
        ]);

        $resNoTin1->assertCreated()
            ->assertJsonPath('data.tin', null)
            ->assertJsonPath('data.employment_type', 'part_time')
            ->assertJsonPath('data.salary', '250.00')
            ->assertJsonPath('data.salary_currency', 'UGX');

        // 3. Another employee with empty string TIN -> normalized to NULL (no unique collision)
        $resNoTin2 = $this->postJson('/api/v1/employees', [
            'first_name' => 'Isaac',
            'last_name' => 'Wanyama',
            'tin' => '   ',
            'employee_type' => 'maintenance',
            'employment_type' => 'part_time',
            'salary' => 310,
        ]);

        $resNoTin2->assertCreated()
            ->assertJsonPath('data.tin', null);

        // 4. Duplicate non-null TIN is rejected with 422
        $this->postJson('/api/v1/employees', [
            'first_name' => 'Duplicate',
            'last_name' => 'Tin',
            'tin' => '1099887766',
            'employee_type' => 'security',
            'employment_type' => 'full_time',
            'salary' => 300,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['tin']);

        // 5. Employment type must be strictly full_time or part_time
        $this->postJson('/api/v1/employees', [
            'first_name' => 'Invalid',
            'last_name' => 'Schedule',
            'employee_type' => 'driver',
            'employment_type' => 'contractor',
            'salary' => 400,
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['employment_type']);

        // 6. Verify ZERO system users were created for any employee
        $this->assertSame($initialUserCount, User::withTrashed()->count());
        $this->assertDatabaseMissing('users', ['email' => 'samuel.kiggundu@example.com']);
    }

    public function test_admin_can_list_filter_view_update_toggle_summarize_and_delete_employees(): void
    {
        $this->actingAsAdmin();

        $employee = Employee::query()->where('employee_number', 'EMP-2026-0001')->firstOrFail();

        // View individual record
        $this->getJson("/api/v1/employees/{$employee->id}")
            ->assertOk()
            ->assertJsonPath('data.employee_number', 'EMP-2026-0001')
            ->assertJsonPath('data.tin', '1004521890');

        // Filter by part_time
        $partTimeRes = $this->getJson('/api/v1/employees?employment_type=part_time')->assertOk();
        $this->assertNotEmpty($partTimeRes->json('data'));
        foreach ($partTimeRes->json('data') as $row) {
            $this->assertSame('part_time', $row['employment_type']);
        }

        // Filter by has_tin=0 (nullable TIN records)
        $noTinRes = $this->getJson('/api/v1/employees?has_tin=0')->assertOk();
        $this->assertNotEmpty($noTinRes->json('data'));
        foreach ($noTinRes->json('data') as $row) {
            $this->assertNull($row['tin']);
        }

        // Search by TIN
        $this->getJson('/api/v1/employees?search=1004521890')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $employee->id);

        // Update employee (change schedule to part_time, clear TIN to null, update salary)
        $this->putJson("/api/v1/employees/{$employee->id}", [
            'employment_type' => 'part_time',
            'tin' => '',
            'salary' => 480.25,
            'job_title' => 'Night Security Supervisor',
        ])->assertOk()
            ->assertJsonPath('data.employment_type', 'part_time')
            ->assertJsonPath('data.tin', null)
            ->assertJsonPath('data.salary', '480.25')
            ->assertJsonPath('data.job_title', 'Night Security Supervisor');

        // Summary endpoint
        $this->getJson('/api/v1/employees/summary')
            ->assertOk()
            ->assertJsonStructure([
                'data' => [
                    'total_employees',
                    'active_employees',
                    'full_time_count',
                    'part_time_count',
                    'with_tin_count',
                    'without_tin_count',
                    'total_payroll',
                    'by_type',
                ],
            ]);

        // Toggle status active -> inactive -> active
        $this->patchJson("/api/v1/employees/{$employee->id}/toggle-status")
            ->assertOk()
            ->assertJsonPath('data.status', 'inactive');

        // Delete (soft delete)
        $this->deleteJson("/api/v1/employees/{$employee->id}")
            ->assertOk();
        $this->assertSoftDeleted('employees', ['id' => $employee->id]);
    }

    public function test_role_permissions_restrict_employee_directory_access(): void
    {
        // Bursar can view directory & summary (payroll visibility) but cannot create or delete
        $bursar = User::query()->where('email', 'bursar@sms.local')->firstOrFail();
        Sanctum::actingAs($bursar);

        $this->getJson('/api/v1/employees')->assertOk();
        $this->getJson('/api/v1/employees/summary')->assertOk();
        $this->postJson('/api/v1/employees', [
            'first_name' => 'Blocked',
            'last_name' => 'User',
            'employee_type' => 'cleaner',
            'employment_type' => 'full_time',
            'salary' => 200,
        ])->assertStatus(403);

        // Student cannot access employees module
        $student = User::query()->where('email', 'student@sms.local')->firstOrFail();
        Sanctum::actingAs($student);
        $this->getJson('/api/v1/employees')->assertStatus(403);

        // Teacher cannot access employees module
        $teacher = User::query()->where('email', 'teacher@sms.local')->firstOrFail();
        Sanctum::actingAs($teacher);
        $this->getJson('/api/v1/employees')->assertStatus(403);
    }
}
