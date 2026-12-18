<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ActivityTimeline;
use App\Models\Role;
use App\Models\RolePermission;
use App\Services\ActivityTimelineService;
use App\Services\CacheManagementService;
use Illuminate\Http\Request;

class RoleController extends Controller
{
    public function __construct(private readonly ActivityTimelineService $activityTimelineService) {}

    public function index()
    {
        return response()->json(Role::query()
            ->where('role_for', 'admin')
            ->with('permissions')
            ->withCount('users')
            ->get());
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'slug' => 'required|string|max:255|unique:roles,slug',
            'role_for' => 'required|in:admin',
            'is_active' => 'sometimes|boolean',
            'permission_ids' => 'array',
            'permission_ids.*' => 'exists:permissions,id',
        ]);

        $role = Role::create([
            'name' => $validated['name'],
            'slug' => $validated['slug'],
            'role_for' => $validated['role_for'],
            'is_active' => $validated['is_active'] ?? true,
        ]);

        if (! empty($validated['permission_ids'])) {
            $role->permissions()->sync($validated['permission_ids']);
            $this->refreshRoleUserAccessCache($role);
        }

        $this->activityTimelineService->record(
            eventKey: 'authorization.role_created',
            subject: $role,
            moduleKey: 'authorization',
            title: 'Role Created',
            description: "Role {$role->name} was created.",
            userId: $request->user()?->id,
            group: 'security',
            type: 'role_created',
            newValues: $role->only(['name', 'slug', 'role_for', 'is_active']) + ['permission_ids' => $validated['permission_ids'] ?? []],
            severity: ActivityTimeline::SEVERITY_CRITICAL,
        );

        return response()->json($role->load('permissions')->loadCount('users'), 201);
    }

    public function show(Role $role)
    {
        $this->ensureAdminRole($role);

        return response()->json($role->load('permissions')->loadCount('users'));
    }

    public function update(Request $request, Role $role)
    {
        $this->ensureAdminRole($role);

        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'slug' => 'sometimes|required|string|max:255|unique:roles,slug,'.$role->id,
            'role_for' => 'sometimes|required|in:admin',
            'is_active' => 'sometimes|boolean',
            'permission_ids' => 'array',
            'permission_ids.*' => 'exists:permissions,id',
        ]);

        $oldValues = $role->only(['name', 'slug', 'role_for', 'is_active']) + [
            'permission_ids' => $role->permissions()->pluck('permissions.id')->all(),
        ];
        $wasActive = (bool) $role->is_active;

        $role->update($request->only(['name', 'slug', 'role_for', 'is_active']));

        if (array_key_exists('permission_ids', $validated)) {
            $role->permissions()->sync($validated['permission_ids']);
        }

        if (
            array_key_exists('permission_ids', $validated)
            || (array_key_exists('is_active', $validated) && $wasActive !== (bool) $role->is_active)
        ) {
            $this->refreshRoleUserAccessCache($role);
        }

        $role->refresh();
        $this->activityTimelineService->record(
            eventKey: 'authorization.role_updated',
            subject: $role,
            moduleKey: 'authorization',
            title: 'Role or Permissions Updated',
            description: "Role {$role->name} and its access rules were updated.",
            userId: $request->user()?->id,
            group: 'security',
            type: 'role_updated',
            oldValues: $oldValues,
            newValues: $role->only(['name', 'slug', 'role_for', 'is_active']) + [
                'permission_ids' => $role->permissions()->pluck('permissions.id')->all(),
            ],
            severity: ActivityTimeline::SEVERITY_CRITICAL,
        );

        return response()->json($role->load('permissions')->loadCount('users'));
    }

    public function destroy(Request $request, Role $role)
    {
        $this->ensureAdminRole($role);

        // Check if role has any users assigned
        if ($role->users()->count() > 0) {
            return response()->json(['message' => 'Cannot delete role. Users are assigned to this role.'], 422);
        }
        $oldValues = $role->only(['name', 'slug', 'role_for', 'is_active']) + [
            'permission_ids' => $role->permissions()->pluck('permissions.id')->all(),
        ];
        $this->refreshRoleUserAccessCache($role);

        $this->activityTimelineService->record(
            eventKey: 'authorization.role_deleted',
            subject: $role,
            moduleKey: 'authorization',
            title: 'Role Deleted',
            description: "Role {$role->name} was deleted.",
            userId: $request->user()?->id,
            group: 'security',
            type: 'role_deleted',
            oldValues: $oldValues,
            severity: ActivityTimeline::SEVERITY_CRITICAL,
        );

        $role->permissions()->detach();
        $role->delete();

        return response()->json(['message' => 'Role deleted']);
    }

    public function permissions()
    {
        return response()->json(RolePermission::all());
    }

    private function refreshRoleUserAccessCache(Role $role): void
    {
        $role->users()
            ->select('users.id')
            ->each(fn ($user) => CacheManagementService::refreshSidebarAccessCache($user->id));
    }

    private function ensureAdminRole(Role $role): void
    {
        abort_unless($role->role_for === 'admin', 404);
    }
}
