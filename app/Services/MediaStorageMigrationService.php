<?php

namespace App\Services;

use App\Models\Media;
use App\Models\MediaStorageProfile;
use App\Support\MediaStorage;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class MediaStorageMigrationService
{
    public function move(Media $media, MediaStorageProfile $targetProfile): void
    {
        $media->refresh();

        if ((int) $media->storage_profile_id === (int) $targetProfile->id) {
            return;
        }

        if (! $targetProfile->is_active || $targetProfile->is_read_only) {
            throw new RuntimeException('The target media storage is not writable.');
        }

        $sourceProfileId = (int) $media->storage_profile_id;
        $source = MediaStorage::filesystemForProfile($sourceProfileId);
        $target = MediaStorage::filesystemForProfile($targetProfile);
        $paths = array_values(array_filter([$media->path, $media->thumbnail_path]));
        $writtenPaths = [];

        try {
            foreach ($paths as $path) {
                if (! $source->exists($path)) {
                    throw new RuntimeException("Media source file [{$path}] was not found.");
                }

                if ($target->exists($path) && $target->size($path) === $source->size($path)) {
                    continue;
                }

                $stream = $source->readStream($path);
                if (! is_resource($stream)) {
                    throw new RuntimeException("Unable to read media source file [{$path}].");
                }

                try {
                    if (! $target->writeStream($path, $stream)) {
                        throw new RuntimeException("Unable to write media target file [{$path}].");
                    }
                } finally {
                    fclose($stream);
                }

                if (! $target->exists($path) || $target->size($path) !== $source->size($path)) {
                    throw new RuntimeException("Media target verification failed for [{$path}].");
                }

                $writtenPaths[] = $path;
            }

            DB::transaction(function () use ($media, $sourceProfileId, $targetProfile): void {
                $lockedMedia = Media::query()->lockForUpdate()->findOrFail($media->id);

                if ((int) $lockedMedia->storage_profile_id !== $sourceProfileId) {
                    throw new RuntimeException('The media storage changed while migration was running.');
                }

                $lockedMedia->update([
                    'storage_profile_id' => $targetProfile->id,
                    'disk' => $targetProfile->driver,
                ]);
            });

        } catch (\Throwable $exception) {
            $target->delete($writtenPaths);

            throw $exception;
        }

        try {
            $source->delete($paths);
        } catch (\Throwable $exception) {
            report($exception);
        }
    }
}
