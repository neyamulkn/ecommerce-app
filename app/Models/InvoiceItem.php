<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class InvoiceItem extends Model
{
    use HasOptionalMorphTo;

    protected $fillable = [
        'invoice_id',
        'expense_id',
        'source_item_type',
        'source_item_id',
        'module_key',
        'item_type',
        'title',
        'description',
        'quantity',
        'unit_price',
        'discount_type',
        'discount_value',
        'discount',
        'tax',
        'service_fee',
        'total',
        'sort_order',
        'meta',
    ];

    protected $casts = [
        'quantity' => 'decimal:2',
        'unit_price' => 'decimal:2',
        'discount_value' => 'decimal:2',
        'discount' => 'decimal:2',
        'tax' => 'decimal:2',
        'service_fee' => 'decimal:2',
        'total' => 'decimal:2',
        'meta' => 'array',
    ];

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function sourceItem(): MorphTo
    {
        return $this->morphTo(
            __FUNCTION__,
            'source_item_type',
            'source_item_id',
        );
    }

}
