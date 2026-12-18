<?php

namespace Modules\Conversations\Models\Concerns;

use Illuminate\Database\Eloquent\Builder;
use Modules\Conversations\Enums\Channel;

/**
 * The `channel` column stays a plain string so it can be written straight into
 * related non-module tables (CRM lead source, activity metadata) without
 * casting; this trait gives typed access where it is actually needed.
 */
trait HasChannel
{
    public function channelEnum(): Channel
    {
        return Channel::tryFromValue($this->channel) ?? Channel::WhatsApp;
    }

    public function channelLabel(): string
    {
        return $this->channelEnum()->label();
    }

    public function scopeForChannel(Builder $query, ?string $channel): Builder
    {
        return $channel ? $query->where($query->qualifyColumn('channel'), $channel) : $query;
    }
}
