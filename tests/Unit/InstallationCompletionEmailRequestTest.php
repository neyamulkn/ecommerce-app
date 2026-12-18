<?php

namespace Tests\Unit;

use App\Support\Runtime\AuthorityClient;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class InstallationCompletionEmailRequestTest extends TestCase
{
    public function test_completion_sends_site_and_admin_details_without_the_password(): void
    {
        $endpoint = 'https://portal.example.com/api/v1/installations/complete';
        config()->set('runtime.completion_url', $endpoint);
        Http::preventStrayRequests();
        Http::fake([$endpoint => Http::response(['success' => true])]);

        app(AuthorityClient::class)->installationCompleted([
            'installation_id' => 'installation-123',
            'certificate' => 'test-certificate',
            'signature' => 'test-signature',
            'application' => ['url' => 'https://customer.example.com/'],
        ], 'customer.example.com', [
            'name' => 'Site Manager',
            'email' => 'admin@example.com',
            'password' => 'must-not-be-sent',
        ]);

        Http::assertSentCount(1);
        Http::assertSent(fn ($request): bool => $request->url() === $endpoint
            && $request['site_url'] === 'https://customer.example.com'
            && $request['admin_name'] === 'Site Manager'
            && $request['admin_email'] === 'admin@example.com'
            && ! array_key_exists('password', $request->data()));
    }
}
