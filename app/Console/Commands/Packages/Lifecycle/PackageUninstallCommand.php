<?php

namespace App\Console\Commands\Packages\Lifecycle;

use App\Services\Packages\PackageLifecycleService;
use Illuminate\Console\Command;
use RuntimeException;

class PackageUninstallCommand extends Command
{
    protected $signature = 'package:uninstall {slug} {--delete-data}';

    protected $description = 'Uninstall a module or addon package while keeping its source files.';

    public function handle(PackageLifecycleService $packages): int
    {
        try {
            $package = $packages->uninstall(
                (string) $this->argument('slug'),
                (bool) $this->option('delete-data'),
            );
            $this->components->info("Package [{$package->name}] uninstalled.");

            return self::SUCCESS;
        } catch (RuntimeException $exception) {
            $this->components->error($exception->getMessage());

            return self::FAILURE;
        }
    }
}
