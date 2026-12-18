<?php

namespace Modules\Conversations\Services;

use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationAutomationLog;
use Modules\Conversations\Models\ConversationMessage;

class ReportService
{
    public function overview(array $filters): array
    {
        $conversations = $this->conversationQuery($filters);
        $messages = $this->messageQuery($filters);

        return [
            'period' => ['date_from' => $filters['date_from'] ?? null, 'date_to' => $filters['date_to'] ?? null],
            'conversations' => [
                'total' => (clone $conversations)->count(),
                'open' => (clone $conversations)->where('status', 'open')->count(),
                'pending' => (clone $conversations)->where('status', 'pending')->count(),
                'resolved' => (clone $conversations)->where('status', 'resolved')->count(),
                'closed' => (clone $conversations)->where('status', 'closed')->count(),
            ],
            'messages' => [
                'total' => (clone $messages)->count(),
                'incoming' => (clone $messages)->where('direction', 'inbound')->count(),
                'outgoing' => (clone $messages)->where('direction', 'outbound')->count(),
                'failed' => (clone $messages)->where('status', 'failed')->count(),
                'delivered' => (clone $messages)->where('status', 'delivered')->count(),
                'read' => (clone $messages)->where('status', 'read')->count(),
            ],
            'leads' => [
                'channel_contacts' => $this->contactQuery($filters)->whereNotNull('crm_lead_id')->count(),
            ],
            'channels' => $this->channelReport($filters),
            'staff' => $this->staffReport($filters),
            'accounts' => $this->accountReport($filters),
            'automations' => $this->automationReport($filters),
        ];
    }

    public function csvRows(array $filters): array
    {
        $report = $this->overview($filters);
        $rows = [['Section', 'Metric', 'Value']];

        foreach (['conversations', 'messages', 'leads'] as $section) {
            foreach ($report[$section] as $metric => $value) {
                $rows[] = [ucfirst($section), str($metric)->replace('_', ' ')->title()->toString(), $value];
            }
        }

        foreach ($report['channels'] as $channel) {
            foreach (['conversations', 'incoming', 'outgoing', 'failed', 'leads'] as $metric) {
                $rows[] = [$channel['label'], str($metric)->title()->toString(), $channel[$metric]];
            }
        }

        return $rows;
    }

    private function conversationQuery(array $filters): Builder
    {
        return Conversation::query()
            ->forChannel($filters['channel'] ?? null)
            ->when($filters['assigned_to'] ?? null, fn (Builder $query, $id) => $query->where('assigned_to', $id))
            ->when($filters['account_id'] ?? null, fn (Builder $query, $id) => $query->where('account_id', $id))
            ->when($filters['date_from'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($date)));
    }

    private function messageQuery(array $filters): Builder
    {
        return ConversationMessage::query()
            ->forChannel($filters['channel'] ?? null)
            ->when($filters['assigned_to'] ?? null, fn (Builder $query, $id) => $query->whereHas('conversation', fn (Builder $conversation) => $conversation->where('assigned_to', $id)))
            ->when($filters['account_id'] ?? null, fn (Builder $query, $id) => $query->where('account_id', $id))
            ->when($filters['date_from'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($date)));
    }

    private function contactQuery(array $filters): Builder
    {
        return ChannelContact::query()
            ->forChannel($filters['channel'] ?? null)
            ->when($filters['assigned_to'] ?? null, fn (Builder $query, $id) => $query->whereHas('conversations', fn (Builder $conversation) => $conversation->where('assigned_to', $id)))
            ->when($filters['account_id'] ?? null, fn (Builder $query, $id) => $query->where('account_id', $id))
            ->when($filters['date_from'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($date)));
    }

