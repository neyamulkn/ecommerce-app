<?php

namespace Addons\Sslcommerz\Services;

use App\Support\Payments\GatewayException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/** SSLCommerz v4: https://developer.sslcommerz.com/doc/v4/ */
class SslcommerzClient
{
    private const LIVE_URL = 'https://securepay.sslcommerz.com';

    private const SANDBOX_URL = 'https://sandbox.sslcommerz.com';

    private const TRANSACTION_PATH = '/validator/api/merchantTransIDvalidationAPI.php';

    public function __construct(private readonly SslcommerzSettings $settings) {}

    /** Refuses a wrong store ID or password, with a question about a payment that does not exist. */
    public function checkStore(string $storeId, string $storePassword, bool $testMode): void
    {
        $this->transactions(['tran_id' => 'connection-check'], [$storeId, $storePassword, $testMode]);
    }

    /** @return array<string, mixed> */
    public function createSession(array $data): array
    {
        return $this->json($this->send('post', '/gwprocess/v4/api.php', $data));
    }

    /** Payments by our number, or the status of a refund. @return array<string, mixed> */
    public function transactions(array $query, ?array $store = null): array
    {
        return $this->connected($this->json($this->send('get', self::TRANSACTION_PATH, [...$query, 'format' => 'json'], $store)));
    }

    /** @return array<string, mixed> */
    public function validate(string $validationId): array
    {
        return $this->connected($this->json($this->send('get', '/validator/api/validationserverAPI.php', [
            'val_id' => $validationId, 'v' => 1, 'format' => 'json',
        ])));
    }

    private function send(string $method, string $path, array $data, ?array $store = null): Response
    {
        [$storeId, $storePassword, $testMode] = $store
            ?? [$this->settings->storeId(), $this->settings->storePassword(), $this->settings->testMode()];
        $request = Http::baseUrl($testMode ? self::SANDBOX_URL : self::LIVE_URL)
            ->connectTimeout(5)->timeout(20);
        $data += ['store_id' => $storeId, 'store_passwd' => $storePassword];

        try {
            $response = $method === 'post' ? $request->asForm()->post($path, $data) : $request->get($path, $data);
        } catch (ConnectionException) {
            // The original error is left out: its message holds the address with the store password.
            throw new GatewayException('SSLCommerz did not answer. Try again in a moment.', uncertain: true);
        }

        return $response->successful()
            ? $response
            : throw new GatewayException('SSLCommerz has a problem right now. Try again in a moment.', uncertain: true);
    }

    /** @return array<string, mixed> */
    private function json(Response $response): array
    {
        $data = $response->json();

        return is_array($data)
            ? $data
            : throw new GatewayException('SSLCommerz sent an answer that could not be read. Try again in a moment.', uncertain: true);
    }

    /** @return array<string, mixed> */
    private function connected(array $answer): array
    {
        return match ($answer['APIConnect'] ?? null) {
            'DONE' => $answer,
            'FAILED' => throw new GatewayException('SSLCommerz did not accept the store ID and password.'),
            'INACTIVE' => throw new GatewayException('This SSLCommerz store is not active yet.'),
            default => throw new GatewayException('SSLCommerz did not accept the request.'),
        };
    }
}
