<?php

namespace App\Services\Communication;

use App\Exceptions\RetryableDeliveryException;
use Illuminate\Http\Client\Response;
use RuntimeException;

/** A provider refused a request in a way that retrying the same request will not fix. */
class ProviderRequestException extends RuntimeException
{
    /**
     * Returns the response when it succeeded. Rate limits, timeouts and server errors are
     * thrown as retryable so the queue tries again; anything else is final.
     */
    public static function check(Response $response, string $provider): Response
    {
        if ($response->successful()) {
            return $response;
        }

        $status = $response->status();
        $message = in_array($status, [401, 403], true)
            ? "{$provider} rejected the credentials. Check the key or token. ({$status}: ".self::readableError($response).')'
            : "{$provider} returned HTTP {$status}: ".self::readableError($response);

        if ($status === 408 || $status === 429 || $status >= 500) {
            throw new RetryableDeliveryException($message);
        }

        throw new self($message);
    }

    /** The provider's own error sentence when its JSON reply has one, otherwise the raw reply. */
    private static function readableError(Response $response): string
    {
        $json = $response->json();
        $candidates = is_array($json) ? [
            'message', 'Message', 'error.message', 'error_description', 'detail', 'errorMessage', 'response_msg',
            'errors.0.detail', 'errors.0.message', 'errors.0.title', 'requestError.serviceException.text', 'title', 'error',
        ] : [];

        foreach ($candidates as $path) {
            $value = data_get($json, $path);
            if (is_string($value) && trim($value) !== '') {
                return mb_substr(trim($value), 0, 500);
            }
        }

        return mb_substr(trim($response->body()), 0, 800) ?: 'no details given';
    }
}
