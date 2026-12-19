<?php

namespace App\Contracts\Payments;

use App\Support\Payments\GatewayCheckout;
use App\Support\Payments\GatewayException;
use App\Support\Payments\GatewayRefund;
use App\Support\Payments\GatewayResult;
use App\Support\Payments\GatewaySession;
use Illuminate\Http\Request;

/**
 * A company that takes online payments on its own page. Each one is an add-on that tags its class with self::TAG
 * and has a payment method with the same key (PaymentMethodService::ensureGateway).
 */
interface PaymentGateway
{
    public const TAG = 'payment.gateways';

    /** Stored on payments, so it must never change. */
    public function key(): string;

    public function name(): string;

    /** What customers can pay with, e.g. "bKash, Nagad and cards". */
    public function description(): string;

    /** Whether the shop has entered its account keys. */
    public function ready(): bool;

    /** Whether payments are only pretend: no real money moves. */
    public function testMode(): bool;

    /** The currency the gateway charges in. */
    public function currency(): string;

    /** @return array{0: float, 1: float} the smallest and largest payment, in the gateway's currency */
    public function limits(): array;

    /** @throws GatewayException */
    public function start(GatewayCheckout $checkout): GatewaySession;

    /** Our payment number inside a message the gateway sent by itself (IPN, webhook). */
    public function paymentNumber(Request $request): ?string;

    /**
     * Asks the gateway itself what happened to a payment.
     *
     * @param  array<string, mixed>  $hint  What the customer's browser or a message said. Anyone can send it, so it may
     *                                      only help to find the payment, never prove it.
     *
     * @throws GatewayException
     */
    public function verify(string $number, array $hint = []): GatewayResult;

    /**
     * @param  string  $reference  The gateway's own reference of the payment
     * @param  string  $number  Our unique number of this refund, the same when a refund is tried again
     *
     * @throws GatewayException
     */
    public function refund(string $reference, string $number, float $amount, string $reason): GatewayRefund;

    /** @throws GatewayException */
    public function refundStatus(string $refundReference): GatewayRefund;
}
