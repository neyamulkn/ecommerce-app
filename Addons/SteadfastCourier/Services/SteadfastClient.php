<?php

namespace Addons\SteadfastCourier\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Modules\Ecommerce\Exceptions\CourierException;

/** Steadfast's merchant API: https://steadfast.com.bd/user/api/guide */
class SteadfastClient
{
    private const BASE_URL = 'https://portal.packzy.com/api/v1';

    public function __construct(private readonly SteadfastSettings $settings) {}

    public function balance(?string $apiKey = null, ?string $secretKey = null): float
    {
        return (float) $this->request('get', '/get_balance', [], $apiKey, $secretKey)->json('current_balance');
    }

    /** @return array<string, mixed> the consignment */
    public function createOrder(array $order): array
    {
        $response = $this->request('post', '/create_order', $order);
        $consignment = $response->json('consignment');

        if (! is_array($consignment) || blank($consignment['consignment_id'] ?? null)) {
            throw new CourierException($this->reason($response));
        }

        return $consignment;
    }

    public function status(string $path): string
    {
        $response = $this->request('get', $path);
        $status = $response->json('delivery_status');

        return is_string($status) && $status !== '' ? $status : throw new CourierException($this->reason($response));
    }

    private function request(string $method, string $path, array $data = [], ?string $apiKey = null, ?string $secretKey = null): Response
    {
        try {
            $response = Http::baseUrl(self::BASE_URL)
                ->withHeaders(['Api-Key' => $apiKey ?? $this->settings->apiKey(), 'Secret-Key' => $secretKey ?? $this->settings->secretKey()])
                ->acceptJson()->asJson()
                ->connectTimeout(5)->timeout(15)
                ->{$method}($path, $data);
        } catch (ConnectionException) {
            throw new CourierException('Steadfast did not answer. Try again in a moment.', uncertain: true);
        }

        return match (true) {
            $response->status() === 401 => throw new CourierException('Steadfast did not accept the API keys. Check them in the Steadfast settings.', account: true),
            $response->status() === 403 => throw new CourierException('Your Steadfast account cannot book yet. Complete the ownership (NID) verification in their dashboard.', account: true),
            $response->status() === 429 => throw new CourierException('Steadfast is refusing requests for now. Wait an hour and check the API keys.', account: true),
            $response->serverError() => throw new CourierException('Steadfast has a problem right now. Try again in a moment.', uncertain: true),
            default => $response,
        };
    }

    private function reason(Response $response): string
    {
        $error = collect((array) $response->json('errors'))->flatten()->filter(fn ($error): bool => is_string($error))->first()
            ?? $response->json('message');

        return is_string($error) && $error !== '' ? "Steadfast: {$error}" : 'Steadfast did not accept this parcel.';
    }
}
