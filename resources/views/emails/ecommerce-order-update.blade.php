<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{{ $title }}</title></head>
<body style="margin:0;background:#f1f5f9;color:#172033;font-family:Arial,Helvetica,sans-serif;">
@php
    // Built by Modules\Ecommerce\Support\OrderEmailSummary; older callers send no summary and get the short email.
    $summary = $summary ?? null;
    $sectionTitle = 'margin:0 0 10px;color:#64748b;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1px;';
@endphp
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#fff;border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;">
<tr><td style="padding:22px 28px;border-bottom:1px solid #e8eef6;"><a href="{{ $siteUrl }}" style="text-decoration:none;">@if($emailLogo)<img src="{{ $emailLogo }}" alt="{{ $siteName }}" style="max-width:160px;max-height:48px;">@else<span style="font-size:20px;font-weight:800;color:#172033;">{{ $siteName }}</span>@endif</a></td></tr>
<tr><td style="padding:30px 28px 8px;">
<p style="margin:0 0 10px;color:{{ $primaryColor }};font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;">Order {{ $orderNumber }}</p>
<h1 style="margin:0 0 16px;font-size:25px;line-height:1.3;color:#0f172a;">{{ $title }}</h1>
<p style="margin:0 0 8px;color:#334155;line-height:1.7;">Hello {{ $customerName }},</p>
<p style="margin:0 0 22px;color:#475569;line-height:1.7;">{{ $message }}</p>
<a href="{{ $orderUrl }}" style="display:inline-block;padding:13px 22px;border-radius:10px;background:{{ $primaryColor }};color:#fff;font-size:14px;font-weight:800;text-decoration:none;">View order</a>
</td></tr>
@if($summary)
    @if($summary['shipment'])
    <tr><td style="padding:22px 28px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;"><tr><td style="padding:16px 18px;">
        <p style="{{ $sectionTitle }}">Tracking</p>
        @if($summary['shipment']['courier'])<p style="margin:0 0 4px;color:#0f172a;font-size:14px;">Courier: <strong>{{ $summary['shipment']['courier'] }}</strong></p>@endif
        @if($summary['shipment']['trackingNumber'])<p style="margin:0 0 4px;color:#0f172a;font-size:14px;">Tracking number: <strong>{{ $summary['shipment']['trackingNumber'] }}</strong></p>@endif
        @if($summary['shipment']['trackingUrl'])<p style="margin:10px 0 0;"><a href="{{ $summary['shipment']['trackingUrl'] }}" style="color:{{ $primaryColor }};font-size:14px;font-weight:800;">Track your parcel</a></p>@endif
    </td></tr></table></td></tr>
    @endif
    @if($summary['payment']['instructions'])
    <tr><td style="padding:22px 28px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;"><tr><td style="padding:16px 18px;">
        <p style="{{ $sectionTitle }}">How to pay</p>
        <p style="margin:0;color:#422006;font-size:14px;line-height:1.6;">{!! nl2br(e($summary['payment']['instructions'])) !!}</p>
        @if($summary['payment']['due'])<p style="margin:10px 0 0;color:#422006;font-size:14px;">Amount to pay: <strong>{{ $summary['payment']['due'] }}</strong></p>@endif
    </td></tr></table></td></tr>
    @endif
    @if($summary['items'])
    <tr><td style="padding:24px 28px 0;">
        <p style="{{ $sectionTitle }}">Items</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        @foreach($summary['items'] as $item)
            <tr>
                <td style="padding:10px 0;border-top:1px solid #eef2f7;color:#0f172a;font-size:14px;line-height:1.45;">
                    <strong>{{ $item['name'] }}</strong>
                    @if($item['variant'])<br><span style="color:#64748b;font-size:12px;">{{ $item['variant'] }}</span>@endif
                    <br><span style="color:#64748b;font-size:12px;">Qty {{ $item['quantity'] }}</span>
                </td>
                <td align="right" valign="top" style="padding:10px 0 10px 12px;border-top:1px solid #eef2f7;color:#0f172a;font-size:14px;white-space:nowrap;">{{ $item['total'] }}</td>
            </tr>
        @endforeach
        @if($summary['moreItems'] > 0)
            <tr><td colspan="2" style="padding:8px 0;border-top:1px solid #eef2f7;color:#64748b;font-size:13px;">and {{ $summary['moreItems'] }} more item(s), see your order for the full list.</td></tr>
        @endif
        </table>
    </td></tr>
    @endif
    <tr><td style="padding:12px 28px 0;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:2px solid #e2e8f0;">
        @foreach($summary['totals'] as $row)
            <tr>
                <td style="padding:{{ !empty($row['strong']) ? '10px' : '6px' }} 0 0;color:{{ !empty($row['strong']) ? '#0f172a' : '#475569' }};font-size:{{ !empty($row['strong']) ? '16px' : '14px' }};{{ !empty($row['strong']) ? 'font-weight:800;' : '' }}">{{ $row['label'] }}</td>
                <td align="right" style="padding:{{ !empty($row['strong']) ? '10px' : '6px' }} 0 0;color:#0f172a;font-size:{{ !empty($row['strong']) ? '16px' : '14px' }};{{ !empty($row['strong']) ? 'font-weight:800;' : '' }}white-space:nowrap;">{{ $row['value'] }}</td>
            </tr>
        @endforeach
        </table>
    </td></tr>
    <tr><td style="padding:22px 28px 0;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
            @if($summary['shippingAddress'])
            <td valign="top" style="padding:0 12px 0 0;width:50%;">
                <p style="{{ $sectionTitle }}">Delivery address</p>
                <p style="margin:0;color:#334155;font-size:14px;line-height:1.6;">{{ $summary['shippingAddress'] }}</p>
            </td>
            @endif
            <td valign="top" style="padding:0;">
                <p style="{{ $sectionTitle }}">Payment</p>
                <p style="margin:0;color:#334155;font-size:14px;line-height:1.6;">
                    @if($summary['payment']['method']){{ $summary['payment']['method'] }}<br>@endif
                    {{ $summary['payment']['status'] }}
                    @if($summary['payment']['due'])<br>Due: <strong>{{ $summary['payment']['due'] }}</strong>@endif
                </p>
            </td>
        </tr></table>
    </td></tr>
@endif
<tr><td style="padding:28px 28px 0;"></td></tr>
<tr><td align="center" style="padding:18px 28px;background:#f8fafc;color:#8492a6;font-size:11px;line-height:1.6;">
@if(!empty($contactEmail) || !empty($contactPhone))Questions? @if(!empty($contactEmail))<a href="mailto:{{ $contactEmail }}" style="color:#64748b;">{{ $contactEmail }}</a>@endif @if(!empty($contactPhone)) &middot; {{ $contactPhone }}@endif<br>@endif
&copy; {{ date('Y') }} {{ $siteName }}. This is an automated order update.
</td></tr>
</table></td></tr></table></body></html>
