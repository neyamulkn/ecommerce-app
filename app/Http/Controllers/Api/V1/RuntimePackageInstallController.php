<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\InstallRuntimePackageRequest;
use App\Models\InstalledPackage;
use App\Services\Packages\PackageDemoDataService;
use App\Support\ApiResponse;
use App\Support\Runtime\RuntimeEndpointGuard;
use App\Support\Runtime\RuntimePackageCatalog;
use App\Support\Runtime\RuntimePackageInstaller;
use App\Support\Runtime\RuntimePackageType;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;
use RuntimeException;

class RuntimePackageInstallController extends Controller
{
    public function __invoke(
        InstallRuntimePackageRequest $request,
        string $slug,
        RuntimePackageCatalog $catalog,
        RuntimePackageInstaller $installer,
        PackageDemoDataService $demoData,
        RuntimeEndpointGuard $endpoints,
    ): JsonResponse {
        $type = RuntimePackageType::fromRequest($request);
        $bypassLicense = $installer->bypassesLicense($type, $slug);

        if (! $bypassLicense) {
            try {
                $endpoints->ensureAllowed((string) config('runtime.catalog_url'), 'central package download');
            } catch (RuntimeException $exception) {
                return ApiResponse::error($exception->getMessage(), 503);
            }
        }

        $label = RuntimePackageType::label($type);
        $key = strtolower($label);
        $version = ltrim((string) $request->validated('version'), 'vV');
        $installed = InstalledPackage::query()
            ->where('package_type', $type)
            ->where('slug', Str::slug($slug))
            ->first();
        $reinstall = $installed?->status === InstalledPackage::STATUS_UNINSTALLED
            && $request->validated('action', 'install') !== 'update';

        if ($installed !== null
            && $installed->status !== InstalledPackage::STATUS_UNINSTALLED
            && version_compare(ltrim($installed->version, 'vV'), $version, '>=')) {
            return ApiResponse::success([
                'package' => $installed,
                $key => $installed,
                'changed' => false,
            ], $label.' is already up to date.');
        }

        try {
            if ($reinstall || $bypassLicense) {
                $package = $installer->reinstall($type, $slug, $request->getHost());
            } else {
                $catalog->claimFree($request->getHost(), Str::slug($slug));
                $package = $installer->install(
                    $type,
                    $slug,
                    $request->getHost(),
                    $version,
                    preferLocalFiles: $installed === null && $request->validated('action', 'install') !== 'update',
                );
            }
            // A theme's demo pages are added when the theme is activated, not when it is installed.
            if ($installed === null && $type !== InstalledPackage::TYPE_THEME && $request->boolean('include_demo_data')) {
                $demoData->seed($type, $slug);
            }
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        $message = match (true) {
            $reinstall => $label.' reinstalled successfully.',
            $installed === null || $installed->status === InstalledPackage::STATUS_UNINSTALLED => $label.' installed successfully.',
            default => $label.' updated successfully.',
        };

        return ApiResponse::success([
            'package' => $package,
            $key => $package,
            'changed' => true,
        ], $message);
    }
}
