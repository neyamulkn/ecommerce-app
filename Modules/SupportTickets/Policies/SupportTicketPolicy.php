<?php

namespace Modules\SupportTickets\Policies;

use App\Models\User;
use Modules\SupportTickets\Models\SupportTicket;
use Modules\SupportTickets\Models\SupportTicketReply;

class SupportTicketPolicy
{
    public function view(User $user, SupportTicket $ticket): bool
    {
        return $ticket->canView($user);
    }

    public function reply(User $user, SupportTicket $ticket): bool
    {
        return $ticket->canReply($user);
    }

    public function updateReply(User $user, SupportTicket $ticket, SupportTicketReply $reply): bool
    {
        return $this->canManageReply($user, $ticket, $reply);
    }

    public function deleteReply(User $user, SupportTicket $ticket, SupportTicketReply $reply): bool
    {
        return $this->canManageReply($user, $ticket, $reply);
    }

    private function canManageReply(User $user, SupportTicket $ticket, SupportTicketReply $reply): bool
    {
        if ((int) $reply->ticket_id !== (int) $ticket->id || $reply->author_type !== 'staff') {
            return false;
        }

        return $ticket->canReply($user)
            && ($user->isSuperAdmin() || (int) $reply->author_id === (int) $user->id);
    }
}
