<?php

namespace App\Services\Backup;

use App\Models\Backup;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class BackupCompatibilityService
{
    public function snapshot(bool $fresh = false): array
    {
        $request = request();
        if (! $fresh && $request->attributes->has('backup.compatibility')) {
            return $request->attributes->get('backup.compatibility');
        }
        $migrations = Schema::hasTable('migrations')
            ? DB::table('migrations')->orderBy('migration')->pluck('migration')->all()
            : [];
        $packages = Schema::hasTable('installed_packages')
            ? DB::table('installed_packages')->where('status', '!=', 'uninstalled')->orderBy('package_type')->orderBy('slug')->get(['package_type', 'slug', 'version'])->toArray()
            : [];
        $snapshot = [
            'app_version' => (string) site_settings('app_version', config('runtime.release', '1.0.0')),
            'driver' => DB::connection()->getDriverName(),
            'migrations' => hash('sha256', json_encode($migrations, JSON_THROW_ON_ERROR)),
            'packages' => hash('sha256', json_encode($packages, JSON_THROW_ON_ERROR)),
        ];
        $request->attributes->set('backup.compatibility', $snapshot);

        return $snapshot;
    }

    public function restoreIssue(Backup $backup, bool $fresh = false): ?string
    {
        if ($backup->type !== BackupManagerService::TYPE_DATABASE) {
            return 'Legacy file/full backups are download-only. Use your hosting backup tools to recover files.';
        }
        if ($backup->status !== 'success') {
            return 'Only completed database backups can be restored.';
        }
        $metadata = $backup->restore_metadata;
        if (! is_array($metadata) || ! isset($metadata['app_version'], $metadata['driver'], $metadata['migrations'], $metadata['packages'], $metadata['sha256'])) {
            return 'This older backup has no compatibility information. Download it for assisted recovery.';
        }
        $current = $this->snapshot($fresh);
        foreach ($current as $key => $value) {
            if (($metadata[$key] ?? null) !== $value) {
                return 'This backup belongs to a different app version or database/module state. Download it for assisted recovery instead.';
            }
        }

        return null;
    }
}
