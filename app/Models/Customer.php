<?php

namespace App\Models;

use App\Support\AddressFormatter;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Customer extends Model
{
    use SoftDeletes;

    protected $table = 'customers';

    protected $fillable = [
        'customer_code',
        'customer_type',
        'name',
        'first_name',
        'last_name',
        'company_name',
        'contact_person',
        'designation',
        'email',
        'phone',
        'alternate_phone',
        'whatsapp_number',
        'preferred_contact_channel',
        'preferred_language',
        'timezone',
        'website',
        'gender',
        'date_of_birth',
        'nationality',
        'trade_license_no',
        // Present address
        'present_country_id',
        'present_country',
        'present_state',
        'present_district',
        'present_city',
        'present_area',
        'present_postal_code',
        'present_address',
        'same_address',
        // Permanent address
        'permanent_country_id',
        'permanent_country',
        'permanent_state',
        'permanent_district',
        'permanent_city',
        'permanent_area',
        'permanent_postal_code',
        'permanent_address',
        // Emergency contact
        'emergency_contact_name',
        'emergency_relationship',
        'emergency_phone',
        'emergency_whatsapp',
        'emergency_address',
        'emergency_notes',
        // Additional
        'national_id',
        'notes',
        // Legacy / system
        'address',
        'city',
        'state',
        'zip_code',
        'country',
        'contacts',
        'emails',
        'addresses',
        'tags',
        'customer_group',
        'source',
        'status',
        'priority',
        'assigned_to',
        'portal_user_id',
        'portal_enabled',
        'company_registration_no',
        'tax_no',
        'agent_license_no',
        'last_activity_at',
        'last_order_at',
        'lifetime_value',
        'created_by',
        'updated_by',
        'custom_fields',
        'metadata',
    ];

    protected $casts = [
        'assigned_to' => 'integer',
        'created_by' => 'integer',
        'updated_by' => 'integer',
        'same_address' => 'boolean',
        'contacts' => 'array',
        'emails' => 'array',
        'addresses' => 'array',
        'tags' => 'array',
        'portal_enabled' => 'boolean',
        'date_of_birth' => 'date',
        'last_activity_at' => 'datetime',
        'last_order_at' => 'datetime',
        'lifetime_value' => 'decimal:2',
        'custom_fields' => 'array',
        'metadata' => 'array',
    ];

    public function billingAddress(): ?string
    {
        $presentAddress = AddressFormatter::format([
            'address' => $this->present_address ?: $this->address,
            'area' => $this->present_area,
            'city' => $this->present_city ?: $this->city,
            'district' => $this->present_district,
            'state' => $this->present_state ?: $this->state,
            'postal_code' => $this->present_postal_code ?: $this->zip_code,
            'country' => $this->present_country ?: $this->country,
        ]);

        return $presentAddress ?: AddressFormatter::format([
            'address' => $this->permanent_address,
            'area' => $this->permanent_area,
            'city' => $this->permanent_city,
            'district' => $this->permanent_district,
            'state' => $this->permanent_state,
            'postal_code' => $this->permanent_postal_code,
            'country' => $this->permanent_country,
        ]);
    }

    public function portalUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'portal_user_id');
    }

    public function user(): BelongsTo
    {
        return $this->portalUser();
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function attachments(): MorphMany
    {
        return $this->morphMany(Attachment::class, 'attachable')->latest();
    }

    public function storeCreditAccounts(): HasMany
    {
        return $this->hasMany(CustomerStoreCreditAccount::class);
    }
}
