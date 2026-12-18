<?php

namespace App\Support;

use DOMDocument;
use DOMXPath;

final class PdfDocumentFormatter
{
    public static function logoSource(array $branding): ?string
    {
        foreach (['invoice_logo', 'main_logo', 'admin_logo'] as $key) {
            $logo = data_get($branding, $key);

            if (! is_string($logo) || trim($logo) === '') {
                continue;
            }

            if (! str_starts_with($logo, '/')) {
                return $logo;
            }

            $logoPath = parse_url($logo, PHP_URL_PATH);

            if (! is_string($logoPath)) {
                continue;
            }

            $path = realpath(public_path(ltrim($logoPath, '/')));
            $allowedRoots = array_filter([
                realpath(public_path()),
                realpath(storage_path('app/public')),
            ]);
            $insidePublicAssets = false;

            foreach ($allowedRoots as $root) {
                if ($path && str_starts_with(mb_strtolower($path), mb_strtolower($root.DIRECTORY_SEPARATOR))) {
                    $insidePublicAssets = true;
                    break;
                }
            }

            if (! $insidePublicAssets || ! is_file($path)) {
                continue;
            }

            $mime = mime_content_type($path) ?: 'image/png';
            $content = file_get_contents($path);

            if ($content === false) {
                continue;
            }

            if ($mime === 'image/svg+xml') {
                $content = self::normalizeSvg($content);
            }

            return 'data:'.$mime.';base64,'.base64_encode($content);
        }

        return null;
    }

    public static function currency(mixed $amount, mixed $currency = null, array $options = []): string
    {
        $formatted = e(format_currency($amount, $currency, $options));

        return preg_replace_callback('/\p{Sc}/u', static function (array $match): string {
            $fontClass = preg_match('/\p{Bengali}/u', $match[0])
                ? 'pdf-currency-bengali'
                : 'pdf-currency-symbol';

            return '<span class="'.$fontClass.'">'.$match[0].'</span>';
        }, $formatted) ?? $formatted;
    }

    public static function currencyStyles(): string
    {
        static $styles;

        if ($styles !== null) {
            return $styles;
        }

        $symbols = base64_encode(file_get_contents(resource_path('fonts/invoice/NotoSansSymbols2.ttf')));
        $bengali = base64_encode(file_get_contents(resource_path('fonts/invoice/NotoSansBengali.ttf')));

        return $styles = <<<CSS
            @font-face { font-family: "Pdf Noto Symbols"; src: url("data:font/ttf;base64,{$symbols}") format("truetype"); }
            @font-face { font-family: "Pdf Noto Bengali"; src: url("data:font/ttf;base64,{$bengali}") format("truetype"); }
            .pdf-currency-symbol { font-family: "Pdf Noto Symbols", "DejaVu Sans", sans-serif; font-weight: 400; }
            .pdf-currency-bengali { font-family: "Pdf Noto Bengali", "DejaVu Sans", sans-serif; font-weight: 400; }
            CSS;
    }

    private static function normalizeSvg(string $content): string
    {
        $svg = new DOMDocument;

        if (! @$svg->loadXML($content, LIBXML_NONET)) {
            return $content;
        }

        $xpath = new DOMXPath($svg);
        $xpath->registerNamespace('svg', 'http://www.w3.org/2000/svg');
        $viewBox = preg_split('/\s+/', trim($svg->documentElement->getAttribute('viewBox')));

        foreach ($xpath->query('//svg:mask') as $mask) {
            $rects = $xpath->query('./svg:rect', $mask);

            if ($rects->length !== 1 || $xpath->query('./svg:*', $mask)->length !== 1) {
                continue;
            }

            $rect = $rects->item(0);

            if (count($viewBox) !== 4
                || (float) $rect->getAttribute('x') !== (float) $viewBox[0]
                || (float) $rect->getAttribute('y') !== (float) $viewBox[1]
                || (float) $rect->getAttribute('width') !== (float) $viewBox[2]
                || (float) $rect->getAttribute('height') !== (float) $viewBox[3]
                || $rect->hasAttribute('opacity')
                || $rect->hasAttribute('fill-opacity')) {
                continue;
            }

            $reference = 'url(#'.$mask->getAttribute('id').')';

            foreach ($xpath->query('//*[@mask]') as $element) {
                if ($element->getAttribute('mask') === $reference) {
                    $element->removeAttribute('mask');
                }
            }

            $mask->parentNode->removeChild($mask);
        }

        return $svg->saveXML($svg->documentElement);
    }
}
