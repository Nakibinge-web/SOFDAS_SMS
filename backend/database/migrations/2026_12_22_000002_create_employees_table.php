<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('employees')) {
            Schema::create('employees', function (Blueprint $table) {
                $table->id();
                $table->string('employee_number', 40)->unique();

                // Personal Information (non-system-user school employee registry)
                $table->string('first_name', 80)->index();
                $table->string('middle_name', 80)->nullable();
                $table->string('last_name', 80)->index();
                $table->string('gender', 20)->nullable(); // male, female, other
                $table->date('date_of_birth')->nullable();
                $table->string('national_id', 60)->nullable()->index();
                $table->string('nationality', 60)->nullable();
                $table->string('marital_status', 30)->nullable();
                $table->string('phone', 30)->nullable()->index();
                $table->string('email', 150)->nullable()->index();
                $table->text('address')->nullable();
                $table->string('emergency_contact_name', 120)->nullable();
                $table->string('emergency_contact_phone', 30)->nullable();
                $table->string('emergency_contact_relationship', 50)->nullable();

                // Tax Identification Number (nullable)
                $table->string('tin', 50)->nullable()->unique();

                // Employee Type, Role & Schedule
                $table->string('employee_type', 60)->index(); // e.g., teacher, administrator, librarian, security, cleaner, driver, nurse, catering, etc.
                $table->string('department', 80)->nullable()->index();
                $table->string('job_title', 100)->nullable();
                $table->string('qualification', 150)->nullable();
                $table->enum('employment_type', ['full_time', 'part_time'])->default('full_time')->index();

                // Compensation & Payroll Info
                $table->decimal('salary', 12, 2)->default(0.00);
                $table->string('salary_currency', 10)->default('UGX');
                $table->string('pay_frequency', 20)->default('monthly'); // monthly, biweekly, weekly, hourly
                $table->string('bank_name', 100)->nullable();
                $table->string('bank_account_number', 60)->nullable();

                $table->date('hire_date')->nullable();
                $table->string('status', 20)->default('active')->index(); // active, on_leave, suspended, terminated, inactive
                $table->text('notes')->nullable();
                $table->timestamps();
                $table->softDeletes();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('employees');
    }
};
