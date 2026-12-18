<?php

namespace App\Http\Requests\Admin;

use App\Support\MediaStorage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Rule;

class StoreCustomerDocumentsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $uploadSettings = MediaStorage::settings()['upload'] ?? [];
        $imageExtensions = $this->allowedExtensions($uploadSettings, 'allowed_image_types');
        $documentExtensions = $this->allowedExtensions($uploadSettings, 'allowed_document_types');

        return [
            'documents' => ['required', 'array', 'min:1', 'max:10'],
            'documents.*' => Rule::forEach(function ($value) use ($uploadSettings, $imageExtensions, $documentExtensions) {
                return ['required', 'file', function (string $attribute, mixed $file, \Closure $fail) use ($uploadSettings, $imageExtensions, $documentExtensions) {
                    if (! $file instanceof UploadedFile) {
                        return;
                    }

                    $extension = strtolower($file->getClientOriginalExtension());
                    $mimeType = strtolower((string) $file->getClientMimeType());
                    $knownDocumentExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'rtf'];
                    $isImage = str_starts_with($mimeType, 'image/') || in_array($extension, $imageExtensions, true);
                    $isDocument = str_starts_with($mimeType, 'text/')
                        || str_contains($mimeType, 'pdf')
                        || str_contains($mimeType, 'document')
                        || in_array($extension, [...$knownDocumentExtensions, ...$documentExtensions], true);

                    if (! $isImage && ! $isDocument) {
                        $fail('Please upload images or documents only.');

                        return;
                    }

                    $fileType = $isImage ? 'image' : 'document';
                    $allowedExtensions = $isImage ? $imageExtensions : $documentExtensions;

                    if ($allowedExtensions !== [] && ! in_array($extension, $allowedExtensions, true)) {
                        $fail('The selected file type is not allowed. Allowed: '.implode(', ', $allowedExtensions).'.');

                        return;
                    }

                    $maxSize = $this->maxUploadSize($uploadSettings, $fileType);

                    if ($file->getSize() > $maxSize * 1024 * 1024) {
                        $fail($file->getClientOriginalName().": File exceeds max size of {$maxSize} MB.");
                    }
                }];
            }),
            'titles' => ['nullable', 'array', 'max:10'],
            'titles.*' => ['nullable', 'string', 'max:255'],
        ];
    }

    private function allowedExtensions(array $uploadSettings, string $key): array
    {
        return collect($uploadSettings[$key] ?? [])
            ->map(fn ($extension) => strtolower(trim((string) $extension, " .\t\n\r\0\x0B")))
            ->filter()
            ->values()
            ->all();
    }

    private function maxUploadSize(array $uploadSettings, string $fileType): int
    {
        $typeSize = (int) ($uploadSettings["max_{$fileType}_size"] ?? 0);

        return $typeSize > 0 ? $typeSize : max(1, (int) ($uploadSettings['max_upload_size'] ?? 25));
    }
}
