<?php

namespace Modules\MultiVendor\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Modules\MultiVendor\Services\SellerPermissionService;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Symfony\Component\HttpFoundation\Response;

class EnsureSellerPermission
{
    public function __construct(
        private readonly SellerPortalAccountService $accounts,
        private readonly SellerPermissionService $permissions,
    ) {}

    public function handle(Request $request, Closure $next, string ...$required): Response
    {
        $user = $request->user('seller');

        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $seller = $this->accounts->activeSeller($user);
        $isOwner = $this->permissions->isOwner($seller, $user);
        $permissionKeys = $isOwner ? ['*'] : $this->permissions->keysFor($seller, $user);
        $allowed = $required === []
            || $isOwner
            || array_intersect($required, $permissionKeys) !== [];

        if (! $allowed) {
            return response()->json([
                'message' => 'You do not have permission to perform this action.',
                'required_permissions' => $required,
            ], 403);
        }

        $request->attributes->set('seller_account', $seller);
        $request->attributes->set('seller_permission_keys', $permissionKeys);

        return $next($request);
    }
}
