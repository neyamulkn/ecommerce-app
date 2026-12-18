<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>{{ $quotation->quotation_no }}</title></head>
<body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 12px"><tr><td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #e2e8f0;border-radius:12px">
            <tr><td style="padding:28px">
                <p style="margin:0;color:#64748b;font-size:13px">{{ $companyName }}</p>
                <h1 style="margin:8px 0 4px;font-size:24px">Quotation {{ $quotation->quotation_no }}</h1>
                @if((int)$quotation->revision_no > 0)<p style="margin:0 0 4px;color:#7c3aed;font-size:12px;font-weight:700;text-transform:uppercase">Revision {{ $quotation->revision_no }}</p>@endif
                @if($quotation->subject)<p style="margin:0 0 18px;color:#475569;font-weight:600">{{ $quotation->subject }}</p>@else<div style="height:14px"></div>@endif
                <p style="margin:0 0 12px;line-height:1.6">Hello {{ $quotation->billing_name }},</p>
                <p style="margin:0 0 18px;line-height:1.6;color:#475569">Please find your quotation attached as a PDF. The quoted total is <strong>{{ format_currency($quotation->total, $quotation->currency) }}</strong>@if($quotation->expiry_date) and it is valid until <strong>{{ $quotation->expiry_date->format('d M Y') }}</strong>@endif.@if($quotation->service_date) The expected service date is <strong>{{ $quotation->service_date->format('d M Y') }}</strong>.@endif</p>
                <p style="margin:0 0 22px"><a href="{{ $reviewUrl }}" style="display:inline-block;padding:11px 18px;border-radius:7px;background:#2563eb;color:#fff;text-decoration:none;font-weight:700">Review Quotation</a></p>
                <p style="margin:0;line-height:1.6;color:#475569">Please contact us if you would like any changes or wish to accept this offer.</p>
                <p style="margin:24px 0 0;color:#64748b;font-size:13px">Regards,<br>{{ $companyName }}</p>
            </td></tr>
        </table>
    </td></tr></table>

</body>
</html>
