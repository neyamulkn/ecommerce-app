<?php

namespace Modules\CRM\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\CRM\Models\Concerns\BelongsToCrmStaff;

class CrmNote extends Model
{
    use BelongsToCrmStaff;
    use SoftDeletes;

    protected $fillable = [
        'related_type',
        'related_id',
        'note',
        'is_private',
        'is_pinned',
        'created_by',
        'updated_by',
    ];

    protected $casts = [
        'is_private' => 'boolean',
        'is_pinned' => 'boolean',
    ];

    public function related(): MorphTo
    {
        return $this->morphTo();
    }
}
