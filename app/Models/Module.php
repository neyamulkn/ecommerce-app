<?php
namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Services\CacheManagementService;

class Module extends Model
{
    protected $fillable = [
        'parent_id',
        'slug',
        'name',
        'icon',
        'route',
        'page',
        'module_for',
        'sidebar_group',
        'sort_order',
        'is_active',
        'show_in_sidebar',
        'submenu_layout',
        'is_custom_item',
    ];

    protected $casts = [
        'is_active' => 'boolean',
        'show_in_sidebar' => 'boolean',
        'is_custom_item' => 'boolean',
    ];

    protected static function booted()
    {
        static::saved(function () {
            CacheManagementService::refreshSidebarAccessCache();
        });

        static::deleted(function () {
            CacheManagementService::refreshSidebarAccessCache();
        });
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(Module::class, 'parent_id')->orderBy('sort_order');
    }

    public function permissions(): HasMany
    {
        return $this->hasMany(Permission::class);
    }

    public function getTranslatedName(string $locale = 'en'): string
    {
        return $this->name[$locale] ?? $this->name['en'] ?? '';
    }
}
