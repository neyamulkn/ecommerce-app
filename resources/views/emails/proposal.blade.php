<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>{{ $proposal->proposal_no }}</title></head>
<body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 12px"><tr><td align="center"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #e2e8f0;border-radius:12px"><tr><td style="padding:28px">
    <p style="margin:0;color:#64748b;font-size:13px">{{ $companyName }}</p>
    <h1 style="margin:8px 0 4px;font-size:24px">Proposal {{ $proposal->proposal_no }}</h1>
    @if($proposal->revision_no > 0)<p style="margin:0 0 4px;color:#7c3aed;font-size:12px;font-weight:700;text-transform:uppercase">Revision {{ $proposal->revision_no }}</p>@endif
    <p style="margin:0 0 18px;color:#475569;font-weight:600">{{ $proposal->title }}</p>
    <p style="margin:0 0 12px;line-height:1.6">Hello {{ $proposal->billing_name }},</p>
    <p style="margin:0 0 18px;line-height:1.6;color:#475569">We have prepared a proposal for your review@if($proposal->items->isNotEmpty()), including a proposed investment of <strong>{{ format_currency($proposal->total, $proposal->currency) }}</strong>@endif. It is valid until <strong>{{ $proposal->expiry_date->format('d M Y') }}</strong>.</p>
    <p style="margin:0 0 22px"><a href="{{ $reviewUrl }}" style="display:inline-block;padding:11px 18px;border-radius:7px;background:#7c3aed;color:#fff;text-decoration:none;font-weight:700">Review Proposal</a></p>
    <p style="margin:0;line-height:1.6;color:#475569">The PDF is attached for your records. Use the review page to accept, reject or leave a comment.</p>
    <p style="margin:24px 0 0;color:#64748b;font-size:13px">Regards,<br>{{ $companyName }}</p>
</td></tr></table></td></tr></table>

</body>
</html>
