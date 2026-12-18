<?php

namespace App\Services;

use App\Models\Media;
use App\Models\MediaStorageProfile;
use App\Support\MediaStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;
use Intervention\Image\Drivers\Gd\Driver as GdDriver;
use Intervention\Image\Drivers\Imagick\Driver as ImagickDriver;
use Intervention\Image\ImageManager;
use RuntimeException;
use Throwable;

class MediaService
{
    private ImageManager $images;

    public function __construct()
    {
        $this->images = extension_loaded('imagick')
            ? new ImageManager(new ImagickDriver)
            : new ImageManager(new GdDriver);
    }

    public function upload(UploadedFile $file, array $context = []): Media
    {
        $visibility = (string) ($context['visibility'] ?? MediaStorageProfile::PURPOSE_PUBLIC);
        $purpose = $visibility === MediaStorageProfile::PURPOSE_PRIVATE
            ? MediaStorageProfile::PURPOSE_PRIVATE
            : MediaStorageProfile::PURPOSE_PUBLIC;
        $profile = isset($context['storage_profile_id'])
            ? MediaStorage::profile((int) $context['storage_profile_id'])
            : MediaStorage::defaultProfile($purpose);

        $this->ensureWritableProfile($profile, $purpose);

        $storage = MediaStorage::filesystemForProfile($profile);
        $settings = MediaStorage::settings();
        $ownerUserId = $context['owner_user_id'] ?? $context['uploaded_by'] ?? auth()->id();
        $folderId = $context['folder_id'] ?? null;
        $libraryVisible = (bool) ($context['library_visible'] ?? false);
        $generateThumbnail = (bool) ($context['generate_thumbnail'] ?? $libraryVisible);
        $directory = $this->directory($context, $settings);
        $thumbnailDirectory = "{$directory}/thumb";
        $originalExtension = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'bin');
        $filename = (string) Str::uuid();
        // Client Content-Type can be forged; choose image processing from the actual file content.
        $mimeType = $file->getMimeType() ?: 'application/octet-stream';
        $isImage = str_starts_with($mimeType, 'image/');
        $originalPath = null;
        $thumbnailPath = null;
        $width = null;
        $height = null;

