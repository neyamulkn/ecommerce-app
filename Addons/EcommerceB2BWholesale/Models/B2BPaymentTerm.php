<?php

namespace Addons\EcommerceB2BWholesale\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class B2BPaymentTerm extends Model
{
    use SoftDeletes;

    protected $table = 'b2b_payment_terms';

    protected $fillable = ['name', 'slug', 'due_days', 'description', 'status', 'sort_order'];

    protected $casts = ['due_days' => 'integer', 'sort_order' => 'integer'];

    public function customerProfiles(): HasMany
    {
        return $this->hasMany(B2BCustomerProfile::class, 'payment_term_id');
    }
}
