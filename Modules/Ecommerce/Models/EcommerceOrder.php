<?php

namespace Modules\Ecommerce\Models;

use App\Models\ActivityTimeline;
use App\Models\Attachment;
use App\Models\Concerns\HasFinancialRecords;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphOne;

class EcommerceOrder extends Model
{
    use HasFinancialRecords;

    public const MORPH_CLASS = 'ecommerce_order';

    public const SALES_CHANNEL_STOREFRONT = 'storefront';

    public const SALES_CHANNEL_ADMIN = 'admin';

    public const SALES_CHANNEL_POS = 'pos';

    public const SALES_CHANNELS = [
        self::SALES_CHANNEL_STOREFRONT,
        self::SALES_CHANNEL_ADMIN,
        self::SALES_CHANNEL_POS,
    ];

    public const ORDER_SOURCES = [
        'phone',
        'facebook',
        'whatsapp',
        'messenger',
        'walk_in',
        'other',
    ];

    public const PAYMENT_MODE_PAY_LATER = 'pay_later';

    public const PAYMENT_MODE_CASH_ON_DELIVERY = 'cash_on_delivery';

    public const PAYMENT_MODE_RECORD = 'record_payment';

    public const PAYMENT_MODES = [
        self::PAYMENT_MODE_PAY_LATER,
        self::PAYMENT_MODE_CASH_ON_DELIVERY,
        self::PAYMENT_MODE_RECORD,
    ];

    public const CASH_ON_DELIVERY_METHOD = 'cash_on_delivery';

    protected $guarded = ['id'];

    protected $casts = [
        'billing_address' => 'array',
        'shipping_address' => 'array',
        'metadata' => 'array',
        'placed_at' => 'datetime',
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function assignedStaff(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function items(): HasMany
    {
        return $this->hasMany(EcommerceOrderItem::class, 'order_id');
    }

    public function shipments(): HasMany
    {
        return $this->hasMany(EcommerceShipment::class, 'order_id')->latest('id');
    }

    public function returns(): HasMany
    {
        return $this->hasMany(EcommerceReturn::class, 'order_id')->latest('id');
    }

    public function stockMovements(): HasMany
    {
        return $this->hasMany(EcommerceStockMovement::class, 'order_id')->latest('id');
    }

    public function activeInvoice(): MorphOne
    {
        return $this->morphOne(Invoice::class, 'source')
            ->whereNotIn('invoices.status', ['cancelled', 'void'])
            ->latestOfMany();
    }

    public function activities(): MorphMany
    {
        return $this->morphMany(ActivityTimeline::class, 'subject')->latest('created_at');
    }

    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable')->latest();
    }

    public function getMorphClass(): string
    {
        return self::MORPH_CLASS;
    }

    public static function statusLabel(?string $status): string
    {
        return match ($status) {
            'completed' => 'Delivered',
            default => str((string) $status)->replace('_', ' ')->title()->toString(),
        };
    }
}
