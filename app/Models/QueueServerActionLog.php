<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class QueueServerActionLog extends Model
{
    protected $fillable = [
        'user_id',
        'action',
        'status',
        'command',
        'output',
        'ip_address',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
