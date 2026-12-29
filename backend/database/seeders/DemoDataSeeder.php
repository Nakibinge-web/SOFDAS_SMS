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
            'salary' => '2500000.00',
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
            'salary' => '1600000.00',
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
            'salary' => '1400000.00',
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
            'salary' => '1350000.00',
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
            'salary' => '1400000.00',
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
            'salary' => '1350000.00',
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
            'total_amount' => '850000.00',
            'discount' => '0.00',
            'amount_paid' => '550000.00',
            'balance' => '300000.00',
            'currency' => 'UGX',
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
            'total_amount' => '1200000.00',
            'discount' => '100000.00',
            'amount_paid' => '1100000.00',
            'balance' => '0.00',
            'currency' => 'UGX',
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
            'total_amount' => '850000.00',
            'discount' => '0.00',
            'amount_paid' => '0.00',
            'balance' => '850000.00',
            'currency' => 'UGX',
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

        // 19. TIMETABLE ENTRIES (conflict-free demo weekly schedule for Senior 1 & Senior 3)
        if (
            $currentAcademicYearId
            && $thirdTermId
            && DB::getSchemaBuilder()->hasTable('timetable_periods')
            && DB::getSchemaBuilder()->hasTable('timetable_entries')
        ) {
            $periodIds = DB::table('timetable_periods')->pluck('id', 'name')->map(fn ($id) => (int) $id)->all();
            $p1 = $periodIds['Period 1'] ?? null;
            $p2 = $periodIds['Period 2'] ?? null;
            $p3 = $periodIds['Period 3'] ?? null;
            $p4 = $periodIds['Period 4'] ?? null;
            $p5 = $periodIds['Period 5'] ?? null;

            if ($p1 && $p2 && $p3 && $p4 && $p5) {
                $sampleTimetable = [
                    // Monday (1)
                    [$senior1Id, $s1EastId, $mathId, $teacher1Id, $p1, 1, 'Room 101'],
                    [$senior1Id, $s1WestId, $engId, $teacher2Id, $p1, 1, 'Room 102'],
                    [$senior1Id, $s1WestId, $mathId, $teacher1Id, $p2, 1, 'Room 102'],
                    [$senior1Id, $s1EastId, $engId, $teacher2Id, $p2, 1, 'Room 101'],
                    [$senior3Id, $s3EastId, $phyId, $teacher1Id, $p4, 1, 'Physics Lab'],
                    [$senior1Id, $s1EastId, $hisId, $teacher2Id, $p4, 1, 'Room 101'],
                    // Tuesday (2)
                    [$senior1Id, $s1EastId, $phyId, $teacher1Id, $p1, 2, 'Physics Lab'],
                    [$senior3Id, $s3EastId, $engId, $teacher2Id, $p1, 2, 'Room 201'],
                    [$senior3Id, $s3EastId, $mathId, $teacher1Id, $p2, 2, 'Room 201'],
                    [$senior1Id, $s1WestId, $hisId, $teacher2Id, $p2, 2, 'Room 102'],
                    [$senior1Id, $s1EastId, $bioId, $teacher1Id, $p5, 2, 'Biology Lab'],
                    [$senior1Id, $s1WestId, $geoId, $teacher2Id, $p5, 2, 'Room 102'],
                    // Wednesday (3)
                    [$senior3Id, $s3EastId, $chmId, $teacher1Id, $p1, 3, 'Chemistry Lab'],
                    [$senior1Id, $s1EastId, $geoId, $teacher2Id, $p1, 3, 'Room 101'],
                    [$senior1Id, $s1EastId, $chmId, $teacher1Id, $p3, 3, 'Chemistry Lab'],
                    [$senior3Id, $s3EastId, $hisId, $teacher2Id, $p3, 3, 'Room 201'],
                    // Thursday (4)
                    [$senior1Id, $s1WestId, $phyId, $teacher1Id, $p1, 4, 'Physics Lab'],
                    [$senior1Id, $s1EastId, $engId, $teacher2Id, $p1, 4, 'Room 101'],
                    [$senior1Id, $s1EastId, $mathId, $teacher1Id, $p2, 4, 'Room 101'],
                    [$senior3Id, $s3EastId, $geoId, $teacher2Id, $p2, 4, 'Room 201'],
                    // Friday (5)
                    [$senior3Id, $s3EastId, $bioId, $teacher1Id, $p1, 5, 'Biology Lab'],
                    [$senior1Id, $s1WestId, $engId, $teacher2Id, $p1, 5, 'Room 102'],
                    [$senior1Id, $s1WestId, $bioId, $teacher1Id, $p3, 5, 'Biology Lab'],
                    [$senior1Id, $s1EastId, $hisId, $teacher2Id, $p3, 5, 'Room 101'],
                ];

                foreach ($sampleTimetable as [$classId, $streamId, $subId, $tId, $periodId, $dayOfWeek, $room]) {
                    DB::table('timetable_entries')->updateOrInsert(
                        [
                            'academic_year_id' => $currentAcademicYearId,
                            'academic_term_id' => $thirdTermId,
                            'school_class_id' => $classId,
                            'stream_id' => $streamId,
                            'period_id' => $periodId,
                            'day_of_week' => $dayOfWeek,
                        ],
                        [
                            'subject_id' => $subId,
                            'teacher_id' => $tId,
                            'room' => $room,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]
                    );
                }
            }
        }

        // 20. EMPLOYEES (school-wide employee HR directory, not system users)
        if (DB::getSchemaBuilder()->hasTable('employees')) {
            $sampleEmployees = [
                [
                    'employee_number' => 'EMP-2026-0001',
                    'first_name' => 'John',
                    'middle_name' => 'Bosco',
                    'last_name' => 'Ssemwogerere',
                    'gender' => 'male',
                    'date_of_birth' => '1983-03-14',
                    'national_id' => 'CM83014102938A',
                    'nationality' => 'Ugandan',
                    'marital_status' => 'married',
                    'phone' => '+256772110001',
                    'email' => 'john.ssemwogerere@example.com',
                    'address' => 'Plot 4 Ntinda Road',
                    'emergency_contact_name' => 'Rose Ssemwogerere',
                    'emergency_contact_phone' => '+256772110099',
                    'emergency_contact_relationship' => 'Spouse',
                    'tin' => '1004521890',
                    'employee_type' => 'security',
                    'department' => 'Security & Safety',
                    'job_title' => 'Head Security Guard',
                    'qualification' => 'Security Operations Certificate',
                    'employment_type' => 'full_time',
                    'salary' => '650000.00',
                    'salary_currency' => 'UGX',
                    'pay_frequency' => 'monthly',
                    'bank_name' => 'Stanbic Bank',
                    'bank_account_number' => '9030011223344',
                    'hire_date' => '2023-01-15',
                    'status' => 'active',
                    'notes' => 'Day shift supervisor at the main school gate.',
                ],
                [
                    'employee_number' => 'EMP-2026-0002',
                    'first_name' => 'Prossy',
                    'middle_name' => null,
                    'last_name' => 'Nakato',
                    'gender' => 'female',
                    'date_of_birth' => '1990-07-22',
                    'national_id' => 'CF90022104451K',
                    'nationality' => 'Ugandan',
                    'marital_status' => 'single',
                    'phone' => '+256701220002',
                    'email' => 'prossy.nakato@example.com',
                    'address' => '19 Bukoto Street',
                    'emergency_contact_name' => 'Florence Nalwoga',
                    'emergency_contact_phone' => '+256701220088',
                    'emergency_contact_relationship' => 'Sister',
                    'tin' => '1009834122',
                    'employee_type' => 'librarian',
                    'department' => 'Library',
                    'job_title' => 'Chief School Librarian',
                    'qualification' => 'B.Sc Library & Information Science',
                    'employment_type' => 'full_time',
                    'salary' => '1200000.00',
                    'salary_currency' => 'UGX',
                    'pay_frequency' => 'monthly',
                    'bank_name' => 'Centenary Bank',
                    'bank_account_number' => '3100044556677',
                    'hire_date' => '2024-02-01',
                    'status' => 'active',
                    'notes' => 'Manages textbook catalog and reading room.',
                ],
                [
                    'employee_number' => 'EMP-2026-0003',
                    'first_name' => 'Robert',
                    'middle_name' => null,
                    'last_name' => 'Musoke',
                    'gender' => 'male',
                    'date_of_birth' => '1980-11-09',
                    'national_id' => 'CM80009107721G',
                    'nationality' => 'Ugandan',
                    'marital_status' => 'married',
                    'phone' => '+256782330003',
                    'email' => null,
                    'address' => 'Kyaliwajjala Zone B',
                    'emergency_contact_name' => 'Jane Musoke',
                    'emergency_contact_phone' => '+256782330077',
                    'emergency_contact_relationship' => 'Spouse',
                    'tin' => null,
                    'employee_type' => 'driver',
                    'department' => 'Transport',
                    'job_title' => 'Senior School Bus Driver',
                    'qualification' => 'Class CH Commercial Driving Permit',
                    'employment_type' => 'full_time',
                    'salary' => '850000.00',
                    'salary_currency' => 'UGX',
                    'pay_frequency' => 'monthly',
                    'bank_name' => 'DFCU Bank',
                    'bank_account_number' => '0102003344556',
                    'hire_date' => '2022-08-10',
                    'status' => 'active',
                    'notes' => 'Assigned to School Bus Route A.',
                ],
                [
                    'employee_number' => 'EMP-2026-0004',
                    'first_name' => 'Agnes',
                    'middle_name' => null,
                    'last_name' => 'Namukasa',
                    'gender' => 'female',
                    'date_of_birth' => '1992-05-30',
                    'national_id' => 'CF92030109912M',
                    'nationality' => 'Ugandan',
                    'marital_status' => 'married',
                    'phone' => '+256752440004',
                    'email' => 'agnes.namukasa@example.com',
                    'address' => '8 Kisaasi Close',
                    'emergency_contact_name' => 'Samuel Lubega',
                    'emergency_contact_phone' => '+256752440066',
                    'emergency_contact_relationship' => 'Husband',
                    'tin' => '1012349876',
                    'employee_type' => 'nurse',
                    'department' => 'Health & Welfare',
                    'job_title' => 'School Sickbay Nurse',
                    'qualification' => 'Diploma in Comprehensive Nursing',
                    'employment_type' => 'part_time',
                    'salary' => '750000.00',
                    'salary_currency' => 'UGX',
                    'pay_frequency' => 'monthly',
                    'bank_name' => 'Absa Bank',
                    'bank_account_number' => '6005544332',
                    'hire_date' => '2025-01-20',
                    'status' => 'active',
                    'notes' => 'Works Monday, Wednesday, and Friday shifts.',
                ],
                [
                    'employee_number' => 'EMP-2026-0005',
                    'first_name' => 'Moses',
                    'middle_name' => null,
                    'last_name' => 'Opio',
                    'gender' => 'male',
                    'date_of_birth' => '1995-09-12',
                    'national_id' => null,
                    'nationality' => 'Ugandan',
                    'marital_status' => 'single',
                    'phone' => '+256704550005',
                    'email' => null,
                    'address' => 'Bweyogerere Central',
                    'emergency_contact_name' => 'Grace Akello',
                    'emergency_contact_phone' => '+256704550055',
                    'emergency_contact_relationship' => 'Mother',
                    'tin' => null,
                    'employee_type' => 'cleaner',
                    'department' => 'Facilities & Hygiene',
                    'job_title' => 'Compound & Classroom Attendant',
                    'qualification' => 'UCE Certificate',
                    'employment_type' => 'part_time',
                    'salary' => '450000.00',
                    'salary_currency' => 'UGX',
                    'pay_frequency' => 'monthly',
                    'bank_name' => null,
                    'bank_account_number' => null,
                    'hire_date' => '2025-05-05',
                    'status' => 'active',
                    'notes' => 'Morning sanitation schedule.',
                ],
                [
                    'employee_number' => 'EMP-2026-0006',
                    'first_name' => 'Beatrice',
                    'middle_name' => null,
                    'last_name' => 'Nabirye',
                    'gender' => 'female',
                    'date_of_birth' => '1986-12-03',
                    'national_id' => 'CF86003105523T',
                    'nationality' => 'Ugandan',
                    'marital_status' => 'married',
                    'phone' => '+256775660006',
                    'email' => null,
                    'address' => 'Kira Municipality',
                    'emergency_contact_name' => 'Patrick Waiswa',
                    'emergency_contact_phone' => '+256775660044',
                    'emergency_contact_relationship' => 'Brother',
                    'tin' => null,
                    'employee_type' => 'catering',
                    'department' => 'Catering',
                    'job_title' => 'Head Cook',
                    'qualification' => 'Certificate in Institutional Catering',
                    'employment_type' => 'full_time',
                    'salary' => '600000.00',
                    'salary_currency' => 'UGX',
                    'pay_frequency' => 'monthly',
                    'bank_name' => 'Centenary Bank',
                    'bank_account_number' => '3100099887766',
                    'hire_date' => '2023-09-01',
                    'status' => 'active',
                    'notes' => 'Supervises school dining hall meal preparation.',
                ],
            ];

            foreach ($sampleEmployees as $emp) {
                $empNo = $emp['employee_number'];
                unset($emp['employee_number']);
                $this->upsertByKey('employees', ['employee_number' => $empNo], $emp, $now);
            }
        }

        // 21. BIOMETRIC_DATA (BLOB storage linked to students & teaching/non-teaching staff)
        if (DB::getSchemaBuilder()->hasTable('biometric_data')) {
            $staffByNumber = DB::table('staff')->pluck('id', 'staff_number')->map(fn ($id) => (int) $id)->all();

            $biometricSeeds = [
                // Students
                [
                    'match' => ['student_id' => $student1Id, 'finger_label' => 'right_thumb'],
                    'person_type' => 'student',
                    'student_id' => $student1Id,
                    'staff_id' => null,
                    'seed_token' => 'ISO19794-2::SMS-2026-0001::RIGHT_THUMB::DANIEL_MUKASA',
                    'device_id' => 'MAIN-GATE-FP01',
                    'device_user_code' => 'FP-STU-0001',
                    'quality_score' => 96,
                    'notes' => 'Enrolled at student intake desk.',
                ],
                [
                    'match' => ['student_id' => $student2Id, 'finger_label' => 'right_thumb'],
                    'person_type' => 'student',
                    'student_id' => $student2Id,
                    'staff_id' => null,
                    'seed_token' => 'ISO19794-2::SMS-2026-0002::RIGHT_THUMB::FAITH_MUKASA',
                    'device_id' => 'MAIN-GATE-FP01',
                    'device_user_code' => 'FP-STU-0002',
                    'quality_score' => 94,
                    'notes' => 'Enrolled at student intake desk.',
                ],
                // Teaching Staff
                [
                    'match' => ['staff_id' => $staffByNumber['STF-2026-0003'] ?? null, 'finger_label' => 'right_thumb'],
                    'person_type' => 'staff',
                    'student_id' => null,
                    'staff_id' => $staffByNumber['STF-2026-0003'] ?? null,
                    'seed_token' => 'ISO19794-2::STF-2026-0003::RIGHT_THUMB::DAVID_KATO',
                    'device_id' => 'STAFF-ROOM-FP02',
                    'device_user_code' => 'FP-STF-0003',
                    'quality_score' => 98,
                    'notes' => 'Teaching staff right thumb.',
                ],
                // Non-Teaching Staff (Bursar & Principal)
                [
                    'match' => ['staff_id' => $staffByNumber['STF-2026-0002'] ?? null, 'finger_label' => 'right_thumb'],
                    'person_type' => 'staff',
                    'student_id' => null,
                    'staff_id' => $staffByNumber['STF-2026-0002'] ?? null,
                    'seed_token' => 'ISO19794-2::STF-2026-0002::RIGHT_THUMB::SAMUEL_OSEI',
                    'device_id' => 'ADMIN-BLOCK-FP03',
                    'device_user_code' => 'FP-STF-0002',
                    'quality_score' => 95,
                    'notes' => 'Non-teaching staff right thumb.',
                ],
            ];

            foreach ($biometricSeeds as $seed) {
                if ($seed['person_type'] === 'staff' && empty($seed['staff_id'])) {
                    continue;
                }
                // Deterministic binary fingerprint template payload stored as raw BLOB
                $rawBlob = "FMR\x00 20\x00".hash('sha512', $seed['seed_token'], true).hash('sha256', $seed['seed_token'].':MINUTIAE', true);
                $hash = hash('sha256', $rawBlob);

                $existing = DB::table('biometric_data')->where($seed['match'])->first();
                if (! $existing) {
                    DB::table('biometric_data')->insert([
                        'student_id' => $seed['student_id'],
                        'staff_id' => $seed['staff_id'],
                        'person_type' => $seed['person_type'],
                        'finger_label' => $seed['match']['finger_label'],
                        'template_blob' => $rawBlob,
                        'template_hash' => $hash,
                        'template_mime' => 'application/octet-stream',
                        'template_size' => strlen($rawBlob),
                        'device_id' => $seed['device_id'],
                        'device_user_code' => $seed['device_user_code'],
                        'quality_score' => $seed['quality_score'],
                        'status' => 'active',
                        'enrolled_by' => $schoolAdminId,
                        'enrolled_at' => $now,
                        'notes' => $seed['notes'],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }
        }

        // 22. ACADEMIC CALENDAR EVENTS (monthly school activities & special events)
        if (DB::getSchemaBuilder()->hasTable('academic_calendar_events')) {
            $monthStart = $now->copy()->startOfMonth();
            $nextMonth = $now->copy()->addMonthNoOverflow()->startOfMonth();

            $calendarSeeds = [
                [
                    'title' => 'End of Term Report Card Issuance',
                    'description' => 'Class teachers distribute signed end-of-term report cards and discuss academic progress with parents.',
                    'event_date' => $monthStart->copy()->day(min(12, $monthStart->daysInMonth))->toDateString(),
                    'end_date' => null,
                    'start_time' => '08:30:00',
                    'end_time' => '13:00:00',
                    'is_all_day' => false,
                    'event_type' => 'academic',
                    'color' => 'indigo',
                    'location' => 'All Classrooms & Main Hall',
                    'audience' => 'parents',
                    'is_school_closed' => false,
                ],
                [
                    'title' => 'Annual Speech & Prize-Giving Day',
                    'description' => 'Celebration of top-performing students, sports champions, and prefect leadership handover.',
                    'event_date' => $monthStart->copy()->day(min(18, $monthStart->daysInMonth))->toDateString(),
                    'end_date' => null,
                    'start_time' => '09:00:00',
                    'end_time' => '15:30:00',
                    'is_all_day' => false,
                    'event_type' => 'special_event',
                    'color' => 'emerald',
                    'location' => 'School Auditorium',
                    'audience' => 'all',
                    'is_school_closed' => false,
                ],
                [
                    'title' => 'Inter-House Sports & Athletics Gala',
                    'description' => 'Two-day athletics, football, netball, and track events across all school houses.',
                    'event_date' => $monthStart->copy()->day(min(21, $monthStart->daysInMonth))->toDateString(),
                    'end_date' => $monthStart->copy()->day(min(22, $monthStart->daysInMonth))->toDateString(),
                    'start_time' => null,
                    'end_time' => null,
                    'is_all_day' => true,
                    'event_type' => 'sports',
                    'color' => 'amber',
                    'location' => 'Main Sports Grounds',
                    'audience' => 'students',
                    'is_school_closed' => false,
                ],
                [
                    'title' => 'Festive Holiday Break',
                    'description' => 'School closed for the festive holiday period.',
                    'event_date' => $monthStart->copy()->day(min(25, $monthStart->daysInMonth))->toDateString(),
                    'end_date' => $monthStart->copy()->day(min(26, $monthStart->daysInMonth))->toDateString(),
                    'start_time' => null,
                    'end_time' => null,
                    'is_all_day' => true,
                    'event_type' => 'holiday',
                    'color' => 'rose',
                    'location' => 'Campus Closed',
                    'audience' => 'all',
                    'is_school_closed' => true,
                ],
                [
                    'title' => 'Academic Planning & Curriculum Review Meeting',
                    'description' => 'Heads of Department and teaching staff finalize schemes of work and timetables for the new term.',
                    'event_date' => $today,
                    'end_date' => null,
                    'start_time' => '10:00:00',
                    'end_time' => '12:30:00',
                    'is_all_day' => false,
                    'event_type' => 'meeting',
                    'color' => 'violet',
                    'location' => 'Staff Boardroom',
                    'audience' => 'teachers',
                    'is_school_closed' => false,
                ],
                [
                    'title' => 'New Term Student Registration Deadline',
                    'description' => 'Final day for continuing and newly admitted students to complete term registration.',
                    'event_date' => $nextMonth->copy()->day(10)->toDateString(),
                    'end_date' => null,
                    'start_time' => '08:00:00',
                    'end_time' => '17:00:00',
                    'is_all_day' => false,
                    'event_type' => 'deadline',
                    'color' => 'blue',
                    'location' => 'Registrar Office',
                    'audience' => 'all',
                    'is_school_closed' => false,
                ],
            ];

            foreach ($calendarSeeds as $ev) {
                $this->upsertByKey(
                    'academic_calendar_events',
                    ['title' => $ev['title'], 'event_date' => $ev['event_date']],
                    array_merge($ev, [
                        'academic_year_id' => $currentAcademicYearId,
                        'academic_term_id' => $thirdTermId,
                        'created_by' => $schoolAdminId,
                        'updated_by' => $schoolAdminId,
                    ]),
                    $now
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
