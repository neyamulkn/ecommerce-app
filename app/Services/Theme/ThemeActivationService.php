<?php

namespace App\Services\Theme;

use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\Packages\RuntimePackageAssetService;
use App\Services\SiteSettingService;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class ThemeActivationService
{
    public const SOURCE_NONE = 'none';

    public function __construct(
        private readonly ThemeRegistryService $themes,
        private readonly RuntimePackageAssetService $runtimeAssets,
        private readonly ThemeLayoutCopier $layouts,
        private readonly ThemeDemoImporter $demo,
    ) {}

    /** Stop using the current theme: the site goes back to the default theme and nothing is removed. */
    public function deactivate(): array
    {
        return $this->activate(ActiveTheme::BASE, self::SOURCE_NONE);
    }

    /**
     * Activate a theme. Layouts the theme does not have yet are copied from $contentSource
     * (the previously active theme by default); existing layouts of either theme are never
     * overwritten or removed. With $includeDemo the theme's own footer, header, menus and demo
     * pages are added; existing pages are never replaced.
     *
     * @return array{previous: string, active: string, copied: array{pages: int, templates: int, menus: int}, demo_imported: bool}
     */
    public function activate(string $theme, ?string $contentSource = null, bool $includeDemo = false): array
    {
        $theme = ActiveTheme::normalize($theme);

        if (! in_array($theme, $this->themes->keys(), true)) {
            throw new InvalidArgumentException("Theme [{$theme}] is not installed.");
        }

        $previous = ActiveTheme::key();
        $source = ActiveTheme::normalize($contentSource ?? $previous);
        $copied = ['pages' => 0, 'templates' => 0, 'menus' => 0];

        DB::transaction(function () use ($theme, $source, $includeDemo, &$copied): void {
            // The theme's own footer, header and menus come first, so a copied layout of the previous theme
            // does not hide them. Pages are the admin's content: those are copied first and the demo only adds
            // pages the site does not have yet.
            if ($includeDemo) {
                $this->demo->import($theme, ThemeDemoImporter::MODE_MISSING, ['menus', 'templates']);
            }

            if ($source !== self::SOURCE_NONE && $source !== $theme) {
                $copied = $this->layouts->copyMissing($source, $theme);
            }

            if ($includeDemo) {
                $this->demo->import($theme, ThemeDemoImporter::MODE_MISSING, ['pages']);
            }

            $this->runtimeAssets->publishTheme($theme);

            $settings = site_settings('theme_settings', [], null, true);
            SiteSettingService::updateOrCreate('theme_settings', [
                ...(is_array($settings) ? $settings : []),
                'active_theme' => $theme,
            ]);
        });

        ActiveTheme::forget();
        BuilderBlockRegistryService::clearCache();

        return [
            'previous' => $previous,
            'active' => $theme,
            'copied' => $copied,
            'demo_imported' => $includeDemo,
        ];
    }
}
