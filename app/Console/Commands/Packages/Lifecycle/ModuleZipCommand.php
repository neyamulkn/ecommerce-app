<?php

namespace App\Console\Commands\Packages\Lifecycle;

use App\Services\Modules\ModuleDiscoveryService;
use FilesystemIterator;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use RecursiveCallbackFilterIterator;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use RuntimeException;
use SplFileInfo;
use ZipArchive;

class ModuleZipCommand extends Command
{
    private const EXCLUDED_DIRECTORIES = ['node_modules', '.git'];

    protected $signature = 'module:zip
        {name : Module name or slug, for example Ecommerce, CRM, Marketing}
        {--output= : Directory to write the ZIP into. Defaults to storage/app/module-packages}
        {--build : Rebuild the module runtime assets before zipping}';

    protected $description = 'Create a ZIP of a module containing its full folder and source code.';

    public function handle(ModuleDiscoveryService $discovery): int
    {
        try {
            if (! class_exists(ZipArchive::class)) {
                throw new RuntimeException('PHP ZipArchive extension is required to zip a module.');
            }

            $module = $discovery->manifest((string) $this->argument('name'));

            if ($this->option('build')) {
                $this->buildModule($module['slug']);
            }

            $zipPath = $this->zipPath($module);
            $entries = $this->zipModule($module['path'], $zipPath);

            $this->components->info("Module [{$module['name']}] zipped with {$entries} file(s): {$zipPath}");

            return self::SUCCESS;
        } catch (RuntimeException $exception) {
            $this->components->error($exception->getMessage());

            return self::FAILURE;
        }
    }

    private function buildModule(string $slug): void
    {
        $this->components->info("Building module [{$slug}].");

        $result = Process::path(base_path())
            ->timeout(600)
            ->run('npm run build:packages -- --module='.escapeshellarg($slug));

        if ($result->failed()) {
            throw new RuntimeException("Module [{$slug}] build failed.\n".trim($result->errorOutput() ?: $result->output()));
        }
    }

    private function zipPath(array $module): string
    {
        $directory = $this->option('output')
            ? (string) $this->option('output')
            : storage_path('app'.DIRECTORY_SEPARATOR.'module-packages');

        File::ensureDirectoryExists($directory);

        return rtrim($directory, '\\/').DIRECTORY_SEPARATOR."{$module['slug']}-{$module['version']}.zip";
    }

    private function zipModule(string $modulePath, string $zipPath): int
    {
        $zip = new ZipArchive;

        if ($zip->open($zipPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            throw new RuntimeException("The ZIP file could not be created at [{$zipPath}].");
        }

        $root = basename($modulePath);
        $entries = 0;
        $zip->addEmptyDir($root);

        foreach ($this->moduleItems($modulePath) as $item) {
            $entry = $root.'/'.str_replace('\\', '/', substr($item->getPathname(), strlen($modulePath) + 1));

            if ($item->isDir()) {
                $zip->addEmptyDir($entry);

                continue;
            }

            $zip->addFile($item->getPathname(), $entry);
            $entries++;
        }

        if (! $zip->close()) {
            throw new RuntimeException("The ZIP file could not be written to [{$zipPath}].");
        }

        return $entries;
    }

    /**
     * @return iterable<SplFileInfo>
     */
    private function moduleItems(string $modulePath): iterable
    {
        $directory = new RecursiveDirectoryIterator($modulePath, FilesystemIterator::SKIP_DOTS);
        $filter = new RecursiveCallbackFilterIterator(
            $directory,
            fn (SplFileInfo $item): bool => ! ($item->isDir() && in_array($item->getFilename(), self::EXCLUDED_DIRECTORIES, true)),
        );

        return new RecursiveIteratorIterator($filter, RecursiveIteratorIterator::SELF_FIRST);
    }
}
