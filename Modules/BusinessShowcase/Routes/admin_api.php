<?php

use Illuminate\Support\Facades\Route;
use Modules\BusinessShowcase\Http\Controllers\Admin\BusinessShowcaseBrandController;
use Modules\BusinessShowcase\Http\Controllers\Admin\BusinessShowcaseDashboardController;
use Modules\BusinessShowcase\Http\Controllers\Admin\BusinessShowcaseEntryController;
use Modules\BusinessShowcase\Http\Controllers\Admin\BusinessShowcaseProductController;
use Modules\BusinessShowcase\Http\Controllers\Admin\BusinessShowcaseProductReviewController;

Route::prefix('business-showcase')
    ->group(function (): void {
        Route::get('/overview', BusinessShowcaseDashboardController::class)
            ->middleware('role.permission:business-showcase-dashboard');

        Route::middleware('role.permission:business-showcase-products')->group(function (): void {
            Route::get('/products', [BusinessShowcaseProductController::class, 'index']);
            Route::get('/products/options', [BusinessShowcaseProductController::class, 'options']);
            Route::get('/products/{businessShowcaseProduct}', [BusinessShowcaseProductController::class, 'show']);
        });
        Route::post('/products', [BusinessShowcaseProductController::class, 'store'])
            ->middleware('role.permission:business-showcase-products-create');
        Route::put('/products/{businessShowcaseProduct}', [BusinessShowcaseProductController::class, 'update'])
            ->middleware('role.permission:business-showcase-products-edit');
        Route::delete('/products/{businessShowcaseProduct}', [BusinessShowcaseProductController::class, 'destroy'])
            ->middleware('role.permission:business-showcase-products-delete');
        Route::post('/products/{businessShowcaseProduct}/status', [BusinessShowcaseProductController::class, 'status'])
            ->middleware('role.permission:business-showcase-products-status');

        Route::get('/reviews', [BusinessShowcaseProductReviewController::class, 'index'])
            ->middleware('role.permission:business-showcase-reviews');
        Route::post('/reviews/{businessShowcaseProductReview}/status', [BusinessShowcaseProductReviewController::class, 'status'])
            ->middleware('role.permission:business-showcase-reviews-moderate');
        Route::delete('/reviews/{businessShowcaseProductReview}', [BusinessShowcaseProductReviewController::class, 'destroy'])
            ->middleware('role.permission:business-showcase-reviews-delete');

        Route::get('/brands', [BusinessShowcaseBrandController::class, 'index'])
            ->middleware('role.permission:business-showcase-brands');
        Route::post('/brands', [BusinessShowcaseBrandController::class, 'store'])
            ->middleware('role.permission:business-showcase-brands-create');
        Route::put('/brands/{businessShowcaseBrand}', [BusinessShowcaseBrandController::class, 'update'])
            ->middleware('role.permission:business-showcase-brands-edit');
        Route::delete('/brands/{businessShowcaseBrand}', [BusinessShowcaseBrandController::class, 'destroy'])
            ->middleware('role.permission:business-showcase-brands-delete');

        foreach (['services', 'projects', 'clients'] as $entryType) {
            $permission = "business-showcase-{$entryType}";

            Route::get("/{$entryType}", [BusinessShowcaseEntryController::class, 'index'])
                ->defaults('entryType', $entryType)
                ->middleware("role.permission:{$permission}");
            Route::get("/{$entryType}/{businessShowcaseEntry}", [BusinessShowcaseEntryController::class, 'show'])
                ->defaults('entryType', $entryType)
                ->middleware("role.permission:{$permission}");
            Route::post("/{$entryType}", [BusinessShowcaseEntryController::class, 'store'])
                ->defaults('entryType', $entryType)
                ->middleware("role.permission:{$permission}-create");
            Route::put("/{$entryType}/{businessShowcaseEntry}", [BusinessShowcaseEntryController::class, 'update'])
                ->defaults('entryType', $entryType)
                ->middleware("role.permission:{$permission}-edit");
            Route::delete("/{$entryType}/{businessShowcaseEntry}", [BusinessShowcaseEntryController::class, 'destroy'])
                ->defaults('entryType', $entryType)
                ->middleware("role.permission:{$permission}-delete");
            Route::post("/{$entryType}/{businessShowcaseEntry}/status", [BusinessShowcaseEntryController::class, 'status'])
                ->defaults('entryType', $entryType)
                ->middleware("role.permission:{$permission}-status");
        }
    });
