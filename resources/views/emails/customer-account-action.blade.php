<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ $title }}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;color:#172033;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
        {{ $preheader }}
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:#f1f5f9;">
        <tr>
            <td align="center" style="padding:32px 14px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:620px;overflow:hidden;background:#ffffff;border:1px solid #e2e8f0;border-radius:18px;box-shadow:0 14px 40px rgba(15,23,42,.08);">
                    <tr>
                        <td style="padding:26px 34px;border-bottom:1px solid #e8eef6;">
                            <a href="{{ $siteUrl }}" style="display:inline-block;text-decoration:none;" target="_blank">
                                @if ($emailLogo !== '')
                                    <img src="{{ $emailLogo }}" alt="{{ $siteName }}" style="display:block;width:auto;height:auto;max-width:160px;max-height:50px;border:0;">
                                @else
                                    <span style="color:#172033;font-size:20px;font-weight:800;letter-spacing:-.3px;">{{ $siteName }}</span>
                                @endif
                            </a>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding:34px;">
                            <p style="margin:0 0 12px;color:{{ $primaryColor }};font-size:12px;font-weight:800;letter-spacing:1px;text-transform:uppercase;">
                                {{ $eyebrow }}
                            </p>
                            <h1 style="margin:0 0 18px;color:#0f172a;font-size:28px;line-height:1.25;letter-spacing:-.5px;">
                                {{ $title }}
                            </h1>
                            <p style="margin:0 0 12px;color:#334155;font-size:15px;line-height:1.7;">
                                Hello {{ $customerName }},
                            </p>
                            <p style="margin:0;color:#475569;font-size:15px;line-height:1.7;">
                                {{ $bodyMessage }}
                            </p>

                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:26px 0;">
                                <tr>
                                    <td style="border-radius:10px;background:{{ $primaryColor }};">
                                        <a href="{{ $actionUrl }}" target="_blank" style="display:inline-block;padding:13px 22px;color:#ffffff;font-size:14px;font-weight:800;text-decoration:none;">
                                            {{ $actionLabel }}
                                        </a>
                                    </td>
                                </tr>
                            </table>

                            <p style="margin:0 0 12px;color:#64748b;font-size:13px;line-height:1.65;">
                                {{ $expiryMessage }}
                            </p>
                            <p style="margin:0;color:#64748b;font-size:13px;line-height:1.65;">
                                {{ $ignoreMessage }}
                            </p>

                            <div style="margin-top:26px;padding-top:20px;border-top:1px solid #e8eef6;">
                                <p style="margin:0 0 7px;color:#94a3b8;font-size:11px;line-height:1.5;">
                                    If the button does not work, copy and paste this link into your browser:
                                </p>
                                <a href="{{ $actionUrl }}" target="_blank" style="color:{{ $primaryColor }};font-size:11px;line-height:1.55;text-decoration:none;word-break:break-all;">
                                    {{ $actionUrl }}
                                </a>
                            </div>
                        </td>
                    </tr>

                    <tr>
                        <td align="center" style="padding:20px 28px;background:#f8fafc;border-top:1px solid #e8eef6;color:#8492a6;font-size:11px;line-height:1.6;">
                            &copy; {{ date('Y') }} <a href="{{ $siteUrl }}" target="_blank" style="color:#64748b;text-decoration:none;font-weight:700;">{{ $siteName }}</a>. This is an automated account security email.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
