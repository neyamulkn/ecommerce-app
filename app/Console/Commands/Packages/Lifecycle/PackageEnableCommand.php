<?php

namespace App\Console\Commands\Packages\Lifecycle;

use App\Services\Packages\PackageLifecycleService;
use Illuminate\Console\Command;
use RuntimeException;

class PackageEnableCommand extends Command
{
    protected $signature = 'package:enable {slug}';

    protected $description = 'Enable an installed module or addon package.';

    public function handle(PackageLifecycleService $packages): int
    {
        try {
            $package = $packages->enable((string) $this->argument('slug'));
            $this->components->info("Package [{$package->name}] enabled.");

            return self::SUCCESS;
        } catch (RuntimeException $exception) {
            $this->components->error($exception->getMessage());

            return self::FAILURE;
        }
    }
}
