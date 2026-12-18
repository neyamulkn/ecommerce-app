<?php

namespace Addons\EcommerceB2BWholesale\Services;

use Addons\EcommerceB2BWholesale\Models\B2BWholesaleApplication;
use Addons\EcommerceB2BWholesale\Models\B2BWholesaleApplicationDocument;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class B2BWholesaleApplicationDocumentService
{
    public function store(B2BWholesaleApplication $application, UploadedFile $file, string $type): B2BWholesaleApplicationDocument
    {
        $disk = 'local';
        $path = $file->storeAs(
            "ecommerce-b2b-wholesale/applications/{$application->id}",
            Str::uuid().'.'.$file->getClientOriginalExtension(),
            $disk,
        );

        return $application->documents()->create([
            'document_type' => $type,
            'disk' => $disk,
            'path' => $path,
            'file_name' => $file->getClientOriginalName(),
            'mime_type' => $file->getMimeType(),
            'file_size' => $file->getSize(),
        ]);
    }

    public function download(B2BWholesaleApplicationDocument $document): mixed
    {
        abort_unless(Storage::disk($document->disk)->exists($document->path), 404);

        return Storage::disk($document->disk)->download($document->path, $document->file_name);
    }
}
