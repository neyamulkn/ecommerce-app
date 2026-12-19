<?php

namespace App\Services\Payment;

use App\Contracts\Payments\PaymentGateway;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\Collection;

/** The online payment gateways of this site. Nothing is loaded until somebody asks. */
class PaymentGateways
{
    /** The payment method type of a gateway. */
    public const METHOD_TYPE = 'gateway';

    public function __construct(private readonly Application $app) {}

    public function find(string $key): ?PaymentGateway
    {
        return $this->all()->get($key);
    }

    public function ready(string $key): ?PaymentGateway
    {
        $gateway = $this->find($key);

        return $gateway?->ready() ? $gateway : null;
    }

    /** @return Collection<string, PaymentGateway> */
    private function all(): Collection
    {
        return collect($this->app->tagged(PaymentGateway::TAG))
            ->keyBy(fn (PaymentGateway $gateway): string => $gateway->key());
    }
}
