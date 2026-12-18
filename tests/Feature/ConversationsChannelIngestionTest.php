<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\ChannelTemplate;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Services\ConversationService;
use Modules\Conversations\Services\MessageService;
use Modules\Conversations\Services\WebhookService;
use RuntimeException;
use Tests\TestCase;

/**
 * Covers the full ingest pipeline for the non-WhatsApp channels: a webhook
 * entry becoming a contact, conversation and message, plus the messaging
 * window rules that decide whether an agent may reply.
 */
class ConversationsChannelIngestionTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/Conversations/Database/Migrations',
            '--realpath' => false,
        ]);

        Event::fake();
        Http::fake(['*' => Http::response(['name' => 'Rahim Uddin', 'profile_pic' => 'https://cdn.test/a.jpg'], 200)]);
    }

    public function test_messenger_message_creates_contact_conversation_and_message(): void
    {
        $account = $this->account('messenger', 'PAGE-1');

        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Is the Dubai package available?'));

        $contact = ChannelContact::firstWhere('external_id', 'PSID-1');
        $conversation = Conversation::firstWhere('account_id', $account->id);
        $message = ConversationMessage::firstWhere('external_message_id', 'm_1');

        $this->assertNotNull($contact);
        $this->assertSame('messenger', $contact->channel);
        $this->assertNull($contact->phone, 'Messenger contacts have no phone number.');

        $this->assertSame('messenger', $conversation->channel);
        $this->assertSame('open', $conversation->status);
        $this->assertSame(1, $conversation->unread_count);

        $this->assertSame('inbound', $message->direction);
        $this->assertSame($conversation->id, $message->conversation_id);
    }

    public function test_contact_profile_is_fetched_once_and_reused(): void
    {
        $account = $this->account('messenger', 'PAGE-1');

        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Hello'));
        $contact = ChannelContact::firstWhere('external_id', 'PSID-1');

        $this->assertSame('Rahim Uddin', $contact->name);
        $this->assertSame('https://cdn.test/a.jpg', $contact->avatar_url);
        $this->assertNotNull($contact->profile_synced_at);

        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_2', 'Still there?'));

        // The second message must not trigger another profile lookup.
        Http::assertSentCount(1);
    }

    public function test_agent_echo_is_stored_as_outbound_without_raising_unread(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Hello'));

        $this->ingest($account, [
            'sender' => ['id' => 'PAGE-1'], 'recipient' => ['id' => 'PSID-1'],
            'timestamp' => now()->getTimestampMs(),
            'message' => ['mid' => 'm_echo', 'is_echo' => true, 'text' => 'Yes, sending details.'],
        ]);

        $conversation = Conversation::firstWhere('account_id', $account->id);
        $echo = ConversationMessage::firstWhere('external_message_id', 'm_echo');

        $this->assertSame('outbound', $echo->direction);
        $this->assertSame($conversation->id, $echo->conversation_id);
        $this->assertSame(1, $conversation->unread_count, 'Our own reply must not look unread.');
        $this->assertSame('pending', $conversation->status);
    }

    public function test_repeated_delivery_of_the_same_message_is_ignored(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $event = $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Hello');

        $this->ingest($account, $event);
        $this->ingest($account, $event);

        $this->assertSame(1, ConversationMessage::where('external_message_id', 'm_1')->count());
        $this->assertSame(1, Conversation::firstWhere('account_id', $account->id)->unread_count);
    }

    public function test_reactions_and_delivery_receipts_update_the_original_message(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $this->ingest($account, [
            'sender' => ['id' => 'PAGE-1'], 'recipient' => ['id' => 'PSID-1'],
            'timestamp' => now()->getTimestampMs(),
            'message' => ['mid' => 'm_out', 'is_echo' => true, 'text' => 'Here are the details'],
        ]);

        $this->ingest($account, ['sender' => ['id' => 'PSID-1'], 'delivery' => ['mids' => ['m_out'], 'watermark' => now()->getTimestampMs()]]);
        $this->ingest($account, ['sender' => ['id' => 'PSID-1'], 'reaction' => ['mid' => 'm_out', 'emoji' => '❤️', 'action' => 'react']]);

        $message = ConversationMessage::firstWhere('external_message_id', 'm_out');
        $this->assertSame('delivered', $message->status);
        $this->assertSame('❤️', $message->reaction);

        $this->ingest($account, ['sender' => ['id' => 'PSID-1'], 'reaction' => ['mid' => 'm_out', 'action' => 'unreact']]);
        $this->assertNull($message->refresh()->reaction);
    }

    public function test_a_reply_is_linked_to_the_message_it_answers(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $this->ingest($account, [
            'sender' => ['id' => 'PAGE-1'], 'recipient' => ['id' => 'PSID-1'],
            'timestamp' => now()->getTimestampMs(),
            'message' => ['mid' => 'm_out', 'is_echo' => true, 'text' => 'Details attached'],
        ]);

        $this->ingest($account, [
            'sender' => ['id' => 'PSID-1'], 'recipient' => ['id' => 'PAGE-1'],
            'timestamp' => now()->getTimestampMs(),
            'message' => ['mid' => 'm_reply', 'text' => 'Thanks!', 'reply_to' => ['mid' => 'm_out']],
        ]);

        $original = ConversationMessage::firstWhere('external_message_id', 'm_out');
        $reply = ConversationMessage::firstWhere('external_message_id', 'm_reply');

        $this->assertSame($original->id, $reply->reply_to_message_id);
    }

    public function test_messenger_allows_a_human_agent_reply_past_the_24_hour_window(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Hello'));
        $conversation = Conversation::firstWhere('account_id', $account->id);
        $messages = app(MessageService::class);

        $this->assertTrue($messages->canReplyFreeform($conversation), 'Inside the window a reply is always allowed.');

        $this->ageConversation($conversation, 3);
        $this->assertTrue($messages->canReplyFreeform($conversation->refresh()), 'The human-agent tag keeps Messenger open for 7 days.');

        $this->ageConversation($conversation, 9);
        $this->assertFalse($messages->canReplyFreeform($conversation->refresh()), 'Past 7 days even the tag expires.');
    }

    public function test_whatsapp_requires_a_template_once_the_window_closes(): void
    {
        $account = $this->account('whatsapp', 'WA-1');
        $contact = ChannelContact::create(['account_id' => $account->id, 'channel' => 'whatsapp', 'external_id' => '8801711111111', 'phone' => '+8801711111111']);
        $conversation = Conversation::create(['account_id' => $account->id, 'channel' => 'whatsapp', 'contact_id' => $contact->id, 'status' => 'open']);
        ConversationMessage::create([
            'conversation_id' => $conversation->id, 'account_id' => $account->id, 'channel' => 'whatsapp',
            'direction' => 'inbound', 'type' => 'text', 'body' => 'Hi', 'status' => 'delivered',
            'created_at' => now()->subDays(2),
        ]);
        $this->ageConversation($conversation, 2);

        $this->assertFalse(app(MessageService::class)->canReplyFreeform($conversation->refresh()));

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/template/');
        app(MessageService::class)->sendText($conversation, 'Late reply');
    }

    public function test_templates_are_rejected_on_channels_that_do_not_support_them(): void
    {
        $account = $this->account('instagram', 'IG-1');
        $contact = ChannelContact::create(['account_id' => $account->id, 'channel' => 'instagram', 'external_id' => 'IGSID-1']);
        $conversation = Conversation::create(['account_id' => $account->id, 'channel' => 'instagram', 'contact_id' => $contact->id, 'status' => 'open']);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessageMatches('/does not support template messages/');

        app(MessageService::class)->sendTemplate($conversation, new ChannelTemplate([
            'name' => 'welcome', 'language' => 'en_US', 'body' => 'Hello',
        ]));
    }

    public function test_opening_a_conversation_sends_a_read_receipt(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Hello'));
        $conversation = Conversation::firstWhere('account_id', $account->id);

        Http::fake(['*' => Http::response(['recipient_id' => 'PSID-1'], 200)]);
        app(ConversationService::class)->markRead($conversation);

        $this->assertSame(0, $conversation->refresh()->unread_count);
        Http::assertSent(fn ($request) => ($request['sender_action'] ?? null) === 'mark_seen');
    }

    public function test_ingestion_is_skipped_while_the_module_is_switched_off(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $this->moduleSettings(['general' => ['enabled' => false]]);

        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Hello'));

        $this->assertSame(0, ConversationMessage::count());
        $this->assertSame(0, Conversation::count());
    }

    public function test_ingestion_runs_while_the_module_is_switched_on(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $this->moduleSettings(['general' => ['enabled' => true]]);

        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Hello'));

        $this->assertSame(1, ConversationMessage::count());
    }

    public function test_contacts_are_not_created_when_auto_create_is_off(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $this->moduleSettings(['inbox' => ['auto_create_contact' => false]]);

        $this->ingest($account, $this->textEvent('PSID-1', 'PAGE-1', 'm_1', 'Hello'));

        $this->assertSame(0, ChannelContact::count());
        $this->assertSame(0, ConversationMessage::count());
    }

    /**
     * The module's settings live on its installed_packages row, which the test
     * migrations do not create — so a test that needs a setting must put the
     * row there itself.
     */
    private function moduleSettings(array $settings): void
    {
        InstalledPackage::updateOrCreate(
            ['slug' => 'conversations'],
            [
                'name' => 'Conversations',
                'version' => '1.0.0',
                'status' => InstalledPackage::STATUS_ENABLED,
                'source' => 'local',
                'settings' => $settings,
            ]
        );
    }

    private function ingest(ChannelAccount $account, array $messagingEvent): void
    {
        app(WebhookService::class)->handleEntry([
            'id' => $account->external_id,
            'messaging' => [$messagingEvent],
        ], $account);
    }

    private function textEvent(string $senderId, string $recipientId, string $mid, string $text): array
    {
        return [
            'sender' => ['id' => $senderId],
            'recipient' => ['id' => $recipientId],
            'timestamp' => now()->getTimestampMs(),
            'message' => ['mid' => $mid, 'text' => $text],
        ];
    }

    /**
     * Push every inbound message back by N days and close the freeform window,
     * which is what the passage of time would otherwise do.
     */
    private function ageConversation(Conversation $conversation, int $days): void
    {
        $conversation->messages()->where('direction', 'inbound')->update(['created_at' => now()->subDays($days)]);
        $conversation->update(['is_within_24h_window' => false, 'window_expires_at' => now()->subDays($days - 1)]);
    }

    private function account(string $channel, string $externalId): ChannelAccount
    {
        return ChannelAccount::create([
            'label' => ucfirst($channel).' account',
            'channel' => $channel,
            'external_id' => $externalId,
            'waba_id' => $channel === 'whatsapp' ? '9001' : null,
            'access_token' => 'token',
            'app_secret' => 'app-secret',
            'api_version' => 'v20.0',
            'status' => 'active',
        ]);
    }
}
