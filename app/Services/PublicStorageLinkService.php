<?php

namespace App\Services;

use RuntimeException;

class PublicStorageLinkService
{
    /**
     * Create (or rebuild) the public/storage link, trying every core-PHP
     * method available on this server in order of preference and moving to
     * the next one only when the previous one is unavailable or fails.
     *
     * This intentionally avoids Artisan's `storage:link` command: Laravel's
     * Filesystem::relativeLink() falls back to exec('ln -s ...') whenever
     * symlink() is unavailable, but never checks whether exec() itself is
     * available first. On locked-down shared hosting both functions are
     * commonly removed via disable_functions, which turns that fallback
     * into a fatal "Call to undefined function exec()" error. Every method
     * below is guarded with function_exists() so that never happens, and
     * if every method fails, a built-in route (see routes/web.php) still
     * serves files straight from storage/app/public without needing a link
     * at all.
     */
    public function createOrRebuild(bool $force = false): string
    {
        $link = public_path('storage');
        $target = storage_path('app/public');

        if (! is_dir($target) && ! mkdir($target, 0755, true) && ! is_dir($target)) {
            throw new RuntimeException('The public storage directory could not be created.');
        }

        $alreadyLinked = $this->pointsToTarget($link, $target);
        if ($alreadyLinked && ! $force) {
            return 'Public storage is already linked correctly.';
        }

        $this->removeExistingLink($link);
        clearstatcache(true, $link);

        $failureReasons = $this->createLink($target, $link);

        if ($failureReasons === []) {
            return $alreadyLinked
                ? 'Public storage link rebuilt successfully.'
                : 'Public storage link created successfully.';
        }

        return 'A real link could not be created after trying every available method on this server ('
            .implode('; ', $failureReasons).'). No action is needed though: uploaded files are still '
            .'served correctly through a built-in fallback route that reads directly from storage/app/public.';
    }

    private function pointsToTarget(string $link, string $target): bool
    {
        // realpath() correctly resolves both real symlinks and Windows
        // junctions here, unlike is_link()/is_dir() which can misreport
        // junctions depending on the PHP build.
        return file_exists($link) && realpath($link) === realpath($target);
    }

    private function removeExistingLink(string $link): void
    {
        if (! file_exists($link) && ! is_link($link)) {
            return;
        }

        if (@unlink($link)) {
            return;
        }

        clearstatcache(true, $link);

        // rmdir() removes a symlink/junction pointer without touching its
        // target, but safely refuses (returns false) on a real, non-empty
        // directory - so this doubles as the "don't destroy real content" guard.
        if (! file_exists($link) || @rmdir($link)) {
            return;
        }

        if (is_link($link)) {
            throw new RuntimeException('public/storage is a link, but the server could not remove it. Check permissions on the public directory.');
        }

        throw new RuntimeException(
            'public/storage exists and contains files that are not part of the storage link. '
            .'Move its content elsewhere before rebuilding the storage link.'
        );
    }

    /**
     * @return string[] Empty on success, otherwise one failure reason per method tried.
     */
    private function createLink(string $target, string $link): array
    {
        $methods = windows_os()
            ? [
                fn () => $this->viaNativeSymlink($target, $link),
                fn () => $this->viaWindowsJunction($target, $link),
            ]
            : [
                fn () => $this->viaNativeSymlink($target, $link),
                fn () => $this->viaShellCommand('exec', $target, $link),
                fn () => $this->viaShellCommand('shell_exec', $target, $link),
                fn () => $this->viaProcOpen($target, $link),
            ];

        $reasons = [];

        foreach ($methods as $method) {
            $reason = $method();

            if ($reason === null) {
                return [];
            }

            $reasons[] = $reason;

            // Clear away any partial/broken artifact the failed attempt left
            // behind so the next method starts from a clean slate.
            $this->removeExistingLink($link);
        }

        return $reasons;
    }

    private function viaNativeSymlink(string $target, string $link): ?string
    {
        if (! function_exists('symlink')) {
            return 'symlink(): function is disabled on this server';
        }

        $message = null;

        // Laravel's own error handler intercepts warnings before
        // error_get_last() would see them, so capture the raw message with
        // our own handler instead.
        set_error_handler(function (int $errno, string $errstr) use (&$message): bool {
            $message = $errstr;

            return true;
        });

        try {
            $created = symlink($target, $link);
        } finally {
            restore_error_handler();
        }

        if ($created) {
            return null;
        }

        return $message ?? 'symlink() failed for an unknown reason';
    }

    private function viaWindowsJunction(string $target, string $link): ?string
    {
        if (! function_exists('exec')) {
            return 'exec(): function is disabled, cannot create a Windows junction';
        }

        @exec('cmd /c mklink /J '.escapeshellarg($link).' '.escapeshellarg($target).' 2>&1', $output, $exitCode);

        clearstatcache(true, $link);

        if ($exitCode === 0 && $this->pointsToTarget($link, $target)) {
            return null;
        }

        $message = trim(implode(' ', $output));

        return 'mklink /J: '.($message !== '' ? $message : 'failed for an unknown reason');
    }

    private function viaShellCommand(string $function, string $target, string $link): ?string
    {
        if (! function_exists($function)) {
            return "{$function}(): function is disabled";
        }

        $command = 'ln -s '.escapeshellarg($target).' '.escapeshellarg($link).' 2>&1';

        if ($function === 'exec') {
            @exec($command, $output, $exitCode);
        } else {
            $output = [(string) @shell_exec($command)];
        }

        clearstatcache(true, $link);

        if ($this->pointsToTarget($link, $target)) {
            return null;
        }

        $message = trim(implode(' ', (array) $output));

        return "{$function}(ln -s): ".($message !== '' ? $message : 'failed for an unknown reason');
    }

    private function viaProcOpen(string $target, string $link): ?string
    {
        if (! function_exists('proc_open')) {
            return 'proc_open(): function is disabled';
        }

        $process = @proc_open(
            ['ln', '-s', $target, $link],
            [1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
            $pipes
        );

        if (! is_resource($process)) {
            return 'proc_open(): could not start the ln process';
        }

        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);
        proc_close($process);

        clearstatcache(true, $link);

        if ($this->pointsToTarget($link, $target)) {
            return null;
        }

        $message = trim((string) $stderr);

        return 'proc_open(ln -s): '.($message !== '' ? $message : 'failed for an unknown reason');
    }
}
