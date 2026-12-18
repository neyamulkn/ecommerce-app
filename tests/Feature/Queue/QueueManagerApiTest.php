<?php

namespace Tests\Feature\Queue;

use App\Models\QueueFeatureSetting;
use App\Models\QueueGlobalSetting;
use App\Models\Role;
use App\Models\User;
use App\Services\Queue\QueueSettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class QueueManagerApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_only_super_admin_can_access_queue_manager(): void
    {
        $this->getJson('/api/v1/admin/queue/dashboard')->assertUnauthorized();

        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/admin/queue/dashboard')->assertForbidden();
    }

    public function test_super_admin_can_update_global_queue_settings(): void
    {
        Sanctum::actingAs($this->superAdmin());

        $response = $this->putJson('/api/v1/admin/queue/global-settings', [
            'is_enabled' => true,
            'default_connection' => 'database',
            'default_queue' => 'default',
            'async_enabled' => false,
            'default_tries' => 3,
            'default_timeout' => 120,
            'default_delay_seconds' => 0,
            'failed_job_retention_days' => 14,
            'job_log_retention_days' => 30,
            'health_check_enabled' => true,
            'notify_admin_on_failure' => true,
            'maintenance_mode' => false,
            'priority_order' => ['high', 'default', 'low'],
        ]);

        $response->assertOk()->assertJsonPath('success', true);
        $this->assertDatabaseHas('queue_global_settings', [
            'default_connection' => 'database',
            'default_queue' => 'default',
            'async_enabled' => true,
        ]);
    }

    public function test_super_admin_can_request_failed_job_retry(): void
    {
        Sanctum::actingAs($this->superAdmin());

        Artisan::shouldReceive('call')
            ->once()
            ->with('queue:retry', ['id' => ['abc-123']])
            ->andReturn(0);
        Artisan::shouldReceive('output')->once()->andReturn('Retrying abc-123');

        $this->postJson('/api/v1/admin/queue/failed-jobs/abc-123/retry')
            ->assertOk()
            ->assertJsonPath('success', true);
    }

    public function test_server_guide_includes_enabled_workload_queues_and_detected_paths(): void
    {
        Sanctum::actingAs($this->superAdmin());
        $this->app->make(QueueSettingsService::class)->updateGlobal([
            'default_connection' => 'database',
            'priority_order' => ['high', 'default', 'bulk', 'low'],
        ]);
        QueueFeatureSetting::create([
            'feature_key' => 'large_import',
            'feature_name' => 'Large Import',
            'is_enabled' => true,
            'run_async' => true,
            'queue_name' => 'imports',
            'priority' => 'custom',
            'timeout' => 600,
            'delay_seconds' => 0,
        ]);

        $response = $this->getJson('/api/v1/admin/queue/server-guide');

        $response->assertOk()
            ->assertJsonPath('data.environment.connection', 'database')
            ->assertJsonPath('data.environment.project_path', base_path());

        $this->assertStringContainsString(
            '--queue=high,default,bulk,low,imports',
            $response->json('data.commands.current'),
        );
        $this->assertStringContainsString('--timeout=120', $response->json('data.commands.current'));
        $this->assertStringContainsString('schedule:run', $response->json('data.commands.scheduler'));
    }

    protected function superAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);

        $user->roles()->attach($role);

        return $user;
    }
}
