@php
    $invoice = app(\App\Services\DocumentCurrencyService::class)->forDisplay($invoice);
    $siteSettings = site_settings('site_settings', [], null, true);
    $brandingSettings = site_settings('branding_settings', [], null, true);
    $companyName = data_get($siteSettings, 'company_legal_name') ?: data_get($siteSettings, 'site_name', config('app.name'));
    $companyAddress = data_get($siteSettings, 'office_address');
    $companyPhone = data_get($siteSettings, 'phone');
    $companyEmail = data_get($siteSettings, 'contact_email');
    $customerAddress = $invoice->displayBillingAddress();
    $registrationNo = data_get($siteSettings, 'business_registration_number');
    $taxId = data_get($siteSettings, 'tax_id');
    $logoSource = \App\Support\PdfDocumentFormatter::logoSource($brandingSettings);

    $completedPayments = $invoice->payments->where('status', 'completed')->sortBy('paid_at');
    $termsHtml = preg_replace(
        '/\x{00A0}|&nbsp;|&#0*160;|&#x0*a0;/iu',
        ' ',
        \App\Support\RichTextSanitizer::forPdf($invoice->terms)
    ) ?? '';
    $formatPdfCurrency = [\App\Support\PdfDocumentFormatter::class, 'currency'];
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Invoice {{ $invoice->invoice_no }}</title>
    <style>
        {!! \App\Support\PdfDocumentFormatter::currencyStyles() !!}
        @page { margin: 14mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #0f172a; font-family: "DejaVu Sans", sans-serif; font-size: 10px; line-height: 1.45; }
        table { width: 100%; border-collapse: collapse; }
        .header td { vertical-align: top; }
        .brand { width: 58%; text-align: left; }
        .document { width: 42%; text-align: right; line-height: 1.2; }
        .logo { display: block; width: 250px; max-width: 100%; max-height: 90px; }
        h1, h2, h3, p { margin: 0; }
        .company { font-size: 20px; font-weight: 700; }
        .title { font-size: 27px; letter-spacing: .5px; }
        .number { margin-top: 3px; font-size: 13px; font-weight: 700; }
        .muted { color: #64748b; }
        .date { margin-top: 4px; color: #64748b; font-size: 9px; text-transform: uppercase; }
        .divider { height: 1px; margin: 18px 0; background: #cbd5e1; }
        .parties { margin-bottom: 20px; }
        .parties td { width: 50%; vertical-align: top; }
        .parties td:first-child { padding-right: 25px; }
        .parties td:last-child { padding-left: 25px;}
        .eyebrow { margin-bottom: 6px; color: #64748b; font-size: 8px; font-weight: 700; letter-spacing: .7px; text-transform: uppercase; }
        .party-name { margin-bottom: 3px; font-size: 13px; font-weight: 700; }
        .line { margin: 1px 0; color: #475569; }
        .items { margin-bottom: 18px; border: 1px solid #dbe5ef; }
        .items th { padding: 8px 9px; background: #f1f5f9; color: #475569; font-size: 8px; text-align: left; text-transform: uppercase; }
        .items td { padding: 9px; border-top: 1px solid #e2e8f0; vertical-align: top; }
        .items .numeric { text-align: right; white-space: nowrap; }
        .item-title { font-weight: 700; }
        .item-description { margin-top: 2px; color: #64748b; font-size: 8px; }
        .summary-wrap { page-break-inside: avoid; }
        .summary { width: 46%; margin-left: 54%; }
        .summary td { padding: 4px 0; }
        .summary td:last-child { text-align: right; font-weight: 700; }
        .summary .grand td { padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 12px; font-weight: 700; }
        .summary .due td { padding: 8px; border-top: 1px solid #cbd5e1; background: #f8fafc; font-size: 12px; font-weight: 700; }
        .payments { margin-top: 20px; page-break-inside: auto; }
        .section-title { margin-bottom: 6px; font-size: 11px; font-weight: 700; }
        .payments th, .payments td { padding: 7px 8px; border: 1px solid #e2e8f0; text-align: left; }
        .payments th { background: #f8fafc; color: #64748b; font-size: 8px; text-transform: uppercase; }
        .payments .numeric { text-align: right; }
        .notes { width: 100%; margin-top: 20px; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .notes .eyebrow { page-break-after: avoid; }
        .terms-content { width: 100%; word-wrap: break-word; }
        .terms-content p { margin: 0 0 5px; }
        .terms-content p:last-child { margin-bottom: 0; }
        .terms-content ul, .terms-content ol { margin: 4px 0 6px 18px; padding: 0; }
        .terms-content li { margin-bottom: 2px; }
        .terms-content a { color: #2563eb; text-decoration: underline; }
        .terms-content .ql-align-center { text-align: center; }
        .terms-content .ql-align-right { text-align: right; }
        .terms-content .ql-align-justify { text-align: justify; }
        .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #e2e8f0; color: #64748b; text-align: center; font-size: 8px; }
    </style>
</head>
<body>
    <table class="header">
        <tr>
            <td class="brand">
                @if($logoSource)
                    <img class="logo" src="{{ $logoSource }}" alt="{{ $companyName }}">
                @else
                    <h2 class="company">{{ $companyName }}</h2>
                @endif
            </td>
            <td class="document">
                <h1 class="title">INVOICE</h1>
                <p class="number">#{{ $invoice->invoice_no }}</p>
                @if($invoice->reference_no)<p class="date">Reference: {{ $invoice->reference_no }}</p>@endif
                <p class="date">Issued {{ optional($invoice->issue_date)->format('d M Y') }}</p>
                {{-- @if($invoice->due_date)<p class="date">Due {{ $invoice->due_date->format('d M Y') }}</p>@endif --}}
            </td>
        </tr>
    </table>

    <div class="divider"></div>

    <table class="parties">
        <tr>
            <td>
                <p class="eyebrow">Bill To</p>
                <p class="party-name">{{ $invoice->billing_name ?: '-' }}</p>
                @if($customerAddress)<p class="line">{!! nl2br(e($customerAddress)) !!}</p>@endif
                @if($invoice->billing_phone)<p class="line">Phone: {{ $invoice->billing_phone }}</p>@endif
                @if($invoice->billing_email)<p class="line">Email: {{ $invoice->billing_email }}</p>@endif
            </td>
            <td>
                <p class="eyebrow">Bill From</p>
                <p class="party-name">{{ $companyName }}</p>
                @if($companyAddress)<p class="line">{!! nl2br(e($companyAddress)) !!}</p>@endif
                @if($companyPhone)<p class="line">Phone: {{ $companyPhone }}</p>@endif
                @if($companyEmail)<p class="line">Email: {{ $companyEmail }}</p>@endif
                @if($registrationNo)<p class="line">Registration No: {{ $registrationNo }}</p>@endif
                @if($taxId)<p class="line">Tax / VAT ID: {{ $taxId }}</p>@endif
            </td>
        </tr>
    </table>

    <table class="items">
        <thead><tr><th>Description</th><th class="numeric">Qty</th><th class="numeric">Rate</th><th class="numeric">Discount</th><th class="numeric">Amount</th></tr></thead>
        <tbody>
            @foreach($invoice->items as $item)
                <tr>
                    <td><p class="item-title">{{ $item->title ?: '-' }}</p>@if($item->description)<p class="item-description">{{ $item->description }}</p>@endif</td>
                    <td class="numeric">{{ rtrim(rtrim(number_format((float) $item->quantity, 2, '.', ''), '0'), '.') }}</td>
                    <td class="numeric">{!! $formatPdfCurrency($item->unit_price, $invoice->currency) !!}</td>
                    <td class="numeric">{!! $formatPdfCurrency($item->discount, $invoice->currency) !!}</td>
                    <td class="numeric"><strong>{!! $formatPdfCurrency($item->total, $invoice->currency) !!}</strong></td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <div class="summary-wrap">
        <table class="summary">
            <tr><td>Subtotal</td><td>{!! $formatPdfCurrency($invoice->subtotal, $invoice->currency) !!}</td></tr>
            @if((float) $invoice->discount !== 0.0)<tr><td>Discount</td><td>- {!! $formatPdfCurrency($invoice->discount, $invoice->currency) !!}</td></tr>@endif
            @if((float) $invoice->tax !== 0.0)<tr><td>Tax</td><td>+ {!! $formatPdfCurrency($invoice->tax, $invoice->currency) !!}</td></tr>@endif
            @if((float) $invoice->service_fee !== 0.0)<tr><td>Service Fee</td><td>+ {!! $formatPdfCurrency($invoice->service_fee, $invoice->currency) !!}</td></tr>@endif
            @if((float) $invoice->additional_charge !== 0.0)<tr><td>Additional Charge</td><td>+ {!! $formatPdfCurrency($invoice->additional_charge, $invoice->currency) !!}</td></tr>@endif
            <tr class="grand"><td>Grand Total</td><td>{!! $formatPdfCurrency($invoice->total, $invoice->currency) !!}</td></tr>
            @if((float) $invoice->paid_amount > 0 && (float) $invoice->due_amount > 0)
                <tr><td>Payments Received</td><td>- {!! $formatPdfCurrency($invoice->paid_amount, $invoice->currency) !!}</td></tr>
                <tr class="due"><td>Balance Due</td><td>{!! $formatPdfCurrency($invoice->due_amount, $invoice->currency) !!}</td></tr>
            @endif
        </table>
    </div>

    @if($completedPayments->count() > 1)
        <div class="payments">
            <h3 class="section-title">Payments History</h3>
            <table>
                <thead><tr><th>Date</th><th>Receipt No.</th><th>Method</th><th>Reference</th><th class="numeric">Amount</th></tr></thead>
                <tbody>
                    @foreach($completedPayments as $payment)
                        <tr>
                            <td>{{ admin_format_date($payment->paid_at) }}</td>
                            <td>{{ $payment->payment_no }}</td>
                            <td>{{ ucwords(str_replace('_', ' ', $payment->method ?: '-')) }}</td>
                            <td>{{ $payment->reference_no ?: '-' }}</td>
                            <td class="numeric">{{ $payment->direction === 'debit' ? '- ' : '' }}{!! $formatPdfCurrency($payment->amount, $payment->currency) !!}</td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    @endif

    @if($invoice->customer_note || $invoice->terms)
        <div class="notes">
            @if($invoice->customer_note)<p class="eyebrow">Notes</p><p class="line">{!! nl2br(e($invoice->customer_note)) !!}</p>@endif
            @if($termsHtml)<div class="line terms-content">{!! $termsHtml !!}</div>@endif
        </div>
    @endif

</body>
</html>
