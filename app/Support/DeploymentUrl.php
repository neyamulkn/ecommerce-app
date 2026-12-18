<?php

namespace App\Support;

final class DeploymentUrl
{
    public static function frontendUrl(): string
    {
        return self::cleanUrl((string) env('FRONTEND_URL', ''));
    }

    public static function appUrl(): string
    {
        return self::cleanUrl((string) env('APP_URL', ''));
    }

    public static function allowedOrigins(): array
    {
        return array_values(array_unique(array_filter([
            self::origin(self::frontendUrl()),
            self::origin(self::appUrl()),
        ])));
    }

    public static function sanctumStatefulDomains(): array
    {
        $configuredDomains = self::csvValues((string) env('SANCTUM_STATEFUL_DOMAINS', ''));

        if ($configuredDomains !== []) {
            return $configuredDomains;
        }

        return array_values(array_unique(array_filter([
            'localhost',
            'localhost:3000',
            '127.0.0.1',
            '127.0.0.1:8000',
            '::1',
            self::hostWithPort(self::appUrl()),
            self::hostWithPort(self::frontendUrl()),
        ])));
    }

    public static function sessionDomain(): ?string
    {
        $configuredDomain = trim((string) env('SESSION_DOMAIN', ''));

        if ($configuredDomain !== '' && strtolower($configuredDomain) !== 'null') {
            return $configuredDomain;
        }

        $appHost = self::host(self::appUrl());
        $frontendHost = self::host(self::frontendUrl());

        if (! $appHost || ! $frontendHost || $appHost === $frontendHost) {
            return null;
        }

        if (str_ends_with($appHost, '.' . $frontendHost)) {
            return '.' . $frontendHost;
        }

        if (str_ends_with($frontendHost, '.' . $appHost)) {
            return '.' . $appHost;
        }

        return null;
    }

    public static function usesHttps(): bool
    {
        return parse_url(self::appUrl(), PHP_URL_SCHEME) === 'https';
    }

    private static function origin(string $url): ?string
    {
        $scheme = parse_url($url, PHP_URL_SCHEME);
        $host = parse_url($url, PHP_URL_HOST);

        if (! $scheme || ! $host) {
            return null;
        }

        $port = parse_url($url, PHP_URL_PORT);

        return strtolower($scheme) . '://' . strtolower($host) . ($port ? ':' . $port : '');
    }

    private static function host(string $url): ?string
    {
        $host = parse_url($url, PHP_URL_HOST);

        return $host ? strtolower($host) : null;
    }

    private static function hostWithPort(string $url): ?string
    {
        $host = self::host($url);

        if (! $host) {
            return null;
        }

        $port = parse_url($url, PHP_URL_PORT);

        return $host . ($port ? ':' . $port : '');
    }

    private static function cleanUrl(string $url): string
    {
        return rtrim(trim($url, " \t\n\r\0\x0B\"'"), '/');
    }

    private static function csvValues(string $values): array
    {
        return array_values(array_unique(array_filter(array_map(
            static fn (string $value): string => trim($value),
            explode(',', $values)
        ))));
    }
}
