<?php

namespace App\Console\Commands\Packages\Database;

use App\Services\Modules\ModuleDiscoveryService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class RefreshModuleMigrationCommand extends Command
{
    protected $signature = 'module:migrate-refresh
        {name : Module name, for example Blog, CRM, Ecommerce}
        {--step= : Number of migration batches to rollback before re-running}
        {--seed : Seed after refresh}
        {--force : Force the operation to run when in production}
        {--pretend : Dump the SQL queries that would be run}';

    protected $description = 'Refresh database migrations for one module.';

    public function handle(ModuleDiscoveryService $discovery): int
    {
        if ($this->option('pretend')) {
            $this->components->error('Dry-run is not supported by migrate:refresh. Use module:migrate-reset --pretend to inspect the rollback first.');

            return self::FAILURE;
        }

        $module = $this->manifestForName($discovery, (string) $this->argument('name'));
        $migrationPath = $module['path'].DIRECTORY_SEPARATOR.'Database'.DIRECTORY_SEPARATOR.'Migrations';

        if (! File::isDirectory($migrationPath)) {
            $this->components->warn("Module [{$module['name']}] has no migration directory.");

            return self::SUCCESS;
        }

        if (count(File::files($migrationPath)) === 0) {
            $this->components->info("Module [{$module['name']}] has no migration files.");

            return self::SUCCESS;
        }

        $this->components->info("Refreshing module [{$module['name']}] migrations.");

        $arguments = [
            '--path' => str_replace(base_path().DIRECTORY_SEPARATOR, '', $migrationPath),
            '--force' => (bool) $this->option('force'),
        ];

        if ($this->option('step') !== null) {
            $arguments['--step'] = max(1, (int) $this->option('step'));
        }

        Artisan::call('migrate:refresh', $arguments);

        $output = trim(Artisan::output());

        if ($output !== '') {
            $this->line($output);
        }

        if ($this->option('seed')) {
            $this->call('module:seed', [
                'name' => $module['name'],
            ]);
        }

        return self::SUCCESS;
    }

    private function manifestForName(ModuleDiscoveryService $discovery, string $moduleName): array
    {
        try {
            return $discovery->manifest($moduleName);
        } catch (RuntimeException) {
            $studly = Str::studly($moduleName);
            $path = base_path("Modules/{$studly}");

            if (! File::isDirectory($path)) {
                throw new RuntimeException("Module [{$moduleName}] was not found.");
            }

            return [
                'slug' => Str::slug(Str::snake($studly, ' ')),
                'name' => Str::headline($studly),
                'path' => $path,
            ];
        }
    }
}
