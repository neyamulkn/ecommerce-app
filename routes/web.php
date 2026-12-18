<?php

use App\Http\Controllers\Api\V1\SiteSettingController;
use App\Http\Controllers\BuilderPreviewController;
use App\Http\Controllers\ThemePreviewController;
use App\Http\Controllers\CustomerEmailVerificationController;
use App\Http\Controllers\CustomerSocialAuthController;
use App\Http\Controllers\PublicProposalController;
use App\Http\Controllers\PublicQuotationController;
use App\Http\Controllers\PublicShortLinkController;
use App\Http\Controllers\SitemapController;
use App\Models\Media;
use App\Services\Packages\PackageRouteLoader;
use App\Support\MediaStorage;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;

Route::get('/newsletter/unsubscribe/{subscriber}', [\App\Http\Controllers\NewsletterUnsubscribeController::class, 'show'])->middleware(['signed', 'throttle:20,1'])->whereNumber('subscriber')->name('newsletter.unsubscribe');
Route::post('/newsletter/unsubscribe/{subscriber}', [\App\Http\Controllers\NewsletterUnsubscribeController::class, 'store'])->withoutMiddleware(\Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class)->middleware(['signed', 'throttle:20,1'])->whereNumber('subscriber');

Route::get('/manifest.webmanifest', \App\Http\Controllers\StorefrontManifestController::class)->name('storefront.manifest');
Route::get('/theme-preview/exit', [ThemePreviewController::class, 'exit'])->name('theme.preview.exit');
Route::get('/theme-preview/{theme}', ThemePreviewController::class)
    ->middleware('signed')
    ->where('theme', '[A-Za-z0-9_-]+')
    ->name('theme.preview');
Route::get('/theme-screenshots/{theme}/{file}', \App\Http\Controllers\ThemeScreenshotController::class)
    ->where(['theme' => '[A-Za-z0-9_-]+', 'file' => '(thumbs/)?[0-9]+-[a-z0-9-]+\.(webp|png|jpe?g)'])
    ->name('theme.screenshot');
Route::get('/image-cache/{width}/{source}.webp', \App\Http\Controllers\ImageVariantController::class)
    ->where(['width' => implode('|', \App\Services\Media\ImageVariantService::WIDTHS), 'source' => \App\Services\Media\ImageVariantService::SOURCE_PATTERN])
    ->withoutMiddleware([
        \Illuminate\Session\Middleware\StartSession::class,
        \Illuminate\View\Middleware\ShareErrorsFromSession::class,
        \Illuminate\Foundation\Http\Middleware\ValidateCsrfToken::class,
    ])
    ->name('image-variant');
Route::get('/admin/builder-preview', BuilderPreviewController::class)
    ->name('admin.builder-preview');
Route::get('/t/{token}', PublicShortLinkController::class)
    ->middleware('throttle:120,1')
    ->where('token', '[A-Za-z0-9]{10,16}')
    ->name('short-links.redirect');
Route::view('/admin/{path?}', 'backend')->where('path', '.*');
Route::view('/login', 'frontend');
Route::view('/register', 'frontend');
Route::view('/forgot-password', 'frontend');
Route::view('/track', 'frontend');
Route::view('/reset-password/{token}', 'frontend');
Route::view('/account/{path?}', 'frontend')->where('path', '.*');
Route::get('/email/verify/{id}/{hash}', CustomerEmailVerificationController::class)
    ->middleware(['signed', 'throttle:6,1'])
    ->whereNumber('id')
    ->name('customer.verification.verify');

Route::get('/auth/customer/{provider}/redirect', [CustomerSocialAuthController::class, 'redirect'])
    ->whereIn('provider', ['google', 'facebook'])
    ->middleware('throttle:20,1')
    ->name('customer.social.redirect');
Route::get('/auth/customer/{provider}/callback', [CustomerSocialAuthController::class, 'callback'])
    ->whereIn('provider', ['google', 'facebook'])
    ->middleware('throttle:20,1')
    ->name('customer.social.callback');

Route::get('/clear', function () {
    Artisan::call('optimize:clear');

    return 'All caches cleared!';
});

Route::get('/test-mail', function () {
    Mail::raw('Laravel 12 Mailtrap Test', function ($message) {
        $message->to('test@example.com')
            ->subject('Test Email');
    });

    return 'Mail Sent!';
});

Route::get('/testing', [SiteSettingController::class, 'siteSettingsProtected']); // For testing helper
Route::get('/private-media/{media}/{variant}', function (Media $media, string $variant) {
    abort_unless($media->visibility === 'private', 404);

    $path = $variant === 'thumbnail' ? $media->thumbnail_path : $media->path;
    abort_unless($path, 404);

    return MediaStorage::filesystemForProfile((int) $media->storage_profile_id)
        ->response($path, $media->original_name);
})
    ->middleware(['signed', 'throttle:120,1'])
    ->whereIn('variant', ['original', 'thumbnail'])
    ->name('media.private.show');

// Fallback for public disk files. Only reached when public/storage is NOT a
// real symlink (the web server serves those requests as static files before
// PHP ever runs), so this keeps uploads working on hosts where symlink()/
// exec() are disabled and the storage link could not be created.
Route::get('/storage/{path}', function ($path) {
    $fullPath = MediaStorage::absolutePath($path, 'public');
    if (! is_file($fullPath)) {
        abort(404);
    }

    return response()->file($fullPath);
})->where('path', '.*');

PackageRouteLoader::loadWebRoutes();

Route::get('/sitemap.xml', [SitemapController::class, 'index']);
Route::get('/sitemaps/sitemap-{provider}-{page}.xml', [SitemapController::class, 'show'])
    ->where('provider', '[A-Za-z0-9_-]+')
    ->whereNumber('page');

Route::prefix('quotation')->controller(PublicQuotationController::class)->middleware('signed')->group(function () {
    Route::get('/{quotation}/review', 'show')->middleware('throttle:60,1')->name('quotations.public.show');
    Route::post('/{quotation}/decision/{decision}', 'decision')->middleware('throttle:10,1')
        ->where('decision', 'accepted|rejected')->name('quotations.public.decision');
    Route::get('/{quotation}/pdf', 'pdf')->middleware('throttle:30,1')->name('quotations.public.pdf');
});

Route::prefix('proposal')->controller(PublicProposalController::class)->middleware('signed')->group(function () {
    Route::get('/{proposal}/review', 'show')->middleware('throttle:60,1')->name('proposals.public.show');
    Route::post('/{proposal}/decision/{decision}', 'decision')->middleware('throttle:10,1')
        ->where('decision', 'accepted|rejected')->name('proposals.public.decision');
    Route::get('/{proposal}/pdf', 'pdf')->middleware('throttle:30,1')->name('proposals.public.pdf');
});

Route::view('/{path?}', 'frontend')->where('path', '^(?!admin/|seller/|api/).*$'); // SPA catch-all
