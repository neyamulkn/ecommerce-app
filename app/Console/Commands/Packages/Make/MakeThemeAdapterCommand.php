<?php

namespace App\Console\Commands\Packages\Make;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class MakeThemeAdapterCommand extends Command
{
    protected $signature = 'theme:make-adapter
        {module : Module this adapter restyles, for example Ecommerce}
        {theme : Theme to nest the adapter under, for example Gofly}
        {--force : Overwrite existing generated files}';

    protected $description = 'Create a theme adapter that overrides one module\'s widgets and pages for a specific theme.';

    public function handle(): int
    {
        $module = $this->moduleNames((string) $this->argument('module'));
        $theme = $this->themeNames((string) $this->argument('theme'));
        $force = (bool) $this->option('force');

        $themePath = resource_path("js/themes/{$theme['studly']}");
        $themeManifestPath = $themePath.DIRECTORY_SEPARATOR.'theme.json';

        if (! File::isFile($themeManifestPath)) {
            $this->components->error("Theme [{$theme['studly']}] was not found. Run `php artisan theme:make {$theme['studly']}` first.");

            return self::FAILURE;
        }

        $modulePath = base_path("Modules/{$module['studly']}");

        if (! File::isFile($modulePath.DIRECTORY_SEPARATOR.'module.json')) {
            $this->components->error("Module [{$module['studly']}] was not found under Modules/. Check the spelling, or run `php artisan module:make {$module['studly']}` first.");

            return self::FAILURE;
        }

        $adapterPath = $themePath.DIRECTORY_SEPARATOR.'modules'.DIRECTORY_SEPARATOR.$module['studly'];

        if (File::isDirectory($adapterPath) && File::isFile($adapterPath.DIRECTORY_SEPARATOR.'builder'.DIRECTORY_SEPARATOR.'widgetList.js') && ! $force) {
            $this->components->error("Adapter for [{$module['studly']}] already exists under theme [{$theme['studly']}]. Use --force to overwrite generated files.");

            return self::FAILURE;
        }

        $this->createDirectories($adapterPath);
        $this->writeAdapterFiles($adapterPath, $theme, $module, $force);

        $this->components->info("Adapter for module [{$module['studly']}] created under theme [{$theme['studly']}].");
        $this->line("Path: resources/js/themes/{$theme['studly']}/modules/{$module['studly']}");
        $this->newLine();
        $this->line('Next steps:');
        $this->line("  1. Add {$module['studly']}-specific .jsx files under widgets/, pages/, and builder/settings/{contents,style}/");
        $this->line('  2. List their widget types in builder/widgetList.js');
        $this->line("  3. Build:   node resources/js/build-packages/build-runtime-packages.mjs --theme={$theme['studly']}");
        $this->newLine();
        $this->line("This only overrides {$module['studly']} widgets whose \"type\" matches one already in the module's own");
        $this->line('widgetList.js — anything else you list here is added alongside it, not replacing the whole catalogue.');

        return self::SUCCESS;
    }

    private function createDirectories(string $adapterPath): void
    {
        foreach ([
            'pages',
            'widgets',
            'builder/settings/contents',
            'builder/settings/style',
        ] as $directory) {
            File::ensureDirectoryExists($adapterPath.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $directory));
        }
    }

    private function writeAdapterFiles(string $adapterPath, array $theme, array $module, bool $force): void
    {
        $files = [
            'builder/widgetList.js' => $this->widgetList($theme, $module),
        ];

        foreach ($files as $relativePath => $contents) {
            $path = $adapterPath.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $relativePath);

            if (File::exists($path) && ! $force) {
                continue;
            }

            File::put($path, $contents);
        }
    }

    private function themeNames(string $name): array
    {
        $rawName = trim($name);
        $isAcronym = preg_match('/^[A-Z0-9]+$/', $rawName) === 1 && strlen($rawName) > 1;
        $studly = Str::studly($rawName);
        $title = $isAcronym ? $rawName : Str::headline($studly);

        return compact('studly', 'title');
    }

    private function moduleNames(string $name): array
    {
        $rawName = trim($name);
        $isAcronym = preg_match('/^[A-Z0-9]+$/', $rawName) === 1 && strlen($rawName) > 1;
        $studly = Str::studly($rawName);
        $slug = $isAcronym ? strtolower($rawName) : Str::slug(Str::snake($studly, ' '));
        $title = $isAcronym ? $rawName : Str::headline($studly);

        return compact('studly', 'slug', 'title');
    }

    private function widgetList(array $theme, array $module): string
    {
        $exampleType = "{$module['studly']}Hero";

        return <<<JS
// {$theme['title']}'s override for the {$module['title']} module.
//
// A widget "type" listed here overrides the matching entry in
// Modules/{$module['studly']}/Resources/js/backend/builder/widgetList.js while
// {$theme['title']} is the active theme. Any type that only exists here (not in the
// module's own list) is added alongside it, not instead of it.
export default [
    {
        id: '{$module['slug']}',
        title: '{$module['title']}',
        source: 'module',
        moduleKey: '{$module['slug']}',
        widgets: [
            // {
            //     type: '{$exampleType}',
            //     label: '{$module['title']} Hero',
            //     icon: 'PanelsTopLeft',
            //     sortOrder: 10,
            //     availableIn: ['page'],
            //     defaultContent: { eyebrow: '', title: '', description: '', buttonText: '', buttonLink: '' },
            //     defaultSettings: {},
            //     fields: [],
            // },
        ],
    },
];
JS;
    }
}
