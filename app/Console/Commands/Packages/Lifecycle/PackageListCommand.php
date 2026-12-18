<?php

namespace App\Console\Commands\Packages\Lifecycle;

use App\Services\Packages\PackageDiscoveryService;
use Illuminate\Console\Command;

class PackageListCommand extends Command
{
    protected $signature = 'package:list';

    protected $description = 'List discovered module and addon packages.';

    public function handle(PackageDiscoveryService $packages): int
    {
        $items = $packages->availablePackages();

        if ($items === []) {
            $this->components->warn('No packages found.');

            return self::SUCCESS;
        }

        $this->table(
            ['Type', 'Slug', 'Name', 'Version', 'Status', 'Path'],
            collect($items)->map(fn (array $package): array => [
                $package['package_type'],
                $package['slug'],
                $package['name'],
                $package['installed_version'] ?? $package['version'],
                $package['status'],
                str_replace(base_path().DIRECTORY_SEPARATOR, '', $package['path']),
            ])->all(),
        );

        return self::SUCCESS;
    }
}
