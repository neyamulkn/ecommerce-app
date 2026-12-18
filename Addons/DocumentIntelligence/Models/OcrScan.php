<?php

namespace Addons\DocumentIntelligence\Models;

use Illuminate\Database\Eloquent\Model;

class OcrScan extends Model
{
    protected $table = 'ocr_scans';

    public const STATUS_PENDING = 'pending';
    public const STATUS_PROCESSING = 'processing';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_FAILED = 'failed';
    public const STATUS_REVIEWED = 'reviewed';

    protected $fillable = [
        'module_name',
        'document_type',
        'reference_type',
        'reference_id',
        'file_path',
        'provider',
        'language',
        'status',
        'confidence',
        'raw_text',
        'parsed_data',
        'reviewed_data',
        'error_message',
        'reviewed_by',
        'reviewed_at',
        'created_by',
    ];

    protected $casts = [
        'confidence' => 'integer',
        'parsed_data' => 'array',
        'reviewed_data' => 'array',
        'reviewed_at' => 'datetime',
    ];
}
