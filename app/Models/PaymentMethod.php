<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class PaymentMethod extends Model
{
    use SoftDeletes;

    public const DIRECTIONS = ['receive', 'pay', 'both'];

    protected $fillable = [
        'key',
        'name',
        'logo',
        'direction',
        'is_system',
        'is_active',
        'is_checkout_enabled',
        'sort_order',
        'configuration',
        'credentials',
        'created_by',
        'updated_by',
    ];

    protected $hidden = ['credentials'];

    protected $casts = [
        'is_active' => 'boolean',
        'is_system' => 'boolean',
        'is_checkout_enabled' => 'boolean',
        'configuration' => 'array',
        'credentials' => 'encrypted:array',
    ];

    public function scopeAvailableFor(Builder $query, string $usage): Builder
    {
        $direction = $usage === 'receive' ? 'receive' : 'pay';

        return $query->whereIn('direction', [$direction, 'both']);
    }
}
