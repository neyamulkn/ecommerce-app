<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Conversations\Services\SampleConversationService;

class SampleConversationController extends Controller
{
    public function __construct(private readonly SampleConversationService $samples) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->samples->summary());
    }

    public function store(Request $request): JsonResponse
    {
        return ApiResponse::success(
            $this->samples->import($request->user()?->id),
            'Sample conversations imported.'
        );
    }

    public function destroy(): JsonResponse
    {
        return ApiResponse::success($this->samples->clear(), 'Sample conversations removed.');
    }
}
