<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Set up your customer portal access</title>
</head>
<body style="margin:0;background:#f4f7fb;color:#1f2937;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7fb;padding:32px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
                    <tr>
                        <td style="padding:28px 32px;background:#0f766e;color:#ffffff;">
                            <div style="font-size:14px;letter-spacing:.04em;text-transform:uppercase;opacity:.9;">{{ $appName }}</div>
                            <h1 style="margin:10px 0 0;font-size:24px;line-height:1.3;font-weight:700;">Your customer portal is ready</h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:32px;">
                            <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Hello {{ $portalUser->name ?: $customer->name }},</p>
                            <p style="margin:0 0 16px;font-size:15px;line-height:1.7;color:#374151;">
                                We created a customer portal account for {{ $customer->name }}. Please set your password using the secure link below to access your orders, delivery updates, documents, and communication history.
                            </p>

                            <table role="presentation" cellspacing="0" cellpadding="0" style="margin:28px 0;">
                                <tr>
                                    <td>
                                        <a href="{{ $setupUrl }}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:13px 22px;border-radius:8px;font-size:15px;font-weight:700;">
                                            Set Password
                                        </a>
                                    </td>
                                </tr>
                            </table>

                            <p style="margin:0 0 16px;font-size:14px;line-height:1.7;color:#4b5563;">
                                For security, do not forward this email. If you did not expect this invitation, please contact our support team before setting a password.
                            </p>

                            <div style="margin:24px 0;padding:16px;border-radius:10px;background:#f9fafb;border:1px solid #e5e7eb;">
                                <div style="font-size:13px;color:#6b7280;margin-bottom:6px;">Portal login email</div>
                                <div style="font-size:15px;color:#111827;font-weight:700;">{{ $portalUser->email }}</div>
                            </div>

                            <p style="margin:0;font-size:13px;line-height:1.7;color:#6b7280;">
                                If the button does not work, copy and paste this link into your browser:<br>
                                <a href="{{ $setupUrl }}" style="color:#0f766e;word-break:break-all;">{{ $setupUrl }}</a>
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:20px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:1.6;">
                            This email was sent because portal access was enabled for your customer account in {{ $appName }}.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
