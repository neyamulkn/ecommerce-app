<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\CommunicationAccountService;
use App\Services\CommunicationProviderTemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

class CommunicationProviderTemplateServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_authentication_template_uses_meta_copy_code_components(): void
    {
        Http::fake([
            'https://graph.facebook.com/v23.0/9001/message_templates' => Http::response([
                'id' => 'template-1',
                'status' => 'PENDING',
            ]),
        ]);

        $account = $this->whatsAppAccount();
        $template = app(CommunicationProviderTemplateService::class)->createMetaTemplate($account, [
            'name' => 'customer_registration_otp',
            'language' => 'bn',
            'category' => 'authentication',
            'add_security_recommendation' => true,
            'code_expiration_minutes' => 10,
        ]);

        Http::assertSent(function (Request $request): bool {
            $payload = $request->data();

            return $payload['category'] === 'AUTHENTICATION'
                && $payload['language'] === 'bn'
                && ! array_key_exists('parameter_format', $payload)
                && data_get($payload, 'components.0.add_security_recommendation') === true
                && data_get($payload, 'components.1.code_expiration_minutes') === 10
                && data_get($payload, 'components.2.buttons.0.type') === 'OTP'
                && data_get($payload, 'components.2.buttons.0.otp_type') === 'COPY_CODE';
        });

        $this->assertSame('authentication', $template->category);
        $this->assertSame('positional', $template->parameter_format);
        $this->assertSame('{{1}} is your verification code.', $template->body);
        $this->assertSame(['123456'], $template->variables);
    }

    public function test_authentication_template_cannot_be_the_generic_default(): void
    {
        Http::fake(['*' => Http::response(['id' => 'template-1', 'status' => 'APPROVED'])]);

        $service = app(CommunicationProviderTemplateService::class);
        $template = $service->createMetaTemplate($this->whatsAppAccount(), [
            'name' => 'customer_registration_otp',
            'language' => 'en_US',
            'category' => 'authentication',
            'add_security_recommendation' => true,
            'code_expiration_minutes' => 10,
        ]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('non-authentication');

        $service->makeDefault($template);
    }

    private function whatsAppAccount()
    {
        $user = User::factory()->create();

        return app(CommunicationAccountService::class)->save([
            'label' => 'Primary WhatsApp',
            'channel' => 'whatsapp',
            'provider' => 'meta_cloud',
            'is_active' => true,
            'priority' => 100,
            'hourly_limit' => null,
            'daily_limit' => null,
            'settings' => [
                'phone_number_id' => 'WA-1',
                'business_account_id' => '9001',
                'api_version' => 'v23.0',
            ],
            'credentials' => [
                'access_token' => 'token',
                'app_secret' => 'app-secret',
            ],
        ], null, $user->id);
    }
}
