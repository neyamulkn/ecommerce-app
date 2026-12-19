<?php

namespace Addons\SteadfastCourier\Http\Controllers;

use Addons\SteadfastCourier\Http\Requests\SaveSteadfastKeysRequest;
use Addons\SteadfastCourier\Services\SteadfastClient;
use Addons\SteadfastCourier\Services\SteadfastSettings;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Exceptions\CourierException;

class SteadfastSettingController extends Controller
{
    public function __construct(
        private readonly SteadfastSettings $settings,
        private readonly SteadfastClient $client,
    ) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->payload());
    }

    /** The webhook token is only for staff who may change the settings. */
    public function webhook(): JsonResponse
    {
        return ApiResponse::success(['token' => $this->settings->webhookToken()]);
    }

    public function update(SaveSteadfastKeysRequest $request): JsonResponse
    {
        [$apiKey, $secretKey] = [$request->validated('api_key'), $request->validated('secret_key')];

        // Wrong keys are never saved: Steadfast locks the account after repeated refusals.
        try {
            $balance = $this->client->balance($apiKey, $secretKey);
        } catch (CourierException $exception) {
            throw ValidationException::withMessages(['api_key' => $exception->getMessage()]);
        }
        $this->settings->saveKeys($apiKey, $secretKey);

        return ApiResponse::success([...$this->payload(), 'balance' => $balance], 'Steadfast is connected.');
    }

    public function destroy(): JsonResponse
    {
        $this->settings->clear();

        return ApiResponse::success($this->payload(), 'Steadfast is disconnected.');
    }

    private function payload(): array
    {
        $key = $this->settings->apiKey();

        return [
            'connected' => $this->settings->complete(),
            'api_key_hint' => $key !== '' ? '••••'.substr($key, -4) : null,
            'webhook_url' => url('/api/v1/steadfast-courier/webhook'),
        ];
    }
}
