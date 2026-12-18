<?php

namespace App\Models\Concerns;

use App\Models\InvoiceItem;
use Illuminate\Database\Eloquent\Relations\MorphMany;

trait HasInvoiceItems
{
    public function invoiceItems(): MorphMany
    {
        return $this->morphMany(
            InvoiceItem::class,
            'sourceItem',
            'source_item_type',
            'source_item_id',
        );
    }
}
