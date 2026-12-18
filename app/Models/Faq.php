<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Faq extends Model
{
    use HasOptionalMorphTo, SoftDeletes;

    public const STATUS_ACTIVE = true;

    public const STATUS_INACTIVE = false;

    protected $fillable = [
        'module_key',
        'faqable_type',
        'faqable_id',
        'category',
        'locale',
        'question',
        'answer',
        'sort_order',
        'is_featured',
        'status',
        'created_by',
        'updated_by',
        'meta',
    ];

    protected $casts = [
        'is_featured' => 'boolean',
        'status' => 'boolean',
        'meta' => 'array',
    ];

    public function faqable(): MorphTo
    {
        return $this->morphTo();
    }
}
