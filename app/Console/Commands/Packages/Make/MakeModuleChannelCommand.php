<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleChannelCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-channel {name} {module} {--force}';

    protected $description = 'Create a broadcast channel class inside a module.';

    protected string $folder = 'Broadcasting';

    protected string $namespaceSegment = 'Broadcasting';

    protected string $kind = 'channel';
}
