<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. USERS (extends Laravel's default users table)
        Schema::table('users', function (Blueprint $table) {
            $table->string('phone', 30)->nullable()->after('email')->index();
            $table->string('avatar_path')->nullable()->after('phone');
            $table->string('status', 20)->default('active')->after('avatar_path')->index(); // active, inactive, suspended
            $table->timestamp('last_login_at')->nullable()->after('status');
            $table->softDeletes();
        });

        // 10. ROLES (student, bursar, super_admin, school_admin, teacher, plus custom roles like class_teacher)
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('name', 50)->unique();
            $table->string('display_name', 100);
            $table->string('description')->nullable();
            $table->boolean('is_system')->default(false)->index();
            $table->timestamps();
        });

        // 11. PERMISSIONS
        Schema::create('permissions', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100)->unique();
            $table->string('module', 50)->index();
            $table->string('display_name', 120);
            $table->string('description')->nullable();
            $table->timestamps();
        });

        // 16. ROLE_PERMISSION (many-to-many pivot between roles and permissions)
        Schema::create('role_permission', function (Blueprint $table) {
            $table->foreignId('role_id')->constrained('roles')->cascadeOnDelete();
            $table->foreignId('permission_id')->constrained('permissions')->cascadeOnDelete();
            $table->timestamps();

            $table->primary(['role_id', 'permission_id']);
        });

        // 12. USER_ROLE (many-to-many pivot between users and roles)
        Schema::create('user_role', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('role_id')->constrained('roles')->cascadeOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('assigned_at')->nullable();
            $table->timestamps();

            $table->primary(['user_id', 'role_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('user_role');
        Schema::dropIfExists('role_permission');
        Schema::dropIfExists('permissions');
        Schema::dropIfExists('roles');

        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['phone']);
            $table->dropIndex(['status']);
            $table->dropSoftDeletes();
            $table->dropColumn(['phone', 'avatar_path', 'status', 'last_login_at']);
        });
    }
};
