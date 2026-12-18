<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;
use Illuminate\Support\Str;

class MakeModuleViewCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-view {name} {module} {--force}';

    protected $description = 'Create a Blade view inside a module.';

    public function handle(): int
    {
        $view = str_replace('.', '/', Str::kebab($this->targetName()));
        $path = $this->modulePath($this->targetModule(), "Resources/views/{$view}.blade.php");

        $this->writeGeneratedFile($path, "<div>\n    \n</div>\n", $this->force());

        return self::SUCCESS;
    }
}
