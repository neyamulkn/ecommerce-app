<?php

namespace App\Services\Theme;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Symfony\Component\HttpFoundation\Cookie;
use Throwable;

/**
 * Previewing a theme that is not active, like Shopify's theme preview: a short-lived encrypted cookie, set only
 * through the admin's signed preview link, makes the public site (pages, reloads and its API calls) use that theme
 * for this browser. Nothing is saved and other visitors keep seeing the active theme.
 */
class ThemePreview
{
    public const COOKIE = 'theme_preview';

    /** Sent by the public frontend's API client while previewing, so admin requests never switch theme. */
    public const HEADER = 'X-Theme-Preview';

    public const MINUTES = 60;

    private const ACTIVE = 'theme_preview.active';

    public function __construct(private readonly ThemeRegistryService $themes) {}

    public function cookieFor(string $theme): Cookie
    {
        $value = Crypt::encryptString(json_encode(['theme' => $theme, 'expires' => now()->addMinutes(self::MINUTES)->timestamp]));

        return cookie(self::COOKIE, $value, self::MINUTES, httpOnly: true, sameSite: 'lax');
    }

    public function forgetCookie(): Cookie
    {
        return cookie()->forget(self::COOKIE);
    }

    /** The installed theme this request's preview cookie names, or null when there is none (or it expired). */
    public function themeFrom(Request $request): ?string
    {
        $value = $request->cookies->get(self::COOKIE);

        if (! is_string($value) || $value === '') {
            return null;
        }

        try {
            $payload = json_decode(Crypt::decryptString($value), true);
        } catch (Throwable) {
            return null;
        }

        $theme = (string) ($payload['theme'] ?? '');

        return (int) ($payload['expires'] ?? 0) > now()->timestamp && in_array($theme, $this->themes->keys(), true)
            ? $theme
            : null;
    }

    /** Make this request use the previewed theme (ActiveTheme::key() returns it). */
    public static function apply(string $theme): void
    {
        app()->instance('active_theme.resolved', $theme);
        app()->instance(self::ACTIVE, $theme);
    }

    /** The theme being previewed in this request, or null on a normal request. */
    public static function active(): ?string
    {
        return app()->bound(self::ACTIVE) ? app(self::ACTIVE) : null;
    }
}
