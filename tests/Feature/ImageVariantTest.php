<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\File;
use Tests\TestCase;

class ImageVariantTest extends TestCase
{
    private const SOURCE = 'upload/image-variant-test/photo.jpg';

    protected function setUp(): void
    {
        parent::setUp();

        File::ensureDirectoryExists(dirname(public_path(self::SOURCE)));
        $image = imagecreatetruecolor(1000, 500);
        imagejpeg($image, public_path(self::SOURCE));
        imagedestroy($image);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory(public_path('upload/image-variant-test'));
        File::deleteDirectory(public_path('image-cache/640/upload/image-variant-test'));
        File::deleteDirectory(public_path('image-cache/1920/upload/image-variant-test'));

        parent::tearDown();
    }

    public function test_a_lighter_copy_is_made_once_and_the_original_is_kept(): void
    {
        $original = hash_file('sha256', public_path(self::SOURCE));

        $response = $this->get('/image-cache/640/'.self::SOURCE.'.webp');

        $response->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->assertSame(640, getimagesizefromstring($response->getContent())[0]);
        $this->assertFileExists(public_path('image-cache/640/'.self::SOURCE.'.webp'));
        $this->assertSame($original, hash_file('sha256', public_path(self::SOURCE)));
        $response->assertCookieMissing(config('session.cookie'));
    }

    public function test_an_image_is_never_enlarged(): void
    {
        $response = $this->get('/image-cache/1920/'.self::SOURCE.'.webp');

        $this->assertSame(1000, getimagesizefromstring($response->getContent())[0]);
    }

    public function test_only_known_sizes_and_public_image_folders_are_served(): void
    {
        $service = app(\App\Services\Media\ImageVariantService::class);

        $this->assertNull($service->make(641, self::SOURCE));
        $this->assertNull($service->make(640, 'storage/../../.env.jpg'));
        $this->assertNull($service->make(640, 'build/secret.jpg'));
        $this->assertNull($service->make(640, 'upload/image-variant-test/missing.jpg'));
    }

    public function test_an_unusable_image_sends_the_visitor_to_the_original(): void
    {
        File::put(public_path('upload/image-variant-test/broken.jpg'), 'not an image');

        $this->get('/image-cache/640/upload/image-variant-test/broken.jpg.webp')
            ->assertRedirect('/upload/image-variant-test/broken.jpg');
    }
}
