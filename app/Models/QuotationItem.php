<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuotationItem extends SalesDocumentItem
{
    public const DOCUMENT_TYPE = Quotation::DOCUMENT_TYPE;

    public const MORPH_CLASS = 'quotation_item';

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class, 'sales_document_id');
    }
}
