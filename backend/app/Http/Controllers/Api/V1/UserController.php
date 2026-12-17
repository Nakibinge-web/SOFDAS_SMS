<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class UserController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AuditService $audit) {}

    public function index(Request $request): JsonResponse
    {
        $query = User::query()->with('roles');

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        if ($role = $request->query('role')) {
            $query->whereHas('roles', fn ($q) => $q->where('name', $role));
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);
        $paginator = $query->latest('id')->paginate($perPage);

        return $this->paginatedResponse($paginator, UserResource::class, 'Users retrieved successfully.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'max:150', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['required', 'string', 'min:8'],
            'status' => ['nullable', 'in:active,inactive'],
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => ['string', 'exists:roles,name'],
        ]);

        $user = User::query()->create([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'phone' => $validated['phone'] ?? null,
            'password' => Hash::make($validated['password']),
            'status' => $validated['status'] ?? 'active',
        ]);

        $roleIds = Role::query()->whereIn('name', $validated['roles'])->pluck('id')->all();
        $user->roles()->sync($roleIds);

        $this->audit->log('user.created', $user, null, ['email' => $user->email, 'roles' => $validated['roles']]);

        return $this->successResponse(new UserResource($user->load('roles.permissions')), 'User created successfully.', 201);
    }

    public function show(User $user): JsonResponse
    {
        return $this->successResponse(
            new UserResource($user->load(['roles.permissions', 'staff', 'student'])),
            'User retrieved successfully.'
        );
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'email' => ['sometimes', 'required', 'email', 'max:150', 'unique:users,email,'.$user->id],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['nullable', 'string', 'min:8'],
            'status' => ['sometimes', 'required', 'in:active,inactive'],
            'roles' => ['sometimes', 'array', 'min:1'],
            'roles.*' => ['string', 'exists:roles,name'],
        ]);

        $old = $user->only(['name', 'email', 'phone', 'status']);

        $updateData = array_intersect_key($validated, array_flip(['name', 'email', 'phone', 'status']));
        if (! empty($validated['password'])) {
            $updateData['password'] = Hash::make($validated['password']);
        }
        $user->update($updateData);

        if (! empty($validated['roles'])) {
            $roleIds = Role::query()->whereIn('name', $validated['roles'])->pluck('id')->all();
            $user->roles()->sync($roleIds);
        }

        if ($user->status !== 'active') {
            $user->tokens()->delete();
        }

        $this->audit->log('user.updated', $user, $old, $user->only(['name', 'email', 'phone', 'status']));

        return $this->successResponse(new UserResource($user->fresh('roles.permissions')), 'User updated successfully.');
    }

    public function toggleStatus(User $user): JsonResponse
    {
        $newStatus = $user->status === 'active' ? 'inactive' : 'active';
        $user->update(['status' => $newStatus]);

        if ($newStatus !== 'active') {
            $user->tokens()->delete();
        }

        $this->audit->log('user.status_toggled', $user, null, ['status' => $newStatus]);

        return $this->successResponse(new UserResource($user->fresh('roles')), 'User status updated.');
    }

    public function syncRoles(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'roles' => ['required', 'array', 'min:1'],
            'roles.*' => ['string', 'exists:roles,name'],
        ]);

        $roleIds = Role::query()->whereIn('name', $validated['roles'])->pluck('id')->all();
        $user->roles()->sync($roleIds);

        $this->audit->log('user.roles_synced', $user, null, ['roles' => $validated['roles']]);

        return $this->successResponse(new UserResource($user->fresh('roles.permissions')), 'User roles updated.');
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        if ($request->user()->id === $user->id) {
            return $this->errorResponse('You cannot delete your own account.', 422);
        }

        $user->tokens()->delete();
        $user->delete();
        $this->audit->log('user.deleted', $user);

        return $this->successResponse(null, 'User deleted successfully.');
    }

    public function roles(): JsonResponse
    {
        $roles = Role::query()->with('permissions:id,name,module,display_name')->get();

        return $this->successResponse($roles, 'Roles retrieved successfully.');
    }

    public function permissions(): JsonResponse
    {
        $permissions = Permission::query()->orderBy('module')->orderBy('name')->get();

        return $this->successResponse($permissions, 'Permissions retrieved successfully.');
    }
}
