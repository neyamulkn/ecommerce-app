<?php

namespace App\Http\Controllers;

use App\Services\Theme\ThemeStyleService;
use Illuminate\Http\JsonResponse;

/**
 * Web app manifest for the storefront, so phones can add the store to the home screen and open it full screen
 * like an app. Name, icon and colors follow the site's settings.
 */
class StorefrontManifestController extends Controller
{
    public function __invoke(ThemeStyleService $styles): JsonResponse
    {
        $site = (array) site_settings('site_settings', [], null, true);
        $branding = (array) site_settings('branding_settings', [], null, true);
        $colors = collect($styles->brandColors((array) site_settings('theme_settings', [], null, true)))->pluck('value', 'key');
        $name = trim((string) ($site['site_name'] ?? '')) ?: (string) config('app.name');
        $icon = trim((string) ($branding['favicon'] ?? '')) ?: '/assets/images/logo/fav-icon.svg';
        $iconType = str_ends_with(strtolower(strtok($icon, '?')), '.svg') ? 'image/svg+xml' : 'image/png';

        return response()->json([
            'name' => $name,
            // Home-screen label: the whole name when short, else its first word.
            'short_name' => mb_strlen($name) <= 12 ? $name : mb_substr(strtok($name, ' '), 0, 12),
            'description' => (string) ($site['site_description'] ?? ''),
            'start_url' => '/?source=pwa',
            'scope' => '/',
            'display' => 'standalone',
            'orientation' => 'portrait',
            'background_color' => (string) ($colors['background'] ?? '#ffffff'),
            'theme_color' => (string) ($colors['primary'] ?? '#2563eb'),
            'icons' => [
                ['src' => $icon, 'sizes' => 'any', 'type' => $iconType, 'purpose' => 'any'],
            ],
            'shortcuts' => [
                ['name' => 'Shop', 'url' => '/products'],
                ['name' => 'Cart', 'url' => '/cart'],
                ['name' => 'My orders', 'url' => '/account/orders'],
            ],
        ], 200, ['Content-Type' => 'application/manifest+json', 'Cache-Control' => 'public, max-age=3600'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    }
}
