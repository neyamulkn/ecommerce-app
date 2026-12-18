<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Admin Panel | {{ data_get(site_settings('site_settings', [], null, true), 'site_name', config('app.name')) }}</title>
    <meta name="robots" content="noindex,nofollow">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <script>
        window.__APP_THEME__ = {{ Illuminate\Support\Js::from(
            site_settings('theme_settings.active_theme', 'default', null, true)
        ) }};
        window.__ACTIVE_MODULES__ = {{ Illuminate\Support\Js::from(
            app(\App\Services\Theme\ThemeRegistryService::class)->enabledModuleKeys()
        ) }};
        window.__ACTIVE_ADDONS__ = {{ Illuminate\Support\Js::from(
            app(\App\Services\Addons\AddonDiscoveryService::class)->enabledAddonKeys()
        ) }};
        window.__ADMIN_SITE_NAME__ = {{ Illuminate\Support\Js::from(
            data_get(site_settings('site_settings', [], null, true), 'site_name', config('app.name'))
        ) }};
        window.__BRAND_COLORS__ = {{ Illuminate\Support\Js::from(
            app(\App\Services\Theme\ThemeStyleService::class)->brandColors((array) site_settings('theme_settings', [], null, true))
        ) }};
        window.__CACHE_VERSIONS__ = {{ Illuminate\Support\Js::from([
            'translations' => \App\Services\CacheManagementService::version('translations'),
        ]) }};
    </script>
    @include('partials.runtime-packages', ['packageSurface' => 'backend'])
    @viteReactRefresh
    @vite('resources/js/backend/main.jsx')
</head>
<body>
    <div id="backend-root"></div>
</body>
</html>
