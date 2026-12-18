<?php

namespace App\Support;

use App\Models\Media;

final class RichTextSanitizer
{
    /** Preserve editor dimensions; shrink only tables wider than the printable area. */
    public static function forPdf(?string $html, float $maxWidth = 688): string
    {
        $html = self::sanitize($html);
        $html = self::embedManagedImagesForPdf($html);
        if (! preg_match('/<table\b/i', $html)) {
            return $html;
        }

        $document = new \DOMDocument('1.0', 'UTF-8');
        $previous = libxml_use_internal_errors(true);
        try {
            $document->loadHTML('<?xml encoding="UTF-8"><html><body>'.$html.'</body></html>', LIBXML_NONET);
            $xpath = new \DOMXPath($document);
            foreach ($xpath->query('//table') as $table) {
                self::setPdfStyle($table, 'table-layout', 'fixed');
                $rows = $xpath->query('./tr|./thead/tr|./tbody/tr|./tfoot/tr', $table);
                $widths = [];
                foreach ($rows as $row) {
                    $cells = $xpath->query('./td|./th', $row);
                    if ($cells->length === 0) {
                        continue;
                    }
                    foreach ($cells as $cell) {
                        if ($cell->hasAttribute('colspan') || $cell->hasAttribute('rowspan')) {
                            $widths = [];
                            break;
                        }
                        preg_match('/(?:^|;)\s*width\s*:\s*([0-9.]+)px\s*(?:;|$)/i', $cell->getAttribute('style'), $match);
                        $widths[] = (float) ($match[1] ?? 0);
                    }
                    break;
                }
                $total = array_sum($widths);
                preg_match('/(?:^|;)\s*width\s*:\s*([0-9.]+)px\s*(?:;|$)/i', $table->getAttribute('style'), $tableWidthMatch);
                $tableWidth = (float) ($tableWidthMatch[1] ?? $total);
                $scale = $tableWidth > $maxWidth && $maxWidth > 0 ? $maxWidth / $tableWidth : 1;
                if ($tableWidth > 0) {
                    self::setPdfStyle($table, 'width', round($tableWidth * $scale, 4).'px');
                } elseif (! preg_match('/(?:^|;)\s*width\s*:/i', $table->getAttribute('style'))) {
                    self::setPdfStyle($table, 'width', '100%');
                }
                foreach ($rows as $row) {
                    $cells = $xpath->query('./td|./th', $row);
                    foreach ($cells as $index => $cell) {
                        if ($scale < 1 && $total > 0 && ! in_array(0.0, $widths, true) && $cells->length === count($widths)) {
                            self::setPdfStyle($cell, 'width', round($widths[$index] / $total * $maxWidth, 4).'px');
                        }
                        self::setPdfStyle($cell, 'word-wrap', 'break-word');
                        if (! preg_match('/(?:^|;)\s*vertical-align\s*:/i', $cell->getAttribute('style'))) {
                            self::setPdfStyle($cell, 'vertical-align', 'top');
                        }
                    }
                }
            }
            $body = $document->getElementsByTagName('body')->item(0);
            $result = '';
            foreach ($body->childNodes as $node) {
                $result .= $document->saveHTML($node);
            }

            return $result;
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
        }
    }

    private static function setPdfStyle(\DOMElement $element, string $property, string $value): void
    {
        $style = preg_replace('/(?:^|;)\s*'.preg_quote($property, '/').'\s*:[^;]*/i', '', $element->getAttribute('style')) ?? '';
        $element->setAttribute('style', trim($style, '; ').';'.$property.':'.$value.';');
    }

