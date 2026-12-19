<?php

namespace Addons\Sslcommerz\Services;

use App\Contracts\Payments\PaymentGateway;
use App\Support\Payments\GatewayCheckout;
use App\Support\Payments\GatewayException;
use App\Support\Payments\GatewayRefund;
use App\Support\Payments\GatewayResult;
use App\Support\Payments\GatewaySession;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Str;

/** SSLCommerz hosted page: the customer types card or wallet details there, never on this site. */
class SslcommerzGateway implements PaymentGateway
{
    public const KEY = 'sslcommerz';

    private const CURRENCY = 'BDT';

    public function __construct(
        private readonly SslcommerzSettings $settings,
        private readonly SslcommerzClient $client,
    ) {}

    public function key(): string
    {
        return self::KEY;
    }

    public function name(): string
    {
        return 'SSLCommerz';
    }

    public function description(): string
    {
        return 'bKash, Nagad, cards and internet banking';
    }

    public function ready(): bool
    {
        return $this->settings->complete();
    }

    public function testMode(): bool
    {
        return $this->settings->testMode();
    }

    public function currency(): string
    {
        return self::CURRENCY;
    }

    public function limits(): array
    {
        return [10, 500000];
    }

    public function start(GatewayCheckout $checkout): GatewaySession
    {
        $address = $checkout->address;
        $answer = $this->client->createSession([
            'total_amount' => number_format($checkout->amount, 2, '.', ''),
            'currency' => $checkout->currency,
            'tran_id' => $checkout->number,
            'success_url' => $checkout->successUrl,
            'fail_url' => $checkout->failUrl,
            'cancel_url' => $checkout->cancelUrl,
            'ipn_url' => $checkout->notifyUrl,
            'emi_option' => 0,
            // SSLCommerz refuses empty customer fields, so guests without an email get the shop's.
            'cus_name' => $this->text($checkout->customerName, 50, 'Customer'),
            'cus_email' => $this->text($checkout->customerEmail, 50, (string) config('mail.from.address')),
            'cus_phone' => $this->text($checkout->customerPhone, 20, '01700000000'),
            'cus_add1' => $this->text($address['address_line_1'] ?? $address['address'] ?? null, 50, 'Not given'),
            'cus_city' => $this->text($address['city'] ?? null, 50, 'Dhaka'),
            'cus_postcode' => $this->text($address['postal_code'] ?? null, 30, '1000'),
            'cus_country' => $this->text($address['country'] ?? null, 50, 'Bangladesh'),
            'shipping_method' => 'NO',
            'num_of_item' => $checkout->quantity,
            'product_name' => $this->text($checkout->description, 250, 'Order'),
            'product_category' => 'Ecommerce',
            'product_profile' => 'general',
        ]);

        $url = (string) ($answer['GatewayPageURL'] ?? '');
        if (($answer['status'] ?? null) !== 'SUCCESS' || ! $this->isGatewayUrl($url)) {
            // The reason is about our request or account, so it is for staff, not for the customer.
            report(new GatewayException('SSLCommerz refused a payment: '.Str::limit((string) ($answer['failedreason'] ?? 'no reason given'), 200)));

            throw new GatewayException('SSLCommerz could not open the payment page. Try again or choose another payment method.');
        }

        return new GatewaySession($url, (string) ($answer['sessionkey'] ?? $checkout->number));
    }

    public function paymentNumber(Request $request): ?string
    {
        $number = $request->input('tran_id');

        return is_string($number) && $number !== '' && strlen($number) <= 30 ? $number : null;
    }

