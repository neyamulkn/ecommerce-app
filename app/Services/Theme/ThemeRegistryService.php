<?php

namespace App\Services\Theme;

use App\Models\InstalledPackage;
use App\Services\Packages\PackageStatusService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class ThemeRegistryService
{
    public function __construct(private readonly PackageStatusService $packages) {}

    public function themes(): array
    {
        $installedThemes = $this->entries()
            ->map(fn (array $entry, string $key): array => [
                'value' => $key,
                'label' => (string) ($entry['manifest']['name'] ?? Str::headline(Str::snake($key))),
                'description' => (string) ($entry['manifest']['description'] ?? ''),
                'version' => (string) ($entry['manifest']['version'] ?? ''),
                'author' => (string) ($entry['manifest']['author'] ?? ''),
                'has_demo' => ThemeDemoStore::exists($entry['path']),
                'usable' => $this->isUsable($key),
                'license' => $this->licenseState($key),
                'removable' => $this->isRemovable($key),
                'screenshots' => $this->screenshots($key, $entry),
            ])
            ->reject(fn (array $theme): bool => Str::lower($theme['value']) === ActiveTheme::BASE)
            ->sortBy('label', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();

        return collect([[
            'value' => ActiveTheme::BASE,
            'label' => 'Default',
            'description' => 'The standard look that comes with your website.',
            'version' => '',
            'author' => '',
            'has_demo' => ThemeDemoStore::exists(resource_path('js/frontend')),
            'usable' => true,
            'license' => null,
            'removable' => false,
            'screenshots' => [],
        ]])
            ->concat($installedThemes)
            ->values()
            ->all();
    }

    /** Keys of the themes that can be activated. */
    public function keys(): array
    {
        return collect($this->themes())->where('usable', true)->pluck('value')->all();
    }

    /**
     * A theme is usable when its files exist and, if it was installed from the portal, its license is valid.
     * Themes shipped with the application have no license record and are always usable.
     */
    public function isUsable(string $key): bool
    {
        if ($key === ActiveTheme::BASE) {
            return true;
        }

        if (! File::isFile(resource_path('js/themes/'.$key.'/theme.json'))) {
            return false;
        }

        $record = $this->record($key);

        return $this->licenseState($key) === null || $this->packages->isRuntimeAllowed((string) $record['slug']);
    }

    /**
     * Which CSS variables of the theme receive a brand setting, declared in theme.json:
     * {"style_variables": {"primary_color": ["--primary-color1", "--primary-color1-opc"]}}.
     * A variable ending in "-opc" gets the color as an "r, g, b" triplet.
     *
     * @return array<string, list<string>>
     */
    public function styleVariables(string $key): array
    {
        return (array) ($this->manifest($key)['style_variables'] ?? []);
    }

    /**
     * Classes on which the theme declares its CSS variables instead of :root (theme.json "style_scopes").
     *
     * @return list<string>
     */
    public function styleScopes(string $key): array
    {
        return array_values((array) ($this->manifest($key)['style_scopes'] ?? []));
    }

    /**
     * Other blues of the theme's design that builder content may hold, with their strength of Primary
     * (theme.json "style_shades"): {"#E5F0FD": 0.1}.
     *
     * @return array<string, float>
     */
    public function styleShades(string $key): array
    {
        return (array) ($this->manifest($key)['style_shades'] ?? []);
    }

    /**
     * The theme's own brand colors (theme.json "style_defaults"), shown in Customize until the admin saves their own.
     *
     * @return array<string, string>
     */
    public function styleDefaults(string $key): array
    {
        return (array) ($this->manifest($key)['style_defaults'] ?? []);
    }

    /**
     * theme.json of one theme. Public pages need only the active theme's, so its own folder is read
     * directly instead of scanning every installed theme; the scan is the fallback when the folder name differs.
     *
     * @return array<string, mixed>
     */
    private function manifest(string $key): array
    {
        if ($key === ActiveTheme::BASE) {
            return [];
        }

        $file = resource_path('js/themes/'.basename($key).'/theme.json');

        if (File::isFile($file)) {
            $manifest = (array) json_decode(File::get($file), true);

            if ((string) ($manifest['key'] ?? basename($key)) === $key) {
                return $manifest;
            }
        }

        return (array) ($this->entries()->get($key)['manifest'] ?? []);
    }

    /**
     * Page screenshots of a theme, in file order (screenshots/01-home.webp ...), each with a small first-screen
     * thumbnail when screenshots/thumbs has one. Labels come from theme.json "screenshots", else the file name.
     *
     * @param  array{path: string, manifest: array<string, mixed>}  $entry
     * @return list<array{label: string, image: string, thumb: string}>
     */
    private function screenshots(string $key, array $entry): array
    {
        $folder = $entry['path'].DIRECTORY_SEPARATOR.'screenshots';

        if (! File::isDirectory($folder)) {
            return [];
        }

        $labels = collect((array) ($entry['manifest']['screenshots'] ?? []))
            ->filter(fn ($page): bool => is_array($page) && filled($page['name'] ?? null))
            ->mapWithKeys(fn (array $page): array => [(string) $page['name'] => (string) ($page['label'] ?? '')]);

        return collect(File::files($folder))
            ->map(fn ($file): string => $file->getFilename())
            ->filter(fn (string $file): bool => preg_match('/^[0-9]+-[a-z0-9-]+.(webp|png|jpe?g)$/', $file) === 1)
            ->sort()
            ->values()
            ->map(function (string $file) use ($key, $folder, $labels): array {
                $name = preg_replace('/^[0-9]+-|.[a-z]+$/', '', $file);
                $hasThumb = File::isFile($folder.DIRECTORY_SEPARATOR.'thumbs'.DIRECTORY_SEPARATOR.$file);

                return [
                    'label' => $labels->get($name) ?: Str::headline($name),
                    'image' => route('theme.screenshot', ['theme' => $key, 'file' => $file]),
                    'thumb' => route('theme.screenshot', ['theme' => $key, 'file' => ($hasThumb ? 'thumbs/' : '').$file]),
                ];
            })
            ->all();
    }

    /** Key of the installed theme with this slug (the record uses the slug, the folder the key). */
    public function keyForSlug(string $slug): ?string
    {
        return $this->entries()->keys()->first(fn (string $key): bool => Str::slug($key) === Str::slug($slug))
            ?? collect(File::directories(resource_path('js/themes')))
                ->map(fn (string $directory): string => basename($directory))
                ->first(fn (string $name): bool => Str::slug($name) === Str::slug($slug));
    }

    /** Installed from the portal (so it has a record to remove); themes shipped with the app are not removable. */
    private function isRemovable(string $key): bool
    {
        $record = $this->record($key);

        return $record !== null
            && $record['package_type'] === InstalledPackage::TYPE_THEME
            && $record['source'] === 'authority'
            && $record['status'] !== InstalledPackage::STATUS_UNINSTALLED;
    }

    /** Status of the portal license record of a theme (enabled, disabled, uninstalled), or null for bundled themes. */
    private function licenseState(string $key): ?string
    {
        $record = $this->record($key);

        return $record !== null && $record['package_type'] === InstalledPackage::TYPE_THEME ? $record['status'] : null;
    }

    /**
     * The portal (InstalledPackage) record of a theme. Records use the store slug ("storefront", or theme.json
     * "slug"), the folder its key ("StoreFront"), so every spelling a theme can have is tried.
     *
     * @return array<string, mixed>|null
     */
    private function record(string $key): ?array
    {
        $manifest = (array) ($this->manifestFile($key) ?? []);

        foreach (array_unique(array_filter([(string) ($manifest['slug'] ?? ''), Str::slug($key), $key])) as $slug) {
            $record = $this->packages->find($slug);

            if ($record !== null && $record['package_type'] === InstalledPackage::TYPE_THEME) {
                return $record;
            }
        }

        return null;
    }

    /** theme.json of a theme folder named after its key, read without scanning every theme. */
    private function manifestFile(string $key): ?array
    {
        $file = resource_path('js/themes/'.basename($key).'/theme.json');

        return File::isFile($file) ? (array) json_decode(File::get($file), true) : null;
    }

    /**
     * Absolute folder of an installed theme (resources/js/themes/<Folder>).
     */
    public function path(string $key): ?string
    {
        // The default storefront keeps its demo content (demo/menus.json, pages, templates) with the core frontend.
        if ($key === ActiveTheme::BASE) {
            return resource_path('js/frontend');
        }

        return $this->entries()->get($key)['path'] ?? null;
    }

    public function enabledModuleKeys(): array
    {
        return collect($this->packages->enabledSlugs(InstalledPackage::TYPE_MODULE))
            ->map(fn (string $slug): string => Str::slug($slug))
            ->all();
    }

    /**
     * Installed themes keyed by theme key: ['path' => folder, 'manifest' => theme.json].
     *
     * @return Collection<string, array{path: string, manifest: array<string, mixed>}>
     */
    private function entries(): Collection
    {
        $themeRoot = resource_path('js/themes');

        if (! File::isDirectory($themeRoot)) {
            return collect();
        }

        return collect(File::directories($themeRoot))
            ->filter(fn (string $directory): bool => File::isFile($directory.DIRECTORY_SEPARATOR.'theme.json'))
            ->mapWithKeys(function (string $directory): array {
                $manifest = (array) json_decode(File::get($directory.DIRECTORY_SEPARATOR.'theme.json'), true);

                return [(string) ($manifest['key'] ?? basename($directory)) => [
                    'path' => $directory,
                    'manifest' => $manifest,
                ]];
            })
            // The files of an uninstalled theme stay on disk, but the theme is no longer installed.
            ->reject(fn (array $entry, string $key): bool => $this->licenseState($key) === InstalledPackage::STATUS_UNINSTALLED);
    }
}
