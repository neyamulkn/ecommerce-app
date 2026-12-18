<?php

namespace Tests\Feature;

use App\Models\Backup;
use App\Models\BackupLog;
use App\Models\BackupSetting;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BackupManagerTest extends TestCase
{
    use RefreshDatabase;

    protected function tearDown(): void
    {
        File::deleteDirectory(storage_path('app/private/backups'));
        File::deleteDirectory(storage_path('app/backup-temp'));

        parent::tearDown();
    }

    public function test_admin_can_create_database_backup(): void
    {
        Sanctum::actingAs($this->superAdmin());

        $response = $this->postJson('/api/v1/admin/backups', [
            'type' => 'database',
            'note' => 'Before deployment',
        ]);

        $response->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'success');

        $this->assertDatabaseHas('backups', [
            'type' => 'database',
            'status' => 'success',
            'note' => 'Before deployment',
        ]);

        $this->assertDatabaseHas('backup_logs', [
            'action' => 'created',
            'message' => 'Backup completed successfully.',
        ]);
    }

    public function test_unauthorized_user_cannot_access_backups(): void
    {
        $this->getJson('/api/v1/admin/backups')->assertUnauthorized();

        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/admin/backups')->assertForbidden();
    }

    public function test_admin_can_delete_backup(): void
    {
        Sanctum::actingAs($this->superAdmin());
        $backup = $this->storedBackup();

        $response = $this->deleteJson("/api/v1/admin/backups/{$backup->id}");

        $response->assertOk()->assertJsonPath('success', true);

        $this->assertSoftDeleted('backups', ['id' => $backup->id]);
        $this->assertDatabaseHas('backup_logs', [
            'backup_id' => $backup->id,
            'action' => 'deleted',
        ]);
        Storage::disk('local')->assertMissing($backup->path);
    }

    public function test_admin_can_download_backup_and_log_action(): void
    {
        Sanctum::actingAs($this->superAdmin());
        $backup = $this->storedBackup();

        $response = $this->get("/api/v1/admin/backups/{$backup->id}/download");

        $response->assertOk();
        $this->assertDatabaseHas('backup_logs', [
            'backup_id' => $backup->id,
            'action' => 'downloaded',
        ]);
    }

    public function test_restore_requires_confirmation(): void
    {
        Sanctum::actingAs($this->superAdmin());
        $backup = $this->storedBackup();

        $this->postJson("/api/v1/admin/backups/{$backup->id}/restore")
            ->assertUnprocessable()
            ->assertJsonValidationErrors('confirm');
    }

    public function test_auto_backup_command_creates_backup_history_and_logs(): void
    {
        BackupSetting::current()->update([
            'auto_backup_enabled' => true,
            'auto_backup_type' => 'database',
            'auto_backup_time' => now()->format('H:i') . ':00',
            'backup_disk' => 'local',
        ]);

        $this->artisan('backup:auto-run')
            ->assertExitCode(0);

        $this->assertDatabaseHas('backups', [
            'type' => 'database',
            'status' => 'success',
            'note' => 'Scheduled automatic backup.',
        ]);
        $this->assertDatabaseHas('backup_logs', [
            'action' => 'created',
            'message' => 'Backup completed successfully.',
        ]);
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

    protected function storedBackup(): Backup
    {
        $path = 'backups/testing/database-backup.sql';

        Storage::disk('local')->put($path, 'SELECT 1;');

        return Backup::create([
            'name' => 'database-backup',
            'type' => 'database',
            'disk' => 'local',
            'path' => $path,
            'size' => Storage::disk('local')->size($path),
            'status' => 'success',
            'started_at' => now(),
            'finished_at' => now(),
        ]);
    }
}
