<?php

namespace App\Console\Commands\Packages\Database;

use App\Services\Modules\ModuleDiscoveryService;
use Illuminate\Console\Command;
use Illuminate\Console\ConfirmableTrait;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class MigrateModuleCommand extends Command
{
    use ConfirmableTrait;

    protected $signature = 'module:migrate
        {name? : Module name, for example Blog, CRM, Ecommerce. Omit to migrate all modules}
        {--force : Force the operation to run when in production}
        {--pretend : Dump the SQL queries that would be run}
        {--seed : Seed after migration}';

    protected $description = 'Run database migrations for one module or all modules.';

    public function handle(ModuleDiscoveryService $discovery): int
    {
        $moduleName = $this->argument('name');
        $modules = $moduleName
            ? [$this->manifestForName($discovery, $moduleName)]
            : $discovery->availableModules();

        if (empty($modules)) {
            $this->components->warn('No modules found.');

            return self::SUCCESS;
        }

        // Ask once, visibly, before touching any module. The nested migrate call below is already confirmed.
        if (! $this->option('pretend') && ! $this->confirmToProceed()) {
            return self::FAILURE;
        }

        foreach ($modules as $module) {
            $this->migrateModule($module);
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

    private function migrateModule(array $module): void
    {
        $migrationPath = $module['path'].DIRECTORY_SEPARATOR.'Database'.DIRECTORY_SEPARATOR.'Migrations';
        $relativePath = str_replace(base_path().DIRECTORY_SEPARATOR, '', $migrationPath);

        if (! File::isDirectory($migrationPath)) {
            $this->components->warn("Module [{$module['name']}] has no migration directory.");

            return;
        }

        if (count(File::files($migrationPath)) === 0) {
            $this->components->info("Module [{$module['name']}] has no migration files.");

            return;
        }

        $this->components->info("Migrating module [{$module['name']}].");

        // $this->call() streams migrate's output live. Artisan::call() buffered it, which hid prompts and progress.
        $this->call('migrate', [
            '--path' => $relativePath,
            '--force' => true,
            '--pretend' => (bool) $this->option('pretend'),
        ]);

        if ($this->option('seed')) {
            $this->call('module:seed', [
                'name' => $module['name'],
            ]);
        }
    }
}
