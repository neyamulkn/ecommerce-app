@php
    $siteSettings = site_settings('site_settings', [], null, true);
    $brandingSettings = site_settings('branding_settings', [], null, true);
    $companyName = data_get($siteSettings, 'company_legal_name') ?: data_get($siteSettings, 'site_name', config('app.name'));
    $companyAddress = data_get($siteSettings, 'office_address');
    $companyPhone = data_get($siteSettings, 'phone');
    $companyEmail = data_get($siteSettings, 'contact_email');
    $registrationNo = data_get($siteSettings, 'business_registration_number');
    $taxId = data_get($siteSettings, 'tax_id');
    $logoSource = \App\Support\PdfDocumentFormatter::logoSource($brandingSettings);

    $receivedMoney = in_array($payment->type, ['payment', 'deposit'], true) ? data_get($payment->meta, 'received_money') : null;
    $receiptAmount = data_get($receivedMoney, 'amount', $payment->amount);
    $receiptCurrency = data_get($receivedMoney, 'currency', $payment->currency);
    $invoice = $payment->invoice ? app(\App\Services\DocumentCurrencyService::class)->forDisplay($payment->invoice) : null;
    $order = $payment->source instanceof \Modules\Ecommerce\Models\EcommerceOrder ? $payment->source : null;
    $sourceReference = data_get($payment->source, 'order_number')
        ?: $invoice?->reference_no;
    $customerName = $payment->customer->name ?? $order->customer_name ?? $invoice->billing_name ?? '-';
    $customerEmail = $payment->customer->email ?? $invoice->billing_email ?? null;
    $customerPhone = $payment->customer->phone ?? $invoice->billing_phone ?? null;
    $customerAddress = $payment->customer?->billingAddress()
        ?: $invoice?->displayBillingAddress();
    $isDebit = $payment->direction === 'debit';
    $isRefund = $payment->type === 'refund';
    $documentTitle = $isDebit ? 'REFUND RECEIPT' : 'PAYMENT RECEIPT';
    $amountLabel = $isDebit ? 'Amount Refunded' : 'Amount Received';
    $statusLabel = ucwords(str_replace('_', ' ', $payment->status));
    $methodLabel = ucwords(str_replace('_', ' ', $payment->method ?? '-'));
    $methodInfo = $payment->method_info ?: data_get($payment->meta, 'payment_details.method_info');
    $typeLabel = ucwords(str_replace('_', ' ', $payment->type ?? 'payment'));
    $paidDate = optional($payment->paid_at ?? $payment->created_at);
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{{ $documentTitle }} {{ $payment->payment_no }}</title>
    <style>
        {!! \App\Support\PdfDocumentFormatter::currencyStyles() !!}
        @page { margin: 14mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #0f172a; font-family: Helvetica, Arial, sans-serif; font-size: 12px; line-height: 1.45; }
        table { width: 100%; border-collapse: collapse; }
        .header { margin-bottom: 24px; }
        .header td { vertical-align: top; }
        .brand-cell { width: 58%; }
        .document-cell { width: 42%; text-align: right; }
        .logo { display: block; width: 250px; max-width: 100%; max-height: 90px; margin-bottom: 8px; }
        .company-fallback { margin: 0; font-size: 20px; font-weight: 700; }
        .document-title { margin: 0; font-size: 25px; font-weight: 700; letter-spacing: .4px; }
        .document-number { margin: 3px 0 0; font-size: 14px; font-weight: 700; }
        .document-date { margin: 3px 0 0; color: #64748b; font-size: 10px; text-transform: uppercase; }
        .badge { display: inline-block; margin-top: 7px; padding: 4px 10px; border: 1px solid #a7f3d0; border-radius: 12px; background: #ecfdf5; color: #047857; font-size: 9px; font-weight: 700; text-transform: uppercase; }
        .badge.cancelled, .badge.failed { border-color: #fecaca; background: #fff1f2; color: #be123c; }
        .divider { height: 1px; margin: 0 0 22px; background: #cbd5e1; }
        .party-table { margin-bottom: 22px; }
        .party-table td { width: 50%; vertical-align: top; }
        .party-table td:first-child { padding-right: 24px; }
        .party-table td:last-child { padding-left: 24px; }
        .eyebrow { margin: 0 0 7px; color: #64748b; font-size: 9px; font-weight: 700; letter-spacing: .8px; text-transform: uppercase; }
        .party-name { margin: 0 0 4px; font-size: 14px; font-weight: 700; }
        .muted-line { margin: 1px 0; color: #475569; }
        .amount-panel { margin-bottom: 22px; padding: 17px 20px; border: 1px solid #dbe5ef; border-radius: 8px; background: #f8fafc; }
        .amount-panel table td { vertical-align: middle; }
        .amount-label { color: #475569; font-size: 10px; font-weight: 700; letter-spacing: .7px; text-transform: uppercase; }
        .amount-value { text-align: right; color: #047857; font-size: 24px; font-weight: 700; }
        .amount-value.debit { color: #be123c; }
        .details { margin-bottom: 22px; border: 1px solid #e2e8f0; border-radius: 8px; }
        .details th, .details td { padding: 9px 11px; border-bottom: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
        .details tr:last-child th, .details tr:last-child td { border-bottom: 0; }
        .details th { width: 22%; color: #64748b; font-size: 10px; font-weight: 700; }
        .details td { width: 28%; font-weight: 700; }
        .summary-title { margin: 0 0 8px; font-size: 12px; font-weight: 700; }
        .summary { margin-bottom: 22px; border-top: 1px solid #cbd5e1; }
        .summary td { padding: 7px 0; border-bottom: 1px solid #e2e8f0; }
        .summary td:last-child { text-align: right; font-weight: 700; }
        .summary .balance td { padding-top: 10px; color: #0f172a; font-size: 14px; font-weight: 700; }
        .note { margin-bottom: 22px; padding: 12px 14px; border-left: 3px solid #94a3b8; background: #f8fafc; }
        .note p { margin: 0; }
        .footer { margin-top: 30px; padding-top: 12px; border-top: 1px solid #e2e8f0; color: #64748b; text-align: center; font-size: 9px; }
        .footer strong { color: #334155; }
    </style>
</head>
<body>
    <table class="header">
        <tr>
            <td class="brand-cell">
                @if($logoSource)
                    <img class="logo" src="{{ $logoSource }}" alt="{{ $companyName }}">
                @else
                    <h1 class="company-fallback">{{ $companyName }}</h1>
                @endif
            </td>
            <td class="document-cell">
                <h1 class="document-title">{{ $documentTitle }}</h1>
                <p class="document-number">#{{ $payment->payment_no }}</p>
                <p class="document-date">{{ $paidDate->format('d M Y, h:i A') }}</p>
            </td>
        </tr>
    </table>

    <div class="divider"></div>

    <table class="party-table">
        <tr>
            <td>
                <p class="eyebrow">{{ $isRefund ? 'Refunded To' : 'Received From' }}</p>
                <p class="party-name">{{ $customerName }}</p>
                @if($customerAddress)<p class="muted-line">{!! nl2br(e($customerAddress)) !!}</p>@endif
                @if($customerPhone)<p class="muted-line">Phone: {{ $customerPhone }}</p>@endif
                @if($customerEmail)<p class="muted-line">Email: {{ $customerEmail }}</p>@endif
            </td>
            <td>
                <p class="eyebrow">{{ $isRefund ? 'Refunded By' : 'Received By' }}</p>
                <p class="party-name">{{ $companyName }}</p>
                @if($companyAddress)<p class="muted-line">{{ $companyAddress }}</p>@endif
                @if($companyPhone)<p class="muted-line">Phone: {{ $companyPhone }}</p>@endif
                @if($companyEmail)<p class="muted-line">Email: {{ $companyEmail }}</p>@endif
                @if($registrationNo)<p class="muted-line">Registration No: {{ $registrationNo }}</p>@endif
                @if($taxId)<p class="muted-line">Tax / VAT ID: {{ $taxId }}</p>@endif
            </td>
        </tr>
    </table>

    <div class="amount-panel">
        <table>
            <tr>
                <td class="amount-label">{{ $amountLabel }}</td>
                <td class="amount-value {{ $isDebit ? 'debit' : '' }}">{!! \App\Support\PdfDocumentFormatter::currency($receiptAmount, $receiptCurrency) !!}</td>
            </tr>
        </table>
    </div>

    <table class="details">
        <tr>
            <th>Payment Method</th>
            <td>{{ $methodLabel }}</td>
            <th>Payment Type</th>
            <td>{{ $typeLabel }}</td>
        </tr>
        <tr>
            <th>Transaction Reference</th>
            <td>{{ $payment->reference_no ?: '-' }}</td>
            <th>Processed By</th>
            <td>{{ $payment->receiver->name ?? '-' }}</td>
        </tr>
        <tr>
            <th>{{ $isRefund ? 'Refund Destination' : 'Method Info' }}</th>
            <td colspan="3">{{ $methodInfo ?: '-' }}</td>
        </tr>
        <tr>
            <th>Invoice No.</th>
            <td>{{ $invoice->invoice_no ?? '-' }}</td>
            <th>Order / Reference</th>
            <td>{{ $sourceReference ?: '-' }}</td>
        </tr>
        @if($isRefund)
            <tr>
                <th>Original Payment</th>
                <td colspan="3">{{ $payment->originalPayment->payment_no ?? '-' }}</td>
            </tr>
        @endif
    </table>

    @if($invoice)
        <h2 class="summary-title">Current Invoice Summary</h2>
        <table class="summary">
            <tr>
                <td>Invoice Total</td>
                <td>{!! \App\Support\PdfDocumentFormatter::currency($invoice->total, $invoice->currency) !!}</td>
            </tr>
            <tr>
                <td>Total Amount Paid</td>
                <td>{!! \App\Support\PdfDocumentFormatter::currency($invoice->paid_amount, $invoice->currency) !!}</td>
            </tr>
            <tr class="balance">
                <td>Balance Due</td>
                <td>{!! \App\Support\PdfDocumentFormatter::currency(in_array($invoice->status, ['cancelled', 'void'], true) ? 0 : $invoice->due_amount, $invoice->currency) !!}</td>
            </tr>
        </table>
    @endif

    @if($payment->note)
        <div class="note">
            <p class="eyebrow">Note</p>
            <p>{{ $payment->note }}</p>
        </div>
    @endif

</body>
</html>
