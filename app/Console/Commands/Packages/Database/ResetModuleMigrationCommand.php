<?php

namespace App\Console\Commands\Packages\Database;

use App\Services\Modules\ModuleDiscoveryService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class ResetModuleMigrationCommand extends Command
{
    protected $signature = 'module:migrate-reset
        {name : Module name, for example Blog, CRM, Ecommerce}
        {--force : Force the operation to run when in production}
        {--pretend : Dump the SQL queries that would be run}';

    protected $description = 'Reset database migrations for one module.';

    public function handle(ModuleDiscoveryService $discovery): int
    {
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

        $this->components->info("Resetting module [{$module['name']}] migrations.");

        Artisan::call('migrate:reset', [
            '--path' => str_replace(base_path().DIRECTORY_SEPARATOR, '', $migrationPath),
            '--force' => (bool) $this->option('force'),
            '--pretend' => (bool) $this->option('pretend'),
        ]);

        $output = trim(Artisan::output());

        if ($output !== '') {
            $this->line($output);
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
