<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

class MakeModuleControllerCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-controller {name} {module} {--admin : Create under Http/Controllers/Admin} {--force}';

    protected $description = 'Create a controller inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName(), 'Controller');
        $admin = (bool) $this->option('admin');
        $subNamespace = $admin ? '\\Admin' : '';
        $folder = $admin ? 'Http/Controllers/Admin' : 'Http/Controllers';
        $path = $this->modulePath($module['studly'], "{$folder}/{$class}.php");

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Http\\Controllers{$subNamespace};

use App\\Http\\Controllers\\Controller;
use Illuminate\\Http\\JsonResponse;

class {$class} extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'success' => true,
        ]);
    }
}
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
