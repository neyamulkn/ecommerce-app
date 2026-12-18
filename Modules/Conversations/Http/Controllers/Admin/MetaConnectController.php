<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Conversations\Http\Requests\MetaConnectDiscoverRequest;
use Modules\Conversations\Http\Requests\MetaConnectRequest;
use Modules\Conversations\Services\MetaConnectService;
use RuntimeException;

class MetaConnectController extends Controller
{
    public function __construct(private readonly MetaConnectService $connect)
    {
    }

    public function config(): JsonResponse
    {
        return ApiResponse::success($this->connect->config());
    }

    public function discover(MetaConnectDiscoverRequest $request): JsonResponse
    {
        try {
            $result = $this->connect->discover(
                $request->validated('code'),
                (int) $request->user()->id,
                (array) $request->validated('waba_ids', [])
            );
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($result);
    }

    public function connect(MetaConnectRequest $request): JsonResponse
    {
        try {
            $results = $this->connect->connect(
                $request->validated('session'),
                (int) $request->user()->id,
                $request->safe()->only(['whatsapp', 'messenger', 'instagram', 'pin'])
            );
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success(['results' => $results], 'Accounts connected.');
    }
}
