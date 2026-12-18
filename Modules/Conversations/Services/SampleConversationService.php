<?php

namespace Modules\Conversations\Services;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\InboxContact;
use App\Models\InboxItem;
use App\Models\InboxMessage;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Conversations\Channels\Data\InboundMessage;
use Modules\Conversations\Channels\SampleDriver;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;

/**
 * Imports and removes demo conversations so the whole Inbox can be tried
 * without connecting a real Meta account.
 *
 * Each sample message is pushed through WebhookService::ingest(), so the
 * import exercises the real pipeline; the accounts use the sandbox driver, so
 * staff replies are simulated locally instead of reaching Meta.
 */
class SampleConversationService
{
    private const EXTERNAL_PREFIX = 'sample.';

    public function __construct(
        private readonly WebhookService $webhooks,
        private readonly ConversationInboxBridge $inbox,
        private readonly WorkspaceContext $workspace,
    ) {}

    public function summary(): array
    {
        $accountIds = $this->accounts()->pluck('id');

        return [
            'accounts' => $accountIds->count(),
            'conversations' => Conversation::query()->whereIn('account_id', $accountIds)->count(),
            'messages' => ConversationMessage::query()->whereIn('account_id', $accountIds)->count(),
        ];
    }

    /**
     * Re-importing first removes the previous sample set, so the result is
     * always the same fresh, predictable data.
     */
    public function import(?int $userId = null): array
    {
        $this->clear();

        foreach ($this->scenarios() as $scenario) {
            $account = $this->account(Channel::from($scenario['channel']), $userId);
            $this->importScenario($account, $scenario, $userId);
        }

        return $this->summary();
    }

    public function clear(): array
    {
        $accounts = $this->accounts()->withTrashed()->get();
        $accountIds = $accounts->pluck('id');

        DB::transaction(function () use ($accountIds, $accounts): void {
            $contacts = ChannelContact::query()->whereIn('account_id', $accountIds);
            $inboxContactIds = (clone $contacts)->whereNotNull('inbox_contact_id')->pluck('inbox_contact_id');
            $inboxItemIds = Conversation::query()->whereIn('account_id', $accountIds)->whereNotNull('inbox_item_id')->pluck('inbox_item_id');

            InboxItem::withTrashed()->whereIn('id', $inboxItemIds)->forceDelete();

            // Contacts, conversations and messages cascade from the account.
            $accounts->each->forceDelete();

            InboxContact::query()
                ->whereIn('id', $inboxContactIds)
                ->whereDoesntHave('items')
                ->delete();
        });

        return $this->summary();
    }

    private function accounts()
    {
        return ChannelAccount::query()
            ->where('workspace_key', $this->workspace->key())
            ->where('provider', SampleDriver::PROVIDER);
    }

    private function account(Channel $channel, ?int $userId): ChannelAccount
    {
        return $this->accounts()->where('channel', $channel->value)->first()
            ?? ChannelAccount::create([
                'workspace_key' => $this->workspace->key(),
                'label' => '[Sample] '.$channel->label(),
                'channel' => $channel->value,
                'provider' => SampleDriver::PROVIDER,
                'external_id' => self::EXTERNAL_PREFIX.$channel->value,
                'display_phone_number' => $channel === Channel::WhatsApp ? '+880 1700-000000' : null,
                'status' => 'active',
                'webhook_status' => 'verified',
                'is_default' => false,
                'created_by' => $userId,
                'updated_by' => $userId,
            ]);
    }

