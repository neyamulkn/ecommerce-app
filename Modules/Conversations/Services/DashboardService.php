<?php

namespace Modules\Conversations\Services;

use App\Support\TimezoneDateTime;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;

class DashboardService
{
    public function overview(?int $userId = null): array
    {
        $today = TimezoneDateTime::startOfDay();

        $conversationCounts = Conversation::query()
            ->selectRaw("
                count(*) as total,
                sum(case when status = 'open' then 1 else 0 end) as open,
                sum(case when status = 'pending' then 1 else 0 end) as pending,
                sum(case when status = 'closed' then 1 else 0 end) as closed,
                sum(case when assigned_to is null and assigned_team_id is null then 1 else 0 end) as unassigned,
                sum(unread_count) as unread_messages
            ")
            ->first();

        $assignedToMe = $userId
            ? Conversation::query()->where('assigned_to', $userId)->open()->count()
            : 0;

        return [
            'total_conversations' => (int) ($conversationCounts->total ?? 0),
            'open_conversations' => (int) ($conversationCounts->open ?? 0),
            'pending_conversations' => (int) ($conversationCounts->pending ?? 0),
            'closed_conversations' => (int) ($conversationCounts->closed ?? 0),
            'unassigned_conversations' => (int) ($conversationCounts->unassigned ?? 0),
            'unread_messages' => (int) ($conversationCounts->unread_messages ?? 0),
            'assigned_to_me' => $assignedToMe,
            'total_contacts' => ChannelContact::query()->count(),
            'total_crm_leads' => ChannelContact::query()->whereNotNull('crm_lead_id')->distinct('crm_lead_id')->count('crm_lead_id'),
            'today_incoming' => ConversationMessage::query()->where('direction', 'inbound')->where('created_at', '>=', $today)->count(),
            'today_outgoing' => ConversationMessage::query()->where('direction', 'outbound')->where('created_at', '>=', $today)->count(),
            'failed_messages' => ConversationMessage::query()->where('status', 'failed')->count(),
            'average_first_response_seconds' => $this->averageFirstResponseSeconds(),
            'channels' => $this->channelSummary($today),
            'accounts' => $this->accountSummary(),
            'staff' => $this->staffSummary(),
        ];
    }

    /**
     * Per-channel totals, so an operator can see at a glance whether one of
     * WhatsApp / Messenger / Instagram has stopped producing traffic.
     *
     * Channels with no account configured are still listed with zeroes, which
     * is what makes a mis-configured channel visible instead of invisible.
     */
    private function channelSummary(CarbonInterface $today): array
    {
        $conversations = Conversation::query()
            ->selectRaw("
                channel,
                count(*) as total,
                sum(case when status in ('open', 'pending') then 1 else 0 end) as active,
                sum(unread_count) as unread
            ")
            ->groupBy('channel')
            ->get()
            ->keyBy('channel');

        $messages = ConversationMessage::query()
            ->where('created_at', '>=', $today)
            ->selectRaw("
                channel,
                sum(case when direction = 'inbound' then 1 else 0 end) as incoming,
                sum(case when direction = 'outbound' then 1 else 0 end) as outgoing
            ")
            ->groupBy('channel')
            ->get()
            ->keyBy('channel');

        $failed = ConversationMessage::query()
            ->where('status', 'failed')
            ->selectRaw('channel, count(*) as total')
            ->groupBy('channel')
            ->pluck('total', 'channel');

        $accounts = ChannelAccount::query()
            ->selectRaw("
                channel,
                count(*) as total,
                sum(case when is_active = 1 and is_verified = 1 and health_status = 'healthy' then 1 else 0 end) as active
            ")
            ->groupBy('channel')
            ->get()
            ->keyBy('channel');

        return array_map(function (Channel $channel) use ($conversations, $messages, $failed, $accounts): array {
            $key = $channel->value;

            return [
                'channel' => $key,
                'label' => $channel->label(),
                'accounts' => (int) ($accounts[$key]->total ?? 0),
                'active_accounts' => (int) ($accounts[$key]->active ?? 0),
                'conversations' => (int) ($conversations[$key]->total ?? 0),
                'active_conversations' => (int) ($conversations[$key]->active ?? 0),
                'unread_messages' => (int) ($conversations[$key]->unread ?? 0),
                'today_incoming' => (int) ($messages[$key]->incoming ?? 0),
                'today_outgoing' => (int) ($messages[$key]->outgoing ?? 0),
                'failed_messages' => (int) ($failed[$key] ?? 0),
            ];
        }, Channel::cases());
    }

    private function accountSummary(): array
    {
        return ChannelAccount::query()
            ->withCount([
                'conversations',
                'messages',
                'messages as incoming_count' => fn ($query) => $query->where('direction', 'inbound'),
                'messages as outgoing_count' => fn ($query) => $query->where('direction', 'outbound'),
                'messages as failed_count' => fn ($query) => $query->where('status', 'failed'),
            ])
            ->get(['id', 'label', 'channel', 'is_active', 'is_verified', 'health_status'])
            ->map(fn (ChannelAccount $account): array => [
                'id' => $account->id,
                'label' => $account->label,
                'channel' => $account->channel,
                'status' => $account->status,
                'conversations' => $account->conversations_count,
                'messages' => $account->messages_count,
                'incoming' => (int) $account->incoming_count,
                'outgoing' => (int) $account->outgoing_count,
                'failed' => (int) $account->failed_count,
            ])
            ->values()
            ->all();
    }

    private function staffSummary(): array
    {
        $repliesByUser = ConversationMessage::query()
            ->whereNotNull('sent_by')
            ->where('direction', 'outbound')
            ->selectRaw('sent_by, count(*) as replies')
            ->groupBy('sent_by')
            ->pluck('replies', 'sent_by');

        $rows = Conversation::query()
            ->whereNotNull('assigned_to')
            ->select('assigned_to', DB::raw('count(*) as conversations'))
            ->groupBy('assigned_to')
            ->with('assignee:id,name')
            ->orderByDesc('conversations')
            ->limit(10)
            ->get()
            ->map(fn (Conversation $row): array => [
                'user_id' => $row->assigned_to,
                'name' => $row->assignee?->name,
                'conversations' => (int) $row->conversations,
                'replies' => (int) ($repliesByUser[$row->assigned_to] ?? 0),
            ])
            ->values()
            ->all();

        return $rows;
    }

    private function averageFirstResponseSeconds(): int
    {
        $firstInbound = ConversationMessage::query()
            ->selectRaw('conversation_id, min(created_at) as first_inbound_at')
            ->where('direction', 'inbound')
            ->groupBy('conversation_id');
        $firstOutbound = ConversationMessage::query()
            ->selectRaw('conversation_id, min(created_at) as first_outbound_at')
            ->where('direction', 'outbound')
            ->groupBy('conversation_id');

        $average = DB::query()
            ->fromSub($firstInbound, 'inbound')
            ->joinSub($firstOutbound, 'outbound', 'outbound.conversation_id', '=', 'inbound.conversation_id')
            ->whereColumn('outbound.first_outbound_at', '>=', 'inbound.first_inbound_at')
            ->selectRaw('avg(timestampdiff(second, inbound.first_inbound_at, outbound.first_outbound_at)) as average_seconds')
            ->value('average_seconds');

        return max(0, (int) round((float) $average));
    }
}
