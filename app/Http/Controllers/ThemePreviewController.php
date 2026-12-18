<?php

namespace App\Http\Controllers;

use App\Services\Packages\RuntimePackageAssetService;
use App\Services\Theme\ThemePreview;
use App\Services\Theme\ThemeRegistryService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

/**
 * Starts and ends a theme preview. The signed link (created for an authenticated admin) sets the preview cookie and
 * opens the site, which then shows that theme on every page until the admin exits or the cookie expires.
 */
class ThemePreviewController extends Controller
{
    public function __invoke(
        string $theme,
        ThemeRegistryService $themes,
        RuntimePackageAssetService $runtimeAssets,
        ThemePreview $preview,
    ): RedirectResponse {
        abort_unless(in_array($theme, $themes->keys(), true), 404);

        $runtimeAssets->publishTheme($theme);

        return redirect('/')->withCookie($preview->cookieFor($theme));
    }

    /** Leave the preview; `activate` goes to the admin with that theme's activate dialog open. */
    public function exit(Request $request, ThemePreview $preview): RedirectResponse
    {
        $activate = preg_replace('/[^A-Za-z0-9_-]/', '', (string) $request->query('activate', ''));

        return redirect($activate !== '' ? '/admin/themes?activate='.$activate : '/')
            ->withCookie($preview->forgetCookie());
    }
}