        try {
            if ($isImage && $originalExtension !== 'svg') {
                [$originalPath, $thumbnailPath, $width, $height] = $this->storeImage(
                    $storage,
                    $file,
                    $directory,
                    $thumbnailDirectory,
                    $filename,
                    $originalExtension,
                    $settings,
                    $generateThumbnail,
                    (bool) ($context['strip_metadata'] ?? false),
                );
            } else {
                $originalPath = "{$directory}/{$filename}.{$originalExtension}";
                $storage->putFileAs($directory, $file, "{$filename}.{$originalExtension}");
            }

            $sizeBytes = $storage->size($originalPath);

            return Media::query()->create([
                'folder_id' => $folderId,
                'storage_profile_id' => $profile->id,
                'disk' => $profile->driver,
                'filename' => $filename,
                'original_name' => $file->getClientOriginalName(),
                'title' => $context['title'] ?? null,
                'path' => $originalPath,
                'thumbnail_path' => $thumbnailPath,
                'mime_type' => $mimeType,
                'size' => $this->formatBytes($sizeBytes),
                'size_bytes' => $sizeBytes,
                'checksum' => hash_file('sha256', $file->getPathname()),
                'width' => $width,
                'height' => $height,
                'alt_text' => $context['alt_text'] ?? null,
                'uploaded_by' => $context['uploaded_by'] ?? auth()->id(),
                'owner_user_id' => $ownerUserId,
                'visibility' => $visibility,
                'library_visible' => $libraryVisible,
            ]);
        } catch (Throwable $exception) {
            if ($originalPath) {
                $storage->delete(array_filter([$originalPath, $thumbnailPath]));
            }

            throw $exception;
        }
    }

    public function deleteFiles(Media $media): void
    {
        $storage = MediaStorage::filesystemForProfile($media->storage_profile_id);
        $paths = array_values(array_filter([$media->path, $media->thumbnail_path]));

        if ($paths !== []) {
            $storage->delete($paths);
        }
    }

    private function ensureWritableProfile(MediaStorageProfile $profile, string $purpose): void
    {
        if (! $profile->is_active) {
            throw new RuntimeException('The selected media storage profile is inactive.');
        }

        if ($profile->is_read_only) {
            throw new RuntimeException('The selected media storage profile is read-only.');
        }

        if ($profile->purpose !== $purpose) {
            throw new RuntimeException("A {$purpose} storage profile is required for this upload.");
        }
    }

    private function directory(array $context, array $settings): string
    {
        $base = ! empty($context['directory'])
            ? trim((string) $context['directory'], '/')
            : 'media';

        $datePath = match ($settings['folder_structure'] ?? 'year_month') {
            'flat' => null,
            'year' => now()->format('Y'),
            'year_month_day' => now()->format('Y/m/d'),
            default => now()->format('Y/m'),
        };

        return $datePath ? "{$base}/{$datePath}" : $base;
    }

    private function storeImage(
        $storage,
        UploadedFile $file,
        string $directory,
        string $thumbnailDirectory,
        string $filename,
        string $originalExtension,
        array $settings,
        bool $generateThumbnail,
        bool $stripMetadata = false,
    ): array {
        $image = $this->images->read($file->getPathname());
        if ($stripMetadata && $image->core()->native() instanceof \Imagick) {
            $image->core()->native()->stripImage();
        }
        $width = $image->width();
        $height = $image->height();
        $optimization = $settings['optimization'] ?? [];
        $resize = $settings['resize'] ?? [];
        $isAnimatedGif = $originalExtension === 'gif' && extension_loaded('imagick')
            && (new \Imagick($file->getPathname()))->getNumberImages() > 1;
        $convertToWebp = (bool) ($optimization['enabled'] ?? true)
            && (bool) ($optimization['convert_to_webp'] ?? false)
            && ! $isAnimatedGif
            && in_array($originalExtension, ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'tiff'], true);
        $saveExtension = $convertToWebp ? 'webp' : $originalExtension;
        $quality = (int) ($optimization['quality'] ?? 75);
        $maxWidth = (int) data_get($resize, 'sizes.large', 2000);

        if (($optimization['resize_large'] ?? false) && $maxWidth > 0 && $width > $maxWidth) {
            $image->scale(width: $maxWidth);
            $width = $image->width();
            $height = $image->height();
        }

        $originalPath = "{$directory}/{$filename}.{$saveExtension}";
        $storage->put(
            $originalPath,
            (string) $image->encodeByExtension($saveExtension, quality: $quality),
        );

        $thumbnailPath = null;
        if ($generateThumbnail && ($optimization['generate_thumbnail'] ?? false) && ! $isAnimatedGif) {
            $thumbnailWidth = (int) data_get($resize, 'sizes.thumbnail', 300);
            $thumbnailHeight = (int) ($resize['thumb_height'] ?? 300);
            $thumbnail = $this->images->read($file->getPathname());
            if ($stripMetadata && $thumbnail->core()->native() instanceof \Imagick) {
                $thumbnail->core()->native()->stripImage();
            }
            $thumbnail->cover($thumbnailWidth, $thumbnailHeight);
            $thumbnailPath = "{$thumbnailDirectory}/{$filename}.{$saveExtension}";
            $storage->put(
                $thumbnailPath,
                (string) $thumbnail->encodeByExtension($saveExtension, quality: $quality),
            );
        }

        return [$originalPath, $thumbnailPath, $width, $height];
    }

    private function formatBytes(int $bytes): string
    {
        $units = ['B', 'KB', 'MB', 'GB', 'TB'];
        $size = (float) $bytes;
        $unit = 0;

        while ($size >= 1024 && $unit < count($units) - 1) {
            $size /= 1024;
            $unit++;
        }

        return round($size, 2).' '.$units[$unit];
    }
}
