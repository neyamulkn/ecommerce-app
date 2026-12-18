<?php

namespace Modules\CRM\Services;

use App\Services\NotificationService;
use Illuminate\Support\Collection;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;

class CrmFollowUpReminderService
{
    public function __construct(
        private readonly NotificationService $notifications,
        private readonly CrmFollowUpStatusService $statuses,
    ) {}

    public function sendDueReminders(): int
    {
        $sent = 0;

        $this->dueFollowUps()
            ->chunkById(100, function (Collection $followUps) use (&$sent): void {
                foreach ($followUps as $followUp) {
                    if ($this->sendReminder($followUp)) {
                        $sent++;
                    }
                }
            });

        return $sent;
    }

    private function dueFollowUps()
    {
        return $this->statuses->scopeOngoing(CrmFollowUp::query())
            ->with('related')
            ->whereNull('reminder_sent_at')
            ->whereNotNull('remind_at')
            ->where('remind_at', '<=', now())
            ->orderBy('id');
    }

    private function sendReminder(CrmFollowUp $followUp): bool
    {
        $recipientId = $followUp->assigned_to ?: $followUp->created_by ?: $followUp->updated_by;

        if (! $recipientId) {
            return false;
        }

        $channels = [
            NotificationService::CHANNEL_DATABASE,
            ...$this->externalChannels($followUp),
        ];
        $relatedTitle = $this->relatedTitle($followUp);
        $isLead = $followUp->related instanceof CrmLead;

        $this->notifications->sendToUser(
            userId: (int) $recipientId,
            type: 'crm_follow_up_reminder',
            title: 'Follow-up reminder',
            message: $this->message($followUp),
            notifiable: $followUp,
            data: [
                'follow_up_id' => $followUp->id,
                'follow_up_type' => $followUp->follow_up_type,
                'follow_up_at' => optional($followUp->follow_up_at)->toISOString(),
                'remind_at' => optional($followUp->remind_at)->toISOString(),
                'related_type' => $followUp->related_type,
                'related_id' => $followUp->related_id,
                'url' => $this->url($followUp),
                'action_url' => $this->url($followUp),
                'email_subject' => 'Follow-up reminder: '.$relatedTitle,
                'email_template' => 'CRM::emails.follow-up-reminder',
                'related_title' => $relatedTitle,
                'related_is_lead' => $isLead,
                'follow_up_description' => $followUp->description,
                'follow_up_at_formatted' => admin_format_datetime($followUp->follow_up_at),
                'notification_usage' => 'transactional',
            ],
            channel: NotificationService::CHANNEL_DATABASE,
            priority: 2,
            panel: 'admin',
            channels: $channels,
            idempotencyKey: $this->idempotencyKey($followUp),
        );

        $followUp->forceFill(['reminder_sent_at' => now()])->save();

        return true;
    }

    private function externalChannels(CrmFollowUp $followUp): array
    {
        return collect($followUp->reminder_channels ?? [])
            ->map(fn (mixed $channel): string => strtolower(trim((string) $channel)))
            ->filter(fn (string $channel): bool => in_array($channel, ['email', 'sms'], true))
            ->unique()
            ->values()
            ->all();
    }

    private function idempotencyKey(CrmFollowUp $followUp): string
    {
        $scheduledAt = optional($followUp->remind_at)->format('YmdHis') ?: 'due';

        return "crm:follow-up:{$followUp->id}:reminder:{$scheduledAt}";
    }

    private function message(CrmFollowUp $followUp): string
    {
        $related = $this->relatedTitle($followUp);
        $time = admin_format_datetime($followUp->follow_up_at);

        return trim("{$followUp->follow_up_type} follow-up for {$related} is scheduled at {$time}.");
    }

    private function relatedTitle(CrmFollowUp $followUp): string
    {
        $related = $followUp->related;

        if (! $related) {
            return 'CRM record #'.$followUp->related_id;
        }

        return $related->lead_code
            ?? $related->customer_code
            ?? $related->name
            ?? $related->subject
            ?? ('CRM record #'.$followUp->related_id);
    }

    private function url(CrmFollowUp $followUp): string
    {
        return "/admin/crm/follow-ups?follow_up_id={$followUp->id}";
    }
}
