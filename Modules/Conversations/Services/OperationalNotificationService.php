<?php

namespace Modules\Conversations\Services;

use App\Models\User;
use App\Services\NotificationService;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;
use Throwable;

class OperationalNotificationService
{
    public function __construct(private readonly NotificationService $notifications)
    {
    }

    public function unassignedMessage(Conversation $conversation): void
    {
        $this->send(
            $conversation,
            $this->managerOrAdmins($conversation),
            'conversations.message.unassigned',
            'New unassigned message',
            $this->customerName($conversation) . ' is waiting for assignment.'
        );
    }

    public function customerReplied(Conversation $conversation): void
    {
        if (! $conversation->assigned_to) {
            return;
        }

        $this->send(
            $conversation,
            [$conversation->assigned_to],
            'conversations.customer.replied',
            'Customer replied',
            $this->customerName($conversation) . ' sent a new message.'
        );
    }

    public function deliveryFailed(ConversationMessage $message): void
    {
        $conversation = $message->conversation?->loadMissing(['contact', 'assignedTeam']);

        if (! $conversation) {
            return;
        }

        $recipients = collect([$conversation->assigned_to, $conversation->assignedTeam?->manager_id])
            ->filter()->unique()->values()->all();

        $this->send(
            $conversation,
            $recipients ?: $this->managerOrAdmins($conversation),
            'conversations.message.failed',
            'Message delivery failed',
            $message->error_message ?: 'An outgoing message could not be delivered.',
            ['message_id' => $message->id]
        );
    }

    public function highPriority(Conversation $conversation): void
    {
        $recipients = collect([$conversation->assigned_to, $conversation->assignedTeam?->manager_id])
            ->filter()->unique()->values()->all();

        $this->send(
            $conversation,
            $recipients ?: $this->managerOrAdmins($conversation),
            'conversations.conversation.high_priority',
            'High-priority conversation',
            $this->customerName($conversation) . ' requires urgent attention.',
            [],
            2
        );
    }

    public function leadCreated(Conversation $conversation, array $lead): void
    {
        $recipients = collect([$conversation->assigned_to, $conversation->assignedTeam?->manager_id])
            ->filter()->unique()->values()->all();

        $this->send(
            $conversation,
            $recipients ?: $this->managerOrAdmins($conversation),
            'conversations.lead.created',
            'CRM lead created from conversation',
            ($lead['name'] ?? $this->customerName($conversation)) . ' was added as a CRM lead.',
            ['lead_id' => $lead['id'] ?? null]
        );
    }

    public function responseOverdue(Conversation $conversation, bool $manager = false): void
    {
        $conversation->loadMissing('assignedTeam');
        $recipients = $manager
            ? $this->managerOrAdmins($conversation)
            : array_values(array_filter([$conversation->assigned_to]));

        if ($recipients === []) {
            return;
        }

        $this->send(
            $conversation,
            $recipients,
            $manager ? 'conversations.response.manager_escalation' : 'conversations.response.overdue',
            $manager ? 'Response overdue — manager action needed' : 'Customer is waiting',
            $this->customerName($conversation) . ' has not received a staff response.',
            [],
            $manager ? 2 : 1
        );
    }

    private function managerOrAdmins(Conversation $conversation): array
    {
        $conversation->loadMissing('assignedTeam');

        if ($conversation->assignedTeam?->manager_id) {
            return [$conversation->assignedTeam->manager_id];
        }

        return User::query()
            ->where('user_type', 'admin')
            ->where('status', 'active')
            ->pluck('id')
            ->all();
    }

    private function send(
        Conversation $conversation,
        array $recipients,
        string $type,
        string $title,
        string $message,
        array $data = [],
        int $priority = 1,
    ): void {
        if ($recipients === []) {
            return;
        }

        try {
            $this->notifications->send(
                type: $type,
                title: $title,
                message: $message,
                recipientIds: $recipients,
                notifiable: $conversation,
                data: [...$data, 'url' => '/admin/conversations/inbox', 'conversation_id' => $conversation->id],
                priority: $priority,
                panel: 'admin',
            );
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    private function customerName(Conversation $conversation): string
    {
        $conversation->loadMissing('contact');

        return $conversation->contact?->display_name
            ?: $conversation->contact?->name
            ?: $conversation->contact?->phone
            ?: 'A contact';
    }
}
