<?php

namespace App\Console\Commands\Packages\Lifecycle;

use App\Services\Packages\PackageLifecycleService;
use Illuminate\Console\Command;
use RuntimeException;

class PackageInstallCommand extends Command
{
    protected $signature = 'package:install {slug} {--source=local}';

    protected $description = 'Install a discovered module or addon package.';

    public function handle(PackageLifecycleService $packages): int
    {
        try {
            $package = $packages->install((string) $this->argument('slug'), (string) $this->option('source'));
            $this->components->info("Package [{$package->name}] installed.");

            return self::SUCCESS;
        } catch (RuntimeException $exception) {
            $this->components->error($exception->getMessage());

            return self::FAILURE;
        }
    }
}
