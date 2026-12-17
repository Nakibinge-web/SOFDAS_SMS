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
