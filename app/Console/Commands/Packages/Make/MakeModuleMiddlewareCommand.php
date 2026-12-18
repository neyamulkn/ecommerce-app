<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

class MakeModuleMiddlewareCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-middleware {name} {module} {--force}';

    protected $description = 'Create middleware inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName());
        $path = $this->modulePath($module['studly'], "Http/Middleware/{$class}.php");

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Http\\Middleware;

use Closure;
use Illuminate\\Http\\Request;
use Symfony\\Component\\HttpFoundation\\Response;

class {$class}
{
    public function handle(Request \$request, Closure \$next): Response
    {
        return \$next(\$request);
    }
}
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