    private function importScenario(ChannelAccount $account, array $scenario, ?int $userId): void
    {
        $contactId = self::EXTERNAL_PREFIX.$scenario['key'];
        $startedAt = now()->subMinutes($scenario['started_minutes_ago']);

        foreach ($scenario['messages'] as $index => [$offsetMinutes, $direction, $body]) {
            $sentAt = $startedAt->copy()->addMinutes($offsetMinutes);
            $externalId = $contactId.'.'.$index;
            $isComment = $direction === 'comment';

            $this->webhooks->ingest(new InboundMessage(
                externalId: $externalId,
                senderId: $direction === 'out' ? $account->external_id : $contactId,
                senderName: $scenario['name'],
                type: $isComment ? 'comment' : 'text',
                body: $body,
                mediaPayload: [],
                sentAt: $sentAt,
                raw: ['sample' => true],
                senderPhone: $scenario['phone'] ?? null,
                replyToExternalId: isset($scenario['reply_to'][$index]) ? $contactId.'.'.$scenario['reply_to'][$index] : null,
                direction: $direction === 'out' ? 'outbound' : 'inbound',
                contactId: $contactId,
                sourceCommentId: $isComment ? $externalId.'.comment' : null,
            ), $account);

            $this->backdate($externalId, $sentAt, $direction === 'out' ? $userId : null);
        }

        $this->finalise($account, $contactId, $scenario, $startedAt);
    }

    /**
     * The pipeline stamps records with "now"; move them to the scenario time
     * so the timeline, 24-hour window and reports look realistic.
     */
    private function backdate(string $externalId, Carbon $sentAt, ?int $staffId): void
    {
        $message = ConversationMessage::query()->where('external_message_id', $externalId)->first();

        if (! $message) {
            return;
        }

        ConversationMessage::query()->whereKey($message->id)->update([
            'created_at' => $sentAt,
            'updated_at' => $sentAt,
            ...($message->direction === 'outbound' ? ['sent_by' => $staffId, 'sent_at' => $sentAt, 'delivered_at' => $sentAt] : []),
        ]);

        if ($message->inbox_message_id) {
            InboxMessage::query()->whereKey($message->inbox_message_id)->update([
                'created_at' => $sentAt,
                'updated_at' => $sentAt,
            ]);
        }
    }

    private function finalise(ChannelAccount $account, string $contactId, array $scenario, Carbon $startedAt): void
    {
        $contact = ChannelContact::query()->where('account_id', $account->id)->where('external_id', $contactId)->first();
        $conversation = $contact
            ? Conversation::query()->where('account_id', $account->id)->where('contact_id', $contact->id)->first()
            : null;

        if (! $conversation) {
            return;
        }

        // Only customer messages after the last staff reply are still unread.
        $lastReplyIndex = max(array_keys(array_filter($scenario['messages'], fn (array $message) => $message[1] === 'out')) ?: [-1]);
        $unread = ($scenario['status'] ?? null) === 'closed'
            ? 0
            : count(array_slice($scenario['messages'], $lastReplyIndex + 1));

        Conversation::query()->whereKey($conversation->id)->update(array_filter([
            'created_at' => $startedAt,
            'unread_count' => $unread,
            'priority' => $scenario['priority'] ?? null,
            'status' => $scenario['status'] ?? null,
            'labels' => isset($scenario['labels']) ? json_encode($scenario['labels']) : null,
        ], fn ($value) => $value !== null));

        if ($contact->username === null && isset($scenario['username'])) {
            $contact->update(['username' => $scenario['username']]);
        }

        if ($conversation->inbox_item_id) {
            $this->inbox->syncConversation($conversation->refresh());
            InboxItem::query()->whereKey($conversation->inbox_item_id)->update(['created_at' => $startedAt]);
        }
    }

