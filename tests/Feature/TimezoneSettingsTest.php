<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use App\Services\SiteSettingService;
use App\Support\TimezoneCatalog;
use App\Support\TimezoneDateTime;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TimezoneSettingsTest extends TestCase
{
    use RefreshDatabase;

    public function test_timezone_catalog_is_available_from_one_reusable_endpoint(): void
    {
        Sanctum::actingAs($this->superAdmin());

        $response = $this->getJson('/api/v1/admin/settings/timezones');

        $response->assertOk()
            ->assertJsonPath('status', true)
            ->assertJsonFragment(['value' => 'UTC', 'label' => 'UTC'])
            ->assertJsonFragment(['value' => 'Asia/Dhaka', 'label' => 'Asia / Dhaka']);

        $this->assertGreaterThan(300, count(TimezoneCatalog::identifiers()));
    }

    public function test_business_timezone_does_not_change_utc_application_storage_timezone(): void
    {
        Sanctum::actingAs($this->superAdmin());

        $this->putJson('/api/v1/admin/settings/general', [
            'site_name' => 'Worldwide Travel',
            'business_timezone' => 'America/New_York',
            'date_format' => 'M d, Y',
            'time_format' => 'h:i A',
            'compact_mode' => false,
            'show_address_hints' => true,
        ])->assertOk();

        $this->assertSame('UTC', config('app.timezone'));
        $this->assertSame('America/New_York', business_timezone());
        $this->assertSame('America/New_York', config('app.schedule_timezone'));
    }

    public function test_customer_profile_timezone_precedes_business_timezone_on_the_backend(): void
    {
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'America/New_York',
        ]);
        SiteSettingService::forgetCache('site_settings');
        $user = User::factory()->create([
            'user_type' => 'customer',
            'timezone' => 'Asia/Dhaka',
        ]);
        $this->actingAs($user);

        $this->assertSame('Asia/Dhaka', display_timezone());

        $user->update(['timezone' => null]);
        auth()->setUser($user->fresh());

        $this->assertSame('America/New_York', display_timezone());
    }

    public function test_admin_accounts_always_use_the_business_timezone(): void
    {
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => 'America/New_York',
        ]);
        SiteSettingService::forgetCache('site_settings');
        $this->actingAs(User::factory()->create(['timezone' => 'Asia/Dhaka']));

        $this->assertSame('America/New_York', display_timezone());
    }

    public function test_business_timezone_falls_back_to_the_laravel_application_timezone(): void
    {
        config(['app.timezone' => 'Europe/London']);
        SiteSettingService::updateOrCreate('site_settings', [
            'business_timezone' => '',
        ]);
        SiteSettingService::forgetCache('site_settings');

        $this->assertSame('Europe/London', business_timezone());
    }

    public function test_utc_conversion_automatically_uses_the_customer_profile_timezone(): void
    {
        $user = User::factory()->create([
            'user_type' => 'customer',
            'timezone' => 'Asia/Dhaka',
        ]);
        $this->actingAs($user);

        $this->assertSame(
            '2026-08-28 16:00:00',
            TimezoneDateTime::toUtc('2026-08-28T22:00')->format('Y-m-d H:i:s'),
        );
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create(['user_type' => 'admin']);
        $role = Role::query()->create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $user->roles()->attach($role);

        return $user;
    }
}
