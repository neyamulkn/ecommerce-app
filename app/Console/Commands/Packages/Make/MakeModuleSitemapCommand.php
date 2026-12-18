<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;
use Illuminate\Support\Facades\File;

class MakeModuleSitemapCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-sitemap {module} {--force}';

    protected $description = 'Create a sitemap config file inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $modulePath = $this->modulePath($module['studly']);

        if (! File::isDirectory($modulePath)) {
            $this->components->error("Module not found: {$module['studly']}");

            return self::FAILURE;
        }

        $path = $this->modulePath($module['studly'], 'Config/sitemap.php');

        $this->writeGeneratedFile($path, $this->contents(), $this->force());

        return self::SUCCESS;
    }

    private function contents(): string
    {
        return <<<'PHP'
<?php

return [
    'configured_sources' => [
        // Example:
        // 'items' => [
        //     'table' => 'items',
        //     'path' => '/items/{slug}',
        //     'columns' => ['slug', 'updated_at'],
        //     'where' => [
        //         ['status', '=', 'publish'],
        //     ],
        //     'order_by' => 'slug',
        //     'lastmod' => 'updated_at',
        //     'changefreq' => 'weekly',
        //     'priority' => '0.7',
        // ],
    ],
];
PHP;
    }
}
