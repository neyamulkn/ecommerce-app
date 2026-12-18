@php
    $siteSettings = site_settings('site_settings', [], null, true);
    $brandingSettings = site_settings('branding_settings', [], null, true);
    $companyName = data_get($siteSettings, 'company_legal_name') ?: data_get($siteSettings, 'site_name', config('app.name'));
    $companyAddress = data_get($siteSettings, 'office_address');
    $companyEmail = data_get($siteSettings, 'contact_email');
    $companyPhone = data_get($siteSettings, 'phone');
    $logo = data_get($brandingSettings, 'invoice_logo') ?: data_get($brandingSettings, 'main_logo');
    $logoUrl = $logo && ! str_starts_with($logo, 'http') && ! str_starts_with($logo, '/') ? asset($logo) : $logo;
    $moneyOptions = ['symbol' => $quotation->currency, 'space' => true];
    $canDecide = in_array($quotation->status, ['sent', 'viewed'], true);
    $displayStatus = $quotation->status === 'converted' ? 'Accepted & Invoiced' : str($quotation->status)->headline();
    $contentHtml = \App\Support\RichTextSanitizer::sanitize($quotation->content);
    $termsHtml = \App\Support\RichTextSanitizer::sanitize($quotation->terms);
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow,noarchive">
    <title>{{ $quotation->quotation_no }} - {{ $companyName }}</title>
    <style>
        * { box-sizing: border-box; }
        body { margin: 0; background: #f1f5f9; color: #0f172a; font-family: Arial, sans-serif; line-height: 1.5; }
        .page { width: min(980px, calc(100% - 28px)); margin: 28px auto; }
        .card { overflow: hidden; border: 1px solid #dbe5ef; border-radius: 14px; background: #fff; box-shadow: 0 8px 28px rgba(15, 23, 42, .07); }
        .header { display: flex; justify-content: space-between; gap: 24px; padding: 28px; border-bottom: 1px solid #e2e8f0; }
        .logo { max-width: 190px; max-height: 62px; }
        .company { margin: 0; font-size: 24px; }
        .brand-link { display: inline-block; color: inherit; text-decoration: none; }
        .company-contact { margin-top: 5px; color: #475569; font-size: 13px; }
        .company-contact p { margin: 2px 0; }
        .document { text-align: right; }
        .document h1 { margin: 0; font-size: 27px; }
        .document .number { margin: 3px 0 0; font-weight: 700; }
        .badge { display: inline-block; margin-top: 9px; padding: 4px 10px; border-radius: 999px; background: #e0f2fe; color: #0369a1; font-size: 12px; font-weight: 700; }
        .badge.accepted, .badge.converted { background: #d1fae5; color: #047857; }
        .badge.rejected, .badge.expired { background: #ffe4e6; color: #be123c; }
        .badge.cancelled, .badge.superseded { background: #e2e8f0; color: #475569; }
        .content { padding: 28px; }
        .subject { margin-bottom: 22px; padding: 16px; border: 1px solid #dbe5ef; border-radius: 10px; background: #f8fafc; }
        .eyebrow { margin: 0 0 5px; color: #64748b; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
        .subject h2 { margin: 0; font-size: 18px; }
        .meta { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-top: 14px; }
        .meta div { padding: 12px; border: 1px solid #e2e8f0; border-radius: 9px; }
        .meta p { margin: 0; color: #64748b; font-size: 12px; }
        .meta strong { display: block; margin-top: 3px; font-size: 14px; }
        table { width: 100%; border-collapse: collapse; }
        .items { margin-top: 22px; border: 1px solid #dbe5ef; }
        .quotation-details { margin-top: 22px; color: #334155; }
        .quotation-details h1, .quotation-details h2, .quotation-details h3 { margin: 14px 0 6px; color: #0f172a; }
        .quotation-details p { margin: 0 0 9px; }
        .quotation-details img { max-width: 100%; height: auto; }
        .quotation-details table { margin: 10px 0; }
        .quotation-details th, .quotation-details td { padding: 8px; border: 1px solid #dbe5ef; }
        .items th { padding: 11px 12px; background: #f1f5f9; color: #475569; font-size: 11px; text-align: left; text-transform: uppercase; }
        .items td { padding: 13px 12px; border-top: 1px solid #e2e8f0; vertical-align: top; }
        .right { text-align: right !important; white-space: nowrap; }
        .description { margin-top: 3px; color: #64748b; font-size: 12px; }
        .summary { width: min(420px, 100%); margin: 22px 0 0 auto; }
        .summary td { padding: 5px 0; }
        .summary td:last-child { text-align: right; font-weight: 700; }
        .summary .total td { padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 18px; font-weight: 700; }
        .notes { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-top: 26px; }
        .note { padding: 15px; border: 1px solid #e2e8f0; border-radius: 9px; color: #475569; white-space: pre-line; }
        .terms-content { white-space: normal; }
        .terms-content p { margin: 0 0 8px; }
        .terms-content p:last-child { margin-bottom: 0; }
        .terms-content ul, .terms-content ol { margin: 6px 0 8px; padding-left: 22px; }
        .terms-content a { color: #2563eb; }
        .decision { margin-top: 24px; padding: 22px; border: 1px solid #bfdbfe; border-radius: 12px; background: #eff6ff; }
        .decision h2 { margin: 0; font-size: 18px; }
        .decision p { margin: 5px 0 14px; color: #475569; font-size: 14px; }
        textarea { width: 100%; min-height: 82px; resize: vertical; border: 1px solid #cbd5e1; border-radius: 9px; padding: 11px; font: inherit; }
        .actions { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; margin-top: 14px; }
        .action-group { display: flex; flex-wrap: wrap; gap: 10px; }
        .button { display: inline-flex; min-height: 42px; align-items: center; justify-content: center; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; padding: 9px 16px; color: #334155; font-weight: 700; text-decoration: none; cursor: pointer; }
        .button.primary { border-color: #059669; background: #059669; color: #fff; }
        .button.danger { border-color: #fecaca; color: #be123c; }
        .message { margin-bottom: 18px; padding: 13px 15px; border-radius: 9px; background: #ecfdf5; color: #047857; font-weight: 700; }
        .error { margin-bottom: 18px; padding: 13px 15px; border-radius: 9px; background: #fff1f2; color: #be123c; }
        .closed { margin-top: 24px; padding: 18px; border-radius: 10px; background: #f8fafc; text-align: center; }
        .footer { padding: 20px 28px; border-top: 1px solid #e2e8f0; color: #64748b; text-align: center; font-size: 12px; }
        @media (max-width: 700px) { .header { flex-direction: column; } .document { text-align: left; } .meta { grid-template-columns: 1fr 1fr; } .notes { grid-template-columns: 1fr; } }
        @media (max-width: 440px) { .page { width: 100%; margin: 0; } .card { border-radius: 0; } .header, .content { padding: 20px; } .meta { grid-template-columns: 1fr; } .actions, .action-group { flex-direction: column; } .button { width: 100%; } }
    </style>
</head>
<body>
<main class="page">
    <article class="card">
        <header class="header">
            <div>
                <a class="brand-link" href="{{ url('/') }}" target="_blank" rel="noopener noreferrer" title="Visit {{ $companyName }} website (opens in a new tab)">
                    @if($logoUrl)<img class="logo" src="{{ $logoUrl }}" alt="{{ $companyName }}">@else<h2 class="company">{{ $companyName }}</h2>@endif
                </a>
                @if($companyAddress || $companyPhone || $companyEmail)
                    <div class="company-contact">
                        @if($companyAddress)<p>{!! nl2br(e($companyAddress)) !!}</p>@endif
                        @if($companyPhone)<p>Phone: {{ $companyPhone }}</p>@endif
                        @if($companyEmail)<p>Email: {{ $companyEmail }}</p>@endif
                    </div>
                @endif
            </div>
            <div class="document"><h1>QUOTATION</h1><p class="number">#{{ $quotation->quotation_no }}</p>@if((int)$quotation->revision_no > 0)<p style="margin:3px 0 0;color:#7c3aed;font-size:12px;font-weight:700">REVISION {{ $quotation->revision_no }}</p>@endif<span class="badge {{ $quotation->status }}">{{ $displayStatus }}</span></div>
        </header>
        <div class="content">
            @if(session('quotation_decision'))<div class="message">Thank you. Your decision has been recorded successfully.</div>@endif
            @if(isset($errors) && $errors->any())<div class="error">{{ $errors->first() }}</div>@endif

            <section class="subject">
                <p class="eyebrow">Prepared for {{ $quotation->billing_name }}</p>
                <h2>{{ $quotation->subject ?: $quotation->items->first()?->title ?: 'Price quotation' }}</h2>
                <div class="meta">
                    <div><p>Quotation Date</p><strong>{{ optional($quotation->issue_date)->format('d M Y') }}</strong></div>
                    <div><p>Valid Until</p><strong>{{ $quotation->expiry_date?->format('d M Y') ?: 'Open validity' }}</strong></div>
                    <div><p>Expected Service</p><strong>{{ $quotation->service_date?->format('d M Y') ?: 'To be confirmed' }}</strong></div>
                    <div><p>Reference</p><strong>{{ $quotation->reference_no ?: '-' }}</strong></div>
                </div>
            </section>

            @if($contentHtml)<section class="quotation-details">{!! $contentHtml !!}</section>@endif

            <table class="items"><thead><tr><th>Description</th><th class="right">Qty</th><th>Unit</th><th class="right">Rate</th><th class="right">Discount</th><th class="right">Tax</th><th class="right">Amount</th></tr></thead><tbody>
                @foreach($quotation->items as $item)<tr><td><strong>{{ $item->title }}</strong>@if($item->description)<div class="description">{{ $item->description }}</div>@endif</td><td class="right">{{ rtrim(rtrim(number_format((float) $item->quantity, 2, '.', ''), '0'), '.') }}</td><td>{{ $item->unit }}</td><td class="right">{{ format_currency($item->unit_price, $quotation->currency, $moneyOptions) }}</td><td class="right">{{ format_currency($item->discount_amount, $quotation->currency, $moneyOptions) }}</td><td class="right">{{ format_currency($item->tax_amount, $quotation->currency, $moneyOptions) }}</td><td class="right"><strong>{{ format_currency($item->total, $quotation->currency, $moneyOptions) }}</strong></td></tr>@endforeach
            </tbody></table>

            <table class="summary">
                <tr><td>Subtotal</td><td>{{ format_currency($quotation->subtotal, $quotation->currency, $moneyOptions) }}</td></tr>
                @if((float)$quotation->discount > 0)<tr><td>Discount</td><td>- {{ format_currency($quotation->discount, $quotation->currency, $moneyOptions) }}</td></tr>@endif
                @if((float)$quotation->tax > 0)<tr><td>Tax</td><td>+ {{ format_currency($quotation->tax, $quotation->currency, $moneyOptions) }}</td></tr>@endif
                @if((float)$quotation->additional_charge > 0)<tr><td>Additional Charge</td><td>+ {{ format_currency($quotation->additional_charge, $quotation->currency, $moneyOptions) }}</td></tr>@endif
                <tr class="total"><td>Quoted Total</td><td>{{ format_currency($quotation->total, $quotation->currency, $moneyOptions) }}</td></tr>
            </table>

            @if($quotation->customer_note || $termsHtml)<div class="notes">@if($quotation->customer_note)<div class="note"><p class="eyebrow">Notes</p>{{ $quotation->customer_note }}</div>@endif @if($termsHtml)<div class="note terms-content"><p class="eyebrow">Terms and Conditions</p>{!! $termsHtml !!}</div>@endif</div>@endif

            @if($canDecide)
                <form method="POST" class="decision">
                    @csrf
                    <h2>Respond to this quotation</h2>
                    <p>Add an optional comment, then accept or reject the offer. Your response is recorded immediately.</p>
                    <textarea name="comment" maxlength="1000" placeholder="Optional comment or requested change...">{{ old('comment') }}</textarea>
                    <div class="actions"><a class="button" href="{{ $pdfUrl }}">Download PDF</a><div class="action-group"><button class="button danger" type="submit" formaction="{{ $rejectUrl }}">Reject</button><button class="button primary" type="submit" formaction="{{ $acceptUrl }}">Accept Quotation</button></div></div>
                </form>
            @else
                <div class="closed"><strong>{{ $displayStatus }}</strong><br><span style="color:#64748b">@if($quotation->status === 'superseded')@if($latestReviewUrl)A newer revision is available. Please review the latest offer before responding.@elseA revised quotation is currently being prepared. The company will send the new version when it is ready.@endif @elseif($quotation->status === 'cancelled')This quotation has been withdrawn and is no longer available for acceptance. @elseif($quotation->status === 'expired')This quotation is no longer within its validity period.@elseif(in_array($quotation->status, ['accepted','converted']))Thank you. This quotation has been accepted.@elseif($quotation->status === 'rejected')This quotation was rejected.@elseThis quotation is not currently awaiting a response.@endif</span><div style="margin-top:12px">@if($latestReviewUrl)<a class="button primary" href="{{ $latestReviewUrl }}">View Latest Revision</a>@endif <a class="button" href="{{ $pdfUrl }}">Download This Version</a></div></div>
            @endif
        </div>
        <footer class="footer">Questions? @if($companyEmail){{ $companyEmail }}@endif @if($companyPhone) · {{ $companyPhone }}@endif</footer>
    </article>
</main>

</body>
</html>
