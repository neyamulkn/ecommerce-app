<?php

namespace Addons\SellerSubscriptions\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SellerSubscriptionPlanEntitlement extends Model
{
    protected $guarded = ['id'];

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SellerSubscriptionPlan::class, 'plan_id');
    }

    public function typedValue(): bool|int|string|null
    {
        return match ($this->value_type) {
            'boolean' => filter_var($this->value, FILTER_VALIDATE_BOOL),
            'integer' => $this->value !== null ? (int) $this->value : null,
            default => $this->value,
        };
    }
}
