<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\UpdateFeedService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthorUpdateController extends Controller
{
    public function __construct(
        protected UpdateFeedService $updateFeedService
    ) {}

    public function check(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'purchase_code' => ['required', 'string'],
            'domain' => ['required', 'string'],
            'current_version' => ['required', 'string'],
            'customer_name' => ['nullable', 'string'],
            'customer_email' => ['nullable', 'email'],
        ]);

        $payload = $this->updateFeedService->buildNextReleasePayload(
            $validated['current_version'],
            $validated['purchase_code'],
            $validated['domain'],
            [
                'customer_name' => $validated['customer_name'] ?? null,
                'customer_email' => $validated['customer_email'] ?? null,
                'ip_address' => $request->ip(),
            ]
        );

        return response()->json($payload);
    }
}
