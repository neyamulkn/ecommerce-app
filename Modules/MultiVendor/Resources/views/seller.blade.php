<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex,nofollow">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <script>
        window.__ACTIVE_MODULES__ = {{ Illuminate\Support\Js::from(app(\App\Services\Theme\ThemeRegistryService::class)->enabledModuleKeys()) }};
        window.__ACTIVE_ADDONS__ = {{ Illuminate\Support\Js::from(app(\App\Services\Addons\AddonDiscoveryService::class)->enabledAddonKeys()) }};
    </script>
    @include('partials.runtime-packages', ['packageSurface' => 'seller'])
    <title>Seller Portal</title>
    @viteReactRefresh
    @vite(['resources/js/frontend/assets/styles/app.css', 'Modules/MultiVendor/Resources/js/seller/main.jsx'])
</head>
<body>
    <div id="seller-root"></div>
</body>
</html>
