<?php

namespace Modules\MultiVendor\Services;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerMembership;

class SellerRoleService
{
    public function __construct(private readonly SellerPermissionService $permissions) {}

    public function paginate(Seller $seller, array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return Role::query()
            ->select(['roles.id', 'roles.name', 'roles.slug', 'roles.description', 'roles.is_active', 'roles.seller_id'])
            ->selectSub(
                SellerMembership::query()
                    ->selectRaw('count(*)')
                    ->whereColumn('seller_memberships.role_id', 'roles.id')
                    ->where('seller_memberships.seller_id', $seller->id),
                'members_count'
            )
            ->with(['permissions' => fn ($query) => $query
                ->select(['permissions.id', 'permissions.permission_key', 'permissions.name'])
                ->where('permissions.permission_key', 'like', 'seller-%')])
            ->where('roles.role_for', 'vendor')
            ->where(function ($query) use ($seller): void {
                $query->where('roles.seller_id', $seller->id)
                    ->orWhere('roles.slug', 'seller-owner');
            })
            ->when($search !== '', fn ($query) => $query->where('roles.name', 'like', "%{$search}%"))
            ->orderByRaw("CASE WHEN roles.slug = 'seller-owner' THEN 0 ELSE 1 END")
            ->orderBy('roles.id')
            ->cursorPaginate(min(50, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function permissionOptions(): array
    {
        return Permission::query()
            ->select(['id', 'module_id', 'permission_key', 'name', 'action'])
            ->with([
                'module:id,parent_id,name',
                'module.parent:id,name',
            ])
            ->where('status', true)
            ->where('permission_key', 'like', 'seller-%')
            ->orderBy('permission_key')
            ->get()
            ->map(fn (Permission $permission): array => [
                'id' => $permission->id,
                'key' => $permission->permission_key,
                'name' => $permission->name,
                'action' => $permission->action,
                'group' => $permission->module?->name
                    ?? 'Seller workspace',
            ])->all();
    }

    public function create(Seller $seller, array $data, int $creatorId): Role
    {
        return DB::transaction(function () use ($seller, $data, $creatorId): Role {
            $permissionIds = $this->validatedPermissionIds($data['permission_ids']);
            $role = Role::query()->create([
                'name' => $data['name'],
                'slug' => $this->uniqueSlug($seller, $data['name']),
                'role_for' => 'vendor',
                'seller_id' => $seller->id,
                'description' => $data['description'] ?? null,
                'created_by' => $creatorId,
                'is_active' => $data['is_active'] ?? true,
            ]);
            $role->permissions()->sync($permissionIds);

            return $this->fresh($seller, $role);
        });
    }

    public function update(Seller $seller, Role $role, array $data): Role
    {
        $this->owned($seller, $role);

        return DB::transaction(function () use ($seller, $role, $data): Role {
            $permissionIds = $this->validatedPermissionIds($data['permission_ids']);
            $role->update([
                'name' => $data['name'],
                'description' => $data['description'] ?? null,
                'is_active' => $data['is_active'] ?? true,
            ]);
            $role->permissions()->sync($permissionIds);
            $this->permissions->forgetSeller($seller);

            return $this->fresh($seller, $role);
        });
    }

    public function delete(Seller $seller, Role $role): void
    {
        $this->owned($seller, $role);
        if (SellerMembership::query()->where('seller_id', $seller->id)->where('role_id', $role->id)->exists()) {
            throw ValidationException::withMessages(['role' => ['Move staff members to another role before deleting this role.']]);
        }

        $role->delete();
    }

    public function owned(Seller $seller, Role $role): Role
    {
        abort_unless($role->role_for === 'vendor' && (int) $role->seller_id === (int) $seller->id, 404);

        return $role;
    }

    private function validatedPermissionIds(array $ids): array
    {
        $valid = Permission::query()
            ->whereIn('id', array_values(array_unique($ids)))
            ->where('status', true)
            ->where('permission_key', 'like', 'seller-%')
            ->pluck('id')
            ->all();

        if (count($valid) !== count(array_unique($ids))) {
            throw ValidationException::withMessages(['permission_ids' => ['Only active seller permissions can be assigned.']]);
        }

        return $valid;
    }

    private function uniqueSlug(Seller $seller, string $name): string
    {
        $base = 'seller-'.$seller->id.'-'.(Str::slug($name) ?: 'role');
        $slug = $base;
        $suffix = 2;
        while (Role::query()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$suffix++;
        }

        return $slug;
    }

    private function fresh(Seller $seller, Role $role): Role
    {
        return Role::query()
            ->select(['roles.id', 'roles.name', 'roles.slug', 'roles.description', 'roles.is_active', 'roles.seller_id'])
            ->selectSub(SellerMembership::query()->selectRaw('count(*)')
                ->whereColumn('seller_memberships.role_id', 'roles.id')
                ->where('seller_memberships.seller_id', $seller->id), 'members_count')
            ->with(['permissions' => fn ($query) => $query->select(['permissions.id', 'permissions.permission_key', 'permissions.name'])])
            ->findOrFail($role->id);
    }
}
