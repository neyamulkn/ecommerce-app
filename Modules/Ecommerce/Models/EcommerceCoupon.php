<?php

namespace Modules\Ecommerce\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class EcommerceCoupon extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

    protected $casts = [
        'is_active' => 'boolean',
        'conditions' => 'array',
        'starts_at' => 'datetime',
        'ends_at' => 'datetime',
        'value' => 'decimal:2',
        'minimum_purchase' => 'decimal:2',
        'maximum_discount' => 'decimal:2',
    ];

    public function targets(): HasMany
    {
        return $this->hasMany(EcommerceCouponTarget::class, 'coupon_id');
    }

    public function resolvedConditions(): array
    {
        $this->loadMissing('targets');
        $targets = $this->targets->groupBy(
            fn (EcommerceCouponTarget $target): string => ($target->is_exclusion ? 'exclude:' : 'include:').$target->target_type,
        );
        $ids = fn (string $type, bool $excluded = false): array => $targets
            ->get(($excluded ? 'exclude:' : 'include:').$type, collect())
            ->pluck('target_id')
            ->map(fn ($id): int => (int) $id)
            ->values()
            ->all();

        return [
            ...($this->conditions ?? []),
            'applies_to' => $this->applies_to,
            'customer_scope' => $this->customer_scope,
            'product_ids' => $ids('product'),
            'category_ids' => $ids('category'),
            'collection_ids' => $ids('collection'),
            'customer_ids' => $ids('customer'),
            'audience_ids' => $ids('audience'),
            'excluded_product_ids' => $ids('product', true),
            'excluded_category_ids' => $ids('category', true),
        ];
    }
}
