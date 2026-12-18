<?php

namespace App\Models;

use App\Models\Scopes\ActiveThemeScope;
use App\Services\Theme\ActiveTheme;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class PageBuilderContent extends Model
{
    protected $fillable = [
        'id',
        'page_id',
        'locale',
        'theme',
        'widget_type',
        'content',
        'settings',
        'sort_order',
    ];

    protected $casts = [
        'content' => 'array',
        'settings' => 'array',
    ];

    public function page(): BelongsTo
    {
        return $this->belongsTo(Page::class, 'page_id');
    }

    /**
     * Sections of a page for the active theme, or the base theme when it has none.
     *
     * @return Collection<int, static>
     */
    public static function layoutFor(int $pageId, string $locale): Collection
    {
        $themes = array_values(array_unique([ActiveTheme::key(), ActiveTheme::BASE]));

        $rows = static::query()
            ->withoutGlobalScope(ActiveThemeScope::class)
            ->where('page_id', $pageId)
            ->where('locale', $locale)
            ->whereIn('theme', $themes)
            ->orderBy('sort_order')
            ->with('widget:type,content,settings')
            ->get()
            ->groupBy('theme');

        foreach ($themes as $theme) {
            if ($rows->has($theme)) {
                return $rows->get($theme)->values();
            }
        }

        return new Collection;
    }

    public function widget(): BelongsTo
    {
        return $this->belongsTo(Widgets::class, 'widget_type', 'type');
    }

    protected static function booted(): void
    {
        static::addGlobalScope(new ActiveThemeScope);

        static::creating(function (PageBuilderContent $section): void {
            $section->theme ??= ActiveTheme::key();
        });

        static::saved(fn (PageBuilderContent $section) => $section->touchPage());
        static::deleted(fn (PageBuilderContent $section) => $section->touchPage());
    }

    private function touchPage(): void
    {
        Page::query()->whereKey($this->page_id)->update([
            'render_version' => (string) Str::uuid(),
            'updated_at' => now(),
        ]);
    }
}
