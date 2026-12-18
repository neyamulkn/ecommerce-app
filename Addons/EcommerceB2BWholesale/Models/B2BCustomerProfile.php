<?php

namespace Addons\EcommerceB2BWholesale\Models;

use App\Models\Customer;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class B2BCustomerProfile extends Model
{
    use SoftDeletes;

    protected $table = 'b2b_customer_profiles';

    protected $fillable = [
        'customer_id', 'customer_group_id', 'payment_term_id', 'status', 'credit_limit',
        'approved_at', 'approved_by', 'notes', 'metadata', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'credit_limit' => 'decimal:2',
        'approved_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function customerGroup(): BelongsTo
    {
        return $this->belongsTo(B2BCustomerGroup::class);
    }

    public function paymentTerm(): BelongsTo
    {
        return $this->belongsTo(B2BPaymentTerm::class);
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
