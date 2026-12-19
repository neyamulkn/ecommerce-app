<?php

namespace Modules\Ecommerce\Services;

use App\Contracts\Payments\PaymentGateway;
use App\Models\OnlinePayment;
use App\Models\PaymentMethod;
use App\Services\CurrencyService;
use App\Services\Invoice\InvoiceManager;
use App\Services\Payment\PaymentGateways;
use App\Support\Payments\GatewayCheckout;
use App\Support\Payments\GatewayException;
use App\Support\Payments\GatewayResult;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;

/**
 * Takes order payments through gateway add-ons. A payment only counts after the gateway itself confirmed it to this
 * server; what the customer's browser says is never believed.
 */
class EcommerceOnlinePaymentService
{
    public function __construct(
        private readonly PaymentGateways $gateways,
        private readonly EcommerceSettingsService $settings,
        private readonly CurrencyService $currencies,
        private readonly InvoiceManager $invoices,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderApprovalService $approval,
        private readonly EcommerceOrderLifecycleService $lifecycle,
        private readonly EcommerceOrderNotifier $notifier,
    ) {}

    public function isOnline(?PaymentMethod $method): bool
    {
        return $method !== null && data_get($method->configuration, 'type') === PaymentGateways::METHOD_TYPE;
    }

    /** @return Collection<int, PaymentMethod> the gateways customers can use now, in the shop's own order */
    public function methods(): Collection
    {
        return $this->settings->checkoutPaymentMethods()
            ->filter(fn (PaymentMethod $method): bool => $this->isOnline($method))
            ->values();
    }

    /** @return array{key: string, name: string, description: string, logo: ?string, currency: string, test_mode: bool} */
    public function present(PaymentMethod $method): array
    {
        $gateway = $this->gateways->ready($method->key);

        return [
            'key' => $method->key,
            'name' => $method->name,
            'description' => (string) $gateway?->description(),
            'logo' => $method->logo,
            'currency' => (string) $gateway?->currency(),
            'test_mode' => (bool) $gateway?->testMode(),
        ];
    }

    /** What the customer should pay online now: the whole balance, or the advance of a cash on delivery order. */
    public function amountToPay(EcommerceOrder $order): float
    {
        $invoice = $order->activeInvoice;
        if (! $invoice
            || in_array($order->order_status, ['cancelled', 'returned', 'partially_returned'], true)
            // The customer already sent this money another way and staff are checking it.
            || data_get($order->metadata, 'payment_submission.status') === 'pending_review'
            || $invoice->payments()->where('type', 'refund')->where('status', 'completed')->exists()) {
            return 0.0;
        }

        $due = (float) $invoice->due_amount;
        if (data_get($order->metadata, 'cod') === null && data_get($order->metadata, 'payment_method_type') !== 'cash') {
            return round(max(0, $due), 2);
        }

        $paid = (float) $invoice->paid_amount - (float) data_get($order->metadata, 'store_credit_applied', 0);

        return round(max(0, min($due, (float) data_get($order->metadata, 'cod.advance', 0) - $paid)), 2);
    }

    /** The secret page where this order can be paid, also without an account. */
    public function payPath(EcommerceOrder $order): string
    {
        return '/order-payment/'.$this->token($order);
    }

    public function findByToken(string $token): EcommerceOrder
    {
        $order = EcommerceOrder::query()->find((int) Str::before($token, '-'));
        abort_unless($order && hash_equals($this->token($order), $token), 404);

        return $order;
    }

    /** Stops an order that the gateway would refuse before it takes any stock. */
    public function ensureAccepts(PaymentMethod $method, float $amount, string $currency): void
    {
        $this->charge($this->gateway($method->key), $amount, $currency);
    }

    /** Opens a payment at the gateway and returns the address of its page. */
    public function start(EcommerceOrder $order, string $gatewayKey): string
    {
        $gateway = $this->gateway($gatewayKey);
        // An earlier try may have gone through without us knowing.
        $this->check($order, force: true);
        $order->refresh()->load(['activeInvoice', 'items']);
        $amount = $this->amountToPay($order);
        if ($amount <= 0) {
            throw ValidationException::withMessages(['payment' => 'Nothing is left to pay for this order.']);
        }

        $payment = OnlinePayment::query()->create([
            'number' => $order->id.'-'.Str::upper(Str::random(16)),
            'gateway' => $gateway->key(),
            'source_type' => $order->getMorphClass(),
            'source_id' => $order->id,
            'amount' => $amount,
            'currency' => $order->currency,
            'charged_amount' => $this->charge($gateway, $amount, $order->currency),
            'charged_currency' => $gateway->currency(),
        ]);
        $back = fn (string $result): string => route('ecommerce.payments.return', ['number' => $payment->number, 'result' => $result]);

        try {
            $session = $gateway->start(new GatewayCheckout(
                number: $payment->number,
                amount: (float) $payment->charged_amount,
                currency: $payment->charged_currency,
                description: $order->items->map(fn (EcommerceOrderItem $item): string => $item->product_name)->implode(', ') ?: $order->order_number,
                quantity: max(1, (int) $order->items->sum('quantity')),
                customerName: (string) $order->customer_name,
                customerEmail: $order->customer_email,
                customerPhone: $order->customer_phone,
                address: $order->billing_address ?: ($order->shipping_address ?? []),
                successUrl: $back('success'),
                failUrl: $back('failed'),
                cancelUrl: $back('cancelled'),
                notifyUrl: route('ecommerce.payments.notify', ['gateway' => $gateway->key()]),
            ));
        } catch (GatewayException $exception) {
            $payment->update(['status' => OnlinePayment::FAILED, 'note' => Str::limit($exception->getMessage(), 250)]);

            throw $exception;
        }
        $payment->update(['session_reference' => $session->reference]);

        return $session->url;
    }

