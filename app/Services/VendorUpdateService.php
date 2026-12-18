<?php

namespace App\Services;

use Illuminate\Filesystem\Filesystem;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use RuntimeException;

class VendorUpdateService
{
    public function __construct(private readonly Filesystem $files) {}

    public function stage(string $source, string $directory): void
    {
        if (is_link(base_path('vendor')) || ! is_writable(base_path()) || ! is_writable($directory)) {
            throw new RuntimeException('Vendor updates require writable application and backup directories. No application files were changed.');
        }

        $this->fingerprint($source, false);
        if (! $this->files->moveDirectory($source, $directory.'/vendor-staged')) {
            $this->copyVerified($source, $directory.'/vendor-staged');
        }
    }

    public function replace(string $directory): void
    {
        $vendor = base_path('vendor');
        $original = $directory.'/vendor-original';
        $staged = $directory.'/vendor-staged';
        if (! $this->files->isDirectory($vendor) || ! $this->files->isDirectory($staged)) {
            throw new RuntimeException('The current or staged vendor folder is missing.');
        }
        $this->fingerprint($vendor, false);
        $this->checkpoint($directory, 'rename', false);

        if (! $this->files->moveDirectory($vendor, $original)) {
            $this->checkpoint($directory, 'copy', false);
            $this->copyVerified($vendor, $original);
            $this->checkpoint($directory, 'copy', true);
            $this->removeVendor();
        }

        if (! $this->files->moveDirectory($staged, $vendor)) {
            $this->copyVerified($staged, $vendor);
        }
        $this->refreshRuntimeCache();
    }

    public function restore(string $directory): void
    {
        $vendor = base_path('vendor');
        $original = $directory.'/vendor-original';
        $checkpointPath = $directory.'/vendor-backup.json';
        $checkpoint = $this->files->isFile($checkpointPath)
            ? json_decode($this->files->get($checkpointPath), true)
            : null;
        if ($this->files->isFile($checkpointPath)
            && (! is_array($checkpoint) || ! in_array($checkpoint['mode'] ?? null, ['rename', 'copy'], true)
                || ! is_bool($checkpoint['ready'] ?? null))) {
            throw new RuntimeException('The vendor backup checkpoint is invalid. No backup files have been removed.');
        }
        // Earlier rename-only backups did not contain a checkpoint.
        $ready = $this->files->isDirectory($original)
            && ($checkpoint === null || ($checkpoint['mode'] ?? null) === 'rename' || ($checkpoint['ready'] ?? false));

        if (! $ready) {
            if ($this->files->isDirectory($vendor)
                && (($checkpoint['mode'] ?? null) === 'copy' && ! ($checkpoint['ready'] ?? false)
                    || $this->files->isDirectory($directory.'/vendor-staged'))) {
                return;
            }
            throw new RuntimeException('A complete previous vendor backup is unavailable. The backup has been retained at '.$directory.'.');
        }

        $this->fingerprint($original, false);
        if ($this->files->isDirectory($vendor)) {
            $displaced = $directory.'/vendor-replaced-'.bin2hex(random_bytes(8));
            if (! $this->files->moveDirectory($vendor, $displaced)) {
                $this->removeVendor();
            }
        }
        if (! $this->files->moveDirectory($original, $vendor)) {
            $this->copyVerified($original, $vendor);
        }
        $this->refreshRuntimeCache();
    }

    private function checkpoint(string $directory, string $mode, bool $ready): void
    {
        $contents = json_encode(['mode' => $mode, 'ready' => $ready], JSON_THROW_ON_ERROR);
        if ($this->files->put($directory.'/vendor-backup.json', $contents) !== strlen($contents)) {
            throw new RuntimeException('Unable to record vendor backup state.');
        }
    }

    private function copyVerified(string $source, string $destination): void
    {
        if ($this->files->exists($destination)) {
            throw new RuntimeException('The vendor copy destination is not empty.');
        }
        $expected = $this->fingerprint($source);
        $size = 0;
        foreach ($this->files->allFiles($source) as $file) {
            $size += $file->getSize();
        }
        $free = @disk_free_space(dirname($destination));
        if ($free !== false && $free < $size + 1048576) {
            throw new RuntimeException('Insufficient disk space for the vendor copy. The previous backup is retained.');
        }

        if (! $this->files->copyDirectory($source, $destination)
            || $this->fingerprint($destination) !== $expected) {
            throw new RuntimeException('The vendor copy is incomplete or failed verification. The previous backup is retained.');
        }
    }

    private function removeVendor(): void
    {
        $vendor = base_path('vendor');
        if (is_link($vendor) || ! $this->files->deleteDirectory($vendor)) {
            throw new RuntimeException('Unable to remove the vendor folder for clean replacement. The previous backup is retained.');
        }
    }

    /** @return array<string, string> */
    private function fingerprint(string $directory, bool $hashFiles = true): array
    {
        if (is_link($directory) || ! $this->files->isDirectory($directory)) {
            throw new RuntimeException('Vendor directories must be regular directories, not symbolic links.');
        }
        $result = [];
        $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($directory, RecursiveDirectoryIterator::SKIP_DOTS), RecursiveIteratorIterator::SELF_FIRST);
        foreach ($iterator as $file) {
            if ($file->isLink()) {
                throw new RuntimeException('Vendor updates do not support symbolic links.');
            }
            if ($hashFiles && $file->isFile()) {
                $hash = hash_file('sha256', $file->getPathname());
                if ($hash === false) {
                    throw new RuntimeException('Unable to verify a vendor file.');
                }
                $result[substr($file->getPathname(), strlen(rtrim($directory, '/\\')) + 1)] = $hash;
            }
        }
        ksort($result);

        return $result;
    }

    private function refreshRuntimeCache(): void
    {
        clearstatcache();
        if (function_exists('opcache_reset')) {
            @opcache_reset();
        }
    }
}
