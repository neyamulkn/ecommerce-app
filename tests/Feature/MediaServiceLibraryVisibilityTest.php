<?php

namespace Tests\Feature;

use App\Models\MediaStorageProfile;
use App\Services\MediaService;
use App\Support\MediaStorage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Tests\TestCase;

class MediaServiceLibraryVisibilityTest extends TestCase
{
    use RefreshDatabase;

    private string $temporaryRoot;

    protected function setUp(): void
    {
        parent::setUp();

        $this->temporaryRoot = storage_path('framework/testing/media-'.Str::uuid());

        $profile = MediaStorageProfile::query()
            ->where('slug', MediaStorageProfile::PUBLIC_LOCAL_SLUG)
            ->firstOrFail();
        $profile->update([
            'configuration' => ['root' => $this->temporaryRoot],
            'is_default' => true,
            'is_active' => true,
            'is_read_only' => false,
        ]);

        MediaStorage::flushCache();
    }

    protected function tearDown(): void
    {
        MediaStorage::flushCache();
        File::deleteDirectory($this->temporaryRoot);

        parent::tearDown();
    }

    public function test_direct_uploads_are_hidden_unless_library_visibility_is_explicitly_enabled(): void
    {
        $service = app(MediaService::class);
        $hidden = $service->upload(
            UploadedFile::fake()->create('private-document.pdf', 4, 'application/pdf'),
        );
        $visible = $service->upload(
            UploadedFile::fake()->create('library-document.pdf', 4, 'application/pdf'),
            ['library_visible' => true],
        );

        $this->assertFalse($hidden->library_visible);
        $this->assertTrue($visible->library_visible);
    }
}
