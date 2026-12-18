<?php

namespace App\Services\Theme;

use App\Models\InstalledPackage;
use App\Support\Runtime\RuntimePackageInstaller;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * Activates the theme a license chose for the first install. A theme already on this server (shipped with the
 * application, or downloaded earlier) is only activated; any other is downloaded from the portal first. When that
 * fails the site keeps the default theme and the admin activates one later from Themes.
 */
class InstallThemeActivator
{
    public function __construct(
        private readonly ThemeRegistryService $themes,
        private readonly ThemeActivationService $activation,
        private readonly RuntimePackageInstaller $packages,
    ) {}

    /**
     * @param  array<string, mixed>  $catalog  the license catalog (RuntimePackageCatalog::get)
     * @return array{type: string, slug: string, name: string, reason: string}|null why it was skipped, or null
     */
    public function activate(array $catalog, string $domain): ?array
    {
        $slug = Str::slug((string) ($catalog['install_theme'] ?? ''));

        if ($slug === '') {
            return null;
        }

        $entry = collect($catalog['themes'] ?? [])->firstWhere('slug', $slug);

        try {
            $key = $this->localKey($slug) ?? $this->download($slug, (array) $entry, $domain);
            $this->activation->activate($key, includeDemo: true);

            return null;
        } catch (Throwable $exception) {
            report($exception);

            return [
                'type' => InstalledPackage::TYPE_THEME,
                'slug' => $slug,
                'name' => (string) ($entry['name'] ?? $slug),
                'reason' => 'The theme could not be activated, so the default theme is active. Activate it from Themes.',
            ];
        }
    }

    /** Key of a usable theme with this slug on this server, or null when it has to be downloaded. */
    private function localKey(string $slug): ?string
    {
        $key = $this->themes->keyForSlug($slug);

        return $key !== null && in_array($key, $this->themes->keys(), true) ? $key : null;
    }

    /** @param  array<string, mixed>  $entry */
    private function download(string $slug, array $entry, string $domain): string
    {
        $version = (string) ($entry['latest_version'] ?? '');

        if (! ($entry['can_download'] ?? false) || $version === '') {
            throw new RuntimeException("Theme [{$slug}] has no downloadable version on this license.");
        }

        $this->packages->install(InstalledPackage::TYPE_THEME, $slug, $domain, $version, $entry['expires_at'] ?? null);

        return $this->localKey($slug) ?? throw new RuntimeException("Theme [{$slug}] was downloaded but is not usable.");
    }
}
