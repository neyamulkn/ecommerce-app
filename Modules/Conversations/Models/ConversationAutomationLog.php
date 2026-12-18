<?php

namespace Modules\Conversations\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ConversationAutomationLog extends Model
{
    protected $table = 'conversation_automation_logs';

    protected $fillable = [
        'automation_id', 'conversation_id', 'contact_id', 'source_message_id', 'trigger', 'status',
        'actions', 'error_message', 'executed_at',
    ];

    protected $casts = [
        'actions' => 'array',
        'executed_at' => 'datetime',
    ];

    public function automation(): BelongsTo
    {
        return $this->belongsTo(ConversationAutomation::class, 'automation_id');
    }
}
