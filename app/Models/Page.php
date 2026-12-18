<?php

namespace App\Models;

use App\Services\Seo\SitemapGenerator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class Page extends Model
{
    protected $guarded = [];

    protected $casts = [
        'published_at' => 'datetime',
    ];

    public function contents(): HasMany
    {
        return $this->hasMany(PageBuilderContent::class, 'page_id')
            ->orderBy('sort_order');
    }

    public function translations(): HasMany
    {
        return $this->hasMany(PageTranslation::class, 'page_id');
    }

    protected static function booted(): void
    {
        static::saving(function (Page $page): void {
            $page->render_version = (string) Str::uuid();
        });

        static::saved(function (Page $page) {
            SitemapGenerator::forgetCache();
            $page->forgetSeoCacheForTranslations($page->slug);
            $page->forgetSeoCacheForTranslations($page->getOriginal('slug'));

            if ($page->is_home || $page->getOriginal('is_home')) {
                $page->forgetSeoCacheForTranslations('home');
            }
        });

        static::deleted(function (Page $page) {
            SitemapGenerator::forgetCache();
            $page->forgetSeoCacheForTranslations($page->slug);

            if ($page->is_home) {
                $page->forgetSeoCacheForTranslations('home');
            }
        });
    }

    public static function seoCacheKey(string $page, string $language): string
    {
        return 'page_translation_seo_'.$language.'_'.sha1($page);
    }

    public static function forgetSeoCache(?string $page, ?string $language = null): void
    {
        if (! $page) {
            return;
        }

        if ($language) {
            Cache::forget(self::seoCacheKey($page, $language));

            return;
        }

        foreach (array_filter(array_unique(['en', app()->getLocale(), defaultLang()])) as $locale) {
            Cache::forget(self::seoCacheKey($page, $locale));
        }
    }

    private function forgetSeoCacheForTranslations(?string $page): void
    {
        if (! $page) {
            return;
        }

        $locales = $this->translations()
            ->pluck('locale')
            ->push(app()->getLocale())
            ->push(defaultLang())
            ->push('en')
            ->filter()
            ->unique();

        foreach ($locales as $locale) {
            self::forgetSeoCache($page, $locale);
        }
    }
}
