<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class SchoolCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();

        // Core school subjects
        $subjects = [
            [
                'code' => 'MTH101',
                'name' => 'Mathematics',
                'department' => 'Mathematics',
                'description' => 'Core secondary school mathematics covering algebra, geometry, statistics, and calculus.',
                'is_compulsory' => true,
                'pass_mark' => '50.00',
                'status' => 'active',
            ],
            [
                'code' => 'ENG101',
                'name' => 'English',
                'department' => 'Languages',
                'description' => 'English language grammar, comprehension, composition, and communication skills.',
                'is_compulsory' => true,
                'pass_mark' => '50.00',
                'status' => 'active',
            ],
            [
                'code' => 'PHY101',
                'name' => 'Physics',
                'department' => 'Sciences',
                'description' => 'Mechanics, waves, electricity, magnetism, and modern physics.',
                'is_compulsory' => true,
                'pass_mark' => '50.00',
                'status' => 'active',
            ],
            [
                'code' => 'CHM101',
                'name' => 'Chemistry',
                'department' => 'Sciences',
                'description' => 'Atomic structure, chemical bonding, reactions, organic and inorganic chemistry.',
                'is_compulsory' => true,
                'pass_mark' => '50.00',
                'status' => 'active',
            ],
            [
                'code' => 'BIO101',
                'name' => 'Biology',
                'department' => 'Sciences',
                'description' => 'Cell biology, genetics, human physiology, botany, and ecology.',
                'is_compulsory' => true,
                'pass_mark' => '50.00',
                'status' => 'active',
            ],
            [
                'code' => 'HIS101',
                'name' => 'History',
                'department' => 'Humanities',
                'description' => 'National, regional, and world history studies.',
                'is_compulsory' => true,
                'pass_mark' => '50.00',
                'status' => 'active',
            ],
            [
                'code' => 'GEO101',
                'name' => 'Geography',
                'department' => 'Humanities',
                'description' => 'Physical geography, map reading, climate, and human geography.',
                'is_compulsory' => true,
                'pass_mark' => '50.00',
                'status' => 'active',
            ],
        ];

        foreach ($subjects as $subject) {
            $this->upsertByKey('subjects', ['code' => $subject['code']], [
                'name' => $subject['name'],
                'department' => $subject['department'],
                'description' => $subject['description'],
                'is_compulsory' => $subject['is_compulsory'],
                'pass_mark' => $subject['pass_mark'],
                'status' => $subject['status'],
            ], $now);
        }

        // Secondary school classes: Senior 1 through Senior 6 + default streams
        $classes = [
            [
                'code' => 'S1',
                'name' => 'Senior 1',
                'level' => 1,
                'capacity' => 60,
                'description' => 'Secondary Year 1 (O-Level)',
                'streams' => [
                    ['name' => 'East', 'code' => 'S1-E', 'capacity' => 30, 'room' => 'Room 101'],
                    ['name' => 'West', 'code' => 'S1-W', 'capacity' => 30, 'room' => 'Room 102'],
                ],
            ],
            [
                'code' => 'S2',
                'name' => 'Senior 2',
                'level' => 2,
                'capacity' => 60,
                'description' => 'Secondary Year 2 (O-Level)',
                'streams' => [
                    ['name' => 'East', 'code' => 'S2-E', 'capacity' => 30, 'room' => 'Room 103'],
                    ['name' => 'West', 'code' => 'S2-W', 'capacity' => 30, 'room' => 'Room 104'],
                ],
            ],
            [
                'code' => 'S3',
                'name' => 'Senior 3',
                'level' => 3,
                'capacity' => 60,
                'description' => 'Secondary Year 3 (O-Level)',
                'streams' => [
                    ['name' => 'East', 'code' => 'S3-E', 'capacity' => 30, 'room' => 'Room 201'],
                    ['name' => 'West', 'code' => 'S3-W', 'capacity' => 30, 'room' => 'Room 202'],
                ],
            ],
            [
                'code' => 'S4',
                'name' => 'Senior 4',
                'level' => 4,
                'capacity' => 60,
                'description' => 'Secondary Year 4 (O-Level Candidate Class)',
                'streams' => [
                    ['name' => 'East', 'code' => 'S4-E', 'capacity' => 30, 'room' => 'Room 203'],
                    ['name' => 'West', 'code' => 'S4-W', 'capacity' => 30, 'room' => 'Room 204'],
                ],
            ],
            [
                'code' => 'S5',
                'name' => 'Senior 5',
                'level' => 5,
                'capacity' => 50,
                'description' => 'Secondary Year 5 (A-Level)',
                'streams' => [
                    ['name' => 'Sciences', 'code' => 'S5-SCI', 'capacity' => 25, 'room' => 'Room 301'],
                    ['name' => 'Arts', 'code' => 'S5-ART', 'capacity' => 25, 'room' => 'Room 302'],
                ],
            ],
            [
                'code' => 'S6',
                'name' => 'Senior 6',
                'level' => 6,
                'capacity' => 50,
                'description' => 'Secondary Year 6 (A-Level Candidate Class)',
                'streams' => [
                    ['name' => 'Sciences', 'code' => 'S6-SCI', 'capacity' => 25, 'room' => 'Room 303'],
                    ['name' => 'Arts', 'code' => 'S6-ART', 'capacity' => 25, 'room' => 'Room 304'],
                ],
            ],
        ];

        foreach ($classes as $cls) {
            $classId = $this->upsertByKey('classes', ['code' => $cls['code']], [
                'name' => $cls['name'],
                'level' => $cls['level'],
                'capacity' => $cls['capacity'],
                'description' => $cls['description'],
                'status' => 'active',
            ], $now);

            foreach ($cls['streams'] as $stream) {
                $this->upsertByKey('streams', ['class_id' => $classId, 'name' => $stream['name']], [
                    'code' => $stream['code'],
                    'capacity' => $stream['capacity'],
                    'room' => $stream['room'],
                    'status' => 'active',
                ], $now);
            }
        }

        // Default Academic Year & 3 Canonical Terms (First Term, Second Term, Third Term)
        $hasCurrentYear = DB::table('academic_years')->where('is_current', true)->exists();
        $defaultYearId = $this->upsertByKey('academic_years', ['name' => '2026'], [
            'start_date' => '2026-01-01',
            'end_date' => '2026-12-31',
            'is_current' => ! $hasCurrentYear ? true : (bool) DB::table('academic_years')->where('name', '2026')->value('is_current'),
            'status' => 'active',
        ], $now);

        $hasCurrentTerm = DB::table('academic_terms')->where('is_current', true)->exists();
        $defaultTerms = [
            ['term_number' => 1, 'name' => 'First Term', 'start_date' => '2026-02-02', 'end_date' => '2026-05-01', 'is_current' => false],
            ['term_number' => 2, 'name' => 'Second Term', 'start_date' => '2026-05-25', 'end_date' => '2026-08-21', 'is_current' => false],
            ['term_number' => 3, 'name' => 'Third Term', 'start_date' => '2026-09-14', 'end_date' => '2026-12-18', 'is_current' => ! $hasCurrentTerm],
        ];

        foreach ($defaultTerms as $term) {
            $existingTerm = DB::table('academic_terms')
                ->where('academic_year_id', $defaultYearId)
                ->where('term_number', $term['term_number'])
                ->first();

            if (! $existingTerm) {
                DB::table('academic_terms')->insert([
                    'academic_year_id' => $defaultYearId,
                    'term_number' => $term['term_number'],
                    'name' => $term['name'],
                    'start_date' => $term['start_date'],
                    'end_date' => $term['end_date'],
                    'is_current' => $term['is_current'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        // Backfill any existing students without an academic year
        if (DB::getSchemaBuilder()->hasColumn('students', 'academic_year_id')) {
            DB::table('students')
                ->whereNull('academic_year_id')
                ->update(['academic_year_id' => $defaultYearId, 'updated_at' => $now]);
        }

        // Default School Grading System (A: 80-100%, B: 70-79%, C: 60-69%, D: 50-59%, E: 0-49%)
        $hasDefaultScale = DB::table('grading_scales')->where('is_default', true)->exists();
        $scaleId = $this->upsertByKey('grading_scales', ['name' => 'Standard School Grading System'], [
            'is_default' => ! $hasDefaultScale ? true : (bool) DB::table('grading_scales')->where('name', 'Standard School Grading System')->value('is_default'),
            'description' => 'Default percentage-based grading scale (A: 80–100%, B: 70–79%, C: 60–69%, D: 50–59%, E: 0–49%).',
        ], $now);

        $defaultBands = [
            ['grade' => 'A', 'min_score' => '80.00', 'max_score' => '100.00', 'points' => '5.00', 'remark' => 'Excellent'],
            ['grade' => 'B', 'min_score' => '70.00', 'max_score' => '79.00', 'points' => '4.00', 'remark' => 'Very Good'],
            ['grade' => 'C', 'min_score' => '60.00', 'max_score' => '69.00', 'points' => '3.00', 'remark' => 'Good'],
            ['grade' => 'D', 'min_score' => '50.00', 'max_score' => '59.00', 'points' => '2.00', 'remark' => 'Fair'],
            ['grade' => 'E', 'min_score' => '0.00', 'max_score' => '49.00', 'points' => '1.00', 'remark' => 'Needs Improvement'],
        ];

        foreach ($defaultBands as $band) {
            $this->upsertByKey('grading_scale_bands', [
                'grading_scale_id' => $scaleId,
                'grade' => $band['grade'],
            ], [
                'min_score' => $band['min_score'],
                'max_score' => $band['max_score'],
                'points' => $band['points'],
                'remark' => $band['remark'],
            ], $now);
        }

        // Default Timetable School Days (Monday-Friday active, Saturday-Sunday inactive)
        if (DB::getSchemaBuilder()->hasTable('timetable_days')) {
            $defaultDays = [
                ['day_of_week' => 1, 'name' => 'Monday', 'short_name' => 'Mon', 'is_active' => true, 'sort_order' => 1],
                ['day_of_week' => 2, 'name' => 'Tuesday', 'short_name' => 'Tue', 'is_active' => true, 'sort_order' => 2],
                ['day_of_week' => 3, 'name' => 'Wednesday', 'short_name' => 'Wed', 'is_active' => true, 'sort_order' => 3],
                ['day_of_week' => 4, 'name' => 'Thursday', 'short_name' => 'Thu', 'is_active' => true, 'sort_order' => 4],
                ['day_of_week' => 5, 'name' => 'Friday', 'short_name' => 'Fri', 'is_active' => true, 'sort_order' => 5],
                ['day_of_week' => 6, 'name' => 'Saturday', 'short_name' => 'Sat', 'is_active' => false, 'sort_order' => 6],
                ['day_of_week' => 7, 'name' => 'Sunday', 'short_name' => 'Sun', 'is_active' => false, 'sort_order' => 7],
            ];

            foreach ($defaultDays as $day) {
                $exists = DB::table('timetable_days')->where('day_of_week', $day['day_of_week'])->exists();
                if (! $exists) {
                    DB::table('timetable_days')->insert(array_merge($day, [
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]));
                }
            }
        }

        // Default School Bell Schedule / Timetable Periods
        if (DB::getSchemaBuilder()->hasTable('timetable_periods') && DB::table('timetable_periods')->count() === 0) {
            $defaultPeriods = [
                ['name' => 'Period 1', 'start_time' => '08:00:00', 'end_time' => '08:40:00', 'sort_order' => 1, 'is_break' => false],
                ['name' => 'Period 2', 'start_time' => '08:40:00', 'end_time' => '09:20:00', 'sort_order' => 2, 'is_break' => false],
                ['name' => 'Period 3', 'start_time' => '09:20:00', 'end_time' => '10:00:00', 'sort_order' => 3, 'is_break' => false],
                ['name' => 'Morning Break', 'start_time' => '10:00:00', 'end_time' => '10:30:00', 'sort_order' => 4, 'is_break' => true],
                ['name' => 'Period 4', 'start_time' => '10:30:00', 'end_time' => '11:10:00', 'sort_order' => 5, 'is_break' => false],
                ['name' => 'Period 5', 'start_time' => '11:10:00', 'end_time' => '11:50:00', 'sort_order' => 6, 'is_break' => false],
                ['name' => 'Period 6', 'start_time' => '11:50:00', 'end_time' => '12:30:00', 'sort_order' => 7, 'is_break' => false],
                ['name' => 'Lunch Break', 'start_time' => '12:30:00', 'end_time' => '13:30:00', 'sort_order' => 8, 'is_break' => true],
                ['name' => 'Period 7', 'start_time' => '13:30:00', 'end_time' => '14:10:00', 'sort_order' => 9, 'is_break' => false],
                ['name' => 'Period 8', 'start_time' => '14:10:00', 'end_time' => '14:50:00', 'sort_order' => 10, 'is_break' => false],
            ];

            foreach ($defaultPeriods as $period) {
                DB::table('timetable_periods')->insert(array_merge($period, [
                    'created_at' => $now,
                    'updated_at' => $now,
                ]));
            }
        }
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
