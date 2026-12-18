<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

class MakeModuleSeederCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-seeder {name} {module} {--force}';

    protected $description = 'Create a seeder inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName(), 'Seeder');
        $path = $this->modulePath($module['studly'], "Database/Seeders/{$class}.php");

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Database\\Seeders;

use Illuminate\\Database\\Seeder;

class {$class} extends Seeder
{
    public function run(): void
    {
        //
    }
}
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
