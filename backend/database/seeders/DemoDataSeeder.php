<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $today = $now->toDateString();
        $yesterday = $now->copy()->subDay()->toDateString();
        $defaultPassword = Hash::make('Password@123');

        // Ensure core classes (Senior 1..6), streams, and school subjects exist
        $this->call(SchoolCatalogSeeder::class);

        $roleIds = DB::table('roles')->pluck('id', 'name')->map(fn ($id) => (int) $id)->all();

        // 1. USERS & 12. USER_ROLE
        $superAdminId = $this->upsertUser('superadmin@sms.local', [
            'name' => 'Super Administrator',
            'phone' => '+1555000100',
            'password' => $defaultPassword,
            'status' => 'active',
        ], $now);
        $this->attachRole($superAdminId, $roleIds['super_admin'], $superAdminId, $now);

        $schoolAdminId = $this->upsertUser('admin@sms.local', [
            'name' => 'Grace Namono',
            'phone' => '+1555000101',
            'password' => $defaultPassword,
            'status' => 'active',
        ], $now);
        $this->attachRole($schoolAdminId, $roleIds['school_admin'], $superAdminId, $now);

        $bursarId = $this->upsertUser('bursar@sms.local', [
            'name' => 'Samuel Osei',
            'phone' => '+1555000102',
            'password' => $defaultPassword,
            'status' => 'active',
        ], $now);
        $this->attachRole($bursarId, $roleIds['bursar'], $superAdminId, $now);

        $teacherUser1Id = $this->upsertUser('teacher@sms.local', [
            'name' => 'David Kato',
            'phone' => '+1555000103',
            'password' => $defaultPassword,
            'status' => 'active',
        ], $now);
        $this->attachRole($teacherUser1Id, $roleIds['teacher'], $schoolAdminId, $now);
        $this->attachRole($teacherUser1Id, $roleIds['class_teacher'], $schoolAdminId, $now);

        $teacherUser2Id = $this->upsertUser('teacher2@sms.local', [
            'name' => 'Sarah Achieng',
            'phone' => '+1555000104',
            'password' => $defaultPassword,
            'status' => 'active',
        ], $now);
        $this->attachRole($teacherUser2Id, $roleIds['teacher'], $schoolAdminId, $now);

        $studentUser1Id = $this->upsertUser('student@sms.local', [
            'name' => 'Daniel Mukasa',
            'phone' => '+1555000300',
            'password' => $defaultPassword,
            'status' => 'active',
        ], $now);
        $this->attachRole($studentUser1Id, $roleIds['student'], $schoolAdminId, $now);

        $studentUser2Id = $this->upsertUser('faith.mukasa@sms.local', [
            'name' => 'Faith Mukasa',
            'phone' => '+1555000301',
            'password' => $defaultPassword,
            'status' => 'active',
        ], $now);
        $this->attachRole($studentUser2Id, $roleIds['student'], $schoolAdminId, $now);

        $studentUser3Id = $this->upsertUser('brian.okello@sms.local', [
            'name' => 'Brian Okello',
            'phone' => '+1555000302',
            'password' => $defaultPassword,
            'status' => 'active',
        ], $now);
        $this->attachRole($studentUser3Id, $roleIds['student'], $schoolAdminId, $now);

        // Fetch seeded Senior 1..6 classes, streams, subjects, and current academic year
        $classIds = DB::table('classes')->pluck('id', 'code')->map(fn ($id) => (int) $id)->all();
        $streamIds = DB::table('streams')->pluck('id', 'code')->map(fn ($id) => (int) $id)->all();
        $subjectIds = DB::table('subjects')->pluck('id', 'code')->map(fn ($id) => (int) $id)->all();
        $currentAcademicYearId = DB::table('academic_years')->where('is_current', true)->value('id')
            ?? DB::table('academic_years')->value('id');

        $senior1Id = $classIds['S1'];
        $senior2Id = $classIds['S2'];
        $senior3Id = $classIds['S3'];
        $s1EastId = $streamIds['S1-E'];
        $s1WestId = $streamIds['S1-W'];
        $s3EastId = $streamIds['S3-E'];

        $mathId = $subjectIds['MTH101'];
        $engId = $subjectIds['ENG101'];
        $phyId = $subjectIds['PHY101'];
        $chmId = $subjectIds['CHM101'];
        $bioId = $subjectIds['BIO101'];
        $hisId = $subjectIds['HIS101'];
        $geoId = $subjectIds['GEO101'];

        // 17. STAFF (teaching & non_teaching)
        $this->upsertByKey('staff', ['user_id' => $schoolAdminId], [
            'staff_number' => 'STF-2026-0001',
            'staff_category' => 'non_teaching',
            'first_name' => 'Grace',
            'last_name' => 'Namono',
            'gender' => 'female',
            'date_of_birth' => '1984-06-15',
            'phone' => '+1555000101',
            'address' => '18 Ridgeway Road',
            'department' => 'Administration',
            'designation' => 'Principal',
            'qualification' => 'M.Ed Leadership',
            'employment_type' => 'full_time',
            'hire_date' => '2022-01-10',
            'salary' => '2500.00',
            'status' => 'active',
        ], $now);

        $this->upsertByKey('staff', ['user_id' => $bursarId], [
            'staff_number' => 'STF-2026-0002',
            'staff_category' => 'non_teaching',
            'first_name' => 'Samuel',
            'last_name' => 'Osei',
            'gender' => 'male',
            'date_of_birth' => '1986-11-03',
            'phone' => '+1555000102',
            'address' => '7 Market Lane',
            'department' => 'Finance',
            'designation' => 'School Bursar',
            'qualification' => 'CPA / B.Com',
            'employment_type' => 'full_time',
            'hire_date' => '2023-06-01',
            'salary' => '1600.00',
            'status' => 'active',
        ], $now);

        $this->upsertByKey('staff', ['user_id' => $teacherUser1Id], [
            'staff_number' => 'STF-2026-0003',
            'staff_category' => 'teaching',
            'first_name' => 'David',
            'last_name' => 'Kato',
            'gender' => 'male',
            'date_of_birth' => '1988-04-19',
            'phone' => '+1555000103',
            'address' => '12 Acacia Close',
            'department' => 'Sciences',
            'designation' => 'Senior Mathematics & Physics Teacher',
            'qualification' => 'B.Sc Education',
            'employment_type' => 'full_time',
            'hire_date' => '2023-02-01',
            'salary' => '1400.00',
            'status' => 'active',
        ], $now);

        $this->upsertByKey('staff', ['user_id' => $teacherUser2Id], [
            'staff_number' => 'STF-2026-0004',
            'staff_category' => 'teaching',
            'first_name' => 'Sarah',
            'last_name' => 'Achieng',
            'gender' => 'female',
            'date_of_birth' => '1991-08-27',
            'phone' => '+1555000104',
            'address' => '45 Cedar Street',
            'department' => 'Languages',
            'designation' => 'English & History Teacher',
            'qualification' => 'B.A Education',
            'employment_type' => 'full_time',
            'hire_date' => '2024-01-15',
            'salary' => '1350.00',
            'status' => 'active',
        ], $now);

        // 3. TEACHERS
        $teacher1Id = $this->upsertByKey('teachers', ['user_id' => $teacherUser1Id], [
            'employee_number' => 'TCH-2026-0001',
            'first_name' => 'David',
            'last_name' => 'Kato',
            'gender' => 'male',
            'date_of_birth' => '1988-04-19',
            'phone' => '+1555000103',
            'email' => 'teacher@sms.local',
            'address' => '12 Acacia Close',
            'department' => 'Sciences',
            'specialization' => 'Mathematics, Physics & Chemistry',
            'qualification' => 'B.Sc Education',
            'employment_type' => 'full_time',
            'hire_date' => '2023-02-01',
            'salary' => '1400.00',
            'status' => 'active',
        ], $now);

        $teacher2Id = $this->upsertByKey('teachers', ['user_id' => $teacherUser2Id], [
            'employee_number' => 'TCH-2026-0002',
            'first_name' => 'Sarah',
            'last_name' => 'Achieng',
            'gender' => 'female',
            'date_of_birth' => '1991-08-27',
            'phone' => '+1555000104',
            'email' => 'teacher2@sms.local',
            'address' => '45 Cedar Street',
            'department' => 'Languages',
            'specialization' => 'English, History & Geography',
            'qualification' => 'B.A Education',
            'employment_type' => 'full_time',
            'hire_date' => '2024-01-15',
            'salary' => '1350.00',
            'status' => 'active',
        ], $now);

        // 2. STUDENTS (one-to-many from streams & attached to academic year)
        $student1Id = $this->upsertByKey('students', ['admission_number' => 'SMS-2026-0001'], [
            'user_id' => $studentUser1Id,
            'stream_id' => $s1EastId,
            'academic_year_id' => $currentAcademicYearId,
            'first_name' => 'Daniel',
            'middle_name' => null,
            'last_name' => 'Mukasa',
            'gender' => 'male',
            'date_of_birth' => '2012-05-12',
            'nationality' => 'Ugandan',
            'email' => 'student@sms.local',
            'phone' => '+1555000300',
            'address' => 'Plot 14 Maple Avenue',
            'guardian_name' => 'Mary Mukasa',
            'guardian_phone' => '+1555000200',
            'guardian_email' => 'mary.mukasa@sms.local',
            'guardian_relationship' => 'mother',
            'enrollment_date' => '2026-02-02',
            'status' => 'active',
        ], $now);

        $student2Id = $this->upsertByKey('students', ['admission_number' => 'SMS-2026-0002'], [
            'user_id' => $studentUser2Id,
            'stream_id' => $s3EastId,
            'academic_year_id' => $currentAcademicYearId,
            'first_name' => 'Faith',
            'middle_name' => null,
            'last_name' => 'Mukasa',
            'gender' => 'female',
            'date_of_birth' => '2010-09-21',
            'nationality' => 'Ugandan',
            'email' => 'faith.mukasa@sms.local',
            'phone' => '+1555000301',
            'address' => 'Plot 14 Maple Avenue',
            'guardian_name' => 'Mary Mukasa',
            'guardian_phone' => '+1555000200',
            'guardian_email' => 'mary.mukasa@sms.local',
            'guardian_relationship' => 'mother',
            'enrollment_date' => '2026-02-02',
            'status' => 'active',
        ], $now);

        $student3Id = $this->upsertByKey('students', ['admission_number' => 'SMS-2026-0003'], [
            'user_id' => $studentUser3Id,
            'stream_id' => $s1WestId,
            'academic_year_id' => $currentAcademicYearId,
            'first_name' => 'Brian',
            'middle_name' => null,
            'last_name' => 'Okello',
            'gender' => 'male',
            'date_of_birth' => '2012-03-04',
            'nationality' => 'Ugandan',
            'email' => 'brian.okello@sms.local',
            'phone' => '+1555000302',
            'address' => '22 Hillcrest Road',
            'guardian_name' => 'Peter Okello',
            'guardian_phone' => '+1555000205',
            'guardian_email' => 'peter.okello@sms.local',
            'guardian_relationship' => 'father',
            'enrollment_date' => '2026-02-03',
            'status' => 'active',
        ], $now);

        // 13. STUDENT_SUBJECT (all 7 core subjects)
        foreach ([$student1Id, $student2Id, $student3Id] as $studentId) {
            foreach ([$mathId, $engId, $phyId, $chmId, $bioId, $hisId, $geoId] as $subjectId) {
                DB::table('student_subject')->updateOrInsert(
                    ['student_id' => $studentId, 'subject_id' => $subjectId],
                    [
                        'academic_year' => '2026',
                        'term' => 'Term 3',
                        'enrolled_at' => '2026-02-02',
                        'status' => 'active',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
            }
        }

        // 14. TEACHER_SUBJECT
        foreach ([$mathId => true, $phyId => false, $chmId => false, $bioId => false] as $subId => $isPrimary) {
            DB::table('teacher_subject')->updateOrInsert(
                ['teacher_id' => $teacher1Id, 'subject_id' => $subId],
                ['is_primary' => $isPrimary, 'assigned_at' => '2026-01-20', 'status' => 'active', 'created_at' => $now, 'updated_at' => $now]
            );
        }
        foreach ([$engId => true, $hisId => false, $geoId => false] as $subId => $isPrimary) {
            DB::table('teacher_subject')->updateOrInsert(
                ['teacher_id' => $teacher2Id, 'subject_id' => $subId],
                ['is_primary' => $isPrimary, 'assigned_at' => '2026-01-20', 'status' => 'active', 'created_at' => $now, 'updated_at' => $now]
            );
        }

        // 15. TEACHER_STREAM
        DB::table('teacher_stream')->updateOrInsert(
            ['teacher_id' => $teacher1Id, 'stream_id' => $s1EastId],
            ['is_class_teacher' => true, 'academic_year' => '2026', 'assigned_at' => '2026-01-20', 'status' => 'active', 'created_at' => $now, 'updated_at' => $now]
        );
        DB::table('teacher_stream')->updateOrInsert(
            ['teacher_id' => $teacher1Id, 'stream_id' => $s3EastId],
            ['is_class_teacher' => false, 'academic_year' => '2026', 'assigned_at' => '2026-01-20', 'status' => 'active', 'created_at' => $now, 'updated_at' => $now]
        );
        DB::table('teacher_stream')->updateOrInsert(
            ['teacher_id' => $teacher2Id, 'stream_id' => $s1EastId],
            ['is_class_teacher' => false, 'academic_year' => '2026', 'assigned_at' => '2026-01-20', 'status' => 'active', 'created_at' => $now, 'updated_at' => $now]
        );
        DB::table('teacher_stream')->updateOrInsert(
            ['teacher_id' => $teacher2Id, 'stream_id' => $s1WestId],
            ['is_class_teacher' => true, 'academic_year' => '2026', 'assigned_at' => '2026-01-20', 'status' => 'active', 'created_at' => $now, 'updated_at' => $now]
        );

        // 7. ADMISSIONS
        $this->upsertByKey('admissions', ['application_number' => 'ADM-2026-0001'], [
            'student_id' => $student1Id,
            'class_id' => $senior1Id,
            'stream_id' => $s1EastId,
            'first_name' => 'Daniel',
            'last_name' => 'Mukasa',
            'gender' => 'male',
            'date_of_birth' => '2012-05-12',
            'email' => 'student@sms.local',
            'phone' => '+1555000300',
            'address' => 'Plot 14 Maple Avenue',
            'previous_school' => 'Greenhill Primary School',
            'guardian_name' => 'Mary Mukasa',
            'guardian_phone' => '+1555000200',
            'guardian_email' => 'mary.mukasa@sms.local',
            'guardian_relationship' => 'mother',
            'academic_year' => '2026',
            'term' => 'Term 1',
            'application_date' => '2026-01-12',
            'admission_date' => '2026-02-02',
            'status' => 'enrolled',
            'remarks' => 'Verified PLE pass slip and birth certificate.',
            'processed_by' => $schoolAdminId,
        ], $now);

        $this->upsertByKey('admissions', ['application_number' => 'ADM-2026-0002'], [
            'student_id' => $student2Id,
            'class_id' => $senior3Id,
            'stream_id' => $s3EastId,
            'first_name' => 'Faith',
            'last_name' => 'Mukasa',
            'gender' => 'female',
            'date_of_birth' => '2010-09-21',
            'email' => 'faith.mukasa@sms.local',
            'phone' => '+1555000301',
            'address' => 'Plot 14 Maple Avenue',
            'previous_school' => 'Greenhill High School',
            'guardian_name' => 'Mary Mukasa',
            'guardian_phone' => '+1555000200',
            'guardian_email' => 'mary.mukasa@sms.local',
            'guardian_relationship' => 'mother',
            'academic_year' => '2026',
            'term' => 'Term 1',
            'application_date' => '2026-01-14',
            'admission_date' => '2026-02-02',
            'status' => 'enrolled',
            'remarks' => 'Admitted on academic merit.',
            'processed_by' => $schoolAdminId,
        ], $now);

        $this->upsertByKey('admissions', ['application_number' => 'ADM-2026-0003'], [
            'student_id' => $student3Id,
            'class_id' => $senior1Id,
            'stream_id' => $s1WestId,
            'first_name' => 'Brian',
            'last_name' => 'Okello',
            'gender' => 'male',
            'date_of_birth' => '2012-03-04',
            'email' => 'brian.okello@sms.local',
            'phone' => '+1555000302',
            'address' => '22 Hillcrest Road',
            'previous_school' => 'Hillcrest Primary School',
            'guardian_name' => 'Peter Okello',
            'guardian_phone' => '+1555000205',
            'guardian_email' => 'peter.okello@sms.local',
            'guardian_relationship' => 'father',
            'academic_year' => '2026',
            'term' => 'Term 1',
            'application_date' => '2026-01-18',
            'admission_date' => '2026-02-03',
            'status' => 'enrolled',
            'remarks' => 'Completed admission interview.',
            'processed_by' => $schoolAdminId,
        ], $now);

        $this->upsertByKey('admissions', ['application_number' => 'ADM-2026-0004'], [
            'student_id' => null,
            'class_id' => $senior2Id,
            'stream_id' => null,
            'first_name' => 'Esther',
            'last_name' => 'Nambi',
            'gender' => 'female',
            'date_of_birth' => '2011-11-08',
            'email' => null,
            'phone' => null,
            'address' => '9 Lakeview Drive',
            'previous_school' => 'St. Mary Secondary School',
            'guardian_name' => 'Joseph Nambi',
            'guardian_phone' => '+1555000210',
            'guardian_email' => 'joseph.nambi@sms.local',
            'guardian_relationship' => 'father',
            'academic_year' => '2026',
            'term' => 'Term 3',
            'application_date' => $today,
            'admission_date' => null,
            'status' => 'pending',
            'remarks' => 'Awaiting transfer letter review.',
            'processed_by' => null,
        ], $now);

        // 8. FEES (strict one-to-one with students)
        $this->upsertByKey('fees', ['student_id' => $student1Id], [
            'fee_reference' => 'FEE-2026-0001',
            'academic_year' => '2026',
            'term' => 'Term 3',
            'description' => 'Senior 1 Term 3 Tuition & Lab Fees',
            'total_amount' => '450.00',
            'discount' => '0.00',
            'amount_paid' => '300.00',
            'balance' => '150.00',
            'currency' => 'USD',
            'due_date' => '2026-10-15',
            'last_payment_date' => '2026-09-20',
            'last_payment_method' => 'bank_transfer',
            'last_receipt_number' => 'RCP-2026-00001',
            'status' => 'partial',
            'notes' => 'First installment received by Bursar.',
            'updated_by' => $bursarId,
        ], $now);

        $this->upsertByKey('fees', ['student_id' => $student2Id], [
            'fee_reference' => 'FEE-2026-0002',
            'academic_year' => '2026',
            'term' => 'Term 3',
            'description' => 'Senior 3 Term 3 Tuition & Lab Fees',
            'total_amount' => '650.00',
            'discount' => '50.00',
            'amount_paid' => '600.00',
            'balance' => '0.00',
            'currency' => 'USD',
            'due_date' => '2026-10-15',
            'last_payment_date' => '2026-09-18',
            'last_payment_method' => 'mobile_money',
            'last_receipt_number' => 'RCP-2026-00002',
            'status' => 'paid',
            'notes' => 'Sibling discount applied; settled in full.',
            'updated_by' => $bursarId,
        ], $now);

        $this->upsertByKey('fees', ['student_id' => $student3Id], [
            'fee_reference' => 'FEE-2026-0003',
            'academic_year' => '2026',
            'term' => 'Term 3',
            'description' => 'Senior 1 Term 3 Tuition & Lab Fees',
            'total_amount' => '450.00',
            'discount' => '0.00',
            'amount_paid' => '0.00',
            'balance' => '450.00',
            'currency' => 'USD',
            'due_date' => '2026-10-15',
            'last_payment_date' => null,
            'last_payment_method' => null,
            'last_receipt_number' => null,
            'status' => 'unpaid',
            'notes' => 'Awaiting payment.',
            'updated_by' => $bursarId,
        ], $now);

        // 9. ATTENDANCE (one-to-many from users)
        $attendanceRows = [
            [
                'user_id' => $studentUser1Id,
                'stream_id' => $s1EastId,
                'subject_id' => $mathId,
                'attendance_date' => $yesterday,
                'session' => 'full_day',
                'check_in_time' => '07:50:00',
                'check_out_time' => '16:00:00',
                'status' => 'present',
                'remarks' => null,
                'recorded_by' => $teacherUser1Id,
            ],
            [
                'user_id' => $studentUser1Id,
                'stream_id' => $s1EastId,
                'subject_id' => $phyId,
                'attendance_date' => $today,
                'session' => 'full_day',
                'check_in_time' => '07:55:00',
                'check_out_time' => null,
                'status' => 'present',
                'remarks' => null,
                'recorded_by' => $teacherUser1Id,
            ],
            [
                'user_id' => $studentUser2Id,
                'stream_id' => $s3EastId,
                'subject_id' => $chmId,
                'attendance_date' => $today,
                'session' => 'full_day',
                'check_in_time' => '07:45:00',
                'check_out_time' => null,
                'status' => 'present',
                'remarks' => null,
                'recorded_by' => $teacherUser1Id,
            ],
            [
                'user_id' => $studentUser3Id,
                'stream_id' => $s1WestId,
                'subject_id' => $engId,
                'attendance_date' => $today,
                'session' => 'full_day',
                'check_in_time' => '08:15:00',
                'check_out_time' => null,
                'status' => 'late',
                'remarks' => 'Arrived 15 minutes after assembly.',
                'recorded_by' => $teacherUser2Id,
            ],
            [
                'user_id' => $teacherUser1Id,
                'stream_id' => null,
                'subject_id' => null,
                'attendance_date' => $today,
                'session' => 'full_day',
                'check_in_time' => '07:30:00',
                'check_out_time' => null,
                'status' => 'present',
                'remarks' => 'Staff check-in.',
                'recorded_by' => $schoolAdminId,
            ],
        ];

        foreach ($attendanceRows as $row) {
            DB::table('attendance')->updateOrInsert(
                [
                    'user_id' => $row['user_id'],
                    'attendance_date' => $row['attendance_date'],
                    'session' => $row['session'],
                ],
                array_merge($row, ['created_at' => $now, 'updated_at' => $now])
            );
        }

        // 18. EXAMS & EXAM RESULTS (sample data for examinations, report cards, performance, and history)
        $thirdTermId = DB::table('academic_terms')
            ->where('academic_year_id', $currentAcademicYearId)
            ->where('term_number', 3)
            ->value('id');
        $defaultScaleId = DB::table('grading_scales')->where('is_default', true)->value('id')
            ?? DB::table('grading_scales')->value('id');

        if ($currentAcademicYearId && $thirdTermId && $defaultScaleId) {
            $examId = $this->upsertByKey('exams', ['name' => 'End of Third Term Examinations 2026'], [
                'academic_year_id' => $currentAcademicYearId,
                'academic_term_id' => $thirdTermId,
                'grading_scale_id' => $defaultScaleId,
                'start_date' => '2026-11-23',
                'end_date' => '2026-12-04',
                'status' => 'published',
                'description' => 'End of year summative examinations across core secondary subjects.',
            ], $now);

            $sampleMarks = [
                // Daniel Mukasa (Senior 1)
                [$student1Id, $senior1Id, $mathId, 86, 'A', 5.0, 'Excellent'],
                [$student1Id, $senior1Id, $engId, 78, 'B', 4.0, 'Very Good'],
                [$student1Id, $senior1Id, $phyId, 82, 'A', 5.0, 'Excellent'],
                [$student1Id, $senior1Id, $chmId, 74, 'B', 4.0, 'Very Good'],
                [$student1Id, $senior1Id, $bioId, 68, 'C', 3.0, 'Good'],
                // Brian Okello (Senior 1)
                [$student3Id, $senior1Id, $mathId, 72, 'B', 4.0, 'Very Good'],
                [$student3Id, $senior1Id, $engId, 65, 'C', 3.0, 'Good'],
                [$student3Id, $senior1Id, $phyId, 58, 'D', 2.0, 'Fair'],
                [$student3Id, $senior1Id, $chmId, 46, 'E', 1.0, 'Needs Improvement'],
                [$student3Id, $senior1Id, $bioId, 62, 'C', 3.0, 'Good'],
                // Faith Mukasa (Senior 3)
                [$student2Id, $senior3Id, $mathId, 91, 'A', 5.0, 'Excellent'],
                [$student2Id, $senior3Id, $engId, 84, 'A', 5.0, 'Excellent'],
                [$student2Id, $senior3Id, $phyId, 88, 'A', 5.0, 'Excellent'],
                [$student2Id, $senior3Id, $chmId, 79, 'B', 4.0, 'Very Good'],
                [$student2Id, $senior3Id, $bioId, 85, 'A', 5.0, 'Excellent'],
            ];

            foreach ($sampleMarks as [$sId, $cId, $subId, $score, $grade, $pts, $remark]) {
                DB::table('exam_results')->updateOrInsert(
                    [
                        'examination_id' => $examId,
                        'student_id' => $sId,
                        'subject_id' => $subId,
                    ],
                    [
                        'school_class_id' => $cId,
                        'marks' => number_format($score, 2, '.', ''),
                        'max_marks' => '100.00',
                        'percentage' => number_format($score, 2, '.', ''),
                        'grade' => $grade,
                        'points' => number_format($pts, 2, '.', ''),
                        'remark' => $remark,
                        'recorded_by' => $teacherUser1Id,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
            }
        }
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function upsertUser(string $email, array $attributes, mixed $now): int
    {
        $existing = DB::table('users')->where('email', $email)->first();
        if ($existing) {
            DB::table('users')->where('id', $existing->id)->update(array_merge($attributes, ['updated_at' => $now]));

            return (int) $existing->id;
        }

        return (int) DB::table('users')->insertGetId(array_merge(
            ['email' => $email],
            $attributes,
            ['created_at' => $now, 'updated_at' => $now]
        ));
    }

    private function attachRole(int $userId, int $roleId, ?int $assignedBy, mixed $now): void
    {
        DB::table('user_role')->updateOrInsert(
            ['user_id' => $userId, 'role_id' => $roleId],
            [
                'assigned_by' => $assignedBy,
                'assigned_at' => $now,
                'created_at' => $now,
                'updated_at' => $now,
            ]
        );
    }

    /**
     * @param  array<string, mixed>  $key
     * @param  array<string, mixed>  $attributes
     */
    private function upsertByKey(string $table, array $key, array $attributes, mixed $now): int
    {
        $existing = DB::table($table)->where($key)->first();
        if ($existing) {
            DB::table($table)->where('id', $existing->id)->update(array_merge($attributes, ['updated_at' => $now]));

            return (int) $existing->id;
        }

        return (int) DB::table($table)->insertGetId(array_merge(
            $key,
            $attributes,
            ['created_at' => $now, 'updated_at' => $now]
        ));
    }
}