    public function verify(string $number, array $hint = []): GatewayResult
    {
        $validationId = $hint['val_id'] ?? null;
        if (is_string($validationId) && $validationId !== '' && strlen($validationId) <= 100) {
            try {
                $payment = $this->client->validate($validationId);
            } catch (GatewayException) {
                // A made-up id. The question by our own number below decides.
                $payment = [];
            }
            // The id came from a browser: it only counts when SSLCommerz says it belongs to this payment.
            if ($this->isPaid($payment) && ($payment['tran_id'] ?? null) === $number) {
                return $this->result($payment);
            }
        }

        // One number has several entries when the customer tried a second card.
        $entries = collect($this->client->transactions(['tran_id' => $number])['element'] ?? [])
            ->filter(fn (mixed $entry): bool => is_array($entry) && ($entry['tran_id'] ?? $number) === $number);

        return $this->result($entries->first($this->isPaid(...)) ?? $entries->last() ?? []);
    }

    public function refund(string $reference, string $number, float $amount, string $reason): GatewayRefund
    {
        $answer = $this->client->transactions([
            'bank_tran_id' => $reference,
            'refund_trans_id' => $number,
            'refund_amount' => number_format($amount, 2, '.', ''),
            'refund_remarks' => $this->text($reason, 250, 'Refund'),
            'v' => 1,
        ]);

        return match ($answer['status'] ?? null) {
            // "processing" means this refund was already asked before.
            'success', 'processing' => new GatewayRefund(GatewayRefund::PROCESSING, ((string) ($answer['refund_ref_id'] ?? '')) ?: null),
            'failed' => throw new GatewayException('SSLCommerz refused the refund: '
                .Str::limit((string) (($answer['errorReason'] ?? '') ?: 'no reason given'), 150)),
            default => throw new GatewayException('SSLCommerz gave no clear answer about the refund.', uncertain: true),
        };
    }

    public function refundStatus(string $refundReference): GatewayRefund
    {
        $answer = $this->client->transactions(['refund_ref_id' => $refundReference]);

        return new GatewayRefund(match ($answer['status'] ?? null) {
            'refunded' => GatewayRefund::REFUNDED,
            'cancelled' => GatewayRefund::REFUSED,
            default => GatewayRefund::PROCESSING,
        }, $refundReference, ((string) ($answer['errorReason'] ?? '')) ?: null);
    }

    private function isPaid(array $payment): bool
    {
        return in_array($payment['status'] ?? null, ['VALID', 'VALIDATED'], true);
    }

    private function result(array $payment): GatewayResult
    {
        $risky = (string) ($payment['risk_level'] ?? '0') === '1';

        return new GatewayResult(
            state: match (true) {
                $this->isPaid($payment) => GatewayResult::PAID,
                in_array($payment['status'] ?? null, ['FAILED', 'EXPIRED'], true) => GatewayResult::FAILED,
                ($payment['status'] ?? null) === 'CANCELLED' => GatewayResult::CANCELLED,
                default => GatewayResult::PENDING,
            },
            reference: ((string) ($payment['bank_tran_id'] ?? '')) ?: null,
            amount: (float) ($payment['currency_amount'] ?? $payment['amount'] ?? 0),
            currency: (string) ($payment['currency_type'] ?? ''),
            label: ((string) ($payment['card_type'] ?? '')) ?: null,
            risky: $risky,
            note: $risky && $this->isPaid($payment)
                ? 'SSLCommerz marks this payment as risky: call the customer before shipping.'
                : (((string) ($payment['error'] ?? '')) ?: null),
            // card_no is already masked, but nobody here needs it.
            details: Arr::only($payment, [
                'status', 'tran_id', 'val_id', 'bank_tran_id', 'amount', 'store_amount', 'currency_type',
                'currency_amount', 'card_type', 'card_issuer', 'tran_date', 'risk_level', 'risk_title',
            ]),
        );
    }

    private function isGatewayUrl(string $url): bool
    {
        $host = strtolower((string) parse_url($url, PHP_URL_HOST));

        return parse_url($url, PHP_URL_SCHEME) === 'https' && ($host === 'sslcommerz.com' || str_ends_with($host, '.sslcommerz.com'));
    }

    private function text(mixed $value, int $limit, string $fallback): string
    {
        $value = is_scalar($value) ? trim((string) $value) : '';

        return mb_substr($value !== '' ? $value : $fallback, 0, $limit);
    }
}
