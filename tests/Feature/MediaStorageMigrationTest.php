<?php

namespace Tests\Feature;

use App\Jobs\MoveMediaSelectionToStorageProfileJob;
use App\Jobs\MoveMediaToStorageProfileJob;
use App\Models\Media;
use App\Models\MediaFolder;
use App\Models\MediaStorageProfile;
use App\Services\MediaStorageMigrationService;
use App\Support\MediaStorage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Tests\TestCase;

class MediaStorageMigrationTest extends TestCase
{
    use RefreshDatabase;

    private array $temporaryRoots = [];

    protected function tearDown(): void
    {
        foreach ($this->temporaryRoots as $root) {
            File::deleteDirectory($root);
        }

        parent::tearDown();
    }

    public function test_media_can_move_between_storage_profiles_without_changing_its_path(): void
    {
        $sourceProfile = $this->profile('migration-source');
        $targetProfile = $this->profile('migration-target');
        $path = 'media/2026/09/example.webp';
        $thumbnailPath = 'media/2026/09/thumb/example.webp';
        $source = MediaStorage::filesystemForProfile($sourceProfile);
        $target = MediaStorage::filesystemForProfile($targetProfile);

        $source->put($path, 'original-image');
        $source->put($thumbnailPath, 'thumbnail-image');

        $media = Media::query()->create([
            'storage_profile_id' => $sourceProfile->id,
            'filename' => 'example.webp',
            'original_name' => 'example.jpg',
            'path' => $path,
            'thumbnail_path' => $thumbnailPath,
            'disk' => 'public',
            'mime_type' => 'image/webp',
            'size_bytes' => strlen('original-image'),
            'visibility' => 'public',
            'library_visible' => true,
        ]);

        app(MediaStorageMigrationService::class)->move($media, $targetProfile);

        $media->refresh();

        $this->assertSame($targetProfile->id, $media->storage_profile_id);
        $this->assertSame($path, $media->path);
        $this->assertSame($thumbnailPath, $media->thumbnail_path);
        $this->assertTrue($target->exists($path));
        $this->assertTrue($target->exists($thumbnailPath));
        $this->assertFalse($source->exists($path));
        $this->assertFalse($source->exists($thumbnailPath));

        app(MediaStorageMigrationService::class)->move($media, $sourceProfile);

        $media->refresh();

        $this->assertSame($sourceProfile->id, $media->storage_profile_id);
        $this->assertTrue($source->exists($path));
        $this->assertTrue($source->exists($thumbnailPath));
        $this->assertFalse($target->exists($path));
        $this->assertFalse($target->exists($thumbnailPath));
    }

    public function test_selected_folder_queues_media_from_nested_folders_only(): void
    {
        Bus::fake([MoveMediaToStorageProfileJob::class]);

        $sourceProfile = $this->profile('selection-source');
        $targetProfile = $this->profile('selection-target');
        $selectedFolder = MediaFolder::query()->create(['name' => 'Products']);
        $nestedFolder = MediaFolder::query()->create([
            'name' => 'Featured',
            'parent_id' => $selectedFolder->id,
        ]);
        $otherFolder = MediaFolder::query()->create(['name' => 'Documents']);
        $selectedMedia = $this->media($sourceProfile, $selectedFolder, 'selected.webp');
        $nestedMedia = $this->media($sourceProfile, $nestedFolder, 'nested.webp');
        $this->media($sourceProfile, $otherFolder, 'unselected.webp');
        $this->media($targetProfile, $selectedFolder, 'already-moved.webp');

        (new MoveMediaSelectionToStorageProfileJob(
            [],
            [$selectedFolder->id],
            $targetProfile->id,
            1,
            true,
        ))->handle();

        Bus::assertDispatchedTimes(MoveMediaToStorageProfileJob::class, 2);
        Bus::assertDispatched(
            MoveMediaToStorageProfileJob::class,
            fn (MoveMediaToStorageProfileJob $job) => $job->mediaId === $selectedMedia->id
                && $job->targetProfileId === $targetProfile->id,
        );
        Bus::assertDispatched(
            MoveMediaToStorageProfileJob::class,
            fn (MoveMediaToStorageProfileJob $job) => $job->mediaId === $nestedMedia->id
                && $job->targetProfileId === $targetProfile->id,
        );
    }

    public function test_large_folder_selection_is_split_into_resumable_batches(): void
    {
        Bus::fake([
            MoveMediaSelectionToStorageProfileJob::class,
            MoveMediaToStorageProfileJob::class,
        ]);

        $sourceProfile = $this->profile('batch-source');
        $targetProfile = $this->profile('batch-target');
        $folder = MediaFolder::query()->create(['name' => 'Large library']);
        $now = now();
        $rows = [];

        for ($index = 1; $index <= 501; $index++) {
            $filename = "batch-{$index}.webp";
            $rows[] = [
                'folder_id' => $folder->id,
                'storage_profile_id' => $sourceProfile->id,
                'filename' => $filename,
                'original_name' => $filename,
                'path' => 'media/2026/09/'.$filename,
                'disk' => $sourceProfile->driver,
                'mime_type' => 'image/webp',
                'size_bytes' => 10,
                'visibility' => 'public',
                'library_visible' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        Media::query()->insert($rows);

        (new MoveMediaSelectionToStorageProfileJob(
            [],
            [$folder->id],
            $targetProfile->id,
            1,
            true,
        ))->handle();

        Bus::assertDispatchedTimes(MoveMediaToStorageProfileJob::class, 500);
        Bus::assertDispatched(
            MoveMediaSelectionToStorageProfileJob::class,
            fn (MoveMediaSelectionToStorageProfileJob $job) => $job->afterId > 0
                && $job->resolvedFolderIds === [$folder->id],
        );
    }

    private function media(
        MediaStorageProfile $profile,
        MediaFolder $folder,
        string $filename,
    ): Media {
        return Media::query()->create([
            'folder_id' => $folder->id,
            'storage_profile_id' => $profile->id,
            'filename' => $filename,
            'original_name' => $filename,
            'path' => 'media/2026/09/'.$filename,
            'disk' => $profile->driver,
            'mime_type' => 'image/webp',
            'size_bytes' => 10,
            'visibility' => 'public',
            'library_visible' => true,
        ]);
    }

    private function profile(string $slug): MediaStorageProfile
    {
        $root = storage_path('framework/testing/disks/'.$slug.'-'.Str::uuid());
        $this->temporaryRoots[] = $root;

        return MediaStorageProfile::query()->create([
            'name' => Str::headline($slug),
            'slug' => $slug,
            'driver' => 'public',
            'purpose' => MediaStorageProfile::PURPOSE_PUBLIC,
            'configuration' => ['root' => $root],
            'base_url' => '/storage',
            'is_default' => false,
            'is_active' => true,
            'is_read_only' => false,
        ]);
    }
}
