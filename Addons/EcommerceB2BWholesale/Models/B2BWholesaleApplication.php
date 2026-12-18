<?php

namespace Addons\EcommerceB2BWholesale\Models;

use App\Models\Customer;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class B2BWholesaleApplication extends Model
{
    use SoftDeletes;

    public const ACTIVE_STATUSES = ['pending', 'in_review', 'information_required'];

    protected $table = 'b2b_wholesale_applications';

    protected $fillable = [
        'application_number', 'customer_id', 'requested_group_id', 'approved_profile_id',
        'company_name', 'business_type', 'company_registration_no', 'trade_license_no',
        'tax_no', 'website', 'country_id', 'country', 'state', 'city', 'address',
        'expected_monthly_purchase', 'business_details', 'status', 'review_note',
        'submitted_at', 'reviewed_at', 'reviewed_by', 'metadata',
    ];

    protected $casts = [
        'expected_monthly_purchase' => 'decimal:2',
        'submitted_at' => 'datetime',
        'reviewed_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function requestedGroup(): BelongsTo
    {
        return $this->belongsTo(B2BCustomerGroup::class, 'requested_group_id');
    }

    public function approvedProfile(): BelongsTo
    {
        return $this->belongsTo(B2BCustomerProfile::class, 'approved_profile_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(B2BWholesaleApplicationDocument::class, 'application_id');
    }
}
