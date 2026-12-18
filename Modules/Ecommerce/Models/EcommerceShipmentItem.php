<?php

namespace Modules\Ecommerce\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EcommerceShipmentItem extends Model
{
    protected $guarded = ['id'];

    public function shipment(): BelongsTo
    {
        return $this->belongsTo(EcommerceShipment::class, 'shipment_id');
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(EcommerceOrderItem::class, 'order_item_id');
    }
}
