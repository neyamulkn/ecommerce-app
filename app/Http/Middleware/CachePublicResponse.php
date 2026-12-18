<?php

namespace App\Http\Middleware;

use App\Services\Theme\ThemePreview;
use App\Support\PublicCache;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

/**
 * Short-lived cache for public, read-only JSON GET endpoints, so a traffic spike hits the cache instead of MySQL.
 *
 * Usage on a route: ->middleware(CachePublicResponse::class.':reviews,60')  (scope, seconds).
 * The scope's cache is flushed by PublicCache::flush() when its data changes. Only successful JSON GET responses
 * are stored; requests that carry a bearer token are never cached.
 */
class CachePublicResponse
{
    public function handle(Request $request, Closure $next, string $scope, int|string $ttl = 60): Response
    {
        // A theme preview gets the previewed theme's data, which must neither come from nor go into this cache.
        if (! $request->isMethod('GET') || $request->bearerToken() !== null || ThemePreview::active() !== null) {
            return $next($request);
        }

        $key = PublicCache::key($scope, $request);
        $cached = Cache::get($key);

        if (is_array($cached) && isset($cached['body'])) {
            return $this->jsonFrom($cached['body'])->header('X-Cache', 'HIT');
        }

        $response = $next($request);

        if ($response instanceof JsonResponse && $response->getStatusCode() === 200) {
            Cache::put($key, ['body' => $response->getContent()], (int) $ttl);
        }

        $response->headers->set('X-Cache', 'MISS');

        return $response;
    }

    private function jsonFrom(string $body): JsonResponse
    {
        return JsonResponse::fromJsonString($body);
    }
}
