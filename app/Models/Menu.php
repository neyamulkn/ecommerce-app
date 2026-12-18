<?php

namespace App\Models;

use App\Services\MenuService;
use App\Services\Theme\ActiveTheme;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Menu extends Model
{
    public const LOCATION_HEADER_PRIMARY = 'header_primary';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'settings' => 'array',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(MenuItem::class)->orderBy('sort_order');
    }

    protected static function booted(): void
    {
        static::creating(function (Menu $menu): void {
            $menu->theme ??= ActiveTheme::key();
        });

        static::saved(function (Menu $menu): void {
            MenuService::forgetPublicCache($menu->getOriginal('location'));
            MenuService::forgetPublicCache($menu->location);
        });
        static::deleted(fn (Menu $menu) => MenuService::forgetPublicCache($menu->location));
    }
}
