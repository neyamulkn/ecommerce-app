<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleCommandCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-command {name} {module} {--force}';

    protected $description = 'Create a console command inside a module.';

    protected string $folder = 'Console/Commands';

    protected string $namespaceSegment = 'Console\\Commands';

    protected string $suffix = 'Command';

    protected string $kind = 'command';
}
