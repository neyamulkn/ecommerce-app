<?php

namespace Modules\Conversations\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ConversationAssignmentHistory extends Model
{
    protected $table = 'conversation_assignment_histories';

    protected $fillable = [
        'conversation_id',
        'previous_team_id',
        'previous_staff_id',
        'assigned_team_id',
        'assigned_staff_id',
        'assigned_by',
        'source',
        'strategy',
        'metadata',
    ];

    protected $casts = [
        'metadata' => 'array',
    ];

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class, 'conversation_id');
    }

    public function previousTeam(): BelongsTo
    {
        return $this->belongsTo(ConversationTeam::class, 'previous_team_id');
    }

    public function previousStaff(): BelongsTo
    {
        return $this->belongsTo(User::class, 'previous_staff_id');
    }

    public function assignedTeam(): BelongsTo
    {
        return $this->belongsTo(ConversationTeam::class, 'assigned_team_id');
    }

    public function assignedStaff(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_staff_id');
    }

    public function assignedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_by');
    }
}
