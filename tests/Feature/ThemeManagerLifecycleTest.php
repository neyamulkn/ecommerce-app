<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Models\Role;
use App\Models\User;
use App\Services\Theme\ActiveTheme;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** The admin's theme lifecycle: activate, deactivate back to the default theme, and uninstall a store theme. */
class ThemeManagerLifecycleTest extends TestCase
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
        // Activating a theme publishes its built assets, so the fixture carries a minimal build.
        File::ensureDirectoryExists(resource_path('js/themes/'.self::FIXTURE_THEME.'/dist/1.0.0'));
        File::put(resource_path('js/themes/'.self::FIXTURE_THEME.'/dist/1.0.0/theme.js'), 'export default {};');
        File::put(resource_path('js/themes/'.self::FIXTURE_THEME.'/dist/manifest.json'), json_encode([
            'schema' => 1,
            'format' => 'es',
            'kind' => 'theme',
            'key' => self::FIXTURE_THEME,
            'version' => '1.0.0',
            'surfaces' => ['frontend'],
            'assets' => ['js' => '1.0.0/theme.js'],
            'modules' => (object) [],
        ]));

        $user = User::factory()->create();
        $user->roles()->attach(Role::create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]));
        Sanctum::actingAs($user);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory(resource_path('js/themes/'.self::FIXTURE_THEME));
        File::deleteDirectory(public_path('package-builds/themes/storedemo'));

        parent::tearDown();
    }

    public function test_a_theme_is_activated_and_deactivated_back_to_the_default_theme(): void
    {
        $this->postJson('/api/v1/admin/theme-manager/activate', ['theme' => 'Gofly'])->assertOk();
        $this->assertSame('Gofly', $this->activeTheme());
        $this->getJson('/api/v1/admin/theme-manager')->assertJsonPath('data.active_theme', 'Gofly');

        $this->postJson('/api/v1/admin/theme-manager/deactivate')->assertOk();
        $this->assertSame(ActiveTheme::BASE, $this->activeTheme());
    }

    public function test_a_store_theme_is_uninstalled_only_when_it_is_not_active(): void
    {
        InstalledPackage::query()->create([
            'package_type' => InstalledPackage::TYPE_THEME,
            'slug' => 'storedemo',
            'name' => 'Store Demo',
            'version' => '1.0.0',
            'status' => InstalledPackage::STATUS_ENABLED,
            'source' => 'authority',
            'entitlement_status' => InstalledPackage::ENTITLEMENT_ACTIVE,
        ]);

        $this->postJson('/api/v1/admin/theme-manager/activate', ['theme' => self::FIXTURE_THEME])->assertOk();
        $this->postJson('/api/v1/admin/theme-manager/storedemo/uninstall')->assertStatus(422);

        $this->postJson('/api/v1/admin/theme-manager/deactivate')->assertOk();
        $this->postJson('/api/v1/admin/theme-manager/storedemo/uninstall')->assertOk();

        $themes = collect($this->getJson('/api/v1/admin/theme-manager')->json('data.themes'))->pluck('value');
        $this->assertNotContains(self::FIXTURE_THEME, $themes);
    }

    public function test_a_theme_shipped_with_the_application_cannot_be_uninstalled(): void
    {
        $this->postJson('/api/v1/admin/theme-manager/gofly/uninstall')->assertStatus(422);
    }

    private function activeTheme(): string
    {
        ActiveTheme::forget();

        return ActiveTheme::key();
    }
}