    /** Settles the payment a gateway sent a message about. */
    public function receive(string $gatewayKey, Request $request): void
    {
        $number = $this->gateways->ready($gatewayKey)?->paymentNumber($request);
        $payment = $number ? OnlinePayment::query()->where('gateway', $gatewayKey)->where('number', $number)->first() : null;
        if ($payment) {
            $this->settle($payment, $request->all());
        }
    }

    /** Asks the gateways about tries that have no answer yet. */
    public function check(EcommerceOrder $order, bool $force = false): void
    {
        OnlinePayment::query()
            ->where('source_type', $order->getMorphClass())
            ->where('source_id', $order->id)
            ->whereIn('status', OnlinePayment::OPEN)
            ->whereNotNull('session_reference')
            ->where('created_at', '>', now()->subDays(2))
            // A waiting page asks every few seconds; the gateway should not hear all of them.
            ->when(! $force, fn ($query) => $query->where(fn ($query) => $query
                ->whereNull('checked_at')->orWhere('checked_at', '<', now()->subSeconds(4))))
            ->latest('id')
            ->limit(5)
            ->get()
            ->each(fn (OnlinePayment $payment) => $this->settle($payment));
    }

    /**
     * Asks the gateway what happened and records the money once, however often and from wherever this is called.
     *
     * @param  array<string, mixed>  $hint
     *
     * @throws GatewayException
     */
    public function settle(OnlinePayment $payment, array $hint = []): OnlinePayment
    {
        $gateway = $this->gateways->ready($payment->gateway);
        if (! $payment->isOpen() || ! $gateway) {
            return $payment;
        }

        $result = $gateway->verify($payment->number, $hint);
        if ($result->state !== GatewayResult::PAID) {
            OnlinePayment::query()->whereKey($payment->id)->whereIn('status', OnlinePayment::OPEN)->update([
                'checked_at' => now(),
                ...($result->state === GatewayResult::PENDING ? [] : [
                    'status' => $result->state === GatewayResult::CANCELLED ? OnlinePayment::CANCELLED : OnlinePayment::FAILED,
                    'note' => $result->note ? Str::limit($result->note, 250) : null,
                ]),
            ]);

            return $payment->refresh();
        }

        return $this->record($payment, $gateway, $result);
    }

