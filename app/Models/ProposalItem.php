<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProposalItem extends SalesDocumentItem
{
    public const DOCUMENT_TYPE = Proposal::DOCUMENT_TYPE;

    public const MORPH_CLASS = 'proposal_item';

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(Proposal::class, 'sales_document_id');
    }
}
