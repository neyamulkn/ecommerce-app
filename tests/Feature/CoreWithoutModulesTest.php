<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\SettingOption;
use App\Models\User;
use App\Support\Builder\LayoutTemplateDefaults;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Core keeps working when a module, and with it the module's tables, is not on the site. */
class CoreWithoutModulesTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_option_of_a_removed_task_module_can_still_be_deleted(): void
    {
        Schema::dropIfExists('task_management_task_tag');
        Schema::dropIfExists('task_management_tasks');

        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]));
        Sanctum::actingAs($user);

        foreach (['task_statuses', 'tags'] as $group) {
            $option = SettingOption::query()->create([
                'module' => 'task_management',
                'group' => $group,
                'key' => 'left-behind',
                'name' => 'Left behind',
            ]);

            $this->deleteJson("/api/v1/admin/settings/options/{$option->id}")->assertOk();
            $this->assertNull(SettingOption::query()->find($option->id));
        }
    }

    public function test_a_new_sites_footer_holds_no_other_companys_contact_details(): void
    {
        $footer = json_encode(LayoutTemplateDefaults::footer());

        foreach (['globalsky', '+971', 'Fahidi', 'Mahtab', 'Comilla'] as $text) {
            $this->assertStringNotContainsStringIgnoringCase($text, $footer);
        }
    }
}
