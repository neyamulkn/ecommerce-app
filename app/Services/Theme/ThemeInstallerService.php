<?php

namespace App\Services\Theme;

use App\Models\BuilderTemplate;
use App\Models\InstalledPackage;
use App\Models\Menu;
use App\Models\PageBuilderContent;
use App\Services\Builder\BuilderBlockRegistryService;
use App\Services\Packages\RuntimePackageAssetService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Uninstalls themes installed from the portal. Like modules and add-ons, the theme's own files stay on
 * disk (so a reinstall is instant); only its record and published assets go. Themes shipped with the
 * application have no record and cannot be uninstalled.
 */
class ThemeInstallerService
{
    public function __construct(
        private readonly ThemeRegistryService $themes,
        private readonly RuntimePackageAssetService $runtimeAssets,
    ) {}

    /**
     * @param  bool  $deleteData  also remove the theme's own page layouts, templates and menus
     */
    public function uninstall(string $slug, bool $deleteData = false): InstalledPackage
    {
        $slug = Str::slug($slug);
        $package = InstalledPackage::query()->themes()->installed()->where('slug', $slug)->first();

        if ($package === null || $package->source !== 'authority') {
            throw new RuntimeException('Only themes installed from the store can be uninstalled.');
        }

        if (Str::slug(ActiveTheme::key()) === $slug) {
            throw new RuntimeException('Deactivate this theme before uninstalling it.');
        }

        $key = $this->themes->keyForSlug($slug);

        DB::transaction(function () use ($package, $key, $deleteData): void {
            if ($deleteData && $key !== null) {
                $this->deleteData($key);
            }

            $package->update([
                'status' => InstalledPackage::STATUS_UNINSTALLED,
                'disabled_at' => now(),
                'uninstalled_at' => now(),
            ]);
        });

        $this->runtimeAssets->unpublishTheme($key ?? $slug);
        BuilderBlockRegistryService::clearCache();

        return $package->refresh();
    }

    /** Removes what only this theme owns. Pages themselves and other themes' layouts are untouched. */
    private function deleteData(string $theme): void
    {
        PageBuilderContent::withoutGlobalScopes()->where('theme', $theme)->delete();
        BuilderTemplate::withoutGlobalScopes()->where('theme', $theme)->forceDelete();
        Menu::query()->where('theme', $theme)->delete();
    }
}
