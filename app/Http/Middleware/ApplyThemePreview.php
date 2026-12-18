<?php

namespace App\Http\Middleware;

use App\Services\Theme\ThemePreview;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Applies a theme preview (see ThemePreview) to the public site only: its pages, and API calls the public frontend
 * marks with the preview header. Admin and seller screens keep the active theme. Preview responses are
 * never cached, so no visitor is served a previewed page.
 */
class ApplyThemePreview
{
    public function __construct(private readonly ThemePreview $preview) {}

    public function handle(Request $request, Closure $next): Response
    {
        $isPublicPage = ! $request->is('api/*', 'admin', 'admin/*', 'seller', 'seller/*', 'theme-preview*');
        $isPreviewApiCall = $request->is('api/*') && $request->headers->has(ThemePreview::HEADER);
        $theme = ($isPublicPage || $isPreviewApiCall) ? $this->preview->themeFrom($request) : null;

        if ($theme === null) {
            return $next($request);
        }

        ThemePreview::apply($theme);
        $response = $next($request);
        $response->headers->set('Cache-Control', 'private, no-store');
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }
}
