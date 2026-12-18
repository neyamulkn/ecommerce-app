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

    $expense = $payment->expense;
    $order = $payment->source instanceof \Modules\Ecommerce\Models\EcommerceOrder ? $payment->source : null;
    $payeeName = $expense->supplier_name ?? $expense->paid_to ?? '-';
    $statusLabel = ucwords(str_replace('_', ' ', $payment->status));
    $methodLabel = ucwords(str_replace('_', ' ', $payment->method ?? '-'));
    $methodInfo = $payment->method_info ?: data_get($payment->meta, 'payment_details.method_info');
    $paidDate = optional($payment->paid_at ?? $payment->created_at);
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Payment Voucher {{ $payment->payment_no }}</title>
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
        .amount-panel td { vertical-align: middle; }
        .amount-label { color: #475569; font-size: 10px; font-weight: 700; letter-spacing: .7px; text-transform: uppercase; }
        .amount-value { text-align: right; color: #be123c; font-size: 24px; font-weight: 700; }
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
                <h1 class="document-title">PAYMENT VOUCHER</h1>
                <p class="document-number">#{{ $payment->payment_no }}</p>
                <p class="document-date">{{ $paidDate->format('d M Y, h:i A') }}</p>
                <span class="badge {{ strtolower($payment->status) }}">{{ $statusLabel }}</span>
            </td>
        </tr>
    </table>

    <div class="divider"></div>

    <table class="party-table">
        <tr>
            <td>
                <p class="eyebrow">Paid To</p>
                <p class="party-name">{{ $payeeName }}</p>
                @if($expense?->reference_no)<p class="muted-line">Supplier Bill / Reference No.: {{ $expense->reference_no }}</p>@endif
                @if($order?->order_number)<p class="muted-line">Order: {{ $order->order_number }}</p>@endif
            </td>
            <td>
                <p class="eyebrow">Paid By</p>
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
                <td class="amount-label">Amount Paid</td>
                <td class="amount-value">{!! \App\Support\PdfDocumentFormatter::currency($payment->amount, $payment->currency) !!}</td>
            </tr>
        </table>
    </div>

    <table class="details">
        <tr>
            <th>Payment Method</th>
            <td>{{ $methodLabel }}</td>
            <th>Expense No.</th>
            <td>{{ $expense->expense_no ?? '-' }}</td>
        </tr>
        <tr>
            <th>Transaction Reference</th>
            <td>{{ $payment->reference_no ?: '-' }}</td>
            <th>Recorded By</th>
            <td>{{ $payment->receiver->name ?? '-' }}</td>
        </tr>
        <tr>
            <th>Method Info</th>
            <td colspan="3">{{ $methodInfo ?: '-' }}</td>
        </tr>
    </table>

    @if($expense)
        <h2 class="summary-title">Current Expense Summary</h2>
        <table class="summary">
            <tr>
                <td>Expense Total</td>
                <td>{!! \App\Support\PdfDocumentFormatter::currency($expense->total_amount, $expense->currency) !!}</td>
            </tr>
            <tr>
                <td>Total Payments Recorded</td>
                <td>{!! \App\Support\PdfDocumentFormatter::currency($expense->paid_amount, $expense->currency) !!}</td>
            </tr>
            <tr class="balance">
                <td>Balance Remaining</td>
                <td>{!! \App\Support\PdfDocumentFormatter::currency(in_array($expense->status, ['cancelled', 'void'], true) ? 0 : $expense->due_amount, $expense->currency) !!}</td>
            </tr>
        </table>
    @endif

    @if($payment->note)
        <div class="note">
            <p class="eyebrow">Note</p>
            <p>{{ $payment->note }}</p>
        </div>
    @endif

    <div class="footer">
        <strong>Payment recorded.</strong><br>
        This is a system-generated payment voucher and does not require a signature.
    </div>
</body>
</html>
