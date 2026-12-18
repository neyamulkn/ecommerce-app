<?php

namespace App\Console\Commands\Packages\Concerns;

use Illuminate\Console\Command;

abstract class GeneratesModuleArtifacts extends Command
{
    use InteractsWithPackageFiles;

    protected string $argumentName = 'name';

    protected function targetModule(): string
    {
        return (string) $this->argument('module');
    }

    protected function targetName(): string
    {
        return (string) $this->argument($this->argumentName);
    }

    protected function force(): bool
    {
        return (bool) $this->option('force');
    }
}
