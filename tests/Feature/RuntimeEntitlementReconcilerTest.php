<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Support\Runtime\RuntimeEntitlementReconciler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RuntimeEntitlementReconcilerTest extends TestCase
{
    use RefreshDatabase;

    public function test_expired_authority_package_is_disabled_without_touching_other_packages(): void
    {
        InstalledPackage::query()->create([
            'slug' => 'hotel',
            'name' => 'Hotel',
            'status' => InstalledPackage::STATUS_ENABLED,
            'source' => 'authority',
        ]);

        app(RuntimeEntitlementReconciler::class)->reconcile([[
            'type' => 'module',
            'slug' => 'hotel',
            'active' => false,
            'expires_at' => now()->subMinute()->toIso8601String(),
        ]]);

        $module = InstalledPackage::query()->where('slug', 'hotel')->firstOrFail();

        $this->assertSame(InstalledPackage::STATUS_ENABLED, $module->status);
        $this->assertSame(InstalledPackage::ENTITLEMENT_EXPIRED, $module->entitlement_status);
        $this->assertFalse($module->isRuntimeAllowed());
        $this->assertNotNull($module->entitled_until);
    }

    public function test_renewed_package_is_re_enabled_only_when_entitlement_disabled_it(): void
    {
        InstalledPackage::query()->create([
            'slug' => 'hotel',
            'name' => 'Hotel',
            'status' => InstalledPackage::STATUS_ENABLED,
            'source' => 'authority',
            'entitlement_status' => InstalledPackage::ENTITLEMENT_EXPIRED,
        ]);

        app(RuntimeEntitlementReconciler::class)->reconcile([[
            'type' => 'module',
            'slug' => 'hotel',
            'active' => true,
            'expires_at' => now()->addMonth()->toIso8601String(),
        ]]);

        $module = InstalledPackage::query()->where('slug', 'hotel')->firstOrFail();

        $this->assertSame(InstalledPackage::STATUS_ENABLED, $module->status);
        $this->assertSame(InstalledPackage::ENTITLEMENT_ACTIVE, $module->entitlement_status);
        $this->assertTrue($module->isRuntimeAllowed());
        $this->assertNotNull($module->entitled_until);
    }
}
