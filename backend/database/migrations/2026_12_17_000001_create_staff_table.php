<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('staff', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->string('staff_number', 40)->unique();
            $table->enum('staff_category', ['teaching', 'non_teaching'])->default('non_teaching')->index();
            $table->string('first_name', 80)->index();
            $table->string('last_name', 80)->index();
            $table->string('gender', 20)->nullable();
            $table->date('date_of_birth')->nullable();
            $table->string('phone', 30)->nullable()->index();
            $table->text('address')->nullable();
            $table->string('department', 80)->nullable()->index();
            $table->string('designation', 100)->nullable();
            $table->string('qualification', 150)->nullable();
            $table->string('employment_type', 30)->default('full_time'); // full_time, part_time, contract
            $table->date('hire_date')->nullable();
            $table->decimal('salary', 12, 2)->nullable();
            $table->string('status', 20)->default('active')->index(); // active, on_leave, inactive
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('staff');
    }
};
