<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StaffPerformanceRequest;
use App\Http\Resources\Admin\ActivityTimelineResource;
use App\Models\ActivityTimeline;
use App\Models\InstalledPackage;
use App\Models\Role;
use App\Models\User;
use App\Services\ActivityTimelineService;
use App\Services\CacheManagementService;
use App\Services\Packages\PackageStatusService;
use App\Services\StaffPerformanceService;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;

class AdminStaffController extends Controller
{
    private const SUPER_ADMIN_ROLE_SLUG = 'super-admin';

    public function __construct(
        private readonly ActivityTimelineService $activityTimelineService,
        private readonly StaffPerformanceService $staffPerformanceService,
    ) {}

    public function options(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));
        $limit = min(max($request->integer('limit', 20), 1), 50);

        $staff = User::query()
            ->select(['id', 'name', 'email', 'phone'])
            ->where('user_type', 'admin')
            ->where('status', 'active')
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%");
                });
            })
            ->orderBy('name')
            ->limit($limit)
            ->get();

        return response()->json(['data' => $staff]);
    }

    public function index(Request $request)
    {
        $search = trim((string) $request->query('search', ''));
        $roleId = $request->query('role_id');
        $status = trim((string) $request->query('status', ''));
        $perPage = (int) $request->query('per_page', 10);
        $perPage = $perPage > 0 ? min($perPage, 100) : 10;

        $staff = User::with('roles')->where('user_type', 'admin')
            ->when($search !== '', function ($query) use ($search) {
                $query->where(function ($subQuery) use ($search) {
                    $subQuery
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('username', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%");
                });
            })
            ->when(! empty($roleId), function ($query) use ($roleId) {
                $query->whereHas('roles', function ($roleQuery) use ($roleId) {
                    $roleQuery->where('roles.id', $roleId);
                });
            })
            ->when($status !== '', function ($query) use ($status) {
                $query->where('status', $status);
            })
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();

        return response()->json($staff);
    }

    public function show(Request $request, User $user): JsonResponse
    {
        $this->ensureCanViewProfile($request, $user);

        if ($user->user_type !== 'admin') {
            throw (new ModelNotFoundException)->setModel(User::class, [$user->id]);
        }

        $user->load('roles');

        $viewer = $request->user();
        $isSuperAdmin = $viewer?->isSuperAdmin() === true;
        $enabledModuleSlugs = $this->enabledModuleSlugs();
        $canViewPerformance = $isSuperAdmin || $viewer?->hasPermission('staff-performance-report');
        $taskManagementEnabled = in_array('task-management', $enabledModuleSlugs, true);
        $canViewAssignedTasks = $taskManagementEnabled
            && ($isSuperAdmin || $viewer?->hasPermission('task-management-tasks'));
        $canViewHrmProfile = in_array('hrm', $enabledModuleSlugs, true)
            && ($isSuperAdmin || $viewer?->hasPermission('hrm-employees'));
        $taskService = $this->optionalModuleService(
            'Modules\\TaskManagement\\Services\\TaskManagementTaskService',
        );
        $employeeModel = 'Modules\\HRM\\Models\\Employee';
        $hrmEmployeeId = $canViewHrmProfile && class_exists($employeeModel)
            ? $employeeModel::query()->where('user_id', $user->id)->value('id')
            : null;
        $lastSuccessfulLogin = ActivityTimeline::query()
            ->where('user_id', $user->id)
            ->where('event_key', 'auth.login_succeeded')
            ->latest('created_at')
            ->latest('id')
            ->first(['created_at', 'ip_address', 'user_agent']);
        $failedLoginsLastThirtyDays = ActivityTimeline::query()
            ->where('event_key', 'auth.login_failed')
            ->where('actor_name', $user->email)
            ->where('created_at', '>=', now()->subDays(30))
            ->count();

        return response()->json([
            'data' => $user,
            'security' => [
                'last_login_at' => $user->last_login_at?->toIso8601String() ?? $lastSuccessfulLogin?->created_at?->toIso8601String(),
                'last_login_ip' => $lastSuccessfulLogin?->ip_address,
                'last_login_user_agent' => $lastSuccessfulLogin?->user_agent,
                'failed_logins_30_days' => $failedLoginsLastThirtyDays,
            ],
            'meta' => [
                'enabled_modules' => $enabledModuleSlugs,
                'task_management_enabled' => $taskManagementEnabled,
                'can_view_assigned_tasks' => $canViewAssignedTasks,
                'hrm_employee_id' => $hrmEmployeeId,
                'can_view_performance' => $canViewPerformance,
            ],
            'task_management' => $canViewAssignedTasks && $taskService
                ? [
                    'assigned' => $taskService->staffProfileSnapshot($user, $viewer),
                ]
                : null,
        ]);
    }

    public function performance(StaffPerformanceRequest $request, User $user): JsonResponse
    {
        if ($user->user_type !== 'admin') {
            throw (new ModelNotFoundException)->setModel(User::class, [$user->id]);
        }

        abort_unless(
            $request->user()?->isSuperAdmin()
                || $request->user()?->hasPermission('staff-performance-report'),
            403,
            'You are not allowed to view staff performance.'
        );

        return response()->json([
            'data' => $this->staffPerformanceService->staffProfile(
                $user,
                $request->validated(),
                $request->user(),
            ),
        ]);
    }

    public function activity(Request $request, User $user): JsonResponse
    {
        $this->ensureCanViewProfile($request, $user);

        if ($user->user_type !== 'admin') {
            throw (new ModelNotFoundException)->setModel(User::class, [$user->id]);
        }

        $validated = $request->validate([
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:10', 'max:100'],
            'event_scope' => ['nullable', 'in:login,security,created,updated,deleted'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
        ]);
        $activity = ActivityTimeline::query()
            ->with(['user.roles:id,name'])
            ->where(function ($query) use ($user): void {
                $query->where('user_id', $user->id)
                    ->orWhere(function ($subjectQuery) use ($user): void {
                        $subjectQuery
                            ->where('subject_type', $user->getMorphClass())
                            ->where('subject_id', $user->id);
                    });
            })
            ->when($validated['event_scope'] ?? null, function ($query, string $scope): void {
                match ($scope) {
                    'login' => $query->where('event_key', 'like', 'auth.%'),
                    'security' => $query->where('group', 'security'),
                    'created' => $query->where(fn ($eventQuery) => $eventQuery->where('event_key', 'like', '%.created')->orWhere('type', 'created')),
                    'updated' => $query->where(fn ($eventQuery) => $eventQuery->where('event_key', 'like', '%.updated')->orWhere('type', 'updated')),
                    'deleted' => $query->where(fn ($eventQuery) => $eventQuery->where('event_key', 'like', '%.deleted')->orWhere('type', 'deleted')),
                };
            })
            ->when($validated['date_from'] ?? null, fn ($query, $date) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($validated['date_to'] ?? null, fn ($query, $date) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($date)))
            ->latest('created_at')
            ->latest('id')
            ->paginate((int) ($validated['per_page'] ?? 20));

        return response()->json([
            'data' => ActivityTimelineResource::collection($activity->items()),
            'meta' => [
                'current_page' => $activity->currentPage(),
                'last_page' => $activity->lastPage(),
                'per_page' => $activity->perPage(),
                'total' => $activity->total(),
                'from' => $activity->firstItem(),
                'to' => $activity->lastItem(),
            ],
        ]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|unique:users,email',
            'phone' => 'nullable|string|max:30|unique:users,phone',
            'photo' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:10240',
            'password' => 'required|string|min:8|confirmed',
            'status' => 'nullable|in:active,inactive',
            'role_ids' => 'required|array|min:1',
            'role_ids.*' => 'exists:roles,id',
        ]);

        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store('uploads/users', 'public')
            : null;

        $user = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'photo' => $photoPath,
            'password' => Hash::make($validated['password']),
            'user_type' => 'admin',
            'status' => $validated['status'] ?? 'active',
        ]);

        $user->roles()->sync($validated['role_ids']);
        $this->clearUserAccessCaches($user);
        $user->load('roles');

        $this->activityTimelineService->record(
            eventKey: 'authorization.staff_created',
            subject: $user,
            moduleKey: 'authorization',
            title: 'Staff Account Created',
            description: "Administrator account {$user->name} was created.",
            userId: $request->user()?->id,
            group: 'security',
            type: 'staff_created',
            newValues: $user->only(['name', 'email', 'phone', 'status']) + ['role_ids' => $validated['role_ids']],
            severity: ActivityTimeline::SEVERITY_CRITICAL,
        );

        return response()->json(['status' => true, 'message' => 'Staff created successfully'], 201);
    }

    public function update(Request $request, User $user)
    {
        $validated = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'username' => 'nullable|string|max:255|unique:users,username,'.$user->id,
            'email' => 'sometimes|required|email|unique:users,email,'.$user->id,
            'phone' => 'nullable|string|max:30|unique:users,phone,'.$user->id,
            'photo' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:10240',
            'remove_photo' => 'nullable|boolean',
            'password' => 'nullable|string|min:8',
            'status' => 'nullable|in:active,inactive',
            'role_ids' => 'required|array|min:1',
            'role_ids.*' => 'exists:roles,id',
        ]);

        if (array_key_exists('status', $validated) && $validated['status'] !== $user->status) {
            abort_unless($request->user()?->hasPermission('user-status'), 403);
        }

        if (! empty($validated['password'])) {
            abort_unless($request->user()?->hasPermission('user-reset-password'), 403);
        }

        if ($guardResponse = $this->guardSuperAdminUpdate($user, $validated)) {
            return $guardResponse;
        }

        $oldValues = $user->only(['name', 'username', 'email', 'phone', 'status']) + [
            'role_ids' => $user->roles()->pluck('roles.id')->all(),
        ];
        $data = [];

        foreach (['name', 'username', 'email', 'phone', 'status'] as $field) {
            if (array_key_exists($field, $validated)) {
                $data[$field] = $validated[$field];
            }
        }

        if (! empty($validated['password'])) {
            $data['password'] = Hash::make($validated['password']);
        }

        if ($request->boolean('remove_photo') && ! $request->hasFile('photo')) {
            if (! empty($user->photo) && Storage::disk('public')->exists($user->photo)) {
                Storage::disk('public')->delete($user->photo);
            }

            $data['photo'] = null;
        }

        if ($request->hasFile('photo')) {
            // Delete old image if exists
            if (! empty($user->photo) && Storage::disk('public')->exists($user->photo)) {
                Storage::disk('public')->delete($user->photo);
            }

            $data['photo'] = $request->file('photo')->store('uploads/users', 'public');
        }

        $user->update($data);

        $user->roles()->sync($validated['role_ids']);
        $this->clearUserAccessCaches($user);

        $user->load('roles');

        $this->activityTimelineService->record(
            eventKey: 'authorization.staff_updated',
            subject: $user,
            moduleKey: 'authorization',
            title: 'Staff Account Updated',
            description: "Administrator account {$user->name} or its roles were updated.",
            userId: $request->user()?->id,
            group: 'security',
            type: 'staff_updated',
            oldValues: $oldValues,
            newValues: $user->only(['name', 'username', 'email', 'phone', 'status']) + ['role_ids' => $validated['role_ids']],
            severity: ActivityTimeline::SEVERITY_CRITICAL,
        );

        return response()->json(['status' => true, 'message' => 'Staff update successfully']);
    }

    public function destroy(User $user)
    {
        if ($guardResponse = $this->guardSuperAdminDelete(request(), $user)) {
            return $guardResponse;
        }

        $oldValues = $user->only(['name', 'username', 'email', 'phone', 'status']) + [
            'role_ids' => $user->roles()->pluck('roles.id')->all(),
        ];

        $this->activityTimelineService->record(
            eventKey: 'authorization.staff_deleted',
            subject: $user,
            moduleKey: 'authorization',
            title: 'Staff Account Deleted',
            description: "Administrator account {$user->name} was deleted.",
            userId: request()->user()?->id,
            group: 'security',
            type: 'staff_deleted',
            oldValues: $oldValues,
            severity: ActivityTimeline::SEVERITY_CRITICAL,
        );

        $user->roles()->detach();
        $this->clearUserAccessCaches($user);
        if (! empty($user->photo) && Storage::disk('public')->exists($user->photo)) {
            Storage::disk('public')->delete($user->photo);
        }
        $user->delete();

        return response()->json(['message' => 'Staff user deleted.']);
    }

    public function resetPassword(Request $request, User $user)
    {
        $validated = $request->validate([
            'password' => 'required|string|min:8|confirmed',
        ]);

        $user->update([
            'password' => Hash::make($validated['password']),
            'temp_password' => null,
            'reset_key' => null,
        ]);

        $this->activityTimelineService->record(
            eventKey: 'authorization.staff_password_reset',
            subject: $user,
            moduleKey: 'authorization',
            title: 'Staff Password Reset',
            description: "The password for administrator account {$user->name} was reset.",
            userId: $request->user()?->id,
            group: 'security',
            type: 'staff_password_reset',
            severity: ActivityTimeline::SEVERITY_CRITICAL,
        );

        return response()->json(['message' => 'Password reset successfully.']);
    }

    public function roles()
    {
        return response()->json(Role::where('role_for', 'admin')->get());
    }

    private function ensureCanViewProfile(Request $request, User $user): void
    {
        $viewer = $request->user();

        abort_unless(
            $viewer
                && (
                    (int) $viewer->id === (int) $user->id
                    || $viewer->isSuperAdmin()
                    || $viewer->hasPermission('user-list')
                ),
            403,
            'You are not allowed to view this staff profile.'
        );
    }

    private function guardSuperAdminUpdate(User $user, array $validated): ?JsonResponse
    {
        $user->loadMissing('roles');

        if (! $this->userHasSuperAdminRole($user)) {
            return null;
        }

        $nextStatus = $validated['status'] ?? $user->status;
        if ($user->status === 'active' && $nextStatus === 'inactive' && $this->activeSuperAdminCount() <= 1) {
            return $this->guardError('Last super admin cannot be deactivated.');
        }

        if (
            array_key_exists('role_ids', $validated)
            && ! $this->roleIdsContainSuperAdmin($validated['role_ids'])
            && $this->superAdminCount() <= 1
        ) {
            return $this->guardError('Last super admin role cannot be removed.');
        }

        return null;
    }

    private function guardSuperAdminDelete(Request $request, User $user): ?JsonResponse
    {
        $user->loadMissing('roles');
        $authUser = $request->user();

        if ($authUser && (int) $authUser->id === (int) $user->id) {
            return $this->guardError('You cannot delete himself.');
        }

        if (! $this->userHasSuperAdminRole($user)) {
            return null;
        }

        if ($this->superAdminCount() <= 1) {
            return $this->guardError('Last super admin cannot be deleted.');
        }

        return null;
    }

    private function userHasSuperAdminRole(User $user): bool
    {
        return $user->roles->contains('slug', self::SUPER_ADMIN_ROLE_SLUG);
    }

    private function roleIdsContainSuperAdmin(array $roleIds): bool
    {
        $superAdminRoleId = Role::where('slug', self::SUPER_ADMIN_ROLE_SLUG)->value('id');

        if (! $superAdminRoleId) {
            return false;
        }

        return collect($roleIds)->map(fn ($roleId) => (int) $roleId)->contains((int) $superAdminRoleId);
    }

    private function superAdminCount(): int
    {
        return User::whereHas('roles', function ($query) {
            $query->where('roles.slug', self::SUPER_ADMIN_ROLE_SLUG);
        })->count();
    }

    private function activeSuperAdminCount(): int
    {
        return User::where('status', 'active')
            ->whereHas('roles', function ($query) {
                $query->where('roles.slug', self::SUPER_ADMIN_ROLE_SLUG);
            })
            ->count();
    }

    private function guardError(string $message): JsonResponse
    {
        return response()->json([
            'status' => false,
            'message' => $message,
        ]);
    }

    private function clearUserAccessCaches(User $user): void
    {
        CacheManagementService::refreshSidebarAccessCache($user->id);
    }

    private function enabledModuleSlugs(): array
    {
        return app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE);
    }

    private function optionalModuleService(string $service): ?object
    {
        return class_exists($service) ? app($service) : null;
    }
}
