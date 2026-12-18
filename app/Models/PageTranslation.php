<?php

namespace App\Models;

use App\Services\Seo\SitemapGenerator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PageTranslation extends Model
{
    protected $guarded = [];

    public function page(): BelongsTo
    {
        return $this->belongsTo(Page::class);
    }

    protected static function booted(): void
    {
        static::saved(function (PageTranslation $translation) {
            $translation->clearSeoCache();
        });

        static::deleted(function (PageTranslation $translation) {
            $translation->clearSeoCache();
        });
    }

    private function clearSeoCache(): void
    {
        SitemapGenerator::forgetCache();

        $page = $this->page;

        if (! $page) {
            return;
        }

        $page->touch();

        Page::forgetSeoCache($page->slug, $this->locale);

        if ($page->is_home) {
            Page::forgetSeoCache('home', $this->locale);
        }
    }
}