    /**
     * Volume split by channel for the selected period, so the report answers
     * "which channel are our customers actually using" directly.
     */
    private function channelReport(array $filters): array
    {
        $conversations = $this->conversationQuery($filters)
            ->selectRaw('channel, count(*) as total')
            ->groupBy('channel')
            ->pluck('total', 'channel');

        $messages = $this->messageQuery($filters)
            ->selectRaw("
                channel,
                sum(case when direction = 'inbound' then 1 else 0 end) as incoming,
                sum(case when direction = 'outbound' then 1 else 0 end) as outgoing,
                sum(case when status = 'failed' then 1 else 0 end) as failed
            ")
            ->groupBy('channel')
            ->get()
            ->keyBy('channel');

        $leads = $this->contactQuery($filters)
            ->whereNotNull('crm_lead_id')
            ->selectRaw('channel, count(*) as total')
            ->groupBy('channel')
            ->pluck('total', 'channel');

        return array_map(fn (Channel $channel): array => [
            'channel' => $channel->value,
            'label' => $channel->label(),
            'conversations' => (int) ($conversations[$channel->value] ?? 0),
            'incoming' => (int) ($messages[$channel->value]->incoming ?? 0),
            'outgoing' => (int) ($messages[$channel->value]->outgoing ?? 0),
            'failed' => (int) ($messages[$channel->value]->failed ?? 0),
            'leads' => (int) ($leads[$channel->value] ?? 0),
        ], Channel::cases());
    }

    private function staffReport(array $filters): array
    {
        return ConversationMessage::query()
            ->with('sender:id,name')
            ->where('direction', 'outbound')
            ->whereNotNull('sent_by')
            ->when($filters['assigned_to'] ?? null, fn (Builder $query, $id) => $query->where('sent_by', $id))
            ->forChannel($filters['channel'] ?? null)
            ->when($filters['account_id'] ?? null, fn (Builder $query, $id) => $query->where('account_id', $id))
            ->when($filters['date_from'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn (Builder $query, $date) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($date)))
            ->selectRaw('sent_by, count(*) as replies')
            ->groupBy('sent_by')
            ->orderByDesc('replies')
            ->limit(20)
            ->get()
            ->map(fn (ConversationMessage $row) => ['user_id' => $row->sent_by, 'name' => $row->sender?->name, 'replies' => (int) $row->replies])
            ->all();
    }

    private function accountReport(array $filters): array
    {
        if (! empty($filters['assigned_to'])) {
            $conversations = $this->conversationQuery($filters)
                ->selectRaw('account_id, count(*) as conversations')
                ->groupBy('account_id')
                ->get()
                ->keyBy('account_id');
            $messages = $this->messageQuery($filters)
                ->selectRaw("account_id, sum(case when direction = 'inbound' then 1 else 0 end) as incoming, sum(case when direction = 'outbound' then 1 else 0 end) as outgoing, sum(case when status = 'failed' then 1 else 0 end) as failed")
                ->groupBy('account_id')
                ->get()
                ->keyBy('account_id');
            $accountIds = $conversations->keys()->merge($messages->keys())->unique()->values();

            return ChannelAccount::query()
                ->whereIn('id', $accountIds)
                ->get(['id', 'label', 'channel', 'is_active', 'is_verified', 'health_status'])
                ->map(fn (ChannelAccount $account): array => [
                    'id' => $account->id,
                    'name' => $account->label,
                    'channel' => $account->channel,
                    'status' => $account->status,
                    'conversations' => (int) ($conversations[$account->id]->conversations ?? 0),
                    'incoming' => (int) ($messages[$account->id]->incoming ?? 0),
                    'outgoing' => (int) ($messages[$account->id]->outgoing ?? 0),
                    'failed' => (int) ($messages[$account->id]->failed ?? 0),
                ])->all();
        }

        return ChannelAccount::query()
            ->forChannel($filters['channel'] ?? null)
            ->when($filters['account_id'] ?? null, fn (Builder $query, $id) => $query->whereKey($id))
            ->withCount([
                'conversations',
                'messages as incoming' => fn (Builder $query) => $query->where('direction', 'inbound'),
                'messages as outgoing' => fn (Builder $query) => $query->where('direction', 'outbound'),
                'messages as failed' => fn (Builder $query) => $query->where('status', 'failed'),
            ])
            ->get(['id', 'label', 'channel', 'is_active', 'is_verified', 'health_status'])
            ->map(fn (ChannelAccount $account) => [
                'id' => $account->id, 'name' => $account->label, 'channel' => $account->channel, 'status' => $account->status,
                'conversations' => (int) $account->conversations_count, 'incoming' => (int) $account->incoming,
                'outgoing' => (int) $account->outgoing, 'failed' => (int) $account->failed,
            ])->all();
    }

    private function automationReport(array $filters): array
    {
        if (! empty($filters['assigned_to'])) {
            return ['executed' => 0, 'successful' => 0, 'failed' => 0];
        }

        $query = ConversationAutomationLog::query()
            ->when($filters['date_from'] ?? null, fn (Builder $query, $date) => $query->where('executed_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn (Builder $query, $date) => $query->where('executed_at', '<=', TimezoneDateTime::endOfDay($date)));

        return [
            'executed' => (clone $query)->count(),
            'successful' => (clone $query)->where('status', 'success')->count(),
            'failed' => (clone $query)->where('status', 'failed')->count(),
        ];
    }
}
