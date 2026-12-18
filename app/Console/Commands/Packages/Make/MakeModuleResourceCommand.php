<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

class MakeModuleResourceCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-resource {name} {module} {--force}';

    protected $description = 'Create an API resource inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName(), 'Resource');
        $path = $this->modulePath($module['studly'], "Http/Resources/{$class}.php");

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Http\\Resources;

use Illuminate\\Http\\Request;
use Illuminate\\Http\\Resources\\Json\\JsonResource;

class {$class} extends JsonResource
{
    public function toArray(Request \$request): array
    {
        return parent::toArray(\$request);
    }
}
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
