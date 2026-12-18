<?php

namespace Addons\DocumentIntelligence\Http\Controllers;

use Addons\DocumentIntelligence\Http\Requests\UpdateOcrSettingsRequest;
use Addons\DocumentIntelligence\Models\OcrSetting;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class OcrSettingController extends Controller
{
    public function show(): JsonResponse
    {
        return ApiResponse::success([
            'settings' => OcrSetting::current(),
            'providers' => $this->providerCatalog(),
            'document_types' => config('document-intelligence.document_types', []),
        ]);
    }

    public function update(UpdateOcrSettingsRequest $request): JsonResponse
    {
        $settings = OcrSetting::current();
        $settings->update($request->validated());

        return ApiResponse::success([
            'settings' => $settings->refresh(),
            'providers' => $this->providerCatalog(),
            'document_types' => config('document-intelligence.document_types', []),
        ], 'OCR settings saved.');
    }

    private function providerCatalog(): array
    {
        return collect(config('document-intelligence.providers', []))
            ->map(fn ($provider, $key) => [
                'key' => $key,
                'label' => $provider['label'] ?? $key,
                'available' => (bool) ($provider['available'] ?? false),
            ])
            ->values()
            ->all();
    }
}
