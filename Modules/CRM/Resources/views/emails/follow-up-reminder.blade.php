<!doctype html>
<html lang='en'>
<head>
    <meta charset='utf-8'>
    <meta name='viewport' content='width=device-width, initial-scale=1'>
    <title>{{ $title }}</title>
</head>
<body style='margin:0;background:#f4f7fb;color:#1f2937;font-family:Arial,Helvetica,sans-serif;'>
    <table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='background:#f4f7fb;padding:32px 12px;'>
        <tr><td align='center'>
            <table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='max-width:600px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;'>
                <tr><td style='padding:28px 32px;border-bottom:1px solid #e5e7eb;'>
                    <p style='margin:0 0 8px;color:#2563eb;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;'>CRM follow-up</p>
                    <h1 style='margin:0;font-size:22px;line-height:1.3;'>Follow-up reminder</h1>
                </td></tr>
                <tr><td style='padding:28px 32px;'>
                    <p style='margin:0 0 20px;font-size:15px;line-height:1.6;'>You have an upcoming {{ $data['follow_up_type'] ?? '' }} follow-up.</p>
                    <table role='presentation' width='100%' cellspacing='0' cellpadding='0' style='background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;'>
                        <tr><td style='padding:16px 18px;font-size:14px;line-height:1.8;'>
                            <strong>{{ !empty($data['related_is_lead']) ? 'Lead' : 'Related record' }}:</strong>
                            {{ $data['related_title'] ?? '' }}
                            <br><strong>When:</strong> {{ $data['follow_up_at_formatted'] ?? '' }}
                            @if(!empty($data['follow_up_description']))
                                <br><strong>Purpose:</strong> {{ $data['follow_up_description'] }}
                            @endif
                        </td></tr>
                    </table>
                    @if($actionUrl)
                        <p style='margin:24px 0 0;'><a href='{{ $actionUrl }}' style='display:inline-block;padding:12px 20px;border-radius:8px;background:#2563eb;color:#fff;font-size:14px;font-weight:700;text-decoration:none;'>Open follow-up</a></p>
                    @endif
                </td></tr>
                <tr><td style='padding:18px 32px;border-top:1px solid #e5e7eb;background:#f8fafc;color:#64748b;font-size:12px;line-height:1.6;'>
                    This reminder was sent to the staff member assigned to the follow-up.
                </td></tr>
            </table>
        </td></tr>
    </table>
</body>
</html>
