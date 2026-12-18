<?php

namespace Modules\CRM\Services;

use App\Services\NotificationService;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Throwable;

class CrmFollowUpAssignmentNotificationService
{
    public function __construct(private readonly NotificationService $notifications) {}

    public function send(CrmFollowUp $followUp, CrmLead|CrmCustomer $lead, int $staffId, ?int $actorId = null, ?string $assignmentKey = null): void
    {
        if ($staffId === $actorId) {
            return;
        }

        try {
            $isLead = $lead instanceof CrmLead;
            $code = $isLead ? $lead->lead_code : $lead->customer_code;
            $leadLabel = $code ?: $lead->name ?: 'CRM record #'.$lead->id;
            $url = "/admin/crm/follow-ups?follow_up_id={$followUp->id}";

            $this->notifications->sendToUser(
                userId: $staffId,
                type: 'crm_follow_up_assigned',
                title: 'Follow-up assigned',
                message: $followUp->follow_up_type === 'follow-up'
                    ? "A follow-up for {$leadLabel} was assigned to you."
                    : "A {$followUp->follow_up_type} follow-up for {$leadLabel} was assigned to you.",
                notifiable: $followUp,
                data: [
                    'module' => 'crm',
                    'follow_up_id' => $followUp->id,
                    'lead_id' => $isLead ? $lead->id : null,
                    'customer_id' => $isLead ? null : $lead->id,
                    'follow_up_at' => optional($followUp->follow_up_at)->toISOString(),
                    'url' => $url,
                    'action_url' => $url,
                    'lead_url' => $isLead ? "/admin/crm/leads/{$lead->id}" : null,
                ],
                createdBy: $actorId,
                panel: 'admin',
                channels: [NotificationService::CHANNEL_DATABASE],
                idempotencyKey: $assignmentKey ?? "crm:follow-up:{$followUp->id}:assigned:{$staffId}",
            );
        } catch (Throwable $exception) {
            report($exception);
        }
    }
}
