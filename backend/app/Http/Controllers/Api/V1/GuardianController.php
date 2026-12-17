<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\GuardianResource;
use App\Http\Resources\StudentResource;
use App\Models\Guardian;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class GuardianController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AuditService $audit) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Guardian::query()->with('students.currentClass');

        if ($user->hasRole(Role::PARENT) && ! $user->isAdmin()) {
            $query->where('user_id', $user->id);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);

        return $this->paginatedResponse($query->latest('id')->paginate($perPage), GuardianResource::class);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['required', 'string', 'max:80'],
            'last_name' => ['required', 'string', 'max:80'],
            'phone' => ['required', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:150'],
            'occupation' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:500'],
            'create_user_account' => ['nullable', 'boolean'],
            'password' => ['nullable', 'string', 'min:8'],
        ]);

        $guardian = DB::transaction(function () use ($validated): Guardian {
            $userId = null;
            if (! empty($validated['create_user_account']) && ! empty($validated['email'])) {
                $user = User::query()->create([
                    'name' => trim($validated['first_name'].' '.$validated['last_name']),
                    'email' => strtolower(trim($validated['email'])),
                    'phone' => $validated['phone'],
                    'password' => Hash::make($validated['password'] ?? 'Password@123'),
                    'status' => 'active',
                ]);
                $parentRoleId = Role::query()->where('name', Role::PARENT)->value('id');
                if ($parentRoleId) {
                    $user->roles()->sync([$parentRoleId]);
                }
                $userId = $user->id;
            }

            $g = Guardian::query()->create([
                'user_id' => $userId,
                'first_name' => trim($validated['first_name']),
                'last_name' => trim($validated['last_name']),
                'phone' => trim($validated['phone']),
                'email' => $validated['email'] ?? null,
                'occupation' => $validated['occupation'] ?? null,
                'address' => $validated['address'] ?? null,
            ]);

            $this->audit->log('guardian.created', $g, null, $g->toArray());

            return $g->load('students.currentClass');
        });

        return $this->successResponse(new GuardianResource($guardian), 'Guardian created successfully.', 201);
    }

    public function show(Request $request, Guardian $parent): JsonResponse
    {
        $user = $request->user();
        if ($user->hasRole(Role::PARENT) && ! $user->isAdmin() && $parent->user_id !== $user->id) {
            return $this->errorResponse('Forbidden. You can only view your own guardian profile.', 403);
        }

        return $this->successResponse(new GuardianResource($parent->load('students.currentClass')));
    }

    public function update(Request $request, Guardian $parent): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['sometimes', 'required', 'string', 'max:80'],
            'last_name' => ['sometimes', 'required', 'string', 'max:80'],
            'phone' => ['sometimes', 'required', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:150'],
            'occupation' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:500'],
        ]);

        $parent->update($validated);
        $this->audit->log('guardian.updated', $parent, null, $parent->toArray());

        return $this->successResponse(new GuardianResource($parent->fresh('students.currentClass')), 'Guardian updated successfully.');
    }

    public function destroy(Guardian $parent): JsonResponse
    {
        $parent->delete();
        $this->audit->log('guardian.deleted', $parent);

        return $this->successResponse(null, 'Guardian deleted successfully.');
    }

    public function children(Request $request, Guardian $parent): JsonResponse
    {
        $user = $request->user();
        if ($user->hasRole(Role::PARENT) && ! $user->isAdmin() && $parent->user_id !== $user->id) {
            return $this->errorResponse('Forbidden. You can only view your own children.', 403);
        }

        $children = $parent->students()->with(['currentClass', 'currentStream'])->get();

        return $this->successResponse(StudentResource::collection($children)->resolve(), 'Linked children retrieved.');
    }
}
