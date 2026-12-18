<?php

namespace Tests\Unit\MultiVendor;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Services\SellerPermissionService;
use ReflectionMethod;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('MultiVendor')]
class SellerPermissionServiceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
    }

    public function test_owner_has_full_access_without_a_permission_query(): void
    {
        $service = app(SellerPermissionService::class);
        $seller = $this->seller(10, 20);
        $owner = $this->user(20);

        $this->assertSame(['*'], $service->keysFor($seller, $owner));
        $this->assertTrue($service->allows($seller, $owner, 'seller-products-manage'));
    }

    public function test_seller_version_rotates_all_staff_permission_cache_keys(): void
    {
        $service = app(SellerPermissionService::class);
        $seller = $this->seller(10, 20);
        $staff = $this->user(30);
        $initialKey = $this->cacheKey($service, $seller, $staff);

        $service->forgetSeller($seller);

        $this->assertNotSame($initialKey, $this->cacheKey($service, $seller, $staff));
    }

    public function test_sidebar_version_rotates_permission_cache_keys_after_module_changes(): void
    {
        $service = app(SellerPermissionService::class);
        $seller = $this->seller(10, 20);
        $staff = $this->user(30);
        $initialKey = $this->cacheKey($service, $seller, $staff);

        Cache::forever('sidebar_cache_version', 'module-change-2');

        $this->assertNotSame($initialKey, $this->cacheKey($service, $seller, $staff));
    }

    private function cacheKey(SellerPermissionService $service, Seller $seller, User $user): string
    {
        $method = new ReflectionMethod($service, 'cacheKey');

        return $method->invoke($service, $seller, $user);
    }

    private function seller(int $id, int $ownerId): Seller
    {
        $seller = new Seller;
        $seller->id = $id;
        $seller->user_id = $ownerId;

        return $seller;
    }

    private function user(int $id): User
    {
        $user = new User;
        $user->id = $id;

        return $user;
    }
}
