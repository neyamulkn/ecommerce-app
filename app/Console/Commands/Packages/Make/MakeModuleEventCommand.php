<?php

namespace App\Console\Commands\Packages\Make;

class MakeModuleEventCommand extends MakeSimpleModuleArtifactCommand
{
    protected $signature = 'module:make-event {name} {module} {--force}';

    protected $description = 'Create an event inside a module.';

    protected string $folder = 'Events';

    protected string $namespaceSegment = 'Events';

    protected string $kind = 'event';
}
