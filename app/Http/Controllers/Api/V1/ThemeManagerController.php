<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ActivateThemeRequest;
use App\Http\Requests\Admin\PreviewThemeRequest;
use App\Http\Requests\Admin\UninstallThemeRequest;
use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemeActivationService;
use App\Services\Theme\ThemeInstallerService;
use App\Services\Theme\ThemeRegistryService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\URL;
use RuntimeException;

class ThemeManagerController extends Controller
{
    /** Installed themes with the one that is active. Works without the central portal. */
    public function index(ThemeRegistryService $themes): JsonResponse
    {
        return ApiResponse::success([
            'active_theme' => ActiveTheme::key(),
            'themes' => $themes->themes(),
        ]);
    }

    public function previewUrl(PreviewThemeRequest $request): JsonResponse
    {
        return ApiResponse::success([
            'url' => URL::temporarySignedRoute('theme.preview', now()->addMinutes(10), [
                'theme' => $request->validated('theme'),
            ]),
        ]);
    }

    public function deactivate(ThemeActivationService $activation): JsonResponse
    {
        return ApiResponse::success($activation->deactivate(), 'Theme deactivated. The default theme is active.');
    }

    public function uninstall(UninstallThemeRequest $request, string $slug, ThemeInstallerService $installer): JsonResponse
    {
        try {
            $package = $installer->uninstall($slug, $request->boolean('delete_data'));
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success(['package' => $package], 'Theme uninstalled successfully.');
    }

    public function activate(ActivateThemeRequest $request, ThemeActivationService $activation): JsonResponse
    {
        return ApiResponse::success(
            $activation->activate(
                $request->validated('theme'),
                includeDemo: $request->boolean('include_demo')
            ),
            'Theme activated successfully.'
        );
    }
}
