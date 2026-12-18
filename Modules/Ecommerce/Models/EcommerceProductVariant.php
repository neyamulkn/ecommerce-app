<?php

namespace Modules\Ecommerce\Models;

use App\Models\Media;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EcommerceProductVariant extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'combination' => 'array',
        'is_active' => 'boolean',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(EcommerceProduct::class, 'product_id');
    }

    public function imageMedia(): BelongsTo
    {
        return $this->belongsTo(Media::class, 'image_media_id');
    }

    public function getImageAttribute(): ?string
    {
        return $this->imageMedia?->url;
    }
}
