<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

/** A package can be licensed and enabled while its files are not on the site: it is skipped, not loaded. */
class PackageMissingFilesTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_enabled_package_without_files_is_skipped_with_one_warning(): void
    {
        Log::spy();

        foreach ([
            ['module', 'crm'],
            ['module', 'ghost-portal'],
            ['addon', 'ghost-gateway'],
        ] as [$type, $slug]) {
            InstalledPackage::query()->create([
                'package_type' => $type,
                'slug' => $slug,
                'name' => $slug,
                'status' => InstalledPackage::STATUS_ENABLED,
                'source' => 'authority',
            ]);
        }

        $packages = app(PackageStatusService::class);
        $packages->forget();

        $this->assertTrue($packages->isRuntimeAllowed('crm'));
        $this->assertFalse($packages->isRuntimeAllowed('ghost-portal'));
        $this->assertFalse($packages->isRuntimeAllowed('ghost-gateway'));
        $this->assertSame(['crm'], $packages->enabledSlugs());
        // The license record stays as it is.
        $this->assertTrue($packages->isEnabled('ghost-portal'));

        $packages->enabledSlugs();
        Log::shouldHaveReceived('warning')->twice();
    }
}
