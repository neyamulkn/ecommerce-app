<?php

namespace Modules\MultiVendor\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\Ecommerce\Models\EcommerceProduct;

class Seller extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'user_id',
        'display_name',
        'slug',
        'contact_email',
        'contact_phone',
        'status',
        'accepts_cod',
    ];

    protected $casts = [
        'accepts_cod' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function products(): HasMany
    {
        return $this->hasMany(EcommerceProduct::class);
    }

    public function orders(): HasMany
    {
        return $this->hasMany(SellerOrder::class);
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(SellerMembership::class);
    }

    public function commissionRules(): HasMany
    {
        return $this->hasMany(SellerCommissionRule::class);
    }

    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(SellerLedgerEntry::class);
    }

    public function payoutMethods(): HasMany
    {
        return $this->hasMany(SellerPayoutMethod::class);
    }

    public function payouts(): HasMany
    {
        return $this->hasMany(SellerPayout::class);
    }
}
