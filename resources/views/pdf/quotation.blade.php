@php
    $quotation = app(\App\Services\DocumentCurrencyService::class)->forDisplay($quotation);
    $siteSettings = site_settings('site_settings', [], null, true);
    $brandingSettings = site_settings('branding_settings', [], null, true);
    $companyName = data_get($siteSettings, 'company_legal_name') ?: data_get($siteSettings, 'site_name', config('app.name'));
    $companyAddress = data_get($siteSettings, 'office_address');
    $companyPhone = data_get($siteSettings, 'phone');
    $companyEmail = data_get($siteSettings, 'contact_email');
    $registrationNo = data_get($siteSettings, 'business_registration_number');
    $taxId = data_get($siteSettings, 'tax_id');
    $logoSource = \App\Support\PdfDocumentFormatter::logoSource($brandingSettings);
    $contentHtml = \App\Support\RichTextSanitizer::forPdf($quotation->content);
    $termsHtml = \App\Support\RichTextSanitizer::forPdf($quotation->terms);


@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Quotation {{ $quotation->quotation_no }}</title>
    <style>
        {!! \App\Support\PdfDocumentFormatter::currencyStyles() !!}
        @page { margin: 14mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #0f172a; font-family: "DejaVu Sans", sans-serif; font-size: 10px; line-height: 1.45; }
        table { width: 100%; border-collapse: collapse; }
        h1, h2, h3, p { margin: 0; }
        .header td, .parties td { vertical-align: top; }
        .brand { width: 58%; }
        .document { width: 42%; text-align: right; }
        .logo { display: block; width: 250px; max-width: 100%; max-height: 90px; }
        .company { font-size: 20px; font-weight: 700; }

        .title { font-size: 27px; letter-spacing: .5px; }
        .number { margin-top: 3px; font-size: 13px; font-weight: 700; }
        .meta { margin-top: 4px; color: #64748b; font-size: 9px; text-transform: uppercase; }
        .divider { height: 1px; margin: 18px 0; background: #cbd5e1; }
        .subject { margin-bottom: 17px; padding-bottom: 13px; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid; }
        .subject-title { font-size: 15px; font-weight: 700; }
        .subject-date { margin-top: 4px; color: #64748b; font-size: 8px; text-transform: uppercase; }
        .parties { margin-bottom: 20px; table-layout: fixed; page-break-inside: avoid; }
        .parties td { width: 50%; word-wrap: break-word; }
        .parties td:first-child { padding-right: 22px; }
        .parties td:last-child { padding-left: 22px; }
        .eyebrow { margin-bottom: 6px; color: #64748b; font-size: 8px; font-weight: 700; letter-spacing: .7px; text-transform: uppercase; }
        .party-name { margin-bottom: 3px; font-size: 13px; font-weight: 700; }
        .line { margin: 1px 0; color: #475569; }
        .items { margin-bottom: 18px; border: 1px solid #dbe5ef; }
        .quotation-content { margin-bottom: 18px; color: #334155; }
        .quotation-content h1, .quotation-content h2, .quotation-content h3 { margin: 9px 0 4px; color: #0f172a; page-break-after: avoid; }
        .quotation-content p { margin: 0 0 6px; }
        .quotation-content ul, .quotation-content ol { margin: 4px 0 7px 18px; padding: 0; }
        .quotation-content img { display: block; max-width: 100%; height: auto; margin: 8px auto; }
        .quotation-content table { margin: 8px 0; border: 1px solid #dbe5ef; }
        .quotation-content th, .quotation-content td { padding: 5px; border: 1px solid #dbe5ef; }

        .items th { padding: 8px 9px; background: #f1f5f9; color: #475569; font-size: 8px; text-align: left; text-transform: uppercase; }
        .items td { padding: 9px; border-top: 1px solid #e2e8f0; vertical-align: top; }
        .numeric { text-align: right !important; white-space: nowrap; }
        .item-title { font-weight: 700; }
        .item-description { margin-top: 2px; color: #64748b; font-size: 8px; }
        .summary-wrap, .notes { page-break-inside: avoid; }
        .summary { width: 46%; margin-left: 54%; }
        .summary td { padding: 4px 0; }
        .summary td:last-child { text-align: right; font-weight: 700; }
        .summary .grand td { padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 12px; font-weight: 700; }
        .notes { margin-top: 20px; padding-top: 12px; border-top: 1px solid #e2e8f0; }
        .terms-content { margin-top: 10px; }
        .terms-content p { margin: 0 0 5px; }
        .terms-content p:last-child { margin-bottom: 0; }
        .terms-content ul, .terms-content ol { margin: 4px 0 6px 18px; padding: 0; }
        .terms-content li { margin-bottom: 2px; }
        .terms-content a { color: #2563eb; text-decoration: underline; }
        .terms-content .ql-align-center { text-align: center; }
        .terms-content .ql-align-right { text-align: right; }
        .terms-content .ql-align-justify { text-align: justify; }
    </style>
</head>
<body>
    <table class="header"><tr>
        <td class="brand">
            @if($logoSource)<img class="logo" src="{{ $logoSource }}" alt="{{ $companyName }}">@else<h2 class="company">{{ $companyName }}</h2>@endif

        </td>
        <td class="document">
            <h1 class="title">QUOTATION</h1>
            <p class="number">#{{ $quotation->quotation_no }}</p>
            @if($quotation->reference_no)<p class="meta">Reference: {{ $quotation->reference_no }}</p>@endif
            <p class="meta">Issued {{ optional($quotation->issue_date)->format('d M Y') }}</p>

        </td>
    </tr></table>

    <div class="divider"></div>

    @if($quotation->subject || $quotation->service_date)
        <section class="subject">
            @if($quotation->subject)<p class="eyebrow">Quotation Subject</p><h2 class="subject-title">{{ $quotation->subject }}</h2>@endif
            @if($quotation->service_date)<p class="subject-date">Expected service date: {{ $quotation->service_date->format('d M Y') }}</p>@endif
        </section>
    @endif

    <table class="parties"><tr>
        <td>
            <p class="eyebrow">Prepared For</p>
            <p class="party-name">{{ $quotation->billing_name ?: '-' }}</p>
            @if($quotation->billing_address)<p class="line">{!! nl2br(e($quotation->billing_address)) !!}</p>@endif
            @if($quotation->billing_phone)<p class="line">Phone: {{ $quotation->billing_phone }}</p>@endif
            @if($quotation->billing_email)<p class="line">Email: {{ $quotation->billing_email }}</p>@endif
        </td>
        <td>
            <p class="eyebrow">Prepared By</p>
            <p class="party-name">{{ $companyName }}</p>
            @if($companyAddress)<p class="line">{!! nl2br(e($companyAddress)) !!}</p>@endif
            @if($companyPhone)<p class="line">Phone: {{ $companyPhone }}</p>@endif
            @if($companyEmail)<p class="line">Email: {{ $companyEmail }}</p>@endif
            @if($registrationNo)<p class="line">Registration No: {{ $registrationNo }}</p>@endif
            @if($taxId)<p class="line">Tax / VAT ID: {{ $taxId }}</p>@endif
        </td>
    </tr></table>

    @if($contentHtml)<section class="quotation-content">{!! $contentHtml !!}</section>@endif

    <table class="items">
        <thead><tr><th>Description</th><th class="numeric">Qty</th><th>Unit</th><th class="numeric">Rate</th><th class="numeric">Discount</th><th class="numeric">Amount</th></tr></thead>
        <tbody>@foreach($quotation->items as $item)<tr>
            <td><p class="item-title">{{ $item->title ?: '-' }}</p>@if($item->description)<p class="item-description">{{ $item->description }}</p>@endif</td>
            <td class="numeric">{{ rtrim(rtrim(number_format((float) $item->quantity, 2, '.', ''), '0'), '.') }}</td>
            <td>{{ $item->unit }}</td>
            <td class="numeric">{!! \App\Support\PdfDocumentFormatter::currency($item->unit_price, $quotation->currency) !!}</td>
            <td class="numeric">{!! \App\Support\PdfDocumentFormatter::currency($item->discount_amount, $quotation->currency) !!}</td>
            <td class="numeric"><strong>{!! \App\Support\PdfDocumentFormatter::currency($item->total, $quotation->currency) !!}</strong></td>
        </tr>@endforeach</tbody>
    </table>

    <div class="summary-wrap"><table class="summary">
        <tr><td>Subtotal</td><td>{!! \App\Support\PdfDocumentFormatter::currency($quotation->subtotal, $quotation->currency) !!}</td></tr>
        @if((float) $quotation->discount !== 0.0)<tr><td>Discount</td><td>- {!! \App\Support\PdfDocumentFormatter::currency($quotation->discount, $quotation->currency) !!}</td></tr>@endif
        @if((float) $quotation->tax !== 0.0)<tr><td>Tax</td><td>+ {!! \App\Support\PdfDocumentFormatter::currency($quotation->tax, $quotation->currency) !!}</td></tr>@endif
        @if((float) $quotation->additional_charge !== 0.0)<tr><td>Additional Charge</td><td>+ {!! \App\Support\PdfDocumentFormatter::currency($quotation->additional_charge, $quotation->currency) !!}</td></tr>@endif
        <tr class="grand"><td>Quoted Total</td><td>{!! \App\Support\PdfDocumentFormatter::currency($quotation->total, $quotation->currency) !!}</td></tr>
    </table></div>

    @if($quotation->customer_note || $quotation->terms)<div class="notes">
        @if($quotation->customer_note)<p class="eyebrow">Notes</p><p class="line">{!! nl2br(e($quotation->customer_note)) !!}</p>@endif
        @if($termsHtml)<div class="line terms-content">{!! $termsHtml !!}</div>@endif
    </div>@endif


</body>
</html>
