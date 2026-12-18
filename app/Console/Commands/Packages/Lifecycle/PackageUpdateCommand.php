<?php

namespace App\Console\Commands\Packages\Lifecycle;

use App\Services\Packages\PackageLifecycleService;
use Illuminate\Console\Command;
use RuntimeException;

class PackageUpdateCommand extends Command
{
    protected $signature = 'package:update {slug} {--source=local}';

    protected $description = 'Update a discovered module or addon package.';

    public function handle(PackageLifecycleService $packages): int
    {
        try {
            $package = $packages->update((string) $this->argument('slug'), (string) $this->option('source'));
            $this->components->info("Package [{$package->name}] updated.");

            return self::SUCCESS;
        } catch (RuntimeException $exception) {
            $this->components->error($exception->getMessage());

            return self::FAILURE;
        }
    }
}
