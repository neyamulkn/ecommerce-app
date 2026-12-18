<?php

namespace Modules\Conversations\Services;

use App\Models\InstalledPackage;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationAutomation;
use Modules\Conversations\Models\ConversationAutomationLog;
use Modules\Conversations\Models\ConversationMessage;
use Throwable;

class AutomationService
{
    public function __construct(
        private readonly MessageService $messages,
        private readonly CrmLinkService $crm,
        private readonly AssignmentService $assignments,
        private readonly OperationalNotificationService $notifications,
    ) {}

    public function runForInbound(Conversation $conversation, ConversationMessage $message, bool $isNewConversation): void
    {
        if ($conversation->contact?->is_blocked) {
            return;
        }

        $automations = ConversationAutomation::query()
            ->where('is_active', true)
            ->orderBy('priority')
            ->orderBy('id')
            ->get();

        foreach ($automations as $automation) {
            if (! $this->matches($automation, $conversation, $message, $isNewConversation)) {
                continue;
            }

            if (! $this->canRun($automation, $conversation, $message)) {
                continue;
            }

            $succeeded = $this->execute($automation, $conversation, $message);

            if ($succeeded && ($automation->actions['stop_after_match'] ?? true)) {
                break;
            }
        }
    }

    public function runScheduled(): int
    {
        $executed = 0;
        $automations = ConversationAutomation::query()
            ->where('is_active', true)
            ->whereIn('trigger', ['staff_response_overdue', 'conversation_inactive'])
            ->orderBy('priority')
            ->get();

        foreach ($automations as $automation) {
            $executed += match ($automation->trigger) {
                'staff_response_overdue' => $this->runOverdueAutomation($automation),
                'conversation_inactive' => $this->runInactiveAutomation($automation),
                default => 0,
            };
        }

        return $executed;
    }

    private function matches(ConversationAutomation $automation, Conversation $conversation, ConversationMessage $message, bool $isNewConversation): bool
    {
        $conditions = $automation->conditions ?? [];

        if (! empty($conditions['channel']) && $conditions['channel'] !== $conversation->channel) {
            return false;
        }

        if (! empty($conditions['account_id']) && (int) $conditions['account_id'] !== $conversation->account_id) {
            return false;
        }

        return match ($automation->trigger) {
            'incoming_message' => true,
            'new_conversation' => $isNewConversation,
            'keyword_match' => $this->containsKeyword((string) $message->body, (string) ($conditions['keyword'] ?? '')),
            'inside_business_hours' => ! $this->isOutsideBusinessHours(),
            'outside_business_hours' => $this->isOutsideBusinessHours(),
            default => false,
        };
    }

    private function execute(ConversationAutomation $automation, Conversation $conversation, ?ConversationMessage $sourceMessage = null): bool
    {
        $actions = array_filter($automation->actions ?? [], fn ($value) => $value !== null && $value !== '' && $value !== false);

        try {
            if (isset($actions['assign_staff_id'])) {
                $conversation = $this->assignments->assign(
                    $conversation,
                    (int) $actions['assign_staff_id'],
                    isset($actions['assign_team_id']) ? (int) $actions['assign_team_id'] : null,
                    null,
                    'automation',
                    'specific_staff'
                );
            } elseif (isset($actions['assign_team_id'])) {
                $strategy = $actions['staff_strategy'] ?? 'team_queue';
                $conversation = in_array($strategy, ['round_robin', 'least_busy'], true)
                    ? $this->assignments->assignAutomatically($conversation, (int) $actions['assign_team_id'], $strategy, 'automation')
                    : $this->assignments->assign($conversation, null, (int) $actions['assign_team_id'], null, 'automation', 'team_queue');
            }

            DB::transaction(function () use ($automation, $conversation, $actions): void {
                $updates = [];
                if (isset($actions['priority'])) {
                    $updates['priority'] = $actions['priority'];
                }
                if (isset($actions['conversation_status'])) {
                    $updates['status'] = $actions['conversation_status'];
                }
                if ($updates !== []) {
                    $conversation->update($updates);
                }

                if (isset($actions['label'])) {
                    $conversation->update([
                        'labels' => collect($conversation->labels ?? [])->push($actions['label'])->filter()->unique()->values()->all(),
                    ]);
                }

                if (! empty($actions['create_lead']) && ! $conversation->contact->crm_lead_id && $this->crm->isCrmEnabled()) {
                    $lead = $this->crm->convertToLead($conversation->contact, $conversation->assigned_to, true);
                    if ($lead['was_created'] ?? false) {
                        $this->notifications->leadCreated($conversation->refresh(), $lead);
                    }
                }

                $automation->increment('run_count');
                $automation->update(['last_run_at' => now()]);
            });

            if (! empty($actions['auto_reply'])) {
                $this->messages->sendText($conversation->refresh(), (string) $actions['auto_reply']);
            }

            if (! empty($actions['notify_staff'])) {
                $this->notifications->responseOverdue($conversation->refresh());
            }
            if (! empty($actions['notify_manager'])) {
                $this->notifications->responseOverdue($conversation->refresh(), true);
            }
            if (! empty($actions['reassign'])) {
                $conversation = $this->assignments->reassignAutomatically($conversation->refresh());
            }
            if (($actions['priority'] ?? null) === 'urgent') {
                $this->notifications->highPriority($conversation->refresh()->loadMissing('assignedTeam'));
            }

            $this->log($automation, $conversation, 'success', $actions, null, $sourceMessage?->id);

            return true;
        } catch (Throwable $exception) {
            report($exception);
            $this->log($automation, $conversation, 'failed', $actions, $exception->getMessage(), $sourceMessage?->id);

            return false;
        }
    }

