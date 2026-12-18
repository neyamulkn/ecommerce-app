<?php

use App\Http\Controllers\Api\V1\ContactFormController;
use App\Http\Controllers\Api\V1\CustomerAuthController;
use App\Http\Controllers\Api\V1\FaqController;
use App\Http\Controllers\Api\V1\LanguageController;
use App\Http\Controllers\Api\V1\LayoutTemplateController;
use App\Http\Controllers\Api\V1\MenuController;
use App\Http\Controllers\Api\V1\PageBuilderController;
use App\Http\Controllers\Api\V1\PublicBlogController;
use App\Http\Controllers\Api\V1\PublicReviewController;
use App\Http\Controllers\Api\V1\SiteSectionController;
use App\Http\Controllers\Api\V1\SiteSettingController;
use App\Http\Controllers\Api\V1\TestimonialController;
use App\Http\Controllers\Api\V1\TranslationController;
use App\Http\Middleware\CachePublicResponse;
use Illuminate\Support\Facades\Route;

Route::post('/newsletter/subscribe', [\App\Http\Controllers\Api\V1\NewsletterController::class, 'store'])->middleware('throttle:5,1');

Route::post('/login', [CustomerAuthController::class, 'login'])->middleware('throttle:5,1');
Route::get('/customer-account/setup', [CustomerAuthController::class, 'setupStatus'])->middleware('throttle:20,1');
Route::post('/customer-account/setup', [CustomerAuthController::class, 'setupPassword'])->middleware('throttle:10,1');

Route::controller(SiteSettingController::class)->group(function () {
    Route::get('/get/site-settings', 'siteSettings');
});

Route::post('/contact-form/submit', [ContactFormController::class, 'submit'])
    ->middleware('throttle:contact-form');
Route::get('/testimonials', [TestimonialController::class, 'published'])->middleware('throttle:120,1');
Route::get('/faqs', [FaqController::class, 'published'])->middleware('throttle:120,1');
Route::get('/blog/posts', [PublicBlogController::class, 'index'])->middleware('throttle:120,1');
Route::get('/blog/meta', [PublicBlogController::class, 'meta'])->middleware('throttle:120,1');
Route::get('/blog/feed', [PublicBlogController::class, 'feed'])->middleware('throttle:120,1');
Route::get('/blog/posts/{slug}', [PublicBlogController::class, 'show'])->middleware('throttle:120,1');
Route::get('/blog/posts/{slug}/related', [PublicBlogController::class, 'related'])->middleware('throttle:120,1');
Route::get('/blog/posts/{slug}/comments', [PublicBlogController::class, 'comments'])->middleware('throttle:120,1');
Route::post('/blog/posts/{slug}/comments', [PublicBlogController::class, 'comment'])->middleware('throttle:10,1');
Route::get('/reviews/{module}/{reference}', [PublicReviewController::class, 'index'])
    ->where('module', '[a-z_]+')
    ->middleware(['throttle:120,1', CachePublicResponse::class.':reviews,60']);
Route::post('/reviews/{module}/{reference}', [PublicReviewController::class, 'store'])
    ->where('module', '[a-z_]+')
    ->middleware('throttle:5,1');
Route::get('/pages/{slug}', [PageBuilderController::class, 'show']);
Route::get('/layout-templates/{context}', [LayoutTemplateController::class, 'show'])
    ->where('context', 'site-(header|footer)');
Route::get('/menus/id/{menu}', [MenuController::class, 'getMenuById'])->whereNumber('menu');
Route::get('/menus/{location}', [MenuController::class, 'getMenuByLocation']);
Route::get('/site-section/{type}', [SiteSectionController::class, 'show']);
Route::post('/site-section/{type}', [SiteSectionController::class, 'update']);
Route::get('/translations/{locale?}', [TranslationController::class, 'frontendTranslations']);
Route::post('/translation/resolve', [TranslationController::class, 'frontendResolve'])->middleware('throttle:30,1');
Route::get('/admin-auth/translations/{locale?}', [TranslationController::class, 'guestBackendTranslations'])->middleware('throttle:60,1');
Route::post('/admin-auth/translation/resolve', [TranslationController::class, 'guestBackendResolve'])->middleware('throttle:20,1');
Route::get('/languages', [LanguageController::class, 'active']);
