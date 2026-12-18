@php
    $frontendSettings = app(\App\Services\FrontendSettingsService::class)->all();
    $frontendLanguages = collect($frontendSettings['languages'] ?? []);
    $savedFrontendLocale = strtolower((string) request()->cookie('frontend_locale', ''));
    $frontendLocale = data_get($frontendLanguages->firstWhere('code', $savedFrontendLocale), 'code')
        ?: data_get($frontendLanguages->firstWhere('is_default', true), 'code')
        ?: data_get($frontendSettings, 'site_settings.default_language', data_get($frontendSettings, 'default_language', ''));
    if ($frontendLocale && $frontendLocale !== defaultLang()) {
        $frontendSettings = app(\App\Services\FrontendSettingsService::class)->all((string) $frontendLocale);
        $frontendLanguages = collect($frontendSettings['languages'] ?? []);
    }
    $themePreview = \App\Services\Theme\ThemePreview::active();
    $themePreviewLabel = $themePreview
        ? data_get(collect(app(\App\Services\Theme\ThemeRegistryService::class)->themes())->firstWhere('value', $themePreview), 'label', $themePreview)
        : null;
    $frontendPage = app(\App\Services\Builder\PublicPageBuilderService::class)->forPath(
        request()->path(),
        (string) $frontendLocale,
        $frontendLanguages->pluck('code')->map(fn ($code) => strtolower((string) $code))->all()
    );
@endphp
<!DOCTYPE html>
<html lang="{{ $frontendLocale }}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <meta name="theme-color" content="#ffffff">
    <script>
        // Color mode before first paint (no light flash): the visitor's pick, else the device setting.
        // Keep the key and colors in sync with resources/js/frontend/hooks/useColorMode.js.
        (function () {
            try {
                var saved = localStorage.getItem('store-color-mode');
                var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
                if (dark) {
                    document.documentElement.classList.add('dark');
                    document.querySelector('meta[name="theme-color"]').setAttribute('content', '#0e1525');
                }
            } catch (error) {}
        })();
    </script>
    <link rel="manifest" href="/manifest.webmanifest">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="default">
    @include('partials.global-seo')
    <meta name="csrf-token" content="{{ csrf_token() }}">
    @if ($themePreview)
        <meta name="robots" content="noindex,nofollow">
    @endif
    <script>
        window.__APP_THEME__ = {{ Illuminate\Support\Js::from(\App\Services\Theme\ActiveTheme::key()) }};
        window.__ACTIVE_MODULES__ = {{ Illuminate\Support\Js::from(
            app(\App\Services\Theme\ThemeRegistryService::class)->enabledModuleKeys()
        ) }};
        window.__ACTIVE_ADDONS__ = {{ Illuminate\Support\Js::from(
            app(\App\Services\Addons\AddonDiscoveryService::class)->enabledAddonKeys()
        ) }};
        window.__FRONTEND_SETTINGS__ = {{ Illuminate\Support\Js::from($frontendSettings) }};
        window.__BRAND_COLORS__ = {{ Illuminate\Support\Js::from(
            app(\App\Services\Theme\ThemeStyleService::class)->brandColors((array) data_get($frontendSettings, 'theme_settings', []))
        ) }};
        window.__FRONTEND_PAGE__ = {{ Illuminate\Support\Js::from($frontendPage) }};
        // While previewing, the public API client sends the preview header so its data follows the previewed theme.
        window.__THEME_PREVIEW__ = {{ Illuminate\Support\Js::from($themePreview) }};
    </script>
    @include('partials.runtime-packages', ['packageSurface' => 'frontend'])
    @unless (Illuminate\Support\Facades\File::isFile(public_path('hot')))
        <script>
            // Customer-portal-only packages (e.g. Support Tickets), loaded when the portal opens.
            window.__GOFLY_PORTAL_PACKAGES__ = {{ Illuminate\Support\Js::from(app(\App\Services\Packages\RuntimePackageAssetService::class)->customerPortalOnlyAssets()) }};
        </script>
    @endunless
    @viteReactRefresh
    @vite([
        'resources/js/frontend/assets/styles/storefront.css',
        'resources/js/frontend/main.jsx',
    ])
    @if ($themeCss = app(\App\Services\Theme\ThemeStyleService::class)->css((array) data_get($frontendSettings, 'theme_settings', [])))
        <style id="theme-style-variables">{!! $themeCss !!}</style>
    @endif
    @include('partials.frontend-skeleton-styles')
</head>
<body>
    @if ($themePreview)
        {{-- The admin's preview bar: browse the whole site with this theme, then activate it or leave. --}}
        <div id="theme-preview-bar" style="position:fixed;left:0;right:0;bottom:0;z-index:2147483647;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px 16px;padding:10px 16px;background:#111827;color:#fff;font:500 13px/1.4 system-ui,sans-serif;box-shadow:0 -4px 16px rgba(0,0,0,.15)">
            <span>Previewing <strong>{{ $themePreviewLabel }}</strong> &mdash; only you see it, nothing is saved.</span>
            <span style="display:flex;gap:8px">
                <a href="{{ route('theme.preview.exit', ['activate' => $themePreview]) }}" style="padding:6px 14px;border-radius:999px;background:#2563eb;color:#fff;font-weight:600;text-decoration:none">Activate this theme</a>
                <a href="{{ route('theme.preview.exit') }}" style="padding:6px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.35);color:#fff;font-weight:600;text-decoration:none">Exit preview</a>
            </span>
        </div>
        <style>body{padding-bottom:64px}</style>
    @endif
    <div id="frontend-root">
        <div class="fsk-header" aria-hidden="true">
            <div class="fsk-header__inner">
                <div class="fsk-b fsk-header__logo"></div>
                <div class="fsk-header__menu">
                    @for ($item = 0; $item < 5; $item++)
                        <div class="fsk-b fsk-header__link"></div>
                    @endfor
                </div>
                <div class="fsk-b fsk-header__tool"></div>
            </div>
        </div>
        @include('partials.frontend-skeleton')
    </div>
</body>
</html>
