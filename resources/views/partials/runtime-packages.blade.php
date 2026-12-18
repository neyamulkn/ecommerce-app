@php
    $isViteDevelopment = Illuminate\Support\Facades\File::isFile(public_path('hot'));
    $runtimePackageAssets = $isViteDevelopment
        ? ['styles' => [], 'scripts' => [], 'modules' => []]
        : app(\App\Services\Packages\RuntimePackageAssetService::class)
            ->activeAssets($activeTheme ?? null, $packageSurface ?? null);
    $preloadRuntimePackageScripts = $preloadRuntimePackageScripts ?? true;
@endphp

@foreach ($runtimePackageAssets['styles'] as $runtimePackageStyle)
    <link rel="stylesheet" href="{{ $runtimePackageStyle }}">
@endforeach

@if ($preloadRuntimePackageScripts)
    @foreach ($runtimePackageAssets['scripts'] as $runtimePackageScript)
        @if (in_array($runtimePackageScript, $runtimePackageAssets['modules'], true))
            <link rel="modulepreload" href="{{ $runtimePackageScript }}">
        @else
            <link rel="preload" as="script" href="{{ $runtimePackageScript }}">
        @endif
    @endforeach
@endif

<script>
    window.__GOFLY_PACKAGE_SCRIPTS__ = {{ Illuminate\Support\Js::from(
        $runtimePackageAssets['scripts']
    ) }};
    window.__GOFLY_PACKAGE_MODULES__ = {{ Illuminate\Support\Js::from(
        $runtimePackageAssets['modules']
    ) }};
</script>
