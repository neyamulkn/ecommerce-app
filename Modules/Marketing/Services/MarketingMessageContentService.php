<?php

namespace Modules\Marketing\Services;

final class MarketingMessageContentService
{
    private ?\HTMLPurifier $purifier = null;

    public function sanitizeEmailHtml(string $content): string
    {
        $content = trim($content);

        if ($content === '') {
            return '';
        }

        if (! preg_match('/<\/?[a-z][\s\S]*>/i', $content)) {
            return nl2br(e($content), false);
        }

        $content = preg_replace_callback(
            '/\sclass=(["\'])ql-align-(center|right|justify)\1/i',
            fn (array $match): string => ' style="text-align: '.$match[2].'"',
            $content,
        ) ?? $content;
        $content = preg_replace_callback('/<img\b[^>]*>/i', function (array $match): string {
            $image = preg_replace('/\sstyle=(["\']).*?\1/i', '', $match[0]) ?? $match[0];

            if (preg_match('/\ssrc=(["\'])(.*?)\1/i', $image, $source)) {
                $url = html_entity_decode($source[2], ENT_QUOTES | ENT_HTML5, 'UTF-8');

                if (! preg_match('~^https?://~i', $url)) {
                    $absoluteUrl = url('/'.ltrim($url, '/'));
                    $image = str_replace($source[0], ' src="'.e($absoluteUrl).'"', $image);
                }
            }

            if (! preg_match('/\salt=(["\']).*?\1/i', $image)) {
                $image = preg_replace('/>$/', ' alt="">', $image) ?? $image;
            }

            return preg_replace(
                '/>$/',
                ' style="max-width:100%;height:auto;">',
                $image,
            ) ?? $image;
        }, $content) ?? $content;

        return trim($this->purifier()->purify($content));
    }

    public function personalizeEmail(string $html, ?string $customerName): string
    {
        return strtr($html, [
            '{{customer_name}}' => e($this->customerName($customerName)),
        ]);
    }

    public function personalizeText(string $text, ?string $customerName): string
    {
        return strtr($text, [
            '{{customer_name}}' => $this->customerName($customerName),
        ]);
    }

    public function toPlainText(string $html): string
    {
        $content = preg_replace('/<br\s*\/?>/i', "\n", $html) ?? $html;
        $content = preg_replace('/<\/\s*(p|div|h[1-6]|li|blockquote)\s*>/i', "\n", $content) ?? $content;
        $content = html_entity_decode(strip_tags($content), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $content = str_replace("\u{00A0}", ' ', $content);
        $content = preg_replace('/[\t ]+/u', ' ', $content) ?? $content;
        $content = preg_replace('/\n{3,}/u', "\n\n", $content) ?? $content;

        return trim($content);
    }

    private function customerName(?string $name): string
    {
        return trim((string) $name) ?: 'Valued Customer';
    }

    private function purifier(): \HTMLPurifier
    {
        if ($this->purifier) {
            return $this->purifier;
        }

        $config = \HTMLPurifier_Config::createDefault();
        $config->set('Cache.DefinitionImpl', null);
        $config->set(
            'HTML.Allowed',
            'p[style],br,strong,b,em,i,u,ul,ol,li,a[href|title|target|rel],img[src|alt|title|width|height|style]',
        );
        $config->set('CSS.AllowedProperties', [
            'height',
            'max-width',
            'text-align',
            'width',
        ]);
        $config->set('URI.AllowedSchemes', [
            'http' => true,
            'https' => true,
            'mailto' => true,
            'tel' => true,
        ]);
        $config->set('Attr.AllowedFrameTargets', ['_blank']);
        $config->set('HTML.Nofollow', true);
        $config->set('HTML.TargetBlank', true);

        return $this->purifier = new \HTMLPurifier($config);
    }
}
