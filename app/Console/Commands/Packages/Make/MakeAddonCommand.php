<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\InteractsWithPackageFiles;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class MakeAddonCommand extends Command
{
    use InteractsWithPackageFiles;

    protected $signature = 'addon:make
        {name : Addon name, for example StripePayment or AdvancedPricing}
        {--parent= : Optional parent module slug}
        {--type=module_feature : Addon type}
        {--force : Overwrite existing generated files}';

    protected $aliases = ['module:make-addon'];

    protected $description = 'Create a global or module-scoped addon.';

    public function handle(): int
    {
        $addon = $this->addonNames((string) $this->argument('name'));
        $moduleName = $this->option('parent');

        $path = $this->addonPath($addon['studly'], $moduleName ? (string) $moduleName : null);
        $module = $moduleName ? $this->moduleNames((string) $moduleName) : null;
        $namespace = "Addons\\{$addon['studly']}";

        foreach ([
            'Config',
            'Database/Migrations',
            'Database/Seeders',
            'Http/Controllers',
            'Providers',
            'Resources/js/backend/pages',
            'Resources/js/backend/services',
            'Resources/lang/backend',
            'Routes',
            'Services',
        ] as $directory) {
            File::ensureDirectoryExists($path.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $directory));
        }

        $force = (bool) $this->option('force');
        $this->writeGeneratedFile($path.DIRECTORY_SEPARATOR.'addon.json', $this->addonJson($addon, $module, $namespace), $force);
        $this->writeGeneratedFile($path.DIRECTORY_SEPARATOR."Providers/{$addon['studly']}ServiceProvider.php", $this->serviceProvider($addon, $namespace), $force);
        $this->writeGeneratedFile($path.DIRECTORY_SEPARATOR."Resources/js/backend/pages/{$addon['studly']}Dashboard.jsx", $this->backendDashboardPage($addon, $module), $force);
        $this->writeGeneratedFile($path.DIRECTORY_SEPARATOR.'Resources/js/backend/routes.js', $this->backendRoutesJs($addon, $module), $force);
        $this->writeGeneratedFile($path.DIRECTORY_SEPARATOR.'Resources/lang/backend/en.json', $this->translations($addon), $force);
        $this->writeGeneratedFile($path.DIRECTORY_SEPARATOR.'Routes/admin_api.php', "<?php\n\nuse Illuminate\\Support\\Facades\\Route;\n\n", $force);
        $this->line("Install: php artisan package:install {$addon['slug']}");

        return self::SUCCESS;
    }

    private function addonNames(string $name): array
    {
        $rawName = trim($name);
        $isAcronym = preg_match('/^[A-Z0-9]+$/', $rawName) === 1 && strlen($rawName) > 1;
        $studly = Str::studly($rawName);
        $slug = $isAcronym ? strtolower($rawName) : Str::slug(Str::snake($studly, ' '));
        $title = $isAcronym ? $rawName : Str::headline($studly);

        return compact('studly', 'slug', 'title');
    }

    private function addonJson(array $addon, ?array $module, string $namespace): string
    {
        return json_encode([
            'slug' => $module ? "{$module['slug']}-{$addon['slug']}" : $addon['slug'],
            'name' => $module ? "{$module['title']} {$addon['title']}" : $addon['title'],
            'version' => '1.0.0',
            'type' => (string) $this->option('type'),
            'scope' => $module ? 'module' : 'global',
            'module' => $module['slug'] ?? null,
            'provider' => "{$namespace}\\Providers\\{$addon['studly']}ServiceProvider",
            'source_type' => 'local',
            'price_type' => 'free',
            'price' => null,
            'currency' => null,
            'purchase_url' => null,
            'download_url' => null,
            'dependencies' => [
                'modules' => $module ? [$module['slug']] : [],
            ],
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
    }

    private function serviceProvider(array $addon, string $namespace): string
    {
        return <<<PHP
<?php

namespace {$namespace}\\Providers;

use Illuminate\\Support\\ServiceProvider;

class {$addon['studly']}ServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        //
    }
}
PHP;
    }

    private function backendDashboardPage(array $addon, ?array $module): string
    {
        $title = $module ? "{$module['title']} {$addon['title']}" : $addon['title'];

        return <<<JSX
export default function {$addon['studly']}Dashboard() {
    return (
        <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-gray-900">{$title} Addon</h1>
            <p className="text-sm text-gray-600">{$title} addon is ready.</p>
        </div>
    );
}
JSX;
    }

    private function backendRoutesJs(array $addon, ?array $module): string
    {
        $slug = $module ? "{$module['slug']}-{$addon['slug']}" : $addon['slug'];

        return <<<JS
export default [
    {
        path: "{$slug}",
        page: "{$addon['studly']}Dashboard",
        permission: "{$slug}",
    },
];
JS;
    }

    private function translations(array $addon): string
    {
        return json_encode([
            $addon['slug'] => $addon['title'],
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
    }
}
