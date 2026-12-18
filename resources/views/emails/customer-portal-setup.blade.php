<!doctype html>
<html lang="en">
<body style="margin:0;background:#f4f7fb;color:#1f2937;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px;"><tr><td align="center">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
        <tr><td style="padding:24px 30px;background:#2563eb;color:#fff;"><h1 style="margin:0;font-size:22px;">Your customer account is ready</h1></td></tr>
        <tr><td style="padding:30px;">
            <p>Hello {{ $portalUser->name ?: $customer->name }},</p>
            <p>Set your own password using the secure button below. Your login email is <strong>{{ $portalUser->email }}</strong>.</p>
            <p style="margin:26px 0;"><a href="{{ $setupUrl }}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:700;">Set Password</a></p>
            <p style="font-size:12px;color:#6b7280;word-break:break-all;">{{ $setupUrl }}</p>
        </td></tr>
    </table>
</td></tr></table>
</body>
</html>
