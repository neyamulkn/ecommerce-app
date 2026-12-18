<?php

namespace App\Services\Seo;

use DateTimeInterface;
use Illuminate\Support\Carbon;

class SitemapEntry
{
    public function __construct(
        public readonly string $loc,
        public readonly ?DateTimeInterface $lastmod = null,
        public readonly ?string $changefreq = null,
        public readonly ?string $priority = null,
    ) {
    }

    public static function make(
        string $path,
        DateTimeInterface|string|null $lastmod = null,
        ?string $changefreq = null,
        ?string $priority = null,
    ): self {
        return new self(
            loc: url($path),
            lastmod: is_string($lastmod) ? Carbon::parse($lastmod) : $lastmod,
            changefreq: $changefreq,
            priority: $priority,
        );
    }
}
