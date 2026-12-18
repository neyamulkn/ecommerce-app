<?php

namespace Addons\GoogleSheets\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GoogleSheetSubmission extends Model
{
    public const STATUS_PENDING = 'pending';

    public const STATUS_PROCESSED = 'processed';

    public const STATUS_DUPLICATE = 'duplicate';

    public const STATUS_FAILED = 'failed';

    public const STATUSES = [
        self::STATUS_PENDING,
        self::STATUS_PROCESSED,
        self::STATUS_DUPLICATE,
        self::STATUS_FAILED,
    ];

    protected $fillable = [
        'google_sheet_connection_id',
        'row_key',
        'payload',
        'status',
        'lead_id',
        'error',
        'attempts',
        'processed_at',
    ];

    protected $casts = [
        'payload' => 'array',
        'lead_id' => 'integer',
        'attempts' => 'integer',
        'processed_at' => 'datetime',
    ];

    public function connection(): BelongsTo
    {
        return $this->belongsTo(GoogleSheetConnection::class, 'google_sheet_connection_id');
    }
}
