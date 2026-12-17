<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 7. ADMISSIONS
        Schema::create('admissions', function (Blueprint $table) {
            $table->id();
            $table->string('application_number', 40)->unique();
            $table->foreignId('student_id')->nullable()->unique()->constrained('students')->nullOnDelete();
            $table->foreignId('class_id')->nullable()->constrained('classes')->nullOnDelete();
            $table->foreignId('stream_id')->nullable()->constrained('streams')->nullOnDelete();
            $table->string('first_name', 80)->index();
            $table->string('middle_name', 80)->nullable();
            $table->string('last_name', 80)->index();
            $table->string('gender', 20);
            $table->date('date_of_birth');
            $table->string('email', 150)->nullable();
            $table->string('phone', 30)->nullable();
            $table->text('address')->nullable();
            $table->string('previous_school', 150)->nullable();
            $table->string('guardian_name', 120);
            $table->string('guardian_phone', 30)->index();
            $table->string('guardian_email', 150)->nullable();
            $table->string('guardian_relationship', 40)->default('guardian');
            $table->string('academic_year', 20)->index();
            $table->string('term', 30)->nullable();
            $table->date('application_date')->index();
            $table->date('admission_date')->nullable();
            $table->string('status', 20)->default('pending')->index(); // pending, under_review, approved, enrolled, rejected, withdrawn
            $table->text('remarks')->nullable();
            $table->foreignId('processed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        // 8. FEES (strict one-to-one relationship with students via unique student_id)
        Schema::create('fees', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->unique()->constrained('students')->cascadeOnDelete();
            $table->string('fee_reference', 50)->unique();
            $table->string('academic_year', 20)->nullable()->index();
            $table->string('term', 30)->nullable();
            $table->string('description', 160)->nullable();
            $table->decimal('total_amount', 12, 2)->default(0.00);
            $table->decimal('discount', 12, 2)->default(0.00);
            $table->decimal('amount_paid', 12, 2)->default(0.00);
            $table->decimal('balance', 12, 2)->default(0.00);
            $table->string('currency', 10)->default('USD');
            $table->date('due_date')->nullable()->index();
            $table->date('last_payment_date')->nullable();
            $table->string('last_payment_method', 30)->nullable(); // cash, bank_transfer, mobile_money, cheque, card
            $table->string('last_receipt_number', 50)->nullable();
            $table->string('status', 20)->default('unpaid')->index(); // unpaid, partial, paid, overdue, waived
            $table->text('notes')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['status', 'due_date'], 'fees_status_due_idx');
        });

        // 9. ATTENDANCE (one-to-many from users: users 1 -> N attendance)
        Schema::create('attendance', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('stream_id')->nullable()->constrained('streams')->nullOnDelete();
            $table->foreignId('subject_id')->nullable()->constrained('subjects')->nullOnDelete();
            $table->date('attendance_date')->index();
            $table->string('session', 20)->default('full_day'); // full_day, morning, afternoon, lesson
            $table->time('check_in_time')->nullable();
            $table->time('check_out_time')->nullable();
            $table->string('status', 20)->index(); // present, absent, late, excused
            $table->string('remarks')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['user_id', 'attendance_date', 'session'], 'attendance_user_date_session_unique');
            $table->index(['attendance_date', 'status'], 'attendance_date_status_idx');
            $table->index(['stream_id', 'attendance_date'], 'attendance_stream_date_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance');
        Schema::dropIfExists('fees');
        Schema::dropIfExists('admissions');
    }
};
