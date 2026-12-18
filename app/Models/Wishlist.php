<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One saved item of a customer: `item_type` is a key of WishlistService::TYPES (product), `item_id` its id. */
class Wishlist extends Model
{
    protected $fillable = ['user_id', 'item_type', 'item_id'];

    protected $casts = ['item_id' => 'integer'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
