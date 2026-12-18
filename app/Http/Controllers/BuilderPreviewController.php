<?php

namespace App\Http\Controllers;

use App\Services\Theme\ThemeRegistryService;
use Illuminate\Http\Response;

class BuilderPreviewController extends Controller
{
    public function __invoke(ThemeRegistryService $themeRegistry): Response
    {
        return response()
            ->view('builder-preview', [
                'activeTheme' => site_settings(
                    'theme_settings.active_theme',
                    'default',
                    null,
                    true
                ),
                'activeModules' => $themeRegistry->enabledModuleKeys(),
            ])
            ->header('Cache-Control', 'private, no-store')
            ->header('Content-Security-Policy', "frame-ancestors 'self'")
            ->header('X-Robots-Tag', 'noindex, nofollow');
    }
}
