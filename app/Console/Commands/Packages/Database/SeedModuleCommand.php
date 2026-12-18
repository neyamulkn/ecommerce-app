<?php

namespace App\Console\Commands\Packages\Database;

use App\Services\Modules\ModuleDiscoveryService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class SeedModuleCommand extends Command
{
    protected $signature = 'module:seed
        {name? : Module name, for example Blog, CRM, Ecommerce. Omit to seed all modules}
        {--class=DatabaseSeeder : Seeder class name inside the module Database\\Seeders namespace}';

    protected $description = 'Run database seeders for one module or all modules.';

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

        foreach ($modules as $module) {
            $this->seedModule($module);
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
                'studly' => $studly,
                'name' => Str::headline($studly),
                'path' => $path,
            ];
        }
    }

    private function seedModule(array $module): void
    {
        $class = $this->seederClassName($module, (string) $this->option('class'));

        if (! class_exists($class)) {
            $this->components->warn("Seeder [{$class}] was not found.");

            return;
        }

        $this->components->info("Seeding module [{$module['name']}].");

        Artisan::call('db:seed', [
            '--class' => $class,
            '--force' => true,
        ]);

        $output = trim(Artisan::output());

        if ($output !== '') {
            $this->line($output);
        }
    }

    private function seederClassName(array $module, string $class): string
    {
        $studly = $module['studly'] ?? basename((string) $module['path']);
        $studly = $studly !== '' ? $studly : Str::studly($module['name']);

        return "Modules\\{$studly}\\Database\\Seeders\\".ltrim($class, '\\');
    }
}
