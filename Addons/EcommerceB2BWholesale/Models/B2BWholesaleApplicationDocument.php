<?php

namespace Addons\EcommerceB2BWholesale\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class B2BWholesaleApplicationDocument extends Model
{
    protected $table = 'b2b_wholesale_application_documents';

    protected $fillable = [
        'application_id', 'document_type', 'disk', 'path', 'file_name', 'mime_type', 'file_size',
    ];

    protected $casts = ['file_size' => 'integer'];

    public function application(): BelongsTo
    {
        return $this->belongsTo(B2BWholesaleApplication::class, 'application_id');
    }
}
