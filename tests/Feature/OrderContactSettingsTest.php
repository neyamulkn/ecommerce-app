<?php

namespace Tests\Feature;

use App\Http\Requests\Admin\UpdateCustomerPortalSettingsRequest;
use App\Services\CustomerPortalSettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Validator;
use Tests\TestCase;

/** The WhatsApp and Call buttons on booking pages: admin settings, and what the website receives. */
class OrderContactSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_buttons_are_on_by_default_and_use_the_sites_numbers(): void
    {
        $contact = app(CustomerPortalSettingsService::class)->publicConfig()['booking_contact'];

        $this->assertTrue($contact['whatsapp_enabled']);
        $this->assertTrue($contact['call_enabled']);
        $this->assertSame('', $contact['whatsapp_number']);
        $this->assertSame('', $contact['phone']);
        $this->assertStringContainsString('{order_number}', $contact['whatsapp_message']);
    }

    public function test_admin_changes_reach_the_website_and_keep_other_settings(): void
    {
        $settings = app(CustomerPortalSettingsService::class);
        $registrationBefore = $settings->all()['registration'];

        $settings->update(['booking_contact' => [
            'whatsapp_enabled' => true,
            'whatsapp_number' => '+880 1711-000000',
            'call_enabled' => false,
            'phone' => '',
            'whatsapp_message' => 'Assalamu alaikum, about {order_number}',
        ]]);

        $contact = app(CustomerPortalSettingsService::class)->publicConfig()['booking_contact'];
        $this->assertSame('+880 1711-000000', $contact['whatsapp_number']);
        $this->assertFalse($contact['call_enabled']);
        $this->assertSame('Assalamu alaikum, about {order_number}', $contact['whatsapp_message']);
        $this->assertSame($registrationBefore, $settings->all()['registration']);
    }

    public function test_numbers_must_look_like_phone_numbers(): void
    {
        $rules = Arr::only((new UpdateCustomerPortalSettingsRequest)->rules(), [
            'booking_contact.whatsapp_number',
            'booking_contact.phone',
        ]);

        $this->assertFalse(Validator::make(['booking_contact' => ['whatsapp_number' => '+880 1711-000000', 'phone' => '(02) 9123456']], $rules)->fails());
        $this->assertTrue(Validator::make(['booking_contact' => ['whatsapp_number' => 'call me']], $rules)->fails());
        $this->assertTrue(Validator::make(['booking_contact' => ['phone' => '<script>']], $rules)->fails());
    }
}
