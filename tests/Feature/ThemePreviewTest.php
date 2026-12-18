<?php

namespace Tests\Feature;

use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemePreview;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

/**
 * A theme preview follows the admin through the public site (pages, reloads and the frontend's API calls) and
 * never reaches the admin screens or other visitors.
 */
class ThemePreviewTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // Probes that report the theme a request runs with.
        foreach (['/preview-probe', '/api/preview-probe', '/admin/preview-probe'] as $path) {
            Route::get($path, fn () => response(ActiveTheme::key()));
        }
    }

    public function test_the_signed_link_sets_the_preview_cookie_and_opens_the_site(): void
    {
        $response = $this->get(URL::temporarySignedRoute('theme.preview', now()->addMinutes(10), ['theme' => 'Gofly']));

        $response->assertRedirect('/');
        $response->assertCookie(ThemePreview::COOKIE, null, false);
    }

    public function test_the_public_site_and_marked_api_calls_use_the_previewed_theme(): void
    {
        $this->withPreview('Gofly')->get('/preview-probe')
            ->assertSee('Gofly')
            ->assertHeader('Cache-Control', 'no-store, private');

        $this->withPreview('Gofly')->get('/api/preview-probe', [ThemePreview::HEADER => '1'])->assertSee('Gofly');
    }

    public function test_admin_screens_and_unmarked_api_calls_keep_the_active_theme(): void
    {
        $this->withPreview('Gofly')->get('/admin/preview-probe')->assertSee(ActiveTheme::BASE);
        $this->withPreview('Gofly')->get('/api/preview-probe')->assertSee(ActiveTheme::BASE);
    }

    public function test_an_expired_or_forged_preview_cookie_is_ignored(): void
    {
        $expired = Crypt::encryptString(json_encode(['theme' => 'Gofly', 'expires' => now()->subMinute()->timestamp]));

        $this->withUnencryptedCookie(ThemePreview::COOKIE, $expired)->get('/preview-probe')->assertSee(ActiveTheme::BASE);
        $this->withUnencryptedCookie(ThemePreview::COOKIE, 'not-encrypted')->get('/preview-probe')->assertSee(ActiveTheme::BASE);
        // Only installed themes can be previewed.
        $this->withPreview('MissingTheme')->get('/preview-probe')->assertSee(ActiveTheme::BASE);
    }

    public function test_exit_clears_the_preview_and_can_open_the_activate_dialog(): void
    {
        $this->withPreview('Gofly')->get(route('theme.preview.exit', ['activate' => 'Gofly']))
            ->assertRedirect('/admin/themes?activate=Gofly')
            ->assertCookieExpired(ThemePreview::COOKIE);
        $this->get(route('theme.preview.exit'))->assertRedirect('/');
    }

    private function withPreview(string $theme): static
    {
        return $this->withUnencryptedCookie(ThemePreview::COOKIE, app(ThemePreview::class)->cookieFor($theme)->getValue());
    }
}
