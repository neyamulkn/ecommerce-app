<?php

namespace App\Support;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * Versioned cache keys for public (read-only) API responses.
 *
 * Every response is stored under `public:{scope}:{version}:{hash}`. Bumping a scope's version (when a product
 * or review changes) makes all cached responses of that scope unreachable at once; they simply
 * expire. This works on the `file` cache store too, which has no tags.
 */
final class PublicCache
{
    public static function key(string $scope, Request $request): string
    {
        $query = $request->query();
        ksort($query);

        $fingerprint = implode('|', [app()->getLocale(), $request->getHost(), $request->getPathInfo(), http_build_query($query)]);

        return 'public:'.$scope.':'.self::version($scope).':'.md5($fingerprint);
    }

    /** Invalidate every cached response of a scope (for example reviews). */
    public static function flush(string $scope): void
    {
        Cache::forever(self::versionKey($scope), self::version($scope) + 1);
    }

    private static function version(string $scope): int
    {
        return (int) Cache::get(self::versionKey($scope), 1);
    }

    private static function versionKey(string $scope): string
    {
        return "public:{$scope}:version";
    }
}