    private function containsKeyword(string $body, string $keyword): bool
    {
        return $keyword !== '' && mb_stripos($body, $keyword) !== false;
    }

    private function isOutsideBusinessHours(): bool
    {
        $settings = InstalledPackage::query()->where('slug', 'conversations')->value('settings') ?? [];
        $general = array_replace([
            'business_hours_enabled' => false,
            'business_hours_start' => '09:00',
            'business_hours_end' => '18:00',
        ], (array) data_get($settings, 'general', []));

        if (! $general['business_hours_enabled']) {
            return false;
        }

        $now = Carbon::now(business_timezone());
        $current = $now->format('H:i');
        $start = $general['business_hours_start'];
        $end = $general['business_hours_end'];

        $inside = $start <= $end
            ? $current >= $start && $current <= $end
            : $current >= $start || $current <= $end;

        return ! $inside;
    }

    private function canRun(ConversationAutomation $automation, Conversation $conversation, ?ConversationMessage $sourceMessage = null): bool
    {
        $conditions = $automation->conditions ?? [];
        $successfulRuns = ConversationAutomationLog::query()
            ->where('automation_id', $automation->id)
            ->where('conversation_id', $conversation->id)
            ->where('status', 'success');

        if (! empty($conditions['once_per_conversation']) && (clone $successfulRuns)->exists()) {
            return false;
        }

        $cooldown = max(0, (int) ($conditions['cooldown_minutes'] ?? 0));
        if ($cooldown > 0 && (clone $successfulRuns)->where('executed_at', '>=', now()->subMinutes($cooldown))->exists()) {
            return false;
        }

        if ($sourceMessage && (clone $successfulRuns)->where('source_message_id', $sourceMessage->id)->exists()) {
            return false;
        }

        return true;
    }

    private function runOverdueAutomation(ConversationAutomation $automation): int
    {
        $minutes = max(1, (int) data_get($automation->conditions, 'minutes', 10));
        $executed = 0;

        Conversation::query()
            ->with(['latestInboundMessage', 'latestStaffMessage', 'contact', 'assignedTeam'])
            ->whereNotNull('assigned_to')
            ->whereIn('status', ['open', 'pending'])
            ->when(data_get($automation->conditions, 'channel'), fn ($query, $channel) => $query->where('channel', $channel))
            ->when(data_get($automation->conditions, 'account_id'), fn ($query, $accountId) => $query->where('account_id', $accountId))
            ->chunkById(100, function ($conversations) use ($automation, $minutes, &$executed): void {
                foreach ($conversations as $conversation) {
                    $inbound = $conversation->latestInboundMessage;
                    $staffReply = $conversation->latestStaffMessage;

                    if (! $inbound || $inbound->created_at->gt(now()->subMinutes($minutes))) {
                        continue;
                    }
                    if ($staffReply && $staffReply->created_at->gt($inbound->created_at)) {
                        continue;
                    }
                    if ($this->canRun($automation, $conversation, $inbound) && $this->execute($automation, $conversation, $inbound)) {
                        $executed++;
                    }
                }
            });

        return $executed;
    }

    private function runInactiveAutomation(ConversationAutomation $automation): int
    {
        $days = max(1, (int) data_get($automation->conditions, 'days', 7));
        $executed = 0;

        Conversation::query()
            ->with(['latestMessage', 'contact', 'assignedTeam'])
            ->whereIn('status', ['open', 'pending', 'resolved'])
            ->where('last_message_at', '<=', now()->subDays($days))
            ->when(data_get($automation->conditions, 'channel'), fn ($query, $channel) => $query->where('channel', $channel))
            ->when(data_get($automation->conditions, 'account_id'), fn ($query, $accountId) => $query->where('account_id', $accountId))
            ->chunkById(100, function ($conversations) use ($automation, &$executed): void {
                foreach ($conversations as $conversation) {
                    if ($this->canRun($automation, $conversation, $conversation->latestMessage)
                        && $this->execute($automation, $conversation, $conversation->latestMessage)) {
                        $executed++;
                    }
                }
            });

        return $executed;
    }

    private function log(ConversationAutomation $automation, Conversation $conversation, string $status, array $actions, ?string $error = null, ?int $sourceMessageId = null): void
    {
        ConversationAutomationLog::create([
            'automation_id' => $automation->id,
            'conversation_id' => $conversation->id,
            'contact_id' => $conversation->contact_id,
            'source_message_id' => $sourceMessageId,
            'trigger' => $automation->trigger,
            'status' => $status,
            'actions' => $actions,
            'error_message' => $error,
            'executed_at' => now(),
        ]);
    }
}
