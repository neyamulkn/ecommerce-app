<?php

namespace Modules\CRM\Services;

use Illuminate\Http\UploadedFile;

class CrmDocumentStorageService
{
    public function store(array $data, ?int $userId): array
    {
        /** @var UploadedFile $file */
        $file = $data['file'];
        $path = $file->store('crm/documents', $data['disk'] ?? 'public');

        unset($data['file']);

        return [
            ...$data,
            'disk' => $data['disk'] ?? 'public',
            'path' => $path,
            'original_name' => $data['original_name'] ?? $file->getClientOriginalName(),
            'mime_type' => $file->getClientMimeType(),
            'size' => $file->getSize() ?: 0,
            'uploaded_by' => $userId,
        ];
    }
}
