<?php

namespace App\Services\ImportExport\Contracts;

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

interface ImportExportResource
{
    public function metadata(): array;

    public function template(array $requestedColumns): BinaryFileResponse;

    public function preview(UploadedFile $file, array $mapping = []): array;

    public function import(
        UploadedFile $file,
        string $duplicateStrategy,
        array $mapping = [],
        ?User $actor = null,
    ): array;

    public function storeExport(
        array $payload,
        string $path,
        string $disk = 'local',
        ?User $actor = null,
    ): void;
}
