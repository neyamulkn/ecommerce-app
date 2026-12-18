<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Support\Runtime\RuntimeLicensedPackageUpdater;
use App\Support\Runtime\RuntimePackageCatalog;
use App\Support\Runtime\RuntimePackageInstaller;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery\MockInterface;
use Tests\TestCase;

class RuntimeLicensedPackageUpdaterTest extends TestCase
{
    use RefreshDatabase;

    public function test_sync_installs_missing_and_updates_outdated_licensed_packages_only(): void
    {
        InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_MODULE,
            'slug' => 'hotel',
            'name' => 'Hotel',
            'version' => '1.0.0',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);
        InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_ADDON,
            'slug' => 'reports',
            'name' => 'Reports',
            'version' => '2.0.0',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);

        $this->mock(RuntimePackageCatalog::class, function (MockInterface $mock): void {
            $mock->shouldReceive('get')->once()->with('customer.test', true)->andReturn([
                'revision' => 'catalog-1',
                'cached' => false,
                'modules' => [
                    $this->package('hotel', '1.1.0'),
                    $this->package('unlicensed', '1.0.0', entitled: false),
                    $this->package('expired', '1.0.0', expired: true),
                ],
                'addons' => [
                    $this->package('reports', '2.0.0'),
                    $this->package('hotel-ai', '1.0.0'),
                    $this->package('coming-soon', '1.0.0', downloadable: false),
                ],
            ]);
        });
        $this->mock(RuntimePackageInstaller::class, function (MockInterface $mock): void {
            $mock->shouldReceive('install')
                ->once()
                ->with(InstalledPackage::TYPE_MODULE, 'hotel', 'customer.test', '1.1.0', null, false)
                ->andReturn(new InstalledPackage(['slug' => 'hotel', 'version' => '1.1.0']));
            $mock->shouldReceive('install')
                ->once()
                ->with(InstalledPackage::TYPE_ADDON, 'hotel-ai', 'customer.test', '1.0.0', null, true)
                ->andReturn(new InstalledPackage(['slug' => 'hotel-ai', 'version' => '1.0.0']));
        });

        $result = app(RuntimeLicensedPackageUpdater::class)->sync('customer.test');

        $this->assertSame('hotel', $result['updated'][0]['slug']);
        $this->assertSame('hotel-ai', $result['installed'][0]['slug']);
        $this->assertSame('reports', $result['unchanged'][0]['slug']);
        $this->assertSame('coming-soon', $result['skipped'][0]['slug']);
        $this->assertSame([], $result['failed']);
    }

    private function package(
        string $slug,
        string $version,
        bool $entitled = true,
        bool $expired = false,
        bool $downloadable = true,
    ): array {
        return [
            'slug' => $slug,
            'latest_version' => $version,
            'entitled' => $entitled,
            'expired' => $expired,
            'can_download' => $downloadable,
            'expires_at' => null,
        ];
    }
}
