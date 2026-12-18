<?php

namespace App\Events;

use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

class SalesDocumentStatusChanged implements ShouldDispatchAfterCommit
{
    use Dispatchable;

    public function __construct(
        public readonly string $documentType,
        public readonly int $documentId,
        public readonly int $leadId,
        public readonly string $status,
    ) {}
}
