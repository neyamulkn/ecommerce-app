<?php

namespace App\Console\Commands\Packages;

use App\Services\Theme\ThemeDemoExporter;
use App\Services\Theme\ThemeDemoImporter;
use Illuminate\Console\Command;
use Throwable;

class ThemeDemoCommand extends Command
{
    protected $signature = 'theme:demo
        {action : export (builders -> demo/ folder) or import (demo/ folder -> builders)}
        {theme : Theme key, for example Gofly}
        {--pages= : Comma separated page slugs; on export only those page files are written, on import only those pages are imported}
        {--replace : On import, rebuild the demo content the theme already has}
        {--only= : On import, only these parts: menus, pages, templates (comma separated)}';

    protected $description = 'Export or import the demo content of a theme (resources/js/themes/<Theme>/demo/).';

    public function handle(ThemeDemoExporter $exporter, ThemeDemoImporter $importer): int
    {
        $theme = (string) $this->argument('theme');

        try {
            return match ($this->argument('action')) {
                'export' => $this->export($exporter, $theme),
                'import' => $this->import($importer, $theme),
                default => $this->invalidAction(),
            };
        } catch (Throwable $exception) {
            $this->components->error($exception->getMessage());

            return self::FAILURE;
        }
    }

    private function export(ThemeDemoExporter $exporter, string $theme): int
    {
        $slugs = array_filter(array_map('trim', explode(',', (string) $this->option('pages'))));
        $result = $exporter->export($theme, $slugs);

        $this->components->info(sprintf(
            'Exported %d menu(s), %d page(s) and %d template(s) to %s',
            $result['menus'],
            $result['pages'],
            $result['templates'],
            $result['path']
        ));

        return self::SUCCESS;
    }

    private function import(ThemeDemoImporter $importer, string $theme): int
    {
        $parts = array_values(array_intersect(
            ThemeDemoImporter::PARTS,
            array_filter(array_map('trim', explode(',', (string) $this->option('only'))))
        )) ?: ThemeDemoImporter::PARTS;

        $count = $importer->import(
            $theme,
            $this->option('replace') ? ThemeDemoImporter::MODE_REPLACE : ThemeDemoImporter::MODE_MISSING,
            $parts,
            array_values(array_filter(array_map('trim', explode(',', (string) $this->option('pages')))))
        );

        $this->components->info("Imported {$count} demo item(s) into theme [{$theme}].");

        return self::SUCCESS;
    }

    private function invalidAction(): int
    {
        $this->components->error('Action must be "export" or "import".');

        return self::FAILURE;
    }
}
