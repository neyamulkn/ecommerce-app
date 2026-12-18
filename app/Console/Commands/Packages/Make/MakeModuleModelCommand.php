<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

class MakeModuleModelCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-model {name} {module} {--force}';

    protected $description = 'Create a model inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName());
        $path = $this->modulePath($module['studly'], "Models/{$class}.php");

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Models;

use Illuminate\\Database\\Eloquent\\Model;

class {$class} extends Model
{
    protected \$guarded = [];
}
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
