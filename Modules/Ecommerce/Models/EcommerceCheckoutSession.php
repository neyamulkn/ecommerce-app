<?php

namespace Modules\Ecommerce\Models;

use App\Models\Customer;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EcommerceCheckoutSession extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'contact' => 'array',
        'billing_address' => 'array',
        'shipping_address' => 'array',
        'expires_at' => 'datetime',
    ];

    public function cart(): BelongsTo
    {
        return $this->belongsTo(EcommerceCart::class, 'cart_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(EcommerceCheckoutSessionItem::class, 'checkout_session_id');
    }
}
