<?php

namespace Tests\Feature;

use App\Models\ShortLink;
use App\Models\User;
use App\Services\ShortLinks\ShortLinkService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Tests\TestCase;

class ShortLinkServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_manual_short_link_can_be_created_and_followed(): void
    {
        Event::fake();
        $user = User::factory()->create();
        $service = app(ShortLinkService::class);
        $shortLink = $service->createManual([
            'title' => 'Summer offer',
            'destination_url' => 'https://example.test/summer',
        ], $user->id);

        $this->assertSame(ShortLink::PURPOSE_MANUAL, $shortLink->purpose);
        $this->assertSame('https://example.test/summer', $service->follow($shortLink->token));
        $this->assertSame(1, $shortLink->refresh()->click_count);
        $this->assertNotNull($shortLink->first_clicked_at);
        $this->assertNotNull($shortLink->last_clicked_at);
    }

    public function test_disabled_or_expired_short_link_cannot_be_followed(): void
    {
        $user = User::factory()->create();
        $service = app(ShortLinkService::class);
        $disabled = $service->createManual([
            'destination_url' => 'https://example.test/disabled',
        ], $user->id);
        $service->setActive($disabled, false);

        try {
            $service->follow($disabled->token);
            $this->fail('A disabled short link was followed.');
        } catch (NotFoundHttpException) {
            $this->assertTrue(true);
        }

        $expired = ShortLink::query()->create([
            'token' => 'Expired123',
            'destination_url' => 'https://example.test/expired',
            'destination_hash' => hash('sha256', 'https://example.test/expired'),
            'purpose' => ShortLink::PURPOSE_MANUAL,
            'expires_at' => now()->subMinute(),
            'is_active' => true,
            'created_by' => $user->id,
        ]);

        $this->expectException(NotFoundHttpException::class);
        $service->follow($expired->token);
    }

    public function test_system_links_are_reused_and_hidden_from_the_manual_list(): void
    {
        $user = User::factory()->create();
        $service = app(ShortLinkService::class);
        $first = $service->createTracked('https://example.test/offer', $user, 'email', $user->id);
        $second = $service->createTracked('https://example.test/offer', $user, 'email', $user->id);

        $this->assertSame($first->id, $second->id);
        $this->assertSame(0, $service->paginateManual([])->total());
    }
}
