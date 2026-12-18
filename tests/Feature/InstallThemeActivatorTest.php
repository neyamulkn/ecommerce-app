<?php

namespace Tests\Feature;

use App\Services\Theme\ActiveTheme;
use App\Services\Theme\InstallThemeActivator;
use App\Support\Runtime\RuntimePackageInstaller;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery\MockInterface;
use RuntimeException;
use Tests\TestCase;

/**
 * The license chooses the theme a site starts with. A theme already on the server is only activated; any other is
 * downloaded first; and whatever goes wrong, the site keeps working on the default theme.
 */
class InstallThemeActivatorTest extends TestCase
{
    use RefreshDatabase;

    public function test_without_an_install_theme_the_default_theme_stays_active(): void
    {
        $this->mock(RuntimePackageInstaller::class, fn (MockInterface $mock) => $mock->shouldNotReceive('install'));

        $this->assertNull(app(InstallThemeActivator::class)->activate(['themes' => []], 'example.test'));
        $this->assertSame(ActiveTheme::BASE, $this->activeTheme());
    }

    public function test_a_theme_shipped_with_the_application_is_activated_without_downloading_it(): void
    {
        $this->mock(RuntimePackageInstaller::class, fn (MockInterface $mock) => $mock->shouldNotReceive('install'));

        $skipped = app(InstallThemeActivator::class)->activate([
            'install_theme' => 'gofly',
            'themes' => [['slug' => 'gofly', 'name' => 'Gofly', 'can_download' => true, 'latest_version' => '1.0.0']],
        ], 'example.test');

        $this->assertNull($skipped);
        $this->assertSame('Gofly', $this->activeTheme());
    }

    public function test_a_theme_that_cannot_be_downloaded_is_skipped_and_the_default_theme_stays(): void
    {
        $this->mock(RuntimePackageInstaller::class, fn (MockInterface $mock) => $mock->shouldNotReceive('install'));

        $skipped = app(InstallThemeActivator::class)->activate([
            'install_theme' => 'store-only-theme',
            'themes' => [['slug' => 'store-only-theme', 'name' => 'Store Only', 'can_download' => false, 'latest_version' => '1.0.0']],
        ], 'example.test');

        $this->assertSame('store-only-theme', $skipped['slug']);
        $this->assertSame(ActiveTheme::BASE, $this->activeTheme());
    }

    public function test_a_failed_download_is_skipped_and_the_default_theme_stays(): void
    {
        $this->mock(RuntimePackageInstaller::class, fn (MockInterface $mock) => $mock->shouldReceive('install')
            ->once()
            ->with('theme', 'store-only-theme', 'example.test', '2.1.0', null)
            ->andThrow(new RuntimeException('The central portal refused or could not provide this package.')));

        $skipped = app(InstallThemeActivator::class)->activate([
            'install_theme' => 'store-only-theme',
            'themes' => [['slug' => 'store-only-theme', 'name' => 'Store Only', 'can_download' => true, 'latest_version' => '2.1.0']],
        ], 'example.test');

        $this->assertSame('Store Only', $skipped['name']);
        $this->assertSame(ActiveTheme::BASE, $this->activeTheme());
    }

    private function activeTheme(): string
    {
        ActiveTheme::forget();

        return ActiveTheme::key();
    }
}
