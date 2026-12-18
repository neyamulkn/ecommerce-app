<?php

namespace Tests\Unit\Translation;

use App\Http\Controllers\Api\V1\LanguageController;
use App\Models\Language;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DefaultLanguageProtectionTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_default_language_cannot_be_deleted(): void
    {
        $language = $this->defaultLanguage();

        $response = app(LanguageController::class)->destroy($language->id);

        $this->assertSame(422, $response->getStatusCode());
        $this->assertDatabaseHas('languages', ['id' => $language->id]);
    }

    public function test_the_default_language_cannot_be_deactivated(): void
    {
        $language = $this->defaultLanguage();
        Sanctum::actingAs($this->superAdmin());

        $this->postJson('/api/v1/admin/helper/status/change', [
            'table' => 'languages',
            'id' => $language->id,
            'field' => 'status',
            'status' => false,
        ])->assertUnprocessable();
        $this->assertTrue($language->fresh()->status);
    }

    public function test_selecting_another_default_keeps_it_active(): void
    {
        $this->defaultLanguage();
        $nextLanguage = Language::query()->create([
            'code' => 'bn',
            'label' => 'Bangla',
            'status' => false,
            'is_default' => false,
        ]);
        $request = Request::create("/languages/{$nextLanguage->id}/default", 'PUT', [
            'is_default' => true,
        ]);

        $response = app(LanguageController::class)->updateDefault($request, $nextLanguage->id);

        $this->assertSame(200, $response->getStatusCode());
        $this->assertTrue($nextLanguage->fresh()->is_default);
        $this->assertTrue($nextLanguage->fresh()->status);
        $this->assertSame(1, Language::query()->where('is_default', true)->count());
    }

    public function test_an_existing_language_code_cannot_be_changed(): void
    {
        $language = $this->defaultLanguage();
        $request = Request::create("/languages/{$language->id}", 'PUT', [
            'code' => 'bn',
            'label' => 'English',
            'status' => true,
            'rtl' => false,
            'is_default' => true,
        ]);

        $response = app(LanguageController::class)->update($request, $language->id);

        $this->assertSame(422, $response->getStatusCode());
        $this->assertSame('en', $language->fresh()->code);
    }

    private function defaultLanguage(): Language
    {
        return Language::query()->create([
            'code' => 'en',
            'label' => 'English',
            'status' => true,
            'is_default' => true,
        ]);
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
