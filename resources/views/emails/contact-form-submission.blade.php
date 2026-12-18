<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>New submission from {{ $formName }}</title>
</head>
<body style="margin:0;padding:0;background-color:#eef4fb;color:#17213a;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
        A new {{ $formName }} submission is ready to review.
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#eef4fb;">
        <tr>
            <td align="center" style="padding:32px 14px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:680px;background-color:#ffffff;border:1px solid #dce6f2;border-radius:18px;overflow:hidden;box-shadow:0 14px 36px rgba(15,38,85,0.08);">
                    <tr>
                        <td style="padding:30px 34px;background-color:#08255b;">
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                                <tr>
                                    <td valign="middle">
                                        @if ($emailLogo !== '')
                                            <img src="{{ $emailLogo }}" alt="{{ $siteName }}" style="display:block;max-width:150px;max-height:48px;width:auto;height:auto;border:0;margin:0 0 22px;">
                                        @else
                                            <p style="margin:0 0 22px;color:#ffffff;font-size:18px;font-weight:700;letter-spacing:-0.2px;">{{ $siteName }}</p>
                                        @endif

                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 13px;">
                                            <tr>
                                                <td style="padding:7px 11px;border-radius:999px;background-color:#1b4481;color:#cfe4ff;font-size:11px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;">
                                                    New contact request
                                                </td>
                                            </tr>
                                        </table>

                                        <h1 style="margin:0;color:#ffffff;font-size:27px;line-height:1.25;font-weight:700;letter-spacing:-0.5px;">
                                            New submission received
                                        </h1>
                                        <p style="margin:9px 0 0;color:#c7d8f4;font-size:15px;line-height:1.6;">
                                            Someone submitted the <strong style="color:#ffffff;">{{ $formName }}</strong> form on your website.
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding:0 34px;">
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-bottom:1px solid #e6edf5;">
                                <tr>
                                    <td style="padding:18px 0;color:#64748b;font-size:12px;line-height:1.5;">
                                        Submitted<br>
                                        <strong style="color:#25344f;font-size:13px;">{{ $submittedAt }}</strong>
                                    </td>
                                    <td align="right" style="padding:18px 0;color:#64748b;font-size:12px;line-height:1.5;">
                                        Information<br>
                                        <strong style="color:#25344f;font-size:13px;">{{ count($fields) }} {{ count($fields) === 1 ? 'field' : 'fields' }}</strong>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <tr>
                        <td style="padding:28px 34px 34px;">
                            <p style="margin:0 0 17px;color:#17213a;font-size:17px;font-weight:700;">Customer summary</p>

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin-bottom:26px;background-color:#f7faff;border:1px solid #e2eaf4;border-radius:12px;">
                                <tr>
                                    <td style="padding:16px 18px;color:#64748b;font-size:11px;line-height:1.5;text-transform:uppercase;letter-spacing:.6px;">Customer</td>
                                    <td style="padding:16px 18px;color:#25344f;font-size:14px;line-height:1.5;font-weight:700;">{{ $customer['name'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:0 18px 16px;color:#64748b;font-size:11px;line-height:1.5;text-transform:uppercase;letter-spacing:.6px;">Email</td>
                                    <td style="padding:0 18px 16px;color:#25344f;font-size:14px;line-height:1.5;word-break:break-word;">
                                        @if ($customer['email'])
                                            <a href="mailto:{{ $customer['email'] }}" style="color:#2572d7;text-decoration:none;">{{ $customer['email'] }}</a>
                                        @else
                                            Not provided
                                        @endif
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding:0 18px 16px;color:#64748b;font-size:11px;line-height:1.5;text-transform:uppercase;letter-spacing:.6px;">Phone</td>
                                    <td style="padding:0 18px 16px;color:#25344f;font-size:14px;line-height:1.5;">
                                        @if ($customer['phone'])
                                            <a href="tel:{{ $customer['phone'] }}" style="color:#2572d7;text-decoration:none;">{{ $customer['phone'] }}</a>
                                        @else
                                            Not provided
                                        @endif
                                    </td>
                                </tr>
                            </table>

                            <p style="margin:0 0 17px;color:#17213a;font-size:17px;font-weight:700;">Submission details</p>

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;border-collapse:separate;border-spacing:0;">
                                @foreach ($fields as $field)
                                    @php
                                        $value = $field['value'] ?? null;
                                        if (is_bool($value)) {
                                            $displayValue = $value ? 'Yes' : 'No';
                                        } elseif (is_array($value)) {
                                            $displayValue = implode(', ', $value);
                                        } else {
                                            $displayValue = (string) $value;
                                        }
                                    @endphp
                                    <tr>
                                        <td style="padding:0 0 12px;">
                                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#f7faff;border:1px solid #e2eaf4;border-radius:10px;">
                                                <tr>
                                                    <td style="padding:15px 17px;">
                                                        <p style="margin:0 0 6px;color:#2572d7;font-size:11px;line-height:1.3;font-weight:700;letter-spacing:0.65px;text-transform:uppercase;">
                                                            {{ $field['label'] ?? 'Field' }}
                                                        </p>
                                                        @if ($displayValue !== '')
                                                            <div style="margin:0;color:#25344f;font-size:15px;line-height:1.6;word-break:break-word;">
                                                                {!! nl2br(e($displayValue)) !!}
                                                            </div>
                                                        @else
                                                            <p style="margin:0;color:#94a3b8;font-size:15px;line-height:1.6;">Not provided</p>
                                                        @endif
                                                    </td>
                                                </tr>
                                            </table>
                                        </td>
                                    </tr>
                                @endforeach
                            </table>

                            <p style="margin:16px 0 17px;color:#17213a;font-size:17px;font-weight:700;">Source and visit details</p>
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#f7faff;border:1px solid #e2eaf4;border-radius:12px;">
                                <tr>
                                    <td style="padding:16px 18px 8px;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.6px;">Approx. location</td>
                                    <td style="padding:16px 18px 8px;color:#25344f;font-size:13px;font-weight:600;">{{ $visit['location'] ?: 'Not available' }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:8px 18px;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.6px;">Language / Timezone</td>
                                    <td style="padding:8px 18px;color:#25344f;font-size:13px;">{{ $visit['language'] ?: 'Unknown' }}{{ $visit['timezone'] ? ' / '.$visit['timezone'] : '' }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:8px 18px;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.6px;">IP address</td>
                                    <td style="padding:8px 18px;color:#25344f;font-size:13px;">{{ $visit['ip'] ?: 'Not available' }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:8px 18px;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.6px;">Submitted from</td>
                                    <td style="padding:8px 18px;color:#25344f;font-size:13px;word-break:break-all;">
                                        @if ($visit['source_url'])
                                            <a href="{{ $visit['source_url'] }}" style="color:#2572d7;text-decoration:none;">{{ $visit['source_url'] }}</a>
                                        @else
                                            Not available
                                        @endif
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding:8px 18px 16px;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.6px;">Device / Browser</td>
                                    <td style="padding:8px 18px 16px;color:#25344f;font-size:12px;line-height:1.5;word-break:break-word;">{{ $visit['user_agent'] ?: 'Not available' }}</td>
                                </tr>
                            </table>

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin-top:9px;background-color:#edf6ff;border-radius:10px;">
                                <tr>
                                    <td style="padding:14px 16px;color:#4b6485;font-size:12px;line-height:1.6;">
                                        This message was sent securely from your website contact form. Review the submitted details before taking action.
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <tr>
                        <td align="center" style="padding:20px 26px;background-color:#f8fafc;border-top:1px solid #e6edf5;color:#8190a6;font-size:11px;line-height:1.6;">
                            © {{ date('Y') }} {{ $siteName }} · Automated website notification
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
