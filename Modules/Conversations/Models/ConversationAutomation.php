<?php

namespace Modules\Conversations\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ConversationAutomation extends Model
{
    protected $table = 'conversation_automations';

    protected $fillable = [
        'name', 'trigger', 'conditions', 'actions', 'priority', 'is_active',
        'run_count', 'last_run_at', 'created_by', 'updated_by',
    ];

    protected $casts = [
        'conditions' => 'array',
        'actions' => 'array',
        'is_active' => 'boolean',
        'last_run_at' => 'datetime',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function logs(): HasMany
    {
        return $this->hasMany(ConversationAutomationLog::class, 'automation_id');
    }
}
