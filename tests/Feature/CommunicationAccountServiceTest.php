<?php

namespace Tests\Feature;

use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\User;
use App\Services\CommunicationAccountService;
use App\Services\NotificationSettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CommunicationAccountServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_first_active_account_becomes_both_defaults_and_secret_is_encrypted(): void
    {
        $user = User::factory()->create();
        $account = app(CommunicationAccountService::class)->save($this->emailData('Primary'), null, $user->id);

        $this->assertTrue($account->is_default_transactional);
        $this->assertTrue($account->is_default_marketing);
        $this->assertSame('secret', $account->encrypted_credentials['password']);
        $this->assertStringNotContainsString('secret', (string) $account->getRawOriginal('encrypted_credentials'));
        $this->assertTrue(app(NotificationSettingsService::class)->isChannelConfigured('email'));
    }

    public function test_legacy_single_provider_settings_are_not_exposed_or_used(): void
    {
        $settings = app(NotificationSettingsService::class);

        $this->assertArrayNotHasKey('email', $settings->all());
        $this->assertArrayNotHasKey('sms', $settings->all());
        $this->assertArrayNotHasKey('whatsapp', $settings->all());
        $this->assertFalse($settings->isChannelConfigured('email'));
    }

    public function test_transactional_and_marketing_defaults_can_be_different(): void
    {
        $user = User::factory()->create();
        $service = app(CommunicationAccountService::class);
        $primary = $service->save($this->emailData('Primary'), null, $user->id);
        $marketing = $service->save($this->emailData('Campaign Pool'), null, $user->id);

        $service->makeDefault($marketing, 'marketing');

        $this->assertTrue($primary->refresh()->is_default_transactional);
        $this->assertFalse($primary->is_default_marketing);
        $this->assertTrue($marketing->refresh()->is_default_marketing);
        $this->assertFalse($marketing->is_default_transactional);
    }

    public function test_marketing_resolver_skips_an_account_after_daily_limit(): void
    {
        $user = User::factory()->create();
        $service = app(CommunicationAccountService::class);
        $limited = $service->save([...$this->emailData('Limited'), 'daily_limit' => 1], null, $user->id);
        $fallback = $service->save($this->emailData('Fallback'), null, $user->id);
        $notification = Notification::create(['type' => 'test', 'title' => 'Test']);
        NotificationDelivery::create([
            'notification_id' => $notification->id,
            'channel' => 'email',
            'provider' => 'smtp',
            'communication_account_id' => $limited->id,
            'status' => NotificationDelivery::STATUS_SENT,
        ]);

        $this->assertSame($fallback->id, $service->resolve('email', 'marketing')?->id);
    }

    private function emailData(string $label): array
    {
        return [
            'label' => $label,
            'channel' => 'email',
            'provider' => 'smtp',
            'is_active' => true,
            'priority' => 100,
            'hourly_limit' => null,
            'daily_limit' => null,
            'settings' => [
                'host' => 'smtp.example.test',
                'port' => 587,
                'encryption' => 'tls',
                'from_address' => 'hello@example.test',
            ],
            'credentials' => ['password' => 'secret'],
        ];
    }
}
