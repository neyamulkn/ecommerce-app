<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Customize: the brand colors, and the optional button overrides that otherwise come from Primary. */
class ThemeSettingsTest extends TestCase
{
    use RefreshDatabase;

    private const COLORS = [
        'primary_color' => '#047857',
        'secondary_color' => '#0F766E',
        'accent_color' => '#F59E0B',
        'background_color' => '#FFFFFF',
        'text_color' => '#374151',
        'corner_style' => 'balanced',
    ];

    protected function setUp(): void
    {
        parent::setUp();

        $admin = User::factory()->create(['user_type' => 'admin', 'status' => 'active']);
        $admin->roles()->attach(Role::query()->create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]));
        Sanctum::actingAs($admin);
    }

    public function test_button_overrides_are_empty_until_an_admin_sets_them(): void
    {
        $this->getJson('/api/v1/admin/settings/theme')
            ->assertOk()
            ->assertJsonPath('data.button_background_color', null)
            ->assertJsonPath('data.button_text_color', null)
            ->assertJsonPath('data.secondary_button_color', null)
            ->assertJsonPath('meta.style_defaults.corner_style', 'soft');
    }

    public function test_an_override_is_saved_and_can_go_back_to_automatic(): void
    {
        $this->putJson('/api/v1/admin/settings/theme', [...self::COLORS, 'button_background_color' => '#BE123C', 'button_text_color' => '#FFFFFF', 'secondary_button_color' => ''])
            ->assertOk()
            ->assertJsonPath('data.primary_color', '#047857')
            ->assertJsonPath('data.button_background_color', '#BE123C')
            ->assertJsonPath('data.secondary_button_color', null);

        $this->putJson('/api/v1/admin/settings/theme', [...self::COLORS, 'button_background_color' => '', 'button_text_color' => ''])
            ->assertOk()
            ->assertJsonPath('data.button_background_color', null)
            ->assertJsonPath('data.button_text_color', null);
    }

    public function test_a_screen_that_does_not_send_the_overrides_keeps_them(): void
    {
        $this->putJson('/api/v1/admin/settings/theme', [...self::COLORS, 'button_background_color' => '#BE123C'])->assertOk();

        $this->putJson('/api/v1/admin/settings/theme', self::COLORS)
            ->assertOk()
            ->assertJsonPath('data.button_background_color', '#BE123C');
    }

    public function test_a_bad_color_code_is_refused(): void
    {
        $this->putJson('/api/v1/admin/settings/theme', [...self::COLORS, 'button_text_color' => 'red'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('button_text_color');
    }
}
