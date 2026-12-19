<?php

namespace Addons\Sslcommerz\Http\Controllers;

use Addons\Sslcommerz\Http\Requests\SaveSslcommerzStoreRequest;
use Addons\Sslcommerz\Services\SslcommerzClient;
use Addons\Sslcommerz\Services\SslcommerzGateway;
use Addons\Sslcommerz\Services\SslcommerzSettings;
use App\Http\Controllers\Controller;
use App\Services\CurrencyService;
use App\Services\PaymentMethodService;
use App\Support\ApiResponse;
use App\Support\Payments\GatewayException;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;

class SslcommerzSettingController extends Controller
{
    public function __construct(
        private readonly SslcommerzSettings $settings,
        private readonly SslcommerzClient $client,
        private readonly SslcommerzGateway $gateway,
        private readonly CurrencyService $currencies,
        private readonly PaymentMethodService $methods,
    ) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->payload());
    }

    public function update(SaveSslcommerzStoreRequest $request): JsonResponse
    {
        $store = [trim($request->validated('store_id')), $request->validated('store_password'), $request->validated('mode') === 'sandbox'];

        // Customers would only find out about wrong keys when they try to pay.
        try {
            $this->client->checkStore(...$store);
        } catch (GatewayException $exception) {
            throw ValidationException::withMessages(['store_id' => $exception->getMessage()]);
        }
        $this->settings->saveStore(...$store);
        $this->methods->ensureGateway($this->gateway->key(), $this->gateway->name(), '/sslcommerz');

        return ApiResponse::success($this->payload(), 'SSLCommerz is connected.');
    }

    public function destroy(): JsonResponse
    {
        $this->settings->clear();

        return ApiResponse::success($this->payload(), 'SSLCommerz is disconnected.');
    }

    private function payload(): array
    {
        $storeId = $this->settings->storeId();
        $currency = $this->currencies->defaultCode();

        return [
            'connected' => $this->settings->complete(),
            'mode' => $this->settings->testMode() ? 'sandbox' : 'live',
            'store_hint' => $storeId !== '' ? mb_substr($storeId, 0, 3).'••••' : null,
            // Without a rate the amount cannot be charged in taka.
            'missing_rate' => $this->currencies->convert(1, $currency, $this->gateway->currency()) === null ? $currency : null,
            'notify_url' => route('ecommerce.payments.notify', ['gateway' => $this->gateway->key()]),
        ];
    }
}
