<?php

namespace App\Jobs;

use App\Models\Media;
use App\Models\MediaActivityLog;
use App\Models\MediaStorageProfile;
use App\Services\MediaStorageMigrationService;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class MoveMediaToStorageProfileJob implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 300;

    public int $uniqueFor = 3600;

    public function __construct(
        public readonly int $mediaId,
        public readonly int $targetProfileId,
        public readonly ?int $requestedBy = null,
    ) {}

    public function handle(MediaStorageMigrationService $migration): void
    {
        $media = Media::withTrashed()->findOrFail($this->mediaId);
        $targetProfile = MediaStorageProfile::query()->findOrFail($this->targetProfileId);
        $sourceProfileId = (int) $media->storage_profile_id;

        $migration->move($media, $targetProfile);

        MediaActivityLog::query()->create([
            'action' => 'storage_migrated',
            'subject_type' => Media::class,
            'subject_id' => $media->id,
            'user_id' => $this->requestedBy,
            'properties' => [
                'source_profile_id' => $sourceProfileId,
                'target_profile_id' => $targetProfile->id,
            ],
        ]);
    }

    public function uniqueId(): string
    {
        return $this->targetProfileId.':'.$this->mediaId;
    }

    public function failed(Throwable $exception): void
    {
        MediaActivityLog::query()->create([
            'action' => 'storage_migration_failed',
            'subject_type' => Media::class,
            'subject_id' => $this->mediaId,
            'user_id' => $this->requestedBy,
            'properties' => [
                'target_profile_id' => $this->targetProfileId,
                'error' => mb_substr($exception->getMessage(), 0, 1000),
            ],
        ]);
    }
}
