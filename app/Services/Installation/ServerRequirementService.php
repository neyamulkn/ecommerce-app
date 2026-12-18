<?php

namespace App\Services\Installation;

use ZipArchive;

class ServerRequirementService
{
    public function report(): array
    {
        $missingExtensions = array_values(array_filter([
            'curl', 'dom', 'fileinfo', 'filter', 'gd', 'hash', 'iconv', 'json',
            'libxml', 'openssl', 'pcre', 'pdo', 'pdo_mysql', 'session',
            'simplexml', 'tokenizer', 'xml', 'xmlreader', 'xmlwriter', 'zip', 'zlib',
        ], fn (string $extension): bool => ! extension_loaded($extension)));

        if (! class_exists(ZipArchive::class)) {
            $missingExtensions[] = 'ZipArchive';
        }

        $unwritablePaths = [];

        foreach ([
            'storage' => storage_path(),
            'runtime state' => storage_path('app/.runtime'),
            'framework cache' => storage_path('framework/cache/data'),
            'framework sessions' => storage_path('framework/sessions'),
            'compiled views' => storage_path('framework/views'),
            'bootstrap cache' => base_path('bootstrap/cache'),
        ] as $label => $path) {
            if (! is_dir($path) || ! is_writable($path)) {
                $unwritablePaths[] = $label;
            }
        }

        $environmentPath = base_path('.env');

        return [
            $this->check(
                'php',
                'PHP 8.4+ (64-bit)',
                version_compare(PHP_VERSION, '8.4.0', '>=') && PHP_INT_SIZE >= 8,
                PHP_VERSION,
            ),
            $this->check(
                'extensions',
                'Required PHP extensions',
                $missingExtensions === [],
                $missingExtensions === [] ? 'All available' : 'Missing: '.implode(', ', $missingExtensions),
            ),
            $this->check(
                'writable_paths',
                'Application directories writable',
                $unwritablePaths === [],
                $unwritablePaths === [] ? 'All writable' : 'Check: '.implode(', ', $unwritablePaths),
            ),
            $this->check(
                'environment',
                'Environment file writable',
                is_file($environmentPath) && is_writable($environmentPath),
                is_file($environmentPath) && is_writable($environmentPath) ? 'Writable' : 'Not writable',
            ),
        ];
    }

    public function passes(): bool
    {
        return collect($this->report())->every(fn (array $check): bool => $check['passed']);
    }

    private function check(string $key, string $label, bool $passed, string $current): array
    {
        return compact('key', 'label', 'passed', 'current');
    }
}
