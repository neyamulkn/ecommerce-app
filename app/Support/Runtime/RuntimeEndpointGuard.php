<?php

namespace App\Support\Runtime;

use RuntimeException;

class RuntimeEndpointGuard
{
    public function ensureAllowed(string $url, string $label): void
    {
        if (! app()->environment('production') || $this->usesHttps($url) || $this->isLocalDevelopmentUrl($url)) {
            return;
        }

        throw new RuntimeException("The {$label} must use HTTPS in production.");
    }

    private function usesHttps(string $url): bool
    {
        return strtolower((string) parse_url($url, PHP_URL_SCHEME)) === 'https';
    }

    private function isLocalDevelopmentUrl(string $url): bool
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));

        return in_array($host, ['localhost', '127.0.0.1', '::1'], true)
            || str_ends_with($host, '.localhost')
            || str_ends_with($host, '.test');
    }
}
