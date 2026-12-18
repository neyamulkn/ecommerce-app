<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Services\Packages\PackageStatusService;
use App\Services\Theme\ThemeRegistryService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * A theme installed from the store is recorded under its store slug ("storedemo") while its folder is its key
 * ("StoreDemo"). Its license must still apply: an uninstalled or expired store theme cannot be used.
 */
class ThemeLicenseRecordTest extends TestCase
{
    use RefreshDatabase;

    /** A store-installed theme whose folder key ("StoreDemo") differs from its store slug ("storedemo"). */
    private const FIXTURE_THEME = 'StoreDemo';

    protected function setUp(): void
    {
        parent::setUp();

        File::ensureDirectoryExists(resource_path('js/themes/'.self::FIXTURE_THEME));
        File::put(resource_path('js/themes/'.self::FIXTURE_THEME.'/theme.json'), json_encode([
            'key' => self::FIXTURE_THEME,
            'name' => 'Store Demo',
            'version' => '1.0.0',
        ]));
    }

    protected function tearDown(): void
    {
        File::deleteDirectory(resource_path('js/themes/'.self::FIXTURE_THEME));

        parent::tearDown();
    }

    public function test_an_uninstalled_store_theme_with_a_multi_word_key_leaves_the_list(): void
    {
        $this->storeRecord(['status' => InstalledPackage::STATUS_UNINSTALLED]);

        $this->assertNotContains(self::FIXTURE_THEME, $this->registry()->keys());
    }

    public function test_an_expired_store_theme_with_a_multi_word_key_is_not_usable(): void
    {
        $this->storeRecord(['entitlement_status' => InstalledPackage::ENTITLEMENT_EXPIRED]);

        $theme = collect($this->registry()->themes())->firstWhere('value', self::FIXTURE_THEME);

        $this->assertFalse($theme['usable']);
        $this->assertTrue($theme['removable']);
    }

    public function test_an_active_store_theme_with_a_multi_word_key_is_usable_and_removable(): void
    {
        $this->storeRecord([]);

        $theme = collect($this->registry()->themes())->firstWhere('value', self::FIXTURE_THEME);

        $this->assertTrue($theme['usable']);
        $this->assertTrue($theme['removable']);
    }

    private function storeRecord(array $attributes): void
    {
        InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_THEME,
            'slug' => 'storedemo',
            'name' => 'Store Demo',
            'version' => '1.0.0',
            'status' => InstalledPackage::STATUS_ENABLED,
            'source' => 'authority',
            'entitlement_status' => InstalledPackage::ENTITLEMENT_ACTIVE,
            ...$attributes,
        ]);
    }

    private function registry(): ThemeRegistryService
    {
        app()->forgetInstance(PackageStatusService::class);

        return app(ThemeRegistryService::class);
    }
}
