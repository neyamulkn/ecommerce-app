<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

abstract class SalesDocumentItem extends Model
{
    protected $table = 'sales_document_items';

    protected $guarded = [];

    protected $casts = [
        'quantity' => 'decimal:2',
        'unit_price' => 'decimal:2',
        'discount_value' => 'decimal:2',
        'discount_amount' => 'decimal:2',
        'tax_value' => 'decimal:2',
        'tax_amount' => 'decimal:2',
        'total' => 'decimal:2',
    ];

    protected static function booted(): void
    {
        static::addGlobalScope('document_type', fn (Builder $query) => $query
            ->where($query->getModel()->qualifyColumn('document_type'), static::DOCUMENT_TYPE));

        static::creating(function (SalesDocumentItem $item): void {
            $item->document_type = static::DOCUMENT_TYPE;
        });
    }
}
