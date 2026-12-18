<?php

require __DIR__.'/runtime.php';

use App\Http\Middleware\ApplyThemePreview;
use App\Http\Middleware\AttachRequestId;
use App\Http\Middleware\CheckRolePermission;
use App\Http\Middleware\EnsurePackageAccess;
use App\Http\Middleware\EnsureRuntimeReady;
use App\Http\Middleware\RedirectToSecureSession;
use App\Services\Packages\PackageRouteLoader;
use App\Services\Theme\ThemePreview;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        using: function (): void {
            Route::middleware('web')
                ->group(base_path('routes/installer.php'));

            Route::middleware('web')
                ->group(base_path('routes/web.php'));

            Route::middleware('api')
                ->prefix('api/v1')
                ->group(base_path('routes/api.php'));

            Route::middleware('api')
                ->prefix('api/v1')
                ->group(base_path('routes/frontend_api_v1.php'));

            Route::middleware('api')
                ->prefix('api/v1/customer')
                ->group(base_path('routes/customer_api_v1.php'));

            Route::middleware(['api', EnsureFrontendRequestsAreStateful::class])
                ->prefix('api/v1/admin')
                ->group(base_path('routes/admin_api_v1.php'));

            Route::middleware(['api', EnsureFrontendRequestsAreStateful::class])
                ->prefix('api/v1/admin')
                ->group(base_path('routes/runtime_admin_api.php'));

            PackageRouteLoader::loadApiRoutes();
            PackageRouteLoader::loadAdminApiRoutes();

            // V2
            // Route::middleware('api')
            //     ->prefix('api/v2')
            //     ->group(base_path('routes/admin_api_v2.php'));
        },
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withBroadcasting(
        __DIR__.'/../routes/channels.php',
        ['middleware' => ['api', 'auth:sanctum']],
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(EnsureRuntimeReady::class);
        // Runs before route middleware (the public response cache), so a previewed request is never served from it.
        $middleware->append(ApplyThemePreview::class);
        // The preview cookie is encrypted by ThemePreview itself, so API requests (no cookie middleware) can read it.
        $middleware->encryptCookies(except: ['frontend_locale', ThemePreview::COOKIE]);
        $middleware->web(prepend: [RedirectToSecureSession::class]);
        $middleware->api(append: [AttachRequestId::class]);
        $middleware->alias([
            'package.access' => EnsurePackageAccess::class,
            'role.permission' => CheckRolePermission::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
