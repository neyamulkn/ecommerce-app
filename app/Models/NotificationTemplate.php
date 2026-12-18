<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\Cache;

class NotificationTemplate extends Model
{
    protected $fillable = [
        'workspace_key', 'key', 'module', 'name', 'description', 'variables', 'meta', 'is_active',
    ];

    protected $casts = [
        'variables' => 'array',
        'meta' => 'array',
        'is_active' => 'boolean',
    ];

    protected static function booted(): void
    {
        $forget = fn (self $template) => Cache::forget('notification-template:'.sha1($template->workspace_key.'|'.$template->key));

        static::saved($forget);
        static::deleted($forget);
    }

    public function variants(): HasMany
    {
        return $this->hasMany(NotificationTemplateVariant::class);
    }

    public function emailVariant(): HasOne
    {
        return $this->hasOne(NotificationTemplateVariant::class)->where('channel', 'email');
    }
}
