@php
    $siteSettings = data_get($frontendSettings ?? [], 'site_settings', []);
    $seoSettings = data_get($frontendSettings ?? [], 'seo_settings', []);
    $pageSeo = data_get($frontendPage ?? [], 'meta', []);
    $routeSeo = $frontendRouteSeo ?? [];
    $language = strtolower((string) ($frontendLocale ?? app()->getLocale()));

    $siteName = data_get($siteSettings, 'site_name', config('app.name'));
    $favicon = trim((string) (
        data_get($frontendSettings ?? [], 'branding_settings.favicon')
        ?: '/assets/images/logo/fav-icon.svg'
    ));
    $title = data_get($routeSeo, 'title') ?: data_get($pageSeo, 'title') ?: data_get($seoSettings, 'default_meta_title') ?: $siteName;
    $description = data_get($routeSeo, 'description') ?: data_get($pageSeo, 'description') ?: data_get($seoSettings, 'default_meta_description', '');
    $keywords = data_get($pageSeo, 'keywords') ?: data_get($seoSettings, 'default_keywords', '');
    $robots = data_get($routeSeo, 'robots') ?: data_get($seoSettings, 'robots', 'index,follow');
    $canonicalBaseUrl = rtrim((string) (data_get($seoSettings, 'canonical_base_url') ?: config('app.url')), '/');
    $canonicalPath = request()->getPathInfo();
    $canonicalUrl = data_get($routeSeo, 'canonical_url') ?: $canonicalBaseUrl . ($canonicalPath === '/' ? '' : $canonicalPath);
    $ogType = data_get($routeSeo, 'og_type', 'website');
    $ogTitle = data_get($routeSeo, 'og_title') ?: data_get($pageSeo, 'title') ?: data_get($seoSettings, 'default_og_title') ?: $title;
    $ogDescription = data_get($routeSeo, 'og_description') ?: data_get($pageSeo, 'description') ?: data_get($seoSettings, 'default_og_description') ?: $description;
    $ogImage = (string) (data_get($routeSeo, 'og_image') ?: data_get($pageSeo, 'image') ?: data_get($seoSettings, 'default_og_image', ''));
    $ogImageUrl = $ogImage && ! str_starts_with($ogImage, 'http') ? $canonicalBaseUrl . '/' . ltrim($ogImage, '/') : $ogImage;
    $twitterCard = data_get($routeSeo, 'twitter_card') ?: data_get($seoSettings, 'twitter_card', 'summary_large_image');
    $twitterTitle = $ogTitle;
    $twitterDescription = $ogDescription;
    $twitterImage = $ogImage;
    $twitterImageUrl = $twitterImage && ! str_starts_with($twitterImage, 'http') ? $canonicalBaseUrl . '/' . ltrim($twitterImage, '/') : $twitterImage;
    $structuredData = data_get($routeSeo, 'structured_data') ?: data_get($seoSettings, 'structured_data');
@endphp

    <title>{{ $title }}</title>

    <link rel="icon" href="{{ $favicon }}">
    @if($description)
    <meta name="description" content="{{ $description }}">
    @endif
    @if($keywords)
    <meta name="keywords" content="{{ $keywords }}">
    @endif
    <meta name="robots" content="{{ $robots }}">
    <link rel="canonical" href="{{ $canonicalUrl }}">
    <meta property="og:type" content="{{ $ogType }}">
    <meta property="og:locale" content="{{ str_replace('-', '_', $language) }}">
    <meta property="og:title" content="{{ $ogTitle }}">
    @if($ogDescription)
    <meta property="og:description" content="{{ $ogDescription }}">
    @endif
    <meta property="og:url" content="{{ $canonicalUrl }}">
    @if($ogImageUrl)
    <meta property="og:image" content="{{ $ogImageUrl }}">
    @endif
    <meta name="twitter:card" content="{{ $twitterCard }}">
    <meta name="twitter:title" content="{{ $twitterTitle }}">
    @if($twitterDescription)
    <meta name="twitter:description" content="{{ $twitterDescription }}">
    @endif
    @if($twitterImageUrl)
    <meta name="twitter:image" content="{{ $twitterImageUrl }}">
    @endif
    @if(is_array($structuredData) && count($structuredData) > 0)
    <script type="application/ld+json">{!! json_encode($structuredData, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) !!}</script>
    @endif