    /**
     * DOMPDF cannot reliably resolve relative application URLs and should not
     * be allowed to fetch arbitrary URLs embedded in editor content. Resolve
     * only files managed by our Media service and embed their bytes instead.
     */
    private static function embedManagedImagesForPdf(string $html): string
    {
        if ($html === '' || ! preg_match('/<img\b/i', $html)) {
            return $html;
        }

        $document = new \DOMDocument('1.0', 'UTF-8');
        $previous = libxml_use_internal_errors(true);

        try {
            $document->loadHTML('<?xml encoding="UTF-8"><html><body>'.$html.'</body></html>', LIBXML_NONET);
            $images = iterator_to_array($document->getElementsByTagName('img'));
            $candidates = collect($images)
                ->map(static fn (\DOMElement $image): string => trim($image->getAttribute('src')))
                ->filter(static fn (string $source): bool => $source !== '' && ! str_starts_with($source, 'data:'))
                ->flatMap(static fn (string $source): array => self::mediaPathCandidates($source))
                ->unique()
                ->values();

            if ($candidates->isNotEmpty()) {
                $mediaByPath = Media::query()
                    ->whereIn('path', $candidates)
                    ->orWhereIn('filename', $candidates)
                    ->get(['id', 'filename', 'path', 'storage_profile_id', 'mime_type'])
                    ->flatMap(static function (Media $media): array {
                        return [
                            $media->path => $media,
                            $media->filename => $media,
                        ];
                    });

                foreach ($images as $image) {
                    $source = trim($image->getAttribute('src'));
                    $media = collect(self::mediaPathCandidates($source))
                        ->map(static fn (string $candidate) => $mediaByPath->get($candidate))
                        ->filter()
                        ->first();

                    if (! $media) {
                        continue;
                    }

                    try {
                        $contents = MediaStorage::filesystemForProfile((int) $media->storage_profile_id)
                            ->get($media->path);
                    } catch (\Throwable) {
                        continue;
                    }

                    if (! is_string($contents) || $contents === '') {
                        continue;
                    }

                    $mimeType = $media->mime_type ?: 'application/octet-stream';
                    $image->setAttribute('src', 'data:'.$mimeType.';base64,'.base64_encode($contents));
                }
            }

            $body = $document->getElementsByTagName('body')->item(0);
            $result = '';
            foreach ($body->childNodes as $node) {
                $result .= $document->saveHTML($node);
            }

            return $result;
        } finally {
            libxml_clear_errors();
            libxml_use_internal_errors($previous);
        }
    }

    private static function mediaPathCandidates(string $source): array
    {
        $path = rawurldecode((string) parse_url($source, PHP_URL_PATH));
        $path = ltrim($path, '/');

        if ($path === '') {
            return [];
        }

        $candidates = [$path, basename($path)];
        foreach (['storage/', 'private-media/'] as $prefix) {
            if (str_starts_with($path, $prefix)) {
                $candidates[] = substr($path, strlen($prefix));
            }
        }

        return array_values(array_unique(array_filter($candidates)));
    }

    public static function sanitize(?string $html): string
    {
        $html = trim((string) $html);

        if ($html === '') {
            return '';
        }

        $html = preg_replace_callback(
            '~<ol([^>]*)>(.*?)</ol>~is',
            static function (array $matches): string {
                $items = $matches[2];
                $hasBullets = preg_match('~data-list=([\x22\x27])bullet\\1~i', $items) === 1;
                $hasOtherTypes = preg_match('~data-list=([\x22\x27])(ordered|checked|unchecked)\\1~i', $items) === 1;

                return $hasBullets && ! $hasOtherTypes
                    ? '<ul'.$matches[1].'>'.$items.'</ul>'
                    : $matches[0];
            },
            $html
        ) ?? $html;

        if (class_exists(\HTMLPurifier::class)) {
            static $purifier;

            if (! $purifier) {
                $config = \HTMLPurifier_Config::createDefault();
                $config->set('Cache.DefinitionImpl', null);
                $config->set('HTML.Allowed', 'p[class|style],br[class],h1[class|style],h2[class|style],h3[class|style],h4[class|style],h5[class|style],h6[class|style],span[class|style],strong,b,em,i,u,s,strike,sub,sup,blockquote[class|style],ul[class],ol[class],li[class|data-list],a[href|title|target|rel],code,pre[class],hr,img[src|alt|title|width|height|class|style],table[class|style],thead,tbody,tfoot,tr[style],th[colspan|rowspan|scope|style],td[colspan|rowspan|style]');
                $config->set('URI.AllowedSchemes', ['http' => true, 'https' => true, 'mailto' => true, 'tel' => true]);
                $config->set('Attr.AllowedFrameTargets', ['_blank']);
                $config->set('CSS.AllowedProperties', ['text-align', 'vertical-align', 'direction', 'width', 'height', 'max-width', 'margin-left', 'margin-right', 'padding', 'border-color', 'border-width', 'border-style', 'float', 'color', 'background-color', 'table-layout']);
                $definition = $config->getHTMLDefinition(true);
                $definition->addAttribute('li', 'data-list', 'Text');
                $purifier = new \HTMLPurifier($config);
            }

            return trim($purifier->purify($html));
        }

        $html = strip_tags($html, '<p><br><h1><h2><h3><h4><h5><h6><span><strong><b><em><i><u><s><strike><sub><sup><blockquote><ul><ol><li><a><code><pre><hr><img><table><thead><tbody><tfoot><tr><th><td>');
        $html = preg_replace('/\s(on\w+|style)\s*=\s*(["\']).*?\2/iu', '', $html) ?? '';
        $html = preg_replace('/(href|src)\s*=\s*(["\'])\s*(javascript|data):.*?\2/iu', '$1="#"', $html) ?? '';

        return trim($html);
    }
}