    private function record(OnlinePayment $payment, PaymentGateway $gateway, GatewayResult $result): OnlinePayment
    {
        $recorded = false;
        [$payment, $order] = DB::transaction(function () use ($payment, $gateway, $result, &$recorded): array {
            $payment = OnlinePayment::query()->lockForUpdate()->findOrFail($payment->id);
            $order = EcommerceOrder::query()->lockForUpdate()->findOrFail($payment->source_id);
            if (! $payment->isOpen()) {
                return [$payment, $order];
            }

            $recorded = true;
            $reused = blank($result->reference) || OnlinePayment::query()
                ->where('gateway', $payment->gateway)
                ->where('gateway_reference', $result->reference)
                ->exists();
            $payment->fill([
                'gateway_reference' => $reused ? null : $result->reference,
                'label' => $result->label ? Str::limit($result->label, 100, '') : null,
                'note' => $result->note ? Str::limit($result->note, 250) : null,
                'response' => $result->details,
                'checked_at' => now(),
                'paid_at' => now(),
            ]);

            $invoice = $order->activeInvoice()->lockForUpdate()->first();
            $problem = match (true) {
                $reused => "{$gateway->name()} sent a payment reference that was already used.",
                $result->currency !== $payment->charged_currency || abs($result->amount - (float) $payment->charged_amount) > 0.009 => "{$gateway->name()} reports {$result->currency} ".number_format($result->amount, 2)
                        ." instead of {$payment->charged_currency} ".number_format((float) $payment->charged_amount, 2).'.',
                $order->order_status === 'cancelled' || ! $invoice => 'The customer paid after the order was cancelled.',
                (float) $invoice->due_amount + 0.009 < (float) $payment->amount => 'The customer paid, but the order was already paid.',
                default => null,
            };
            if ($problem) {
                $payment->fill(['status' => OnlinePayment::REVIEW, 'note' => $problem])->save();
                $this->activities->payment($order, 'online_payment_review', 'Online payment needs attention', $problem);

                return [$payment, $order];
            }

            $pretend = $gateway->testMode() && app()->isProduction();
            $note = $pretend ? "{$gateway->name()} is in test mode: no real money was received." : $result->note;
            if ($result->risky || $pretend) {
                // Saved first, so the order is not confirmed by itself below.
                $order->update(['metadata' => [...($order->metadata ?? []), 'online_payment' => [
                    ...(array) data_get($order->metadata, 'online_payment'), 'risky' => true,
                ]]]);
            }
            $transaction = $this->invoices->recordPayment($invoice, [
                'amount' => min((float) $payment->amount, (float) $invoice->due_amount),
                'method' => $payment->gateway,
                'method_info' => collect([$gateway->name(), $payment->label])->filter()->implode(' - '),
                'reference_no' => $payment->number,
                'gateway_transaction_id' => $payment->gateway_reference,
                'gateway_response' => $result->details,
                'module_key' => 'ecommerce',
                'customer_id' => $order->customer_id,
                'note' => $note,
                'meta' => ['source' => 'online_payment', 'online_payment_id' => $payment->id],
            ]);
            $payment->fill(['status' => OnlinePayment::PAID, 'note' => $note, 'payment_transaction_id' => $transaction->id])->save();
            $this->activities->payment(
                $order,
                'payment_received',
                'Online payment received',
                "{$gateway->name()} confirmed {$transaction->currency} {$transaction->amount} ({$transaction->payment_no})."
                    .($note ? " {$note}" : ''),
            );

            return [$payment, $order];
        });

        if ($recorded) {
            $this->afterPayment($order->refresh(), $payment);
        }

        return $payment;
    }

    private function afterPayment(EcommerceOrder $order, OnlinePayment $payment): void
    {
        if ($payment->status === OnlinePayment::REVIEW) {
            defer(fn () => $this->notifier->onlinePaymentNeedsAttention($order, "{$order->order_number}: {$payment->note}"));

            return;
        }

        $online = data_get($order->metadata, 'online_payment');
        if ($online && ! data_get($online, 'risky') && $order->order_status === 'pending'
            && $this->approval->initialStatus($order->customer, (float) $order->grand_total) === 'confirmed') {
            $order = $this->lifecycle->transition($order, 'confirmed', source: 'payment');
        }

        // The order was kept quiet until it was paid, so the first message is "Thanks for your order".
        $announce = $online && ! data_get($online, 'announced');
        if ($announce) {
            $order->update(['metadata' => [...$order->metadata, 'online_payment' => [...$online, 'announced' => true]]]);
        }
        // Emails are sent after the answer, so nobody waits for them on the way back from the gateway.
        defer(function () use ($order, $payment, $announce): void {
            $announce
                ? $this->notifier->orderPlaced($order)
                : $this->notifier->paymentReceived($order, (float) $payment->amount, $payment->currency, (string) $payment->transaction?->payment_no);
        });
    }

    private function gateway(string $key): PaymentGateway
    {
        $method = $this->methods()->firstWhere('key', $key);

        return ($method ? $this->gateways->ready($key) : null)
            ?? throw ValidationException::withMessages(['payment_method' => 'This payment option is not available right now.']);
    }

    /** The amount in the gateway's own currency. */
    private function charge(PaymentGateway $gateway, float $amount, string $currency): float
    {
        $charged = $this->currencies->convert($amount, $currency, $gateway->currency());
        if ($charged === null) {
            report(new GatewayException("{$gateway->name()} charges in {$gateway->currency()}, which has no exchange rate in Currencies."));

            throw ValidationException::withMessages(['payment_method' => 'This payment option is not available right now.']);
        }

        $charged = round($charged, 2);
        [$minimum, $maximum] = $gateway->limits();
        if ($charged < $minimum || $charged > $maximum) {
            $money = fn (float $value): string => $gateway->currency().' '.number_format($value);

            throw ValidationException::withMessages([
                'payment_method' => "{$gateway->name()} accepts payments from {$money($minimum)} to {$money($maximum)}. Choose another payment method.",
            ]);
        }

        return $charged;
    }

    private function token(EcommerceOrder $order): string
    {
        return $order->id.'-'.substr(hash_hmac('sha256', "order-payment|{$order->id}|{$order->order_number}", (string) config('app.key')), 0, 40);
    }
}
