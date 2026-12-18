<?php

namespace App\Events;

use App\Models\InboxMessage;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class InboxMessageReceived
{
    use Dispatchable, SerializesModels;

    public function __construct(public readonly InboxMessage $message) {}
}
