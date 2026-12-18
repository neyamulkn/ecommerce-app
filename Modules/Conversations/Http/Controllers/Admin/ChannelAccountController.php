<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Conversations\Http\Requests\ChannelAccountRequest;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Services\ChannelAccountService;
use RuntimeException;

class ChannelAccountController extends Controller
{
    public function __construct(private readonly ChannelAccountService $accounts)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $accounts = $this->accounts->list($request->only(['search', 'per_page']));

        return ApiResponse::paginated($accounts, $accounts->items());
    }

    public function store(ChannelAccountRequest $request): JsonResponse
    {
        $account = $this->accounts->create($request->validated(), $request->user()?->id);

        return ApiResponse::success($account, 'channel account created.', 201);
    }

    public function update(ChannelAccountRequest $request, ChannelAccount $account): JsonResponse
    {
        $data = $request->validated();

        if (array_key_exists('access_token', $data) && ! $data['access_token']) {
            unset($data['access_token']);
        }

        if (array_key_exists('app_secret', $data) && ! $data['app_secret']) {
            unset($data['app_secret']);
        }

        $account = $this->accounts->update($account, $data, $request->user()?->id);

        return ApiResponse::success($account, 'channel account updated.');
    }

    public function destroy(ChannelAccount $account): JsonResponse
    {
        try {
            $this->accounts->delete($account);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success(null, 'channel account deleted.');
    }

    public function testConnection(ChannelAccount $account): JsonResponse
    {
        $result = $this->accounts->testConnection($account);

        if (! $result['success']) {
            return ApiResponse::error($result['message'], 422);
        }

        return ApiResponse::success($account->refresh(), $result['message']);
    }

    public function verifyWebhook(ChannelAccount $account): JsonResponse
    {
        $result = $this->accounts->verifyWebhook($account);

        if (! $result['success']) {
            return ApiResponse::error($result['message'], 422);
        }

        return ApiResponse::success($account->refresh(), $result['message']);
    }

    public function accessToken(ChannelAccount $account): JsonResponse
    {
        return ApiResponse::success([
            'access_token' => $account->access_token,
        ]);
    }
}
