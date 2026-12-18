<?php

namespace Modules\CRM\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\Relations\MorphOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Modules\CRM\Models\Concerns\BelongsToCrmStaff;

class CrmLead extends Model
{
    use BelongsToCrmStaff;
    use SoftDeletes;

    protected $fillable = [
        'lead_code',
        'customer_id',
        'name',
        'company_name',
        'email',
        'phone',
        'whatsapp_number',
        'country',
        'state',
        'city',
        'address',
        'source',
        'status',
        'sort_order',
        'priority',
        'subject',
        'description',
        'tags',
        'lead_score',
        'quality_rating',
        'interested_module',
        'estimated_deal_value',
        'website',
        'expected_closing_date',
        'last_contacted_at',
        'custom_fields',
        'follow_up_at',
        'assigned_to',
        'converted_at',
        'lost_at',
        'lost_reason',
        'lost_reason_note',
        'created_by',
        'updated_by',
        'metadata',
    ];

    protected $casts = [
        'tags' => 'array',
        'sort_order' => 'integer',
        'lead_score' => 'integer',
        'estimated_deal_value' => 'decimal:2',
        'expected_closing_date' => 'date',
        'last_contacted_at' => 'datetime',
        'custom_fields' => 'array',
        'follow_up_at' => 'datetime',
        'converted_at' => 'datetime',
        'lost_at' => 'datetime',
        'metadata' => 'array',
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(CrmCustomer::class, 'customer_id');
    }

    public function documents(): MorphMany
    {
        return $this->morphMany(CrmDocument::class, 'related');
    }

    public function followUps(): MorphMany
    {
        return $this->morphMany(CrmFollowUp::class, 'related');
    }

    public function notes(): MorphMany
    {
        return $this->morphMany(CrmNote::class, 'related');
    }

    public function latestNote(): MorphOne
    {
        return $this->morphOne(CrmNote::class, 'related')->latestOfMany();
    }

    public function transfers(): HasMany
    {
        return $this->hasMany(CrmLeadTransfer::class, 'lead_id');
    }

    /**
     * interested_module holds one or more service keys, comma separated ("wholesale,bulk_order").
     */
    public function scopeInterestedIn(Builder $query, string $service): Builder
    {
        return $query->where(function (Builder $query) use ($service): void {
            $query->where('interested_module', $service)
                ->orWhere('interested_module', 'like', $service.',%')
                ->orWhere('interested_module', 'like', '%,'.$service)
                ->orWhere('interested_module', 'like', '%,'.$service.',%');
        });
    }

    /**
     * @return list<string>
     */
    public static function interestedServiceKeys(mixed $value): array
    {
        $values = is_array($value) ? $value : explode(',', (string) $value);

        return array_values(array_unique(array_filter(array_map(fn ($item): string => trim((string) $item), $values))));
    }
}
