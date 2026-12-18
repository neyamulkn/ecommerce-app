<?php

namespace App\Services\Payment;

use App\Models\PaymentTransaction;
use Spatie\LaravelPdf\Facades\Pdf;

class PaymentReceiptService
{
    public function inline(PaymentTransaction $payment): mixed
    {
        $payment->load('customer', 'invoice.customer');

        return Pdf::view($this->view($payment), ['payment' => $payment])
            ->driver('dompdf')
            ->name($payment->payment_no.'.pdf');
    }

    public function download(PaymentTransaction $payment): mixed
    {
        $payment->load('customer', 'invoice.customer');

        return Pdf::view($this->view($payment), ['payment' => $payment])
            ->driver('dompdf')
            ->download($payment->payment_no.'.pdf');
    }

    private function view(PaymentTransaction $payment): string
    {
        return $payment->type === 'expense_payment'
            ? 'pdf.expense-payment-voucher'
            : 'pdf.payment-receipt';
    }
}
