<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Attribute extends Model
{
    use SoftDeletes;
    const TYPES       = ['text', 'textarea', 'number', 'select', 'multi_select', 'checkbox', 'radio', 'date', 'file'];
    const OPTION_TYPES = ['select', 'multi_select', 'checkbox', 'radio'];

    protected $fillable = [
        'module_key',
        'group_name',
        'name',
        'slug',
        'type',
        'is_feature',
        'placeholder',
        'default_value',
        'validation_rules',
        'is_required',
        'is_filterable',
        'is_searchable',
        'show_in_listing',
        'show_in_details',
        'status',
        'sort_order',
    ];

    protected $casts = [
        'is_feature'      => 'boolean',
        'is_required'     => 'boolean',
        'is_filterable'   => 'boolean',
        'is_searchable'   => 'boolean',
        'show_in_listing' => 'boolean',
        'show_in_details' => 'boolean',
        'status'          => 'boolean',
        'validation_rules' => 'array',
    ];

    public function options(): HasMany
    {
        return $this->hasMany(AttributeOption::class)->orderBy('sort_order')->orderBy('label');
    }

    public function attributables(): HasMany
    {
        return $this->hasMany(Attributable::class);
    }

    public function needsOptions(): bool
    {
        return in_array($this->type, self::OPTION_TYPES);
    }
}
