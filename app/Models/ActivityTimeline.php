<?php

namespace App\Models;

use App\Models\Concerns\HasOptionalMorphTo;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use LogicException;

class ActivityTimeline extends Model
{
    use HasOptionalMorphTo;

    public const VISIBILITY_INTERNAL = 'internal';

    public const VISIBILITY_CUSTOMER = 'customer';

    public const ACTOR_USER = 'user';

    public const ACTOR_SYSTEM = 'system';

    public const ACTOR_CUSTOMER = 'customer';

    public const ACTOR_GUEST = 'guest';

    public const SEVERITY_INFO = 'info';

    public const SEVERITY_WARNING = 'warning';

    public const SEVERITY_CRITICAL = 'critical';

    protected $fillable = [
        'module_key',
        'subject_type',
        'subject_id',
        'applicant_id',
        'user_id',
        'actor_type',
        'actor_name',
        'actor_role',
        'request_id',
        'severity',
        'is_audit_event',
        'group',
        'type',
        'key',
        'event_key',
        'title',
        'description',
        'data',
        'old_values',
        'new_values',
        'icon',
        'color',
        'visibility',
        'ip_address',
        'user_agent',
    ];

    protected $casts = [
        'data' => 'array',
        'old_values' => 'array',
        'new_values' => 'array',
        'is_audit_event' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::updating(function (ActivityTimeline $activity): void {
            if ($activity->getOriginal('is_audit_event')) {
                throw new LogicException('Audit events are immutable.');
            }
        });

        static::deleting(function (ActivityTimeline $activity): void {
            if ($activity->is_audit_event) {
                throw new LogicException('Audit events cannot be deleted.');
            }
        });
    }

    public function subject(): MorphTo
    {
        return $this->morphTo();
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
