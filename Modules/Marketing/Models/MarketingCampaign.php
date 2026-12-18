<?php

namespace Modules\Marketing\Models;

use App\Casts\UtcDateTime;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class MarketingCampaign extends Model
{
    use SoftDeletes;

    protected $guarded = [];

    protected $casts = [
        'scheduled_at' => UtcDateTime::class,
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
        'daily_recipient_limit' => 'integer',
        'hourly_recipient_limit' => 'integer',
        'sending_schedule' => 'array',
        'tracking' => 'array',
    ];

    public function audience(): BelongsTo
    {
        return $this->belongsTo(MarketingAudience::class, 'audience_id');
    }

    public function channels(): HasMany
    {
        return $this->hasMany(MarketingCampaignChannel::class, 'campaign_id');
    }

    public function recipients(): HasMany
    {
        return $this->hasMany(MarketingCampaignRecipient::class, 'campaign_id');
    }

    public function events(): HasMany
    {
        return $this->hasMany(MarketingEvent::class, 'campaign_id');
    }
}
