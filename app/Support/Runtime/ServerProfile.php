<?php

namespace App\Support\Runtime;

class ServerProfile
{
    /**
     * Return compatibility information only. Secrets, paths, hostnames and
     * application data are deliberately excluded.
     *
     * @return array<string, mixed>
     */
    public function snapshot(): array
    {
        return array_filter([
            'os_family' => PHP_OS_FAMILY,
            'os_release' => php_uname('r'),
            'architecture' => php_uname('m'),
            'sapi' => PHP_SAPI,
            'laravel_version' => app()->version(),
        ], fn (mixed $value): bool => $value !== null && $value !== '');
    }
}
