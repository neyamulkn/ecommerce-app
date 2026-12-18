<?php

namespace App\Contracts\Seo;

interface SitemapProvider
{
    public function key(): string;

    public function total(): int;

    public function entries(int $page, int $perPage): iterable;
}
