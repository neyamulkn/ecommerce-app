<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Services\MetaConnectService;
use RuntimeException;
use Tests\TestCase;

/**
 * "Connect with Facebook": one login turns into ready-to-use WhatsApp,
 * Messenger and Instagram accounts without any token reaching the browser.
 */
class ConversationsMetaConnectTest extends TestCase
{
    use RefreshDatabase;

    private const SECRET = '0123456789abcdef0123456789abcdef';

    private int $userId;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/Conversations/Database/Migrations',
            '--realpath' => false,
        ]);

        $this->userId = User::factory()->create()->id;

        InstalledPackage::updateOrCreate(['slug' => 'conversations'], [
            'name' => 'Conversations',
            'version' => '1.0.0',
            'status' => InstalledPackage::STATUS_ENABLED,
            'source' => 'local',
            'settings' => ['meta_app' => [
                'app_id' => '111',
                'config_id' => '222',
                'app_secret' => Crypt::encryptString(self::SECRET),
            ]],
        ]);

        Http::fake([
            '*/oauth/access_token*' => Http::response(['access_token' => 'EAA-system-token']),
            '*/debug_token*' => Http::response(['data' => [
                'is_valid' => true,
                'type' => 'SYSTEM_USER',
                'expires_at' => 0,
                'granular_scopes' => [['scope' => 'whatsapp_business_management', 'target_ids' => ['900']]],
            ]]),
            '*/900/phone_numbers*' => Http::response(['data' => [[
                'id' => '555', 'display_phone_number' => '+880 1540-403491', 'verified_name' => 'Neuronbd', 'status' => 'CONNECTED',
            ]]]),
            '*/me/accounts*' => Http::response(['data' => [[
                'id' => '700', 'name' => 'Neuron Page', 'access_token' => 'EAA-page-token',
                'instagram_business_account' => ['id' => '800', 'username' => 'neuronbd'],
            ]]]),
            '*' => Http::response(['success' => true, 'data' => []]),
        ]);
    }

    public function test_discovery_lists_assets_without_exposing_tokens(): void
    {
        $result = app(MetaConnectService::class)->discover('login-code', $this->userId);

        $this->assertSame('555', $result['assets']['whatsapp'][0]['id']);
        $this->assertSame('700', $result['assets']['messenger'][0]['id']);
        $this->assertSame('neuronbd', $result['assets']['instagram'][0]['username']);
        $this->assertStringNotContainsString('EAA', json_encode($result));
    }

    public function test_connect_creates_accounts_and_subscribes_webhooks(): void
    {
        $service = app(MetaConnectService::class);
        $session = $service->discover('login-code', $this->userId)['session'];

        $service->connect($session, $this->userId, ["whatsapp" => ["555"], "messenger" => ["700"], "instagram" => ["800"]]);

        $whatsapp = ChannelAccount::firstWhere(['channel' => 'whatsapp', 'external_id' => '555']);
        $messenger = ChannelAccount::firstWhere(['channel' => 'messenger', 'external_id' => '700']);
        $instagram = ChannelAccount::firstWhere(['channel' => 'instagram', 'external_id' => '800']);

        $this->assertSame('900', $whatsapp->waba_id);
        $this->assertSame('EAA-system-token', $whatsapp->access_token);
        $this->assertSame(self::SECRET, $whatsapp->app_secret);
        $this->assertSame('EAA-page-token', $messenger->access_token);
        $this->assertSame('700', $instagram->waba_id, 'Instagram keeps its Page id for the subscription.');

        Http::assertSent(fn (Request $request) => $request->method() === 'POST' && str_ends_with($request->url(), '/900/subscribed_apps'));
        // Messenger and Instagram share one Page subscription.
        $this->assertCount(1, Http::recorded(
            fn (Request $request) => $request->method() === 'POST' && str_ends_with($request->url(), '/700/subscribed_apps')
        ));
    }

    public function test_reconnecting_refreshes_the_existing_account(): void
    {
        $service = app(MetaConnectService::class);

        $service->connect($service->discover('code-1', $this->userId)['session'], $this->userId, ['messenger' => ['700']]);
        $service->connect($service->discover('code-2', $this->userId)['session'], $this->userId, ['messenger' => ['700']]);

        $this->assertSame(1, ChannelAccount::where('channel', 'messenger')->count());
    }

    public function test_a_session_belongs_to_the_user_who_started_it(): void
    {
        $service = app(MetaConnectService::class);
        $session = $service->discover('login-code', $this->userId)['session'];

        $this->expectException(RuntimeException::class);

        $service->connect($session, $this->userId + 1, ['messenger' => ['700']]);
    }
}
