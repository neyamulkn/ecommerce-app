<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use Illuminate\Database\Eloquent\Model;

class MediaActivityLog extends Model
{
    use HasOptionalMorphTo;

    protected $fillable = [
        'action',
        'subject_type',
        'subject_id',
        'user_id',
        'properties',
    ];

    protected $casts = [
        'properties' => 'array',
    ];

    public function subject()
    {
        return $this->morphTo();
    }
}
