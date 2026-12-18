<?php

namespace App\Services;

use App\Models\Attachment;
use App\Models\Media;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\UploadedFile;

class AttachmentRegistryService
{
    public function __construct(private readonly MediaService $mediaService) {}

    public function registerMedia(
        Model $source,
        Media $media,
        array $context = [],
    ): Attachment {
        $attachment = Attachment::query()->updateOrCreate(
            [
                'attachable_type' => $source->getMorphClass(),
                'attachable_id' => $source->getKey(),
                'media_id' => $media->id,
            ],
            [
                'customer_id' => $context['customer_id'] ?? null,
                'module_key' => $context['module_key'] ?? null,
                'title' => $context['title'] ?? $media->title ?? $media->original_name,
                'status' => $context['status'] ?? 'available',
                'expiry_date' => $context['expiry_date'] ?? null,
            ],
        );

        return $attachment->setRelation('media', $media);
    }

    public function registerMediaId(
        Model $source,
        int $mediaId,
        array $context = [],
    ): Attachment {
        return $this->registerMedia(
            $source,
            Media::query()->findOrFail($mediaId),
            $context,
        );
    }

    public function storeUploadedFile(
        Model $source,
        UploadedFile $file,
        string $directory,
        array $context = [],
    ): Attachment {
        $ownerUserId = $context['owner_user_id']
            ?? $source->getAttribute('portal_user_id');

        $media = $this->mediaService->upload($file, [
            'directory' => trim($directory, '/'),
            'uploaded_by' => $context['uploaded_by'] ?? null,
            'owner_user_id' => $ownerUserId,
            'visibility' => $context['visibility'] ?? 'private',
            'library_visible' => $context['library_visible'] ?? false,
        ]);

        return $this->registerMedia($source, $media, $context);
    }

    public function updateSource(Model $source, array $context): void
    {
        Attachment::query()
            ->where('attachable_type', $source->getMorphClass())
            ->where('attachable_id', $source->getKey())
            ->update($context);
    }

    public function unregister(Model $source): void
    {
        Attachment::query()
            ->where('attachable_type', $source->getMorphClass())
            ->where('attachable_id', $source->getKey())
            ->delete();
    }
}
