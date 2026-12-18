<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Modules\Conversations\Channels\ChannelManager;
use Modules\Conversations\Channels\InstagramDriver;
use Modules\Conversations\Channels\MessengerDriver;
use Modules\Conversations\Channels\WhatsAppDriver;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ConversationMessage;
use Tests\TestCase;

/**
 * Covers the channel drivers in isolation: webhook payload shapes, signature
 * verification, send payloads and subscription checks, per channel.
 */
class ConversationsChannelDriverTest extends TestCase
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
    }

    public function test_each_channel_resolves_its_own_driver(): void
    {
        $manager = app(ChannelManager::class);

        $this->assertInstanceOf(WhatsAppDriver::class, $manager->driver('whatsapp'));
        $this->assertInstanceOf(MessengerDriver::class, $manager->driver('messenger'));
        $this->assertInstanceOf(InstagramDriver::class, $manager->driver('instagram'));
        $this->assertInstanceOf(MessengerDriver::class, $manager->forAccount($this->account('messenger', 'PAGE-1')));
    }

    public function test_unknown_channel_is_rejected(): void
    {
        $this->expectException(\RuntimeException::class);

        app(ChannelManager::class)->driver('telegram');
    }

    public function test_accounts_are_resolved_per_channel_and_never_across_channels(): void
    {
        $whatsapp = $this->account('whatsapp', 'WA-1');
        $messenger = $this->account('messenger', 'PAGE-1');
        $manager = app(ChannelManager::class);

        $waPayload = ['entry' => [['changes' => [['value' => ['metadata' => ['phone_number_id' => 'WA-1']]]]]]];
        $fbPayload = ['entry' => [['id' => 'PAGE-1']]];

        $this->assertSame($whatsapp->id, $manager->driver('whatsapp')->resolveAccount($waPayload)?->id);
        $this->assertSame($messenger->id, $manager->driver('messenger')->resolveAccount($fbPayload)?->id);

        // A Messenger payload must not resolve against a WhatsApp account.
        $this->assertNull($manager->driver('whatsapp')->resolveAccount($fbPayload));
        $this->assertNull($manager->driver('messenger')->resolveAccount($waPayload));
    }

    public function test_signature_verification_accepts_valid_and_rejects_tampered_bodies(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $driver = app(ChannelManager::class)->forAccount($account);
        $body = '{"entry":[]}';

        $this->assertTrue($driver->verifySignature($body, 'sha256=' . hash_hmac('sha256', $body, 'app-secret'), $account));
        $this->assertFalse($driver->verifySignature($body, 'sha256=deadbeef', $account));
        $this->assertFalse($driver->verifySignature($body, null, $account));
    }

    public function test_messenger_parses_customer_messages_echoes_and_postbacks(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $driver = app(ChannelManager::class)->forAccount($account);

        $entry = [
            'id' => 'PAGE-1',
            'messaging' => [
                [
                    'sender' => ['id' => 'PSID-1'], 'recipient' => ['id' => 'PAGE-1'],
                    'timestamp' => now()->getTimestampMs(),
                    'message' => ['mid' => 'm_1', 'text' => 'Hello'],
                ],
                [
                    'sender' => ['id' => 'PAGE-1'], 'recipient' => ['id' => 'PSID-1'],
                    'timestamp' => now()->getTimestampMs(),
                    'message' => ['mid' => 'm_2', 'is_echo' => true, 'text' => 'Replied from Page inbox'],
                ],
                [
                    'sender' => ['id' => 'PSID-1'], 'recipient' => ['id' => 'PAGE-1'],
                    'timestamp' => now()->getTimestampMs(),
                    'postback' => ['mid' => 'm_3', 'title' => 'Get Started', 'payload' => 'GET_STARTED'],
                ],
            ],
        ];

        $messages = $driver->parseInboundMessages($entry, $account);

        $this->assertCount(3, $messages);

        $this->assertSame('inbound', $messages[0]->direction);
        $this->assertSame('PSID-1', $messages[0]->conversationContactId());

        // An echo is ours, so the contact is the recipient rather than the sender.
        $this->assertSame('outbound', $messages[1]->direction);
        $this->assertTrue($messages[1]->isEcho());
        $this->assertSame('PSID-1', $messages[1]->conversationContactId());

        $this->assertSame('postback', $messages[2]->type);
        $this->assertSame('Get Started', $messages[2]->body);
    }

    public function test_messenger_parses_delivery_read_and_reaction_events(): void
    {
        $account = $this->account('messenger', 'PAGE-1');
        $driver = app(ChannelManager::class)->forAccount($account);

        $entry = [
            'id' => 'PAGE-1',
            'messaging' => [
                ['sender' => ['id' => 'PSID-1'], 'delivery' => ['mids' => ['m_1', 'm_2'], 'watermark' => now()->getTimestampMs()]],
                ['sender' => ['id' => 'PSID-1'], 'read' => ['mids' => ['m_1'], 'watermark' => now()->getTimestampMs()]],
                ['sender' => ['id' => 'PSID-1'], 'reaction' => ['mid' => 'm_1', 'emoji' => '❤️', 'action' => 'react']],
            ],
        ];

        $statuses = $driver->parseDeliveryStatuses($entry, $account);
        $reactions = $driver->parseReactions($entry, $account);

        $this->assertSame(['delivered', 'delivered', 'read'], array_map(fn ($status) => $status->state, $statuses));
        $this->assertCount(1, $reactions);
        $this->assertSame('❤️', $reactions[0]->emoji);
        $this->assertFalse($reactions[0]->removed);
    }

    public function test_messenger_tags_a_send_made_outside_the_window(): void
    {
        Http::fake(['*' => Http::response(['message_id' => 'mid.1'], 200)]);

        $account = $this->account('messenger', 'PAGE-1');
        app(ChannelManager::class)->forAccount($account)
            ->send($this->outboundMessage($account), $account, 'PSID-1', true);

        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request['messaging_type'] === 'MESSAGE_TAG' && $request['tag'] === 'HUMAN_AGENT');
    }

    public function test_messenger_sends_untagged_inside_the_window(): void
    {
        Http::fake(['*' => Http::response(['message_id' => 'mid.2'], 200)]);

        $account = $this->account('messenger', 'PAGE-1');
        app(ChannelManager::class)->forAccount($account)
            ->send($this->outboundMessage($account), $account, 'PSID-1', false);

        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request['messaging_type'] === 'RESPONSE' && ! isset($request['tag']));
    }

    public function test_messenger_send_reports_api_errors_instead_of_throwing(): void
    {
        Http::fake(['*' => Http::response(['error' => ['message' => 'Recipient unavailable']], 400)]);

        $account = $this->account('messenger', 'PAGE-1');
        $result = app(ChannelManager::class)->forAccount($account)->send($this->outboundMessage($account), $account, 'PSID-1');

        $this->assertFalse($result->success);
        $this->assertSame('Recipient unavailable', $result->error);
    }

    public function test_instagram_types_story_events_and_reads_the_handle(): void
    {
        Http::fake(['*' => Http::response(['name' => 'Karim', 'username' => 'karim_travels'], 200)]);

        $account = $this->account('instagram', 'IG-1');
        $driver = app(ChannelManager::class)->forAccount($account);

        $messages = $driver->parseInboundMessages([
            'id' => 'IG-1',
            'messaging' => [
                [
                    'sender' => ['id' => 'IGSID-1'], 'recipient' => ['id' => 'IG-1'],
                    'timestamp' => now()->getTimestampMs(),
                    'message' => ['mid' => 'ig_1', 'attachments' => [['type' => 'story_mention', 'payload' => ['url' => 'https://cdn.test/s.jpg']]]],
                ],
                [
                    'sender' => ['id' => 'IGSID-1'], 'recipient' => ['id' => 'IG-1'],
                    'timestamp' => now()->getTimestampMs(),
                    'message' => ['mid' => 'ig_2', 'text' => 'Nice!', 'reply_to' => ['story' => ['id' => 's1']]],
                ],
            ],
        ], $account);

        $this->assertSame('story_mention', $messages[0]->type);
        $this->assertSame('story_reply', $messages[1]->type);

        $profile = $driver->fetchProfile($account, 'IGSID-1');
        $this->assertSame('Karim', $profile?->name);
        $this->assertSame('@karim_travels', $profile?->username);
    }

    public function test_whatsapp_separates_reactions_from_messages(): void
    {
        $account = $this->account('whatsapp', 'WA-1');
        $driver = app(ChannelManager::class)->forAccount($account);

        $entry = ['changes' => [['value' => [
            'metadata' => ['phone_number_id' => 'WA-1'],
            'contacts' => [['wa_id' => '8801711111111', 'profile' => ['name' => 'Rahim']]],
            'messages' => [
                ['id' => 'wamid.1', 'from' => '8801711111111', 'type' => 'text', 'text' => ['body' => 'Hi']],
                ['id' => 'wamid.2', 'from' => '8801711111111', 'type' => 'reaction', 'reaction' => ['message_id' => 'wamid.1', 'emoji' => '👍']],
            ],
        ]]]];

        $messages = $driver->parseInboundMessages($entry, $account);
        $reactions = $driver->parseReactions($entry, $account);

        // The reaction must not also appear as a message in the transcript.
        $this->assertCount(1, $messages);
        $this->assertSame('Rahim', $messages[0]->senderName);
        $this->assertCount(1, $reactions);
        $this->assertSame('wamid.1', $reactions[0]->externalMessageId);
    }

    public function test_whatsapp_has_no_profile_lookup(): void
    {
        $account = $this->account('whatsapp', 'WA-1');

        $this->assertNull(app(ChannelManager::class)->forAccount($account)->fetchProfile($account, '8801711111111'));
    }

    public function test_webhook_subscription_check_passes_for_a_subscribed_page(): void
    {
        Http::fake(['*' => Http::response(['data' => [['id' => '1', 'subscribed_fields' => ['messages']]]], 200)]);

        $account = $this->account('messenger', 'PAGE-1');

        $this->assertTrue(app(ChannelManager::class)->forAccount($account)->verifyWebhookSubscription($account)['ok']);
    }

    public function test_webhook_subscription_check_fails_when_no_app_is_subscribed(): void
    {
        Http::fake(['*' => Http::response(['data' => []], 200)]);

        $account = $this->account('messenger', 'PAGE-1');
        $result = app(ChannelManager::class)->forAccount($account)->verifyWebhookSubscription($account);

        $this->assertFalse($result['ok']);
        $this->assertStringContainsString('No Meta app is subscribed', $result['message']);
    }

    public function test_webhook_subscription_check_names_the_missing_field(): void
    {
        Http::fake(['*' => Http::response(['data' => [['id' => '1', 'subscribed_fields' => ['story_insights']]]], 200)]);

        $account = $this->account('messenger', 'PAGE-1');
        $result = app(ChannelManager::class)->forAccount($account)->verifyWebhookSubscription($account);

        $this->assertFalse($result['ok']);
        $this->assertStringContainsString('messages', $result['message']);
    }

    public function test_whatsapp_subscription_check_requires_a_business_account_id(): void
    {
        $account = $this->account('whatsapp', 'WA-1');
        $account->update(['waba_id' => null]);

        $result = app(ChannelManager::class)->forAccount($account)->verifyWebhookSubscription($account);

        $this->assertFalse($result['ok']);
        $this->assertStringContainsString('WhatsApp Business Account ID', $result['message']);
    }

    private function account(string $channel, string $externalId): ChannelAccount
    {
        return ChannelAccount::create([
            'label' => ucfirst($channel) . ' account',
            'channel' => $channel,
            'external_id' => $externalId,
            'waba_id' => $channel === 'whatsapp' ? '9001' : null,
            'access_token' => 'token',
            'app_secret' => 'app-secret',
            'api_version' => 'v20.0',
            'status' => 'active',
        ]);
    }

    private function outboundMessage(ChannelAccount $account): ConversationMessage
    {
        return new ConversationMessage([
            'account_id' => $account->id,
            'channel' => $account->channel,
            'direction' => 'outbound',
            'type' => 'text',
            'body' => 'Following up on your enquiry',
            'status' => 'pending',
        ]);
    }
}
