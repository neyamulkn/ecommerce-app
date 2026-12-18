<?php

namespace App\Models;

use App\Events\SalesDocumentStatusChanged;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

abstract class SalesDocument extends Model
{
    use SoftDeletes;

    protected $table = 'sales_documents';

    protected $guarded = [];

    protected static function booted(): void
    {
        static::addGlobalScope('document_type', fn (Builder $query) => $query
            ->where($query->getModel()->qualifyColumn('document_type'), static::DOCUMENT_TYPE));

        static::creating(function (SalesDocument $document): void {
            $document->document_type = static::DOCUMENT_TYPE;
        });

        static::created(fn (SalesDocument $document) => $document->announceStatusForLead());

        static::updated(function (SalesDocument $document): void {
            if ($document->wasChanged('status')) {
                $document->announceStatusForLead();
            }
        });
    }

    public function announceStatusForLead(): void
    {
        if ($this->lead_id) {
            event(new SalesDocumentStatusChanged(static::DOCUMENT_TYPE, (int) $this->id, (int) $this->lead_id, (string) $this->status));
        }
    }
}
