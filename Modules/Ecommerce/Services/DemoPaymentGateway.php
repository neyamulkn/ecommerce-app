<?php

namespace Modules\Ecommerce\Services;

use App\Contracts\Payments\PaymentGateway;
use App\Support\Payments\GatewayCheckout;
use App\Support\Payments\GatewayException;
use App\Support\Payments\GatewayRefund;
use App\Support\Payments\GatewayResult;
use App\Support\Payments\GatewaySession;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * A pretend gateway for trying online payment on a developer's computer, without an account: its page has a button
 * for every way a payment can end. EcommerceOrderDemoSeeder adds its payment method.
 */
class DemoPaymentGateway implements PaymentGateway
{
    public const KEY = 'demo_payment';

    public function __construct(private readonly Application $app) {}

    public function key(): string
    {
        return self::KEY;
    }

    public function name(): string
    {
        return 'Demo payment';
    }

    public function description(): string
    {
        return 'For testing only, no real money';
    }

    public function ready(): bool
    {
        return $this->app->environment('local');
    }

    public function testMode(): bool
    {
        return true;
    }

    public function currency(): string
    {
        return 'BDT';
    }

    public function limits(): array
    {
        return [10, 500000];
    }

    public function start(GatewayCheckout $checkout): GatewaySession
    {
        Cache::put($this->cacheKey($checkout->number), [
            'state' => GatewayResult::PENDING,
            'amount' => $checkout->amount,
            'currency' => $checkout->currency,
            'urls' => ['success' => $checkout->successUrl, 'failed' => $checkout->failUrl, 'cancelled' => $checkout->cancelUrl],
        ], now()->addDays(3));

        return new GatewaySession(route('ecommerce.payments.demo', $checkout->number), $checkout->number);
    }

    public function paymentNumber(Request $request): ?string
    {
        return null;
    }

    public function verify(string $number, array $hint = []): GatewayResult
    {
        $payment = $this->payment($number) ?? throw new GatewayException('The demo payment was not found.');

        return new GatewayResult(
            state: $payment['state'],
            reference: "demo-{$number}",
            amount: (float) $payment['amount'],
            currency: $payment['currency'],
            label: 'Demo card',
            note: $payment['state'] === GatewayResult::FAILED ? 'The demo card was refused.' : null,
            details: ['demo' => true],
        );
    }

    public function refund(string $reference, string $number, float $amount, string $reason): GatewayRefund
    {
        return new GatewayRefund(GatewayRefund::PROCESSING, $number);
    }

    public function refundStatus(string $refundReference): GatewayRefund
    {
        return new GatewayRefund(GatewayRefund::REFUNDED, $refundReference);
    }

    /** @return array{state: string, amount: float, currency: string, urls: array<string, string>}|null */
    public function payment(string $number): ?array
    {
        return Cache::get($this->cacheKey($number));
    }

    /** Presses a button on the demo page and returns where the customer goes next. */
    public function finish(string $number, string $result): ?string
    {
        $payment = $this->payment($number);
        if (! $payment) {
            return null;
        }
        Cache::put($this->cacheKey($number), [...$payment, 'state' => match ($result) {
            'success' => GatewayResult::PAID,
            'failed' => GatewayResult::FAILED,
            default => GatewayResult::CANCELLED,
        }], now()->addDays(3));

        return $payment['urls'][$result] ?? $payment['urls']['cancelled'];
    }

    private function cacheKey(string $number): string
    {
        return "demo-payment:{$number}";
    }
}
