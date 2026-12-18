<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateFinanceSettingsRequest;
use App\Services\FinanceSettingsService;
use Illuminate\Http\JsonResponse;

class FinanceSettingsController extends Controller
{
    public function __construct(private readonly FinanceSettingsService $settings) {}

    public function show(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Finance settings loaded successfully.',
            'data' => $this->settings->all(),
        ]);
    }

    public function update(UpdateFinanceSettingsRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Finance settings saved successfully.',
            'data' => $this->settings->update($request->validated()),
        ]);
    }
}
