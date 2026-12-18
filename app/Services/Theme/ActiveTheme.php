<?php

namespace App\Services\Theme;

use Throwable;

class ActiveTheme
{
    public const BASE = 'default';

    private const RESOLVED = 'active_theme.resolved';

    /** @var list<string> */
    private static array $overrides = [];

    /**
     * The theme the site renders with. A saved theme whose files are gone or whose license is no
     * longer valid falls back to the base theme. Resolved once per request.
     */
    public static function key(): string
    {
        if (self::$overrides !== []) {
            return end(self::$overrides);
        }

        $app = app();

        if (! $app->bound(self::RESOLVED)) {
            $app->instance(self::RESOLVED, self::resolve());
        }

        return $app->make(self::RESOLVED);
    }

    /** Call after the saved theme changes so the next key() reads it again. */
    public static function forget(): void
    {
        app()->forgetInstance(self::RESOLVED);
    }

    /**
     * Run a callback with a specific theme treated as active (seeders, activation).
     */
    public static function using(string $theme, callable $callback): mixed
    {
        self::$overrides[] = self::normalize($theme);

        try {
            return $callback();
        } finally {
            array_pop(self::$overrides);
        }
    }

    public static function normalize(?string $theme): string
    {
        $theme = trim((string) $theme);

        return $theme !== '' ? $theme : self::BASE;
    }

    private static function resolve(): string
    {
        try {
            $theme = self::normalize((string) site_settings('theme_settings.active_theme', self::BASE, null, true));

            return $theme === self::BASE || app(ThemeRegistryService::class)->isUsable($theme) ? $theme : self::BASE;
        } catch (Throwable) {
            return self::BASE;
        }
    }
}
