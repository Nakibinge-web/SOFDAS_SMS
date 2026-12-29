<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. BIOMETRIC_DATA table with BLOB storage related to students and staff (teaching & non-teaching)
        if (! Schema::hasTable('biometric_data')) {
            Schema::create('biometric_data', function (Blueprint $table) {
                $table->id();
                $table->foreignId('student_id')->nullable()->constrained('students')->cascadeOnDelete();
                $table->foreignId('staff_id')->nullable()->constrained('staff')->cascadeOnDelete();
                $table->string('person_type', 20)->index(); // student, staff
                $table->string('finger_label', 30)->default('right_thumb'); // right_thumb, left_thumb, right_index, etc.
                $table->binary('template_blob'); // Binary BLOB storage (upgraded to LONGBLOB on MySQL below)
                $table->string('template_hash', 64)->unique(); // SHA-256 hex digest of template_blob for O(1) matching
                $table->string('template_mime', 80)->default('application/octet-stream');
                $table->unsignedInteger('template_size')->default(0);
                $table->string('device_id', 80)->nullable()->index();
                $table->string('device_user_code', 60)->nullable()->unique();
                $table->unsignedTinyInteger('quality_score')->nullable();
                $table->string('status', 20)->default('active')->index(); // active, suspended, revoked
                $table->foreignId('enrolled_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamp('enrolled_at')->nullable();
                $table->timestamp('last_matched_at')->nullable();
                $table->string('notes', 255)->nullable();
                $table->timestamps();

                $table->unique(['student_id', 'finger_label'], 'biometric_student_finger_unique');
                $table->unique(['staff_id', 'finger_label'], 'biometric_staff_finger_unique');
            });

            if (in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
                DB::statement('ALTER TABLE biometric_data MODIFY template_blob LONGBLOB NOT NULL');
            }
        }

        // 2. Extend attendance table to link students, staff, biometric_data, and track came_in / gone_out / midnight reset
        if (Schema::hasTable('attendance')) {
            Schema::table('attendance', function (Blueprint $table) {
                if (! Schema::hasColumn('attendance', 'student_id')) {
                    $table->foreignId('student_id')->nullable()->after('user_id')->constrained('students')->nullOnDelete();
                }
                if (! Schema::hasColumn('attendance', 'staff_id')) {
                    $table->foreignId('staff_id')->nullable()->after('student_id')->constrained('staff')->nullOnDelete();
                }
                if (! Schema::hasColumn('attendance', 'biometric_data_id')) {
                    $table->foreignId('biometric_data_id')->nullable()->after('staff_id')->constrained('biometric_data')->nullOnDelete();
                }
                if (! Schema::hasColumn('attendance', 'source')) {
                    $table->string('source', 20)->default('manual')->after('session')->index(); // manual, biometric
                }
                if (! Schema::hasColumn('attendance', 'biometric_state')) {
                    $table->string('biometric_state', 30)->nullable()->after('status')->index(); // came_in, gone_out, auto_reset_missed_out
                }
                if (! Schema::hasColumn('attendance', 'device_id')) {
                    $table->string('device_id', 80)->nullable()->after('biometric_state');
                }
                if (! Schema::hasColumn('attendance', 'auto_reset_at')) {
                    $table->timestamp('auto_reset_at')->nullable()->after('device_id');
                }
            });

            // Allow students without user login accounts to record fingerprint attendance too
            Schema::table('attendance', function (Blueprint $table) {
                $table->unsignedBigInteger('user_id')->nullable()->change();
            });
        }

        // 3. BIOMETRIC_ATTENDANCE_LOGS table for live scan audit trail
        if (! Schema::hasTable('biometric_attendance_logs')) {
            Schema::create('biometric_attendance_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('biometric_data_id')->nullable()->constrained('biometric_data')->nullOnDelete();
                $table->foreignId('attendance_id')->nullable()->constrained('attendance')->nullOnDelete();
                $table->foreignId('student_id')->nullable()->constrained('students')->nullOnDelete();
                $table->foreignId('staff_id')->nullable()->constrained('staff')->nullOnDelete();
                $table->string('person_type', 20)->nullable()->index();
                $table->string('event_type', 30)->index(); // came_in, gone_out, already_gone_out, auto_reset, unmatched
                $table->date('attendance_date')->index();
                $table->timestamp('scanned_at')->index();
                $table->string('device_id', 80)->nullable();
                $table->string('message', 255)->nullable();
                $table->timestamps();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('biometric_attendance_logs');

        if (Schema::hasTable('attendance')) {
            Schema::table('attendance', function (Blueprint $table) {
                foreach (['biometric_data_id', 'staff_id', 'student_id'] as $fk) {
                    if (Schema::hasColumn('attendance', $fk)) {
                        $table->dropConstrainedForeignId($fk);
                    }
                }
                foreach (['auto_reset_at', 'device_id', 'biometric_state', 'source'] as $col) {
                    if (Schema::hasColumn('attendance', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        Schema::dropIfExists('biometric_data');
    }
};
