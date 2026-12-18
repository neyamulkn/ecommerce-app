<?php

namespace App\Models;

use App\Models\Scopes\ActiveThemeScope;
use App\Services\Theme\ActiveTheme;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class BuilderTemplate extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'name',
        'module',
        'context',
        'locale',
        'theme',
        'status',
        'is_system',
        'published_at',
        'updated_by',
    ];

    protected $casts = [
        'is_system' => 'boolean',
        'published_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope(new ActiveThemeScope);

        static::creating(function (BuilderTemplate $template): void {
            $template->theme ??= ActiveTheme::key();
        });
    }

    public function sections(): HasMany
    {
        return $this->hasMany(BuilderTemplateSection::class);
    }
}
