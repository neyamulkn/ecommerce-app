<?php

namespace App\Console\Commands\Packages\Lifecycle;

use App\Services\Packages\PackageLifecycleService;
use Illuminate\Console\Command;
use RuntimeException;

class PackageDisableCommand extends Command
{
    protected $signature = 'package:disable {slug}';

    protected $description = 'Disable an installed module or addon package.';

    public function handle(PackageLifecycleService $packages): int
    {
        try {
            $package = $packages->disable((string) $this->argument('slug'));
            $this->components->info("Package [{$package->name}] disabled.");

            return self::SUCCESS;
        } catch (RuntimeException $exception) {
            $this->components->error($exception->getMessage());

            return self::FAILURE;
        }
    }
}
