<?php

namespace Addons\DocumentIntelligence\Http\Controllers;

use Addons\DocumentIntelligence\Models\OcrSetting;
use Addons\DocumentIntelligence\Services\Providers\TesseractLocator;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Process;

class OcrProviderController extends Controller
{
    public function __construct(private readonly TesseractLocator $tesseract) {}

    public function index(): JsonResponse
    {
        $settings = OcrSetting::current();
        $binary = $this->tesseract->find($settings->tesseract_path);

        $providers = collect(config('document-intelligence.providers', []))
            ->map(fn ($provider, $key) => [
                'key' => $key,
                'name' => $provider['label'] ?? $key,
                'available' => (bool) ($provider['available'] ?? false),
                'active' => $settings->provider === $key,
                'enabled' => $settings->enabled,
                'binary_path' => $key === 'tesseract' ? ($binary ?? $settings->tesseract_path) : null,
                'binary_found' => $key === 'tesseract' ? $binary !== null : null,
                'language' => $key === 'tesseract' ? $settings->language : null,
            ])
            ->values();

        return ApiResponse::success(['providers' => $providers]);
    }

    public function test(): JsonResponse
    {
        $settings = OcrSetting::current();

        if ($settings->provider !== 'tesseract') {
            return ApiResponse::success([
                'available' => false,
                'message' => 'Connection test is only available for Tesseract right now. Other providers are coming soon.',
            ]);
        }

        $binary = $this->tesseract->find($settings->tesseract_path);

        if (! $binary) {
            return ApiResponse::success([
                'available' => false,
                'message' => 'Tesseract was not found on the PATH or in the usual install folders. Install it, or set its full path here or as TESSERACT_PATH in .env.',
            ]);
        }

        try {
            $result = Process::timeout(10)->run([$binary, '--version']);
        } catch (\Throwable $exception) {
            return ApiResponse::success(['available' => false, 'message' => $exception->getMessage()]);
        }

        if (! $result->successful()) {
            return ApiResponse::success([
                'available' => false,
                'message' => trim($result->errorOutput()) ?: "Tesseract at {$binary} failed to run.",
            ]);
        }

        $version = trim(explode("\n", $result->output())[0] ?? '');

        return ApiResponse::success([
            'available' => true,
            'path' => $binary,
            'message' => trim(($version ?: 'Tesseract is reachable.')." ({$binary})"),
        ]);
    }
}
