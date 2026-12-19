<?php

namespace Modules\Ecommerce\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\OnlinePayment;
use App\Support\ApiResponse;
use App\Support\Payments\GatewayException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Services\EcommerceOnlinePaymentService;

/** The payment page of an order. Its secret link replaces a login, so it shows no name, address or phone. */
class EcommerceOnlinePaymentController extends Controller
{
    public function __construct(private readonly EcommerceOnlinePaymentService $payments) {}

    public function show(Request $request, string $token): JsonResponse
    {
        $order = $this->payments->findByToken($token);
        if ($request->boolean('check')) {
            try {
                $this->payments->check($order);
            } catch (GatewayException) {
                // The page keeps asking.
            }
        }

        return ApiResponse::success($this->payload($order->refresh()));
    }

    public function start(Request $request, string $token): JsonResponse
    {
        $data = $request->validate(['gateway' => ['required', 'string', 'max:40']]);

        try {
            return ApiResponse::success(['redirect_url' => $this->payments->start($this->payments->findByToken($token), $data['gateway'])]);
        } catch (GatewayException $exception) {
            throw ValidationException::withMessages(['payment' => $exception->getMessage()]);
        }
    }

    /** The customer's browser comes back here from the gateway, with GET or POST. */
    public function back(Request $request, string $number, string $result): RedirectResponse
    {
        $payment = OnlinePayment::query()->where('number', $number)
            ->where('source_type', EcommerceOrder::MORPH_CLASS)
            ->firstOrFail();
        try {
            $payment = $this->payments->settle($payment, $request->all());
        } catch (GatewayException) {
            // No answer now: the payment page asks again.
        }
        $order = EcommerceOrder::query()->findOrFail($payment->source_id);

        return redirect()->to($this->payments->payPath($order).($payment->isOpen() ? '?result='.$result : ''), 303);
    }

    /** The gateway's own message (IPN, webhook). Nothing in it is believed: it only makes us ask the gateway. */
    public function notify(Request $request, string $gateway): Response
    {
        try {
            $this->payments->receive($gateway, $request);
        } catch (GatewayException) {
            return response('Try again later.', 503);
        }

        return response('OK');
    }

    private function payload(EcommerceOrder $order): array
    {
        $amount = $this->payments->amountToPay($order);
        $last = OnlinePayment::query()
            ->where('source_type', $order->getMorphClass())->where('source_id', $order->id)
            ->latest('id')->first();

        return [
            'order_number' => $order->order_number,
            // Only for the "View order" link, which needs a login.
            'order_id' => $order->customer_id ? $order->id : null,
            'order_status' => $order->order_status,
            'payment_status' => $order->payment_status,
            'currency' => $order->currency,
            'grand_total' => $order->grand_total,
            'due_amount' => $order->activeInvoice?->due_amount ?? '0.00',
            'amount_to_pay' => number_format($amount, 2, '.', ''),
            'cod' => data_get($order->metadata, 'cod') !== null,
            'last_payment' => $last ? [
                'status' => $last->status,
                'amount' => $last->amount,
                'charged_amount' => $last->charged_amount,
                'charged_currency' => $last->charged_currency,
                'label' => $last->label,
            ] : null,
            'gateways' => $amount > 0 ? $this->payments->methods()->map($this->payments->present(...))->all() : [],
        ];
    }
}
