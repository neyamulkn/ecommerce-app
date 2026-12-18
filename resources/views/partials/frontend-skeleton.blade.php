{{--
    Page-shaped skeleton shown before the app starts. Same markup and classes as
    resources/js/frontend/components/PageSkeleton.jsx (keep the two in step); styles in frontend-skeleton-styles.
--}}
@php
    $listingPages = ['shop', 'products', 'categories', 'brands', 'blog'];
    $authPages = ['login', 'register', 'forgot-password', 'reset-password', 'account'];
    $parts = array_values(array_filter(explode('/', request()->path()), fn ($part) => $part !== ''));
    $shape = match (true) {
        $parts === [] => 'home',
        in_array($parts[0], $authPages, true) => 'auth',
        $parts[0] === 'blog' && count($parts) > 1 => 'article',
        in_array($parts[0], $listingPages, true) => count($parts) > 1 ? 'details' : 'listing',
        default => 'content',
    };
    $card = '<div class="fsk-card"><div class="fsk-b fsk-card__img"></div><div class="fsk-card__body"><div class="fsk-b fsk-line w80"></div><div class="fsk-b fsk-line w50"></div><div class="fsk-b fsk-line w30 tall"></div></div></div>';
    $cards = fn (int $count, int $columns) => '<div class="fsk-grid fsk-grid--'.$columns.'">'.str_repeat($card, $count).'</div>';
    $search = fn (int $fields, bool $tabs = false) => '<div class="fsk-search">'
        .($tabs ? '<div class="fsk-tabs">'.str_repeat('<div class="fsk-b fsk-tab"></div>', 5).'</div>' : '')
        .'<div class="fsk-fields">'.str_repeat('<div class="fsk-b fsk-field"></div>', $fields).'<div class="fsk-b fsk-btn"></div></div></div>';
    $banner = '<div class="fsk-banner"><div class="fsk-b fsk-line w30 big center"></div><div class="fsk-b fsk-line w15 center"></div></div>';
    $paragraph = '<div class="fsk-para"><div class="fsk-b fsk-line w40 big"></div><div class="fsk-b fsk-line w100"></div><div class="fsk-b fsk-line w90"></div><div class="fsk-b fsk-line w60"></div></div>';
    $sideGroup = '<div class="fsk-side__group"><div class="fsk-b fsk-line w50"></div><div class="fsk-b fsk-line w80"></div><div class="fsk-b fsk-line w70"></div><div class="fsk-b fsk-line w60"></div></div>';
    $html = match ($shape) {
        'home' => '<div class="fsk-b fsk-hero"></div><div class="fsk-wrap">'.$search(4, true).'<div class="fsk-b fsk-title"></div>'.$cards(4, 4).'</div>',
        'listing' => $banner.'<div class="fsk-wrap">'.$search(3).'<div class="fsk-cols fsk-cols--left"><aside class="fsk-side">'.str_repeat($sideGroup, 3).'</aside><div><div class="fsk-b fsk-line w20"></div>'.$cards(6, 3).'</div></div></div>',
        'details' => '<div class="fsk-wrap fsk-top"><div class="fsk-b fsk-line w20"></div><div class="fsk-b fsk-line w50 big"></div><div class="fsk-b fsk-line w30"></div>'
            .'<div class="fsk-gallery"><div class="fsk-b"></div><div class="fsk-b"></div><div class="fsk-b"></div></div>'
            .'<div class="fsk-cols fsk-cols--right"><div>'.$paragraph.$paragraph.'</div><aside class="fsk-side fsk-side--card"><div class="fsk-b fsk-line w40"></div><div class="fsk-b fsk-line w60 big"></div><div class="fsk-b fsk-btn wide"></div><div class="fsk-b fsk-line w90"></div><div class="fsk-b fsk-line w80"></div></aside></div></div>',
        'article' => '<div class="fsk-banner tall"><div class="fsk-b fsk-line w50 big center"></div><div class="fsk-b fsk-line w40 big center"></div><div class="fsk-b fsk-line w20 center"></div></div>'
            .'<div class="fsk-article"><aside class="fsk-side"><div class="fsk-b fsk-line w50"></div><div class="fsk-b fsk-line w90"></div><div class="fsk-b fsk-line w70"></div><div class="fsk-b fsk-line w80"></div><div class="fsk-b fsk-line w60"></div><div class="fsk-b fsk-line w70"></div></aside>'
            .'<div><div class="fsk-meta">'.str_repeat('<div class="fsk-b fsk-pill"></div>', 4).'</div>'
            .'<div class="fsk-b fsk-line w100 tall"></div><div class="fsk-b fsk-line w90 tall"></div><div class="fsk-b fsk-line w60 tall"></div>'
            .'<div class="fsk-keypoints"><div class="fsk-b fsk-line w30"></div><div class="fsk-b fsk-line w80"></div><div class="fsk-b fsk-line w70"></div><div class="fsk-b fsk-line w90"></div></div>'
            .$paragraph.$paragraph.'</div></div>',
        'auth' =>'<div class="fsk-wrap fsk-top"><div class="fsk-auth"><div class="fsk-b fsk-line w50 big center"></div><div class="fsk-b fsk-line w70 center"></div><div class="fsk-b fsk-field"></div><div class="fsk-b fsk-field"></div><div class="fsk-b fsk-btn wide"></div></div></div>',
        default => $banner.'<div class="fsk-wrap fsk-top">'.$paragraph.$cards(3, 3).'</div>',
    };
@endphp
<div class="fsk fsk--{{ $shape }}" role="status" aria-label="Loading page">
    <div aria-hidden="true">{!! $html !!}</div>
</div>
