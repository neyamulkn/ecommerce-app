<?php

namespace Tests\Feature;

use App\Models\Media;
use App\Models\MediaStorageProfile;
use App\Support\RichTextSanitizer;
use App\Support\MediaStorage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Tests\TestCase;

class RichTextPdfRenderingTest extends TestCase
{
    use RefreshDatabase;

    private string $storageRoot = '';

    protected function tearDown(): void
    {
        if ($this->storageRoot !== '') {
            File::deleteDirectory($this->storageRoot);
        }

        parent::tearDown();
    }

    public function test_it_embeds_a_managed_editor_image_for_pdf_rendering(): void
    {
        $this->storageRoot = storage_path('framework/testing/rich-text-pdf-'.Str::uuid());
        $profile = MediaStorageProfile::query()->create([
            'name' => 'PDF test storage',
            'slug' => 'pdf-test-storage',
            'driver' => 'public',
            'purpose' => MediaStorageProfile::PURPOSE_PUBLIC,
            'configuration' => ['root' => $this->storageRoot],
            'base_url' => '/storage',
            'is_active' => true,
        ]);
        $path = 'media/2026/09/editor-image.webp';
        $bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL0hwAAAABJRU5ErkJggg==');
        MediaStorage::filesystemForProfile($profile)->put($path, $bytes);
        Media::query()->create([
            'storage_profile_id' => $profile->id,
            'filename' => 'editor-image.webp',
            'original_name' => 'editor-image.webp',
            'path' => $path,
            'disk' => 'public',
            'mime_type' => 'image/png',
            'size_bytes' => strlen($bytes),
            'visibility' => 'public',
            'library_visible' => false,
        ]);

        $html = RichTextSanitizer::forPdf(
            '<table><tbody><tr><td>Plan</td></tr></tbody></table><p><img src="/storage/'.$path.'" alt="Plan image"></p>',
        );

        $this->assertStringContainsString('data:image/png;base64,'.base64_encode($bytes), $html);
        $this->assertStringContainsString('<table', $html);
    }
}
