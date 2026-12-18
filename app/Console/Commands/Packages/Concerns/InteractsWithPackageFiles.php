<?php

namespace App\Console\Commands\Packages\Concerns;

use App\Services\Modules\ModuleDiscoveryService;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

trait InteractsWithPackageFiles
{
    protected function moduleNames(string $name): array
    {
        $rawName = trim($name);
        $isAcronym = preg_match('/^[A-Z0-9]+$/', $rawName) === 1 && strlen($rawName) > 1;
        $studly = Str::studly($rawName);
        $words = preg_replace('/(?<=[A-Z])(?=[A-Z][a-z])|(?<=[a-z0-9])(?=[A-Z])/', ' ', $studly);
        $slug = $isAcronym ? strtolower($rawName) : Str::slug($words);
        $title = $isAcronym ? $rawName : $words;
        $existingPath = app(ModuleDiscoveryService::class)->modulePath($slug);

        if (File::isFile($existingPath.DIRECTORY_SEPARATOR.'module.json')) {
            $studly = basename($existingPath);
        }

        return compact('studly', 'slug', 'title');
    }

    protected function modulePath(string $module, ?string $path = null): string
    {
        $base = base_path('Modules/'.$this->moduleNames($module)['studly']);

        return $path ? $base.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $path) : $base;
    }

    protected function addonPath(string $addon, ?string $module = null, ?string $path = null): string
    {
        $addonStudly = Str::studly($addon);
        $base = base_path("Addons/{$addonStudly}");

        return $path ? $base.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $path) : $base;
    }

    protected function className(string $name, string $suffix = ''): string
    {
        $class = Str::studly($name);

        return $suffix !== '' && ! str_ends_with($class, $suffix) ? $class.$suffix : $class;
    }

    protected function writeGeneratedFile(string $path, string $contents, bool $force = false): bool
    {
        File::ensureDirectoryExists(dirname($path));

        if (File::exists($path) && ! $force) {
            $this->components->warn('File already exists: '.str_replace(base_path().DIRECTORY_SEPARATOR, '', $path));

            return false;
        }

        File::put($path, $contents);
        $this->components->info('Created: '.str_replace(base_path().DIRECTORY_SEPARATOR, '', $path));

        return true;
    }
}
