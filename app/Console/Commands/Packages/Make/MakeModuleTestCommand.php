<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

class MakeModuleTestCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-test {name} {module} {--unit : Create a unit test} {--force}';

    protected $description = 'Create a test inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName(), 'Test');
        $type = $this->option('unit') ? 'Unit' : 'Feature';
        $path = $this->modulePath($module['studly'], "Tests/{$type}/{$class}.php");

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Tests\\{$type};

use Tests\\TestCase;

class {$class} extends TestCase
{
    public function test_example(): void
    {
        \$this->assertTrue(true);
    }
}
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
