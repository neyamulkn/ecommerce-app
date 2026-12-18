<?php

namespace Modules\Conversations\Models;

use App\Models\CommunicationProviderTemplate;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\Conversations\Models\Concerns\HasChannel;

/** Conversations alias for the Core provider-template registry. */
class ChannelTemplate extends CommunicationProviderTemplate
{
    use HasChannel;

    protected $table = 'communication_provider_templates';

    protected $fillable = [
        'workspace_key',
        'account_id',
        'communication_account_id',
        'channel',
        'provider',
        'name',
        'category',
        'language',
        'parameter_format',
        'status',
        'rejection_reason',
        'meta_template_id',
        'external_template_id',
        'body',
        'variables',
        'components',
        'metadata',
        'last_synced_at',
        'is_quick_reply',
        'shortcut',
    ];

    protected $appends = ['account_id', 'meta_template_id'];

    public function account(): BelongsTo
    {
        return $this->belongsTo(ChannelAccount::class, 'communication_account_id');
    }

    public function getAccountIdAttribute(): ?int
    {
        return $this->communication_account_id;
    }

    public function setAccountIdAttribute(?int $value): void
    {
        $this->communication_account_id = $value;
    }

    public function getMetaTemplateIdAttribute(): ?string
    {
        return $this->external_template_id;
    }

    public function setMetaTemplateIdAttribute(?string $value): void
    {
        $this->external_template_id = $value;
    }
}
