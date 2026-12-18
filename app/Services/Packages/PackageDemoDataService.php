<?php

namespace App\Services\Packages;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use RuntimeException;

class PackageDemoDataService
{
    public function __construct(private readonly PackageDiscoveryService $discovery) {}

    public function availableAt(string $path): bool
    {
        return File::isFile($path.DIRECTORY_SEPARATOR.'Database'.DIRECTORY_SEPARATOR.'Seeders'.DIRECTORY_SEPARATOR.'DemoDataSeeder.php');
    }

    public function seed(string $type, string $slug): bool
    {
        $manifest = $this->discovery->manifest($slug);

        if ($manifest['package_type'] !== $type || ! $this->availableAt($manifest['path'])) {
            return false;
        }

        $namespace = $type === 'addon' ? 'Addons' : 'Modules';
        $class = $namespace.'\\'.basename($manifest['path']).'\\Database\\Seeders\\DemoDataSeeder';

        if (! class_exists($class) || Artisan::call('db:seed', ['--class' => $class, '--force' => true]) !== 0) {
            throw new RuntimeException('Sample data could not be added for '.$manifest['name'].'.');
        }

        return true;
    }
}
