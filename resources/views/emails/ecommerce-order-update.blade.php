<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{{ $title }}</title></head>
<body style="margin:0;background:#f1f5f9;color:#172033;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;"><tr><td align="center" style="padding:32px 14px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#fff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;">
<tr><td style="padding:24px 32px;border-bottom:1px solid #e8eef6;"><a href="{{ $siteUrl }}" style="text-decoration:none;">@if($emailLogo)<img src="{{ $emailLogo }}" alt="{{ $siteName }}" style="max-width:160px;max-height:48px;">@else<span style="font-size:20px;font-weight:800;color:#172033;">{{ $siteName }}</span>@endif</a></td></tr>
<tr><td style="padding:34px 32px;"><p style="margin:0 0 10px;color:{{ $primaryColor }};font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;">Order update</p><h1 style="margin:0 0 18px;font-size:27px;color:#0f172a;">{{ $title }}</h1><p style="color:#334155;line-height:1.7;">Hello {{ $customerName }},</p><p style="color:#475569;line-height:1.7;">{{ $message }}</p><p style="margin:22px 0;color:#64748b;font-size:14px;">Order: <strong style="color:#172033;">{{ $orderNumber }}</strong></p><a href="{{ $orderUrl }}" style="display:inline-block;padding:13px 22px;border-radius:10px;background:{{ $primaryColor }};color:#fff;font-size:14px;font-weight:800;text-decoration:none;">View order</a></td></tr>
<tr><td align="center" style="padding:18px 28px;background:#f8fafc;color:#8492a6;font-size:11px;">&copy; {{ date('Y') }} {{ $siteName }}. This is an automated order update.</td></tr>
</table></td></tr></table></body></html>
