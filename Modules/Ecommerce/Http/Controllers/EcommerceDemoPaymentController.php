<?php

namespace Modules\Ecommerce\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\View\View;
use Illuminate\Http\RedirectResponse;
use Modules\Ecommerce\Services\DemoPaymentGateway;

/** The page of DemoPaymentGateway; it does not exist outside a local site. */
class EcommerceDemoPaymentController extends Controller
{
    public function __construct(private readonly DemoPaymentGateway $gateway) {}

    public function show(string $number): View
    {
        $payment = $this->gateway->ready() ? $this->gateway->payment($number) : null;
        abort_unless($payment !== null, 404);

        return view()->file(__DIR__.'/../../Resources/views/demo-payment.blade.php', ['number' => $number, 'payment' => $payment]);
    }

    public function finish(string $number, string $result): RedirectResponse
    {
        $url = $this->gateway->ready() ? $this->gateway->finish($number, $result) : null;
        abort_unless($url !== null, 404);

        return redirect()->to($url, 303);
    }
}
