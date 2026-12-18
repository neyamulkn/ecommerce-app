<?php

namespace Modules\HRM\Services;

use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * Thin HRM-specific wrapper around the core NotificationService. HRM has no
 * employee self-service login, so "notify the employee" only has an effect
 * when that employee is linked to a staff account (employees.user_id).
 */
class HRMNotificationService
{
    public function __construct(private readonly NotificationService $notifications)
    {
    }

    public function notify(int $userId, string $type, string $title, string $message, ?Model $notifiable = null, array $data = []): void
    {
        $this->notifications->sendToUser(
            userId: $userId,
            type: $type,
            title: $title,
            message: $message,
            notifiable: $notifiable,
            data: $data,
            panel: 'admin',
        );
    }

    public function notifyMany(array $userIds, string $type, string $title, string $message, ?Model $notifiable = null, array $data = []): void
    {
        foreach (array_unique(array_filter($userIds)) as $userId) {
            $this->notify((int) $userId, $type, $title, $message, $notifiable, $data);
        }
    }

    /**
     * Same as usersWithPermission(), but returns {id, name, email} instead
     * of bare IDs — used to show admins *who* currently holds a permission
     * (e.g. "who counts as HR") directly in HRM Settings, rather than
     * leaving that implicit in Roles & Permissions elsewhere in the app.
     */
    public function usersWithPermissionDetailed(string $permissionKey): array
    {
        return User::query()
            ->whereIn('id', $this->usersWithPermission($permissionKey))
            ->orderBy('name')
            ->get(['id', 'name', 'email'])
            ->toArray();
    }

    /**
     * Every admin user holding the given permission key, including super
     * admins (who bypass explicit permission grants elsewhere in the app).
     */
    public function usersWithPermission(string $permissionKey): array
    {
        $viaPermission = DB::table('users')
            ->join('user_roles', 'users.id', '=', 'user_roles.user_id')
            ->join('roles', 'user_roles.role_id', '=', 'roles.id')
            ->join('role_permissions', 'roles.id', '=', 'role_permissions.role_id')
            ->join('permissions', 'role_permissions.permission_id', '=', 'permissions.id')
            ->where('permissions.permission_key', $permissionKey)
            ->where('roles.is_active', true)
            ->where('permissions.status', true)
            ->where('users.user_type', 'admin')
            ->distinct()
            ->pluck('users.id');

        $superAdmins = User::query()
            ->where('user_type', 'admin')
            ->whereHas('roles', fn ($q) => $q->where('slug', 'super-admin'))
            ->pluck('id');

        return $viaPermission->merge($superAdmins)->unique()->values()->all();
    }
}
