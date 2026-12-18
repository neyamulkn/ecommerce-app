<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Attendance Summary</title>
    <style>
        @page { size: A4 landscape; margin: 12mm 9mm 12mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #0f172a; font-family: "DejaVu Sans", sans-serif; font-size: 7px; line-height: 1.2; }
        .footer { position: fixed; right: 0; bottom: -8mm; left: 0; border-top: 1px solid #e2e8f0; padding-top: 4px; color: #94a3b8; font-size: 6px; }
        .footer-right { float: right; }
        h1 { margin: 0 0 2px; font-size: 16px; }
        .period { color: #64748b; font-size: 8px; }
        .legend { margin: 3px 0 8px; color: #475569; font-size: 6px; }
        table { width: 100%; border-collapse: collapse; table-layout: fixed; }
        th, td { border: 1px solid #cbd5e1; padding: 3px 4px; vertical-align: middle; }
        th { background: #e2e8f0; color: #334155; font-size: 6px; text-align: center; text-transform: uppercase; }
        tbody tr { page-break-inside: avoid; }
        .employee { width: 14%; text-align: left; }
        .organization { width: 12%; text-align: left; }
        .count { width: 4.3%; text-align: center; }
        .time { width: 8%; text-align: right; }
        .employee-name { font-weight: 700; }
        .muted { color: #64748b; font-size: 6px; }
    </style>
</head>
<body>
<div class="footer">
    Attendance Summary
    <span class="footer-right">Generated {{ $generatedAt->format('d M Y, h:i A') }}</span>
</div>

<h1>Attendance Summary</h1>
<div class="period">{{ $from->format('d M Y') }} to {{ $to->format('d M Y') }} - {{ count($report['rows']) }} employee(s)</div>
<div class="legend">P = Present, L = Late, A = Absent, HD = Half Day, WFH = Work From Home, LV = Leave, H = Holiday, WO = Week Off, NM = Not Marked</div>

<table>
    <thead>
        <tr>
            <th class="employee">Employee</th>
            <th class="organization">Department / Location</th>
            <th class="count">P</th>
            <th class="count">L</th>
            <th class="count">A</th>
            <th class="count">HD</th>
            <th class="count">WFH</th>
            <th class="count">LV</th>
            <th class="count">H</th>
            <th class="count">WO</th>
            <th class="count">NM</th>
            <th class="time">Worked</th>
            <th class="time">OT</th>
        </tr>
    </thead>
    <tbody>
        @forelse ($report['rows'] as $row)
            <tr>
                <td><div class="employee-name">{{ $row[1] }}</div><div class="muted">{{ $row[0] ?: '-' }}</div></td>
                <td><div>{{ $row[2] ?: 'Unassigned' }}</div><div class="muted">{{ $row[3] ?: 'No location' }}</div></td>
                @foreach (range(4, 12) as $index)<td class="count">{{ $row[$index] }}</td>@endforeach
                <td class="time">{{ $row[13] }}</td>
                <td class="time">{{ $row[14] }}</td>
            </tr>
        @empty
            <tr><td colspan="13" style="padding: 24px; text-align: center; color: #64748b;">No attendance data found for the selected filters.</td></tr>
        @endforelse
    </tbody>
</table>
</body>
</html>
