<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class BuilderTemplateSection extends Model
{
    use SoftDeletes;

    public const SCOPE_TEMPLATE = 'template';

    public const SCOPE_ENTITY = 'entity';

    protected $fillable = [
        'builder_template_id',
        'scope_type',
        'entity_type',
        'entity_id',
        'section_key',
        'published_data',
        'published_sort_order',
        'published_at',
        'updated_by',
    ];

    protected $casts = [
        'published_data' => 'array',
        'published_at' => 'datetime',
    ];

    public function template(): BelongsTo
    {
        return $this->belongsTo(BuilderTemplate::class, 'builder_template_id');
    }
}
