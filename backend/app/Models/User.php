<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable, SoftDeletes;

    protected $fillable = [
        'name',
        'email',
        'phone',
        'password',
        'avatar_path',
        'status',
        'last_login_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_role');
    }

    public function staff(): HasOne
    {
        return $this->hasOne(Staff::class);
    }

    public function teacher(): HasOne
    {
        return $this->hasOne(Teacher::class);
    }

    public function student(): HasOne
    {
        return $this->hasOne(Student::class);
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class, 'user_id');
    }

    public function roleNames(): array
    {
        if ($this->relationLoaded('roles')) {
            return $this->roles->pluck('name')->all();
        }

        return $this->roles()->pluck('name')->all();
    }

    public function permissionNames(): array
    {
        if ($this->hasRole(Role::SUPER_ADMIN)) {
            return Permission::query()->pluck('name')->all();
        }

        $roles = $this->relationLoaded('roles')
            ? $this->roles->loadMissing('permissions')
            : $this->roles()->with('permissions')->get();

        return $roles
            ->flatMap(fn (Role $role) => $role->permissions->pluck('name'))
            ->unique()
            ->values()
            ->all();
    }

    public function hasRole(string $role): bool
    {
        return in_array($role, $this->roleNames(), true);
    }

    public function hasAnyRole(array $roles): bool
    {
        return count(array_intersect($roles, $this->roleNames())) > 0;
    }

    public function hasPermission(string $permission): bool
    {
        if ($this->hasRole(Role::SUPER_ADMIN)) {
            return true;
        }

        return in_array($permission, $this->permissionNames(), true);
    }

    public function isAdmin(): bool
    {
        return $this->hasAnyRole([Role::SUPER_ADMIN, Role::SCHOOL_ADMIN]);
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function getAvatarUrlAttribute(): ?string
    {
        if (! $this->avatar_path) {
            return null;
        }

        return Storage::disk('public')->url($this->avatar_path);
    }

    /**
     * Returns student IDs this user is authorized to inspect when acting as student or teacher.
     * Returns null when the user has unrestricted school-wide access.
     *
     * @return array<int>|null
     */
    public function scopedStudentIds(): ?array
    {
        if ($this->hasAnyRole([Role::SUPER_ADMIN, Role::SCHOOL_ADMIN, Role::BURSAR, Role::ACCOUNTANT])) {
            return null;
        }

        $ids = [];

        if ($this->hasRole(Role::STUDENT)) {
            $studentId = Student::query()->where('user_id', $this->id)->value('id');
            if ($studentId) {
                $ids[] = (int) $studentId;
            }
        }

        if ($this->hasAnyRole([Role::TEACHER, Role::CLASS_TEACHER])) {
            $streamIds = $this->teacherStreamIds();
            if ($streamIds !== []) {
                $streamStudentIds = Student::query()
                    ->whereIn('stream_id', $streamIds)
                    ->pluck('id')
                    ->map(fn ($id) => (int) $id)
                    ->all();
                $ids = array_merge($ids, $streamStudentIds);
            }
        }

        return array_values(array_unique($ids));
    }

    /**
     * @return array<int>
     */
    public function teacherStreamIds(): array
    {
        $teacherId = Teacher::query()->where('user_id', $this->id)->value('id');
        if (! $teacherId) {
            return [];
        }

        return DB::table('teacher_stream')
            ->where('teacher_id', $teacherId)
            ->pluck('stream_id')
            ->unique()
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();
    }

    /**
     * @return array<int>
     */
    public function teacherClassIds(): array
    {
        $streamIds = $this->teacherStreamIds();
        if ($streamIds === []) {
            return [];
        }

        return Stream::query()
            ->whereIn('id', $streamIds)
            ->pluck('class_id')
            ->unique()
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();
    }

    /**
     * @return array<int>
     */
    public function teacherSubjectIds(): array
    {
        $teacherId = Teacher::query()->where('user_id', $this->id)->value('id');
        if (! $teacherId) {
            return [];
        }

        return DB::table('teacher_subject')
            ->where('teacher_id', $teacherId)
            ->pluck('subject_id')
            ->unique()
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();
    }
}
