@php($frontendSettings = app(\App\Services\FrontendSettingsService::class)->all())
@php($themeStyles = app(\App\Services\Theme\ThemeStyleService::class))
@php($themeSettings = (array) data_get($frontendSettings, 'theme_settings', []))
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex,nofollow">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>Page Builder Preview</title>
    <script>
        window.__APP_THEME__ = @json($activeTheme);
        window.__ACTIVE_MODULES__ = @json($activeModules);
        window.__ACTIVE_ADDONS__ = {{ Illuminate\Support\Js::from(
            app(\App\Services\Addons\AddonDiscoveryService::class)->enabledAddonKeys()
        ) }};
        window.__BUILDER_PREVIEW__ = true;
        window.__FRONTEND_SETTINGS__ = {{ Illuminate\Support\Js::from($frontendSettings) }};
        window.__BRAND_COLORS__ = {{ Illuminate\Support\Js::from($themeStyles->brandColors($themeSettings)) }};
        // The editor shows what the site shows: the same stored colors follow Primary here.
        window.__BRAND_COLOR_MAP__ = {{ Illuminate\Support\Js::from((object) $themeStyles->builderColorMap($themeSettings)) }};
    </script>
    @include('partials.runtime-packages', ['packageSurface' => 'frontend'])
    @viteReactRefresh
    @vite('resources/js/frontend/builder-preview/main.jsx')
    @if ($themeCss = $themeStyles->css($themeSettings))
        <style id="theme-style-variables">{!! $themeCss !!}</style>
    @endif
</head>
<body>
    <div id="builder-preview-root"></div>
</body>
</html>
