<?php

namespace Modules\MultiVendor\Services;

use App\Models\Permission;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Modules\MultiVendor\Models\Seller;

class SellerPermissionService
{
    /** @return list<string> */
    public function keysFor(Seller $seller, User $user): array
    {
        if ($this->isOwner($seller, $user)) {
            return ['*'];
        }

        return Cache::remember($this->cacheKey($seller, $user), 3600, fn (): array => Permission::query()
            ->join('role_permissions', 'permissions.id', '=', 'role_permissions.permission_id')
            ->join('roles', 'role_permissions.role_id', '=', 'roles.id')
            ->join('seller_memberships', 'roles.id', '=', 'seller_memberships.role_id')
            ->where('seller_memberships.seller_id', $seller->id)
            ->where('seller_memberships.user_id', $user->id)
            ->where('seller_memberships.status', 'active')
            ->where('roles.role_for', 'vendor')
            ->where(function ($query) use ($seller): void {
                $query->whereNull('roles.seller_id')->orWhere('roles.seller_id', $seller->id);
            })
            ->where('roles.is_active', true)
            ->where('permissions.status', true)
            ->where('permissions.permission_key', 'like', 'seller-%')
            ->distinct()
            ->orderBy('permissions.permission_key')
            ->pluck('permissions.permission_key')
            ->all());
    }

    public function allows(Seller $seller, User $user, string $permission): bool
    {
        return $this->isOwner($seller, $user) || in_array($permission, $this->keysFor($seller, $user), true);
    }

    public function isOwner(Seller $seller, User $user): bool
    {
        return (int) $seller->user_id === (int) $user->id;
    }

    public function forget(Seller|int $seller, User|int $user): void
    {
        Cache::forget($this->cacheKey($seller, $user));
    }

    public function forgetSeller(Seller|int $seller): void
    {
        $sellerId = $seller instanceof Seller ? $seller->id : $seller;

        Cache::forever($this->sellerVersionKey($sellerId), (string) Str::uuid());
    }

    private function cacheKey(Seller|int $seller, User|int $user): string
    {
        $sellerId = $seller instanceof Seller ? $seller->id : $seller;
        $userId = $user instanceof User ? $user->id : $user;
        $sidebarVersion = Cache::get('sidebar_cache_version', '1');
        $sellerVersion = Cache::rememberForever(
            $this->sellerVersionKey($sellerId),
            fn (): string => '1'
        );

        return "seller:{$sellerId}:access:{$sellerVersion}:sidebar:{$sidebarVersion}:user:{$userId}:permissions";
    }

    private function sellerVersionKey(int $sellerId): string
    {
        return "seller:{$sellerId}:permission_version";
    }
}
