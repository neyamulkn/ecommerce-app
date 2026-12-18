<?php

namespace App\Services\Packages;

use App\Models\InstalledPackage;
use App\Services\Addons\AddonDiscoveryService;
use App\Services\Modules\ModuleDiscoveryService;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use Throwable;

class PackageRouteLoader
{
    public static function loadWebRoutes(): void
    {
        self::loadRoutes(['web.php'], ['web'], '');
    }

    public static function loadApiRoutes(): void
    {
        self::loadRoutes(['api.php'], ['api'], 'api/v1');
    }

    public static function loadAdminApiRoutes(): void
    {
        self::loadRoutes(['admin_api.php'], ['api', EnsureFrontendRequestsAreStateful::class, 'auth:sanctum'], 'api/v1/admin', 'action');
    }

    private static function loadRoutes(
        array $routeNames,
        array $middleware,
        string $prefix,
    ): void {
        try {
            $packages = app(PackageStatusService::class);
            $modules = app(ModuleDiscoveryService::class);
            $addons = app(AddonDiscoveryService::class);

            $packages->runtimePackages()->each(function (array $package) use (
                $modules,
                $addons,
                $routeNames,
                $middleware,
                $prefix,
            ): void {
                try {
                    $isModule = $package['package_type'] === InstalledPackage::TYPE_MODULE;
                    $path = $isModule
                        ? $modules->modulePath($package['slug'])
                        : $addons->addonPath($package['slug']);
                    $routesPath = self::firstExistingRoute($path, $routeNames);

                    if (! $routesPath) {
                        return;
                    }

                    Route::middleware([...$middleware, 'package.access:'.$package['slug']])
                        ->prefix($prefix)
                        ->group($routesPath);
                } catch (Throwable $exception) {
                    report($exception);
                }
            });
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    private static function firstExistingRoute(string $packagePath, array $routeNames): ?string
    {
        foreach ($routeNames as $routeName) {
            foreach (['Routes', 'routes'] as $directory) {
                $path = $packagePath.DIRECTORY_SEPARATOR.$directory.DIRECTORY_SEPARATOR.$routeName;

                if (is_file($path)) {
                    return $path;
                }
            }
        }

        return null;
    }
}
