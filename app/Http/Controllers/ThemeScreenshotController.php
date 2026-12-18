<?php

namespace App\Http\Controllers;

use App\Services\Theme\ThemeRegistryService;
use Illuminate\Support\Facades\File;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Serves a theme's page screenshots (resources/js/themes/<Theme>/screenshots) for the admin theme gallery. They
 * show what a theme looks like, like the store does, so they are public; only image files in that folder are served.
 */
class ThemeScreenshotController extends Controller
{
    public function __invoke(string $theme, string $file, ThemeRegistryService $themes): BinaryFileResponse
    {
        $themePath = $themes->path($theme);
        $path = $themePath ? $themePath.'/screenshots/'.$file : null;

        abort_unless($path !== null && File::isFile($path), 404);

        return response()->file($path, ['Cache-Control' => 'public, max-age=604800']);
    }
}
