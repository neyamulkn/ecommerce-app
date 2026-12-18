<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;
use Illuminate\Support\Str;

class MakeModuleMigrationCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-migration {name} {module} {--force}';

    protected $description = 'Create a migration inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $file = now()->format('Y_m_d_His').'_'.Str::snake($this->targetName()).'.php';
        $path = $this->modulePath($module['studly'], "Database/Migrations/{$file}");

        $contents = <<<'PHP'
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        //
    }

    public function down(): void
    {
        //
    }
};
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
