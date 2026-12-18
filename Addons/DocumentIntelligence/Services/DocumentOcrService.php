<?php

namespace Addons\DocumentIntelligence\Services;

use Addons\DocumentIntelligence\Models\OcrScan;
use Addons\DocumentIntelligence\Models\OcrSetting;
use Addons\DocumentIntelligence\Services\Providers\TesseractLocator;
use Addons\DocumentIntelligence\Services\Providers\TesseractOcrProvider;
use App\Support\MediaStorage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Imagick;
use RuntimeException;
use Throwable;

class DocumentOcrService
{
    public function __construct(
        private readonly TesseractOcrProvider $provider,
    ) {
    }

    public function scan(
        UploadedFile $file,
        string $moduleName,
        string $documentType,
        ?string $referenceType,
        ?int $referenceId,
        ?int $userId,
    ): OcrScan {
        $settings = OcrSetting::current();

        if (! $settings->enabled) {
            throw new RuntimeException('OCR is currently disabled. Enable it from OCR Settings first.');
        }

        $path = $this->storeUploadedFile($file, $moduleName, $documentType);

        $scan = OcrScan::query()->create([
            'module_name' => $moduleName,
            'document_type' => $documentType,
            'reference_type' => $referenceType,
            'reference_id' => $referenceId,
            'file_path' => $path,
            'provider' => $settings->provider,
            'language' => $settings->language,
            'status' => OcrScan::STATUS_PROCESSING,
            'created_by' => $userId,
        ]);

        $ocrInputPath = null;

        try {
            $absolutePath = MediaStorage::filesystem(MediaStorage::diskName())->path($path);
            $ocrInputPath = $this->resolveOcrInputPath($absolutePath);

            $extraction = $this->provider->extract($ocrInputPath, [
                'tesseract_path' => app(TesseractLocator::class)->path($settings->tesseract_path),
                'language' => $settings->language,
            ]);

            $parser = app($this->parserClassFor($documentType));
            $parsedData = $parser->parse($extraction['raw_text'] ?? '');

            $scan->update([
                'status' => OcrScan::STATUS_COMPLETED,
                'confidence' => $extraction['confidence'],
                'raw_text' => $settings->store_raw_text ? ($extraction['raw_text'] ?? null) : null,
                'parsed_data' => $parsedData,
            ]);
        } catch (Throwable $exception) {
            $scan->update([
                'status' => OcrScan::STATUS_FAILED,
                'error_message' => $exception->getMessage(),
            ]);

            throw $exception;
        } finally {
            if ($ocrInputPath && $ocrInputPath !== ($absolutePath ?? null) && File::exists($ocrInputPath)) {
                File::delete($ocrInputPath);
            }
        }

        return $scan->refresh();
    }

    public function review(OcrScan $scan, array $reviewedData, int $userId): OcrScan
    {
        $scan->update([
            'status' => OcrScan::STATUS_REVIEWED,
            'reviewed_data' => $reviewedData,
            'reviewed_by' => $userId,
            'reviewed_at' => now(),
        ]);

        return $scan->refresh();
    }

    private function parserClassFor(string $documentType): string
    {
        return config('document-intelligence.parsers.' . $documentType)
            ?? config('document-intelligence.parsers.generic');
    }

    private function storeUploadedFile(UploadedFile $file, string $moduleName, string $documentType): string
    {
        $disk = MediaStorage::diskName();
        $storage = MediaStorage::filesystem($disk);
        $extension = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: 'bin');
        $filename = (string) Str::uuid();
        $directory = "document-intelligence/{$moduleName}/{$documentType}/" . date('Y/m');

        $storage->putFileAs($directory, $file, "{$filename}.{$extension}");

        return "{$directory}/{$filename}.{$extension}";
    }

    /**
     * Tesseract only reads raster images, so a PDF upload needs its first page rasterized
     * via Imagick before OCR. Returns the original path untouched for image uploads.
     */
    private function resolveOcrInputPath(string $absolutePath): string
    {
        if (strtolower(pathinfo($absolutePath, PATHINFO_EXTENSION)) !== 'pdf') {
            return $absolutePath;
        }

        if (! class_exists(Imagick::class)) {
            throw new RuntimeException('PDF scanning requires the PHP Imagick extension. Please upload a JPG/PNG photo of the document instead.');
        }

        $imagick = new Imagick();
        $imagick->setResolution(300, 300);
        $imagick->readImage($absolutePath . '[0]');
        $imagick->setImageFormat('png');

        $tempDirectory = storage_path('app/document-intelligence-tmp');
        File::ensureDirectoryExists($tempDirectory);
        $tempPath = $tempDirectory . DIRECTORY_SEPARATOR . Str::uuid() . '.png';

        $imagick->writeImage($tempPath);
        $imagick->clear();

        return $tempPath;
    }
}
