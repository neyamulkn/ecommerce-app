<?php

namespace App\Console\Commands\Packages\Make;

use Illuminate\Console\Command;

class PackageMakeCommand extends Command
{
    protected $signature = 'package:make
        {name : Package name}
        {--type=module : Package type: module or addon}
        {--parent= : Optional parent module slug for an addon}
        {--force : Overwrite generated files}';

    protected $description = 'Create a module or addon package.';

    public function handle(): int
    {
        $type = strtolower((string) $this->option('type'));

        if (! in_array($type, ['module', 'addon'], true)) {
            $this->components->error('Invalid --type. Use module or addon.');

            return self::FAILURE;
        }

        $arguments = [
            'name' => (string) $this->argument('name'),
            '--force' => (bool) $this->option('force'),
        ];

        if ($type === 'addon') {
            $arguments['--parent'] = $this->option('parent');

            return $this->call('addon:make', $arguments);
        }

        return $this->call('module:make', $arguments);
    }
}
