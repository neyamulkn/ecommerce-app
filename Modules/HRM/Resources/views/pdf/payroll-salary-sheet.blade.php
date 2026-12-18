@php
    $siteSettings = site_settings('site_settings', [], null, true);
    $brandingSettings = site_settings('branding_settings', [], null, true);
    $companyName = data_get($siteSettings, 'company_legal_name') ?: data_get($siteSettings, 'site_name', config('app.name'));
    $companyAddress = data_get($siteSettings, 'office_address');
    $logo = data_get($brandingSettings, 'invoice_logo') ?: data_get($brandingSettings, 'main_logo');
    $logoSource = $logo;

    if ($logo && str_starts_with($logo, '/')) {
        $logoPath = public_path(ltrim(parse_url($logo, PHP_URL_PATH), '/'));
        if (is_file($logoPath)) {
            $logoMime = mime_content_type($logoPath) ?: 'image/png';
            $logoSource = 'data:'.$logoMime.';base64,'.base64_encode(file_get_contents($logoPath));
        }
    }

    $period = $run->period_start->format('d M Y').' to '.$run->period_end->format('d M Y');
    $statusLabel = str($run->status)->replace('_', ' ')->title();
    $money = fn ($value) => format_currency($value, $currency, ['symbol' => false]);
    $compact = count($columns) > 12;
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>Salary Sheet - {{ $period }}</title>
    <style>
        @page { margin: {{ $compact ? '8mm' : '10mm' }}; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #0f172a; font-family: "DejaVu Sans", sans-serif; font-size: {{ $compact ? '6px' : '7.5px' }}; line-height: 1.25; }
        .watermark { position: fixed; top: 38%; left: 15%; z-index: -1; color: rgba(148, 163, 184, .14); font-size: 74px; font-weight: 700; transform: rotate(-25deg); }
        .header { width: 100%; margin-bottom: 8px; border-collapse: collapse; }
        .header td { vertical-align: top; }
        .brand { width: 58%; }
        .document { width: 42%; text-align: right; }
        .logo { display: block; max-width: 145px; max-height: 48px; margin-bottom: 4px; }
        .company { margin: 0 0 2px; font-size: 15px; }
        .address { margin: 0; color: #64748b; font-size: 7px; }
        .title { margin: 0; font-size: 18px; letter-spacing: .3px; }
        .period { margin: 2px 0 0; color: #475569; font-size: 8px; }
        .badge { display: inline-block; margin-top: 4px; padding: 3px 8px; border-radius: 10px; background: #e2e8f0; color: #334155; font-size: 7px; font-weight: 700; text-transform: uppercase; }
        .badge.approved { background: #dbeafe; color: #1d4ed8; }
        .badge.paid { background: #d1fae5; color: #047857; }
        .summary { width: 100%; margin-bottom: 8px; border: 1px solid #cbd5e1; border-collapse: collapse; background: #f8fafc; }
        .summary td { width: 25%; padding: 5px 7px; border-right: 1px solid #e2e8f0; }
        .summary td:last-child { border-right: 0; }
        .summary-label { display: block; color: #64748b; font-size: 6px; font-weight: 700; text-transform: uppercase; }
        .summary-value { display: block; margin-top: 1px; font-size: 9px; font-weight: 700; }
        .sheet { width: 100%; border-collapse: collapse; table-layout: auto; }
        .sheet th, .sheet td { border: 1px solid #cbd5e1; padding: {{ $compact ? '2px 2.5px' : '3px 4px' }}; vertical-align: middle; overflow-wrap: anywhere; }
        .sheet th { background: #e2e8f0; color: #334155; font-size: {{ $compact ? '5.5px' : '6.5px' }}; text-align: center; text-transform: uppercase; }
        .sheet tbody tr { page-break-inside: avoid; }
        .sheet tbody tr:nth-child(even) { background: #f8fafc; }
        .text { text-align: left; }
        .payment-details { white-space: pre-line; }
        .money { text-align: right; white-space: nowrap; }
        .signature { min-width: 58px; height: 25px; }
        .signature-line { display: block; width: 100%; margin-top: 15px; border-bottom: 1px solid #94a3b8; }
        .totals td { border-top: 2px solid #64748b; background: #e2e8f0; font-weight: 700; }
        .footer { position: fixed; right: 0; bottom: -6mm; left: 0; border-top: 1px solid #e2e8f0; padding-top: 3px; color: #94a3b8; font-size: 6px; }
        .footer-right { float: right; }
    </style>
</head>
<body>
    @if(in_array($run->status, ['draft', 'review'], true))
        <div class="watermark">{{ strtoupper($run->status) }}</div>
    @endif

    <div class="footer">
        Confidential Salary Sheet · {{ $companyName }}
        <span class="footer-right">Generated {{ $generatedAt->format('d M Y, h:i A') }}</span>
    </div>

    <table class="header">
        <tr>
            <td class="brand">
                @if($logoSource)
                    <img class="logo" src="{{ $logoSource }}" alt="{{ $companyName }}">
                @else
                    <h1 class="company">{{ $companyName }}</h1>
                @endif
                @if($companyAddress)<p class="address">{{ $companyAddress }}</p>@endif
            </td>
            <td class="document">
                <h1 class="title">SALARY SHEET</h1>
                <p class="period">{{ $period }} · {{ ucfirst($run->frequency) }}</p>
                <span class="badge {{ $run->status }}">{{ $statusLabel }}</span>
            </td>
        </tr>
    </table>

    <table class="summary">
        <tr>
            <td><span class="summary-label">Employees</span><span class="summary-value">{{ count($rows) }}</span></td>
            <td><span class="summary-label">Currency</span><span class="summary-value">{{ $currency }}</span></td>
            <td><span class="summary-label">Gross Salary</span><span class="summary-value">{{ $money($totals['gross_salary']) }}</span></td>
            <td><span class="summary-label">Net Payable</span><span class="summary-value">{{ $money($totals['net_salary']) }}</span></td>
        </tr>
    </table>

    <table class="sheet">
        <thead>
            <tr>
                @foreach($columns as $column)
                    <th>{{ $column['label'] }}</th>
                @endforeach
            </tr>
        </thead>
        <tbody>
            @forelse($rows as $row)
                <tr>
                    @foreach($columns as $column)
                        <td class="{{ $column['type'] }} {{ $column['key'] === 'payment_details' ? 'payment-details' : '' }}">
                            @if($column['type'] === 'money')
                                {{ $money($row[$column['key']]) }}
                            @elseif($column['type'] === 'signature')
                                <span class="signature-line"></span>
                            @else
                                {{ $row[$column['key']] }}
                            @endif
                        </td>
                    @endforeach
                </tr>
            @empty
                <tr><td colspan="{{ count($columns) }}" style="padding: 20px; text-align: center; color: #64748b;">No employees are included in this payroll run.</td></tr>
            @endforelse
        </tbody>
        @if(count($rows))
            <tfoot>
                <tr class="totals">
                    @foreach($columns as $column)
                        <td class="{{ $column['type'] }}">
                            @if($column['type'] === 'money')
                                {{ $money($totals[$column['key']] ?? 0) }}
                            @elseif($loop->first)
                                TOTAL
                            @endif
                        </td>
                    @endforeach
                </tr>
            </tfoot>
        @endif
    </table>
</body>
</html>
