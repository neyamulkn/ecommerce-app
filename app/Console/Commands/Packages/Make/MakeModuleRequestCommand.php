<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

class MakeModuleRequestCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-request {name} {module} {--force}';

    protected $description = 'Create a form request inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName(), 'Request');
        $path = $this->modulePath($module['studly'], "Http/Requests/{$class}.php");

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Http\\Requests;

use Illuminate\\Foundation\\Http\\FormRequest;

class {$class} extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [];
    }
}
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
