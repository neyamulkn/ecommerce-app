<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class Attributable extends Model
{
    use HasOptionalMorphTo;

    protected $fillable = [
        'attribute_id',
        'attribute_option_id',
        'attributable_type',
        'attributable_id',
        'value',
    ];

    public function attribute(): BelongsTo
    {
        return $this->belongsTo(Attribute::class);
    }

    public function option(): BelongsTo
    {
        return $this->belongsTo(AttributeOption::class, 'attribute_option_id');
    }

    public function attributable(): MorphTo
    {
        return $this->morphTo();
    }
}
