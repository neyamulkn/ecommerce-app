<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Cache;

class NotificationTemplateVariant extends Model
{
    protected $fillable = [
        'notification_template_id', 'workspace_key', 'channel', 'subject', 'body',
        'default_subject', 'default_body', 'settings', 'is_active', 'enabled',
    ];

    protected $casts = [
        'settings' => 'array',
        'is_active' => 'boolean',
        // The admin's on/off switch for this channel (Settings > Notifications > Rules).
        'enabled' => 'boolean',
    ];

    protected static function booted(): void
    {
        $forget = function (self $variant): void {
            $template = $variant->template()->first(['workspace_key', 'key']);

            if ($template) {
                Cache::forget('notification-template:'.sha1($template->workspace_key.'|'.$template->key));
            }
        };

        static::saved($forget);
        static::deleted($forget);
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(NotificationTemplate::class, 'notification_template_id');
    }
}
