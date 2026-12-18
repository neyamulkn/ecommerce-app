<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Bus;
use Modules\Conversations\Http\Controllers\WebhookController;
use Modules\Conversations\Jobs\ProcessWebhookEventJob;
use Modules\Conversations\Models\ChannelAccount;
use Tests\TestCase;

class ConversationsWebhookSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/Conversations/Database/Migrations',
            '--realpath' => false,
        ]);

        Bus::fake();
        InstalledPackage::query()->updateOrCreate(
            ['slug' => 'conversations'],
            [
                'name' => 'Conversations',
                'status' => InstalledPackage::STATUS_ENABLED,
            ],
        );
    }

    public function test_incoming_webhooks_always_require_a_valid_meta_signature(): void
    {
        $account = ChannelAccount::create([
            'label' => 'Secure Account',
            'channel' => 'whatsapp',
            'external_id' => '123456789012345',
            'access_token' => 'test-token',
            'app_secret' => 'meta-app-secret',
            'status' => 'active',
        ]);
        $payload = json_encode([
            'entry' => [[
                'changes' => [[
                    'value' => [
                        'metadata' => ['phone_number_id' => $account->external_id],
                    ],
                ]],
            ]],
        ], JSON_THROW_ON_ERROR);

        $controller = app(WebhookController::class);
        $unsignedResponse = $controller->receive(Request::create(
            '/api/v1/conversations/webhook/whatsapp',
            'POST',
            server: ['CONTENT_TYPE' => 'application/json'],
            content: $payload,
        ));

        $this->assertSame(403, $unsignedResponse->getStatusCode());

        Bus::assertNotDispatched(ProcessWebhookEventJob::class);

        $signature = 'sha256='.hash_hmac('sha256', $payload, 'meta-app-secret');

        $signedResponse = $controller->receive(Request::create(
            '/api/v1/conversations/webhook/whatsapp',
            'POST',
            server: [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_HUB_SIGNATURE_256' => $signature,
            ],
            content: $payload,
        ));

        $this->assertSame(200, $signedResponse->getStatusCode());
        $this->assertSame('EVENT_RECEIVED', $signedResponse->getContent());

        Bus::assertDispatched(ProcessWebhookEventJob::class);
    }

    public function test_a_payload_from_another_meta_product_is_acknowledged_but_not_processed(): void
    {
        Bus::fake();

        $account = ChannelAccount::create([
            'label' => 'Page',
            'channel' => 'messenger',
            'external_id' => '778899',
            'access_token' => 'token',
            'app_secret' => 'meta-app-secret',
            'api_version' => 'v20.0',
            'status' => 'active',
        ]);

        // An Instagram payload delivered to the Messenger callback URL: the
        // account id happens to match, but the product does not.
        $payload = json_encode([
            'object' => 'instagram',
            'entry' => [[
                'id' => $account->external_id,
                'messaging' => [[
                    'sender' => ['id' => 'IGSID-1'],
                    'recipient' => ['id' => $account->external_id],
                    'message' => ['mid' => 'ig_stray', 'text' => 'Hello'],
                ]],
            ]],
        ], JSON_THROW_ON_ERROR);

        $response = app(WebhookController::class)->receive(Request::create(
            '/api/v1/conversations/webhook/messenger',
            'POST',
            server: [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_HUB_SIGNATURE_256' => 'sha256='.hash_hmac('sha256', $payload, 'meta-app-secret'),
            ],
            content: $payload,
        ), 'messenger');

        // Meta retries anything that is not a 200, so it must still be acked.
        $this->assertSame(200, $response->getStatusCode());
        Bus::assertNotDispatched(ProcessWebhookEventJob::class);
    }

    public function test_an_unknown_channel_in_the_url_is_not_routed_to_a_driver(): void
    {
        Bus::fake();

        $response = app(WebhookController::class)->receive(Request::create(
            '/api/v1/conversations/webhook/telegram',
            'POST',
            server: ['CONTENT_TYPE' => 'application/json'],
            content: '{"object":"page","entry":[]}',
        ), 'telegram');

        $this->assertSame(404, $response->getStatusCode());
        Bus::assertNotDispatched(ProcessWebhookEventJob::class);
    }
}
