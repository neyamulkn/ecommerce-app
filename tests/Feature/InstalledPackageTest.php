<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InstalledPackageTest extends TestCase
{
    use RefreshDatabase;

    public function test_modules_and_addons_share_one_table_with_type_scopes(): void
    {
        InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_MODULE,
            'slug' => 'example-module',
            'name' => 'Example Module',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);

        InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_ADDON,
            'slug' => 'example-addon',
            'name' => 'Example Addon',
            'status' => InstalledPackage::STATUS_DISABLED,
        ]);

        $this->assertDatabaseCount('installed_packages', 2);
        $this->assertSame(1, InstalledPackage::query()->modules()->count());
        $this->assertSame(1, InstalledPackage::query()->addons()->count());
        $this->assertSame(2, InstalledPackage::query()->count());
        $this->assertDatabaseHas('installed_packages', [
            'package_type' => InstalledPackage::TYPE_MODULE,
            'slug' => 'example-module',
        ]);
        $this->assertDatabaseHas('installed_packages', [
            'package_type' => InstalledPackage::TYPE_ADDON,
            'slug' => 'example-addon',
        ]);
    }

    public function test_runtime_status_is_cached_and_invalidated_after_package_changes(): void
    {
        $package = InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_MODULE,
            'slug' => 'crm',
            'name' => 'CRM',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);

        $status = app(PackageStatusService::class);

        $this->assertTrue($status->isRuntimeAllowed('crm'));

        $package->update(['status' => InstalledPackage::STATUS_DISABLED]);

        $this->assertFalse($status->isRuntimeAllowed('crm'));
    }

    public function test_expired_addon_is_blocked_without_disabling_its_parent_module(): void
    {
        InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_MODULE,
            'slug' => 'crm',
            'name' => 'CRM',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);

        InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_ADDON,
            'slug' => 'crm-ai',
            'name' => 'CRM AI',
            'scope' => 'module',
            'module_slug' => 'crm',
            'source' => 'authority',
            'status' => InstalledPackage::STATUS_ENABLED,
            'entitlement_status' => InstalledPackage::ENTITLEMENT_ACTIVE,
            'entitled_until' => now()->subMinute(),
        ]);

        $status = app(PackageStatusService::class);

        $this->assertTrue($status->isRuntimeAllowed('crm'));
        $this->assertFalse($status->isRuntimeAllowed('crm-ai'));
    }
}
