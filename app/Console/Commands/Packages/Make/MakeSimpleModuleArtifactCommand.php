<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

abstract class MakeSimpleModuleArtifactCommand extends GeneratesModuleArtifacts
{
    protected string $folder;

    protected string $namespaceSegment;

    protected string $suffix = '';

    protected string $kind = 'class';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName(), $this->suffix);
        $path = $this->modulePath($module['studly'], "{$this->folder}/{$class}.php");
        $namespace = "Modules\\{$module['studly']}\\{$this->namespaceSegment}";

        $this->writeGeneratedFile($path, $this->contents($module, $namespace, $class), $this->force());

        return self::SUCCESS;
    }

    protected function contents(array $module, string $namespace, string $class): string
    {
        return match ($this->kind) {
            'cast' => $this->castContents($namespace, $class),
            'channel' => $this->channelContents($namespace, $class),
            'command' => $this->commandContents($namespace, $class),
            'enum' => $this->enumContents($namespace, $class),
            'event' => $this->eventContents($namespace, $class),
            'exception' => $this->exceptionContents($namespace, $class),
            'export' => $this->exportContents($namespace, $class),
            'factory' => $this->factoryContents($namespace, $class),
            'import' => $this->importContents($namespace, $class),
            'interface' => $this->interfaceContents($namespace, $class),
            'job' => $this->jobContents($namespace, $class),
            'job-middleware' => $this->jobMiddlewareContents($namespace, $class),
            'listener' => $this->listenerContents($namespace, $class),
            'observer' => $this->observerContents($namespace, $class),
            'policy' => $this->policyContents($namespace, $class),
            'provider' => $this->providerContents($namespace, $class),
            'rule' => $this->ruleContents($namespace, $class),
            'scope' => $this->scopeContents($namespace, $class),
            'trait' => $this->traitContents($namespace, $class),
            default => $this->classContents($namespace, $class),
        };
    }

    protected function classContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

class {$class}
{
    //
}
PHP;
    }

    protected function castContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Contracts\\Database\\Eloquent\\CastsAttributes;
use Illuminate\\Database\\Eloquent\\Model;

class {$class} implements CastsAttributes
{
    public function get(Model \$model, string \$key, mixed \$value, array \$attributes): mixed
    {
        return \$value;
    }

    public function set(Model \$model, string \$key, mixed \$value, array \$attributes): mixed
    {
        return \$value;
    }
}
PHP;
    }

    protected function channelContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

class {$class}
{
    public function join(object \$user): bool|array
    {
        return true;
    }
}
PHP;
    }

    protected function commandContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Console\\Command;

class {$class} extends Command
{
    protected \$signature = 'module:command';

    protected \$description = 'Module command.';

    public function handle(): int
    {
        return self::SUCCESS;
    }
}
PHP;
    }

    protected function enumContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

enum {$class}: string
{
    case Default = 'default';
}
PHP;
    }

    protected function eventContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Broadcasting\\InteractsWithSockets;
use Illuminate\\Foundation\\Events\\Dispatchable;
use Illuminate\\Queue\\SerializesModels;

class {$class}
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    /**
     * Create a new event instance.
     */
    public function __construct()
    {
        //
    }
}
PHP;
    }

    protected function exceptionContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Exception;

class {$class} extends Exception
{
    //
}
PHP;
    }

    protected function exportContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Support\\Collection;
use Maatwebsite\\Excel\\Concerns\\FromCollection;

class {$class} implements FromCollection
{
    public function collection(): Collection
    {
        return collect();
    }
}
PHP;
    }

    protected function factoryContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Database\\Eloquent\\Factories\\Factory;

class {$class} extends Factory
{
    public function definition(): array
    {
        return [];
    }
}
PHP;
    }

    protected function importContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Maatwebsite\\Excel\\Concerns\\ToModel;

class {$class} implements ToModel
{
    public function model(array \$row): ?object
    {
        return null;
    }
}
PHP;
    }

    protected function interfaceContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

interface {$class}
{
    //
}
PHP;
    }

    protected function jobContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Contracts\\Queue\\ShouldQueue;
use Illuminate\\Foundation\\Queue\\Queueable;

class {$class} implements ShouldQueue
{
    use Queueable;

    /**
     * Create a new job instance.
     */
    public function __construct()
    {
        //
    }

    /**
     * Execute the job.
     */
    public function handle(): void
    {
        //
    }
}
PHP;
    }

    protected function jobMiddlewareContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Closure;

class {$class}
{
    /**
     * Process the queued job.
     *
     * @param  Closure(object): void  \$next
     */
    public function handle(object \$job, Closure \$next): void
    {
        \$next(\$job);
    }
}
PHP;
    }

    protected function listenerContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

class {$class}
{
    /**
     * Create the event listener.
     */
    public function __construct()
    {
        //
    }

    /**
     * Handle the event.
     */
    public function handle(object \$event): void
    {
        //
    }
}
PHP;
    }

    protected function observerContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Database\\Eloquent\\Model;

class {$class}
{
    public function created(Model \$model): void
    {
        //
    }
}
PHP;
    }

    protected function policyContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use App\\Models\\User;

class {$class}
{
    public function viewAny(User \$user): bool
    {
        return false;
    }
}
PHP;
    }

    protected function providerContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Support\\ServiceProvider;

class {$class} extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        //
    }
}
PHP;
    }

    protected function ruleContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Closure;
use Illuminate\\Contracts\\Validation\\ValidationRule;

class {$class} implements ValidationRule
{
    public function validate(string \$attribute, mixed \$value, Closure \$fail): void
    {
        //
    }
}
PHP;
    }

    protected function scopeContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

use Illuminate\\Database\\Eloquent\\Builder;
use Illuminate\\Database\\Eloquent\\Model;
use Illuminate\\Database\\Eloquent\\Scope;

class {$class} implements Scope
{
    public function apply(Builder \$builder, Model \$model): void
    {
        //
    }
}
PHP;
    }

    protected function traitContents(string $namespace, string $class): string
    {
        return <<<PHP
<?php

namespace {$namespace};

trait {$class}
{
    //
}
PHP;
    }
}