    /**
     * Online-store conversations covering every Inbox state worth testing:
     * open/unread, pending on staff, closed, outside the 24-hour window,
     * inside the Messenger 7-day human-agent window, replies and comments.
     *
     * Messages are [minutes after start, in|out|comment, body].
     */
    private function scenarios(): array
    {
        return [
            [
                'key' => 'wa.rahim', 'channel' => 'whatsapp', 'name' => 'Rahim Uddin', 'phone' => '+8801711000001',
                'started_minutes_ago' => 45, 'priority' => 'high', 'labels' => ['Order'],
                'messages' => [
                    [0, 'in', 'Assalamu alaikum. Is the 1.5 ton inverter AC available for delivery in Dhaka this week?'],
                    [3, 'out', 'Walaikum assalam! Yes, it is in stock. Do you also need installation, and which area should we deliver to?'],
                    [6, 'in', 'Yes, installation please. Delivery to Mirpur 10.'],
                    [12, 'out', 'The AC is BDT 68,500 including installation and delivery. Shall I place the order for you?'],
                    [40, 'in', 'Yes, please. Can I pay half now and the rest on delivery?'],
                ],
            ],
            [
                'key' => 'wa.nusrat', 'channel' => 'whatsapp', 'name' => 'Nusrat Jahan', 'phone' => '+8801811000002',
                'started_minutes_ago' => 20,
                'messages' => [
                    [0, 'in', 'Hello, what is your return policy if the shoes do not fit?'],
                    [2, 'in', 'I want to order two pairs for my kids.'],
                ],
            ],
            [
                'key' => 'wa.karim', 'channel' => 'whatsapp', 'name' => 'Karim Hossain', 'phone' => '+8801911000003',
                'started_minutes_ago' => 60 * 72, 'labels' => ['Payment'],
                'messages' => [
                    [0, 'in', 'I sent the payment for order ORD-10482 by bKash. Please confirm.'],
                    [15, 'out', 'Thank you! Could you share the bKash transaction ID?'],
                    [30, 'in', 'TrxID 9KX72LMQ1A'],
                    [32, 'in', 'Please send the invoice and tracking number when it ships.'],
                ],
                // Last inbound is 3 days old: freeform replies are blocked, only a template can re-open it.
            ],
            [
                'key' => 'wa.farhana', 'channel' => 'whatsapp', 'name' => 'Farhana Akter', 'phone' => '+8801611000004',
                'started_minutes_ago' => 60 * 26, 'status' => 'closed',
                'messages' => [
                    [0, 'in', 'Is the 3-piece cotton bedsheet set still available?'],
                    [10, 'out', 'Yes! BDT 2,490 with free delivery inside Dhaka. Shall I place the order?'],
                    [25, 'in', 'Ordered already through your website, thanks!'],
                    [27, 'out', 'Wonderful, enjoy your purchase!'],
                ],
            ],
            [
                'key' => 'ms.sarah', 'channel' => 'messenger', 'name' => 'Sarah Ahmed',
                'started_minutes_ago' => 15, 'reply_to' => [3 => 1],
                'messages' => [
                    [0, 'in', 'Hi! Do you have any deals on smartwatches this week?'],
                    [4, 'out', 'Hi Sarah! Which budget range and strap colour are you looking for?'],
                    [7, 'in', 'Under BDT 8,000, black or navy.'],
                    [10, 'in', 'Free delivery would be great.'],
                ],
            ],
            [
                'key' => 'ms.tanvir', 'channel' => 'messenger', 'name' => 'Tanvir Rahman',
                'started_minutes_ago' => 60 * 50,
                'messages' => [
                    [0, 'in', 'Can I change the delivery address on my order?'],
                    [20, 'out', 'Sure, please share your order number and the new address.'],
                    [45, 'in', 'Order ORD-10517, new address House 9, Road 3, Banani.'],
                ],
                // Outside 24h but inside the 7-day human-agent window.
            ],
            [
                'key' => 'ig.mitu', 'channel' => 'instagram', 'name' => 'Mitu Sultana', 'username' => 'style_with_mitu',
                'started_minutes_ago' => 30,
                'messages' => [
                    [0, 'in', 'Loved your new handbag reel! What is the price of the tan tote?'],
                    [5, 'out', 'Thank you! The leather tote is BDT 4,250, and the matching wallet is BDT 1,150.'],
                    [9, 'in', 'Does it include delivery outside Dhaka?'],
                ],
            ],
            [
                'key' => 'ig.arif', 'channel' => 'instagram', 'name' => 'Arif Chowdhury', 'username' => 'arif.shops',
                'started_minutes_ago' => 8,
                'messages' => [
                    [0, 'comment', 'How much is the wholesale price for 5 units of this backpack?'],
                ],
            ],
        ];
    }
}
