<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Attendance Daily Details</title>
    <style>
        @page { size: A4 landscape; margin: 10mm 10mm 11mm; }
        * { box-sizing: border-box; }
        body { margin: 0; color: #0f172a; font-family: "DejaVu Sans", sans-serif; font-size: 7px; line-height: 1.1; }
        .footer { position: fixed; right: 0; bottom: -9mm; left: 0; border-top: 1px solid #e2e8f0; padding-top: 4px; color: #94a3b8; font-size: 7px; }
        .footer-right { float: right; }
        .report-header { margin-bottom: 5px; }
        .report-title { margin: 0 0 2px; color: #0f172a; font-size: 16px; }
        .report-period { color: #64748b; font-size: 8px; }
        .employee { page-break-after: always; }
        .employee:last-child { page-break-after: auto; }
        .employee-header { width: 100%; margin-bottom: 4px; border-collapse: collapse; background: #f8fafc; }
        .employee-header td { border: 1px solid #e2e8f0; padding: 4px 6px; vertical-align: middle; }
        .employee-info { width: 18%; }
        .employee-name { color: #0f172a; font-size: 11px; font-weight: 700; }
        .employee-number { margin-top: 1px; color: #64748b; font-size: 7px; }
        .employee-summary { width: 58%; }
        .summary-chip { display: inline-block; margin: 1px 2px 1px 0; border: 1px solid transparent; border-radius: 3px; padding: 2px 4px; white-space: nowrap; font-size: 6px; }
        .summary-chip strong { margin-left: 2px; font-size: 7px; }
        .summary-chip-present { border-color: #a7f3d0; background: #ecfdf5; color: #047857; }
        .summary-chip-late { border-color: #fde68a; background: #fffbeb; color: #b45309; }
        .summary-chip-absent { border-color: #fecdd3; background: #fff1f2; color: #be123c; }
        .summary-chip-half-day, .summary-chip-not-marked { border-color: #fed7aa; background: #fff7ed; color: #c2410c; }
        .summary-chip-wfh { border-color: #ddd6fe; background: #f5f3ff; color: #6d28d9; }
        .summary-chip-leave { border-color: #bae6fd; background: #f0f9ff; color: #0369a1; }
        .summary-chip-holiday { border-color: #fef08a; background: #fefce8; color: #a16207; }
        .summary-chip-week-off { border-color: #cbd5e1; background: #f1f5f9; color: #475569; }
        .employee-meta { width: 24%; text-align: right; color: #475569; }
        .meta-item { margin-left: 12px; }
        .attendance { width: 100%; border-collapse: collapse; table-layout: fixed; }
        .attendance th, .attendance td { border: 1px solid #cbd5e1; padding: 2px 5px; text-align: left; vertical-align: middle; }
        .attendance th { background: #e2e8f0; color: #334155; font-size: 7px; font-weight: 700; text-transform: uppercase; }
        .attendance tr { page-break-inside: avoid; }
        .attendance .date { width: 14%; }
        .attendance .time { width: 12%; }
        .attendance .worked { width: 14%; }
        .attendance .minutes { width: 13%; }
        .attendance .status { width: 15%; }
        .status-holiday { background: #fffbeb; }
        .status-week-off { background: #f1f5f9; }
        .status-leave { background: #eff6ff; }
        .status-absent { background: #fff1f2; }
        .status-not-marked { background: #fff7ed; }
        .empty { border: 1px dashed #cbd5e1; padding: 32px; color: #64748b; text-align: center; }
    </style>
</head>
<body>
<div class="footer">
    Attendance Daily Details
    <span class="footer-right">Generated {{ $generatedAt->format('d M Y, h:i A') }}</span>
</div>

@forelse ($groups as $group)
    <section class="employee">
        <header class="report-header">
            <h1 class="report-title">Attendance Daily Details</h1>
            <div class="report-period">{{ $from->format('d M Y') }} to {{ $to->format('d M Y') }} - {{ $group['records']->count() }} attendance day(s)</div>
        </header>

        <table class="employee-header">
            <tr>
                <td class="employee-info">
                    <div class="employee-name">{{ $group['name'] }}</div>
                    <div class="employee-number">Employee ID: {{ $group['employee_number'] ?: '-' }}</div>
                </td>
                <td class="employee-summary">
                    @foreach ($group['status_summary'] as $status)
                        <span class="summary-chip summary-chip-{{ str_replace('_', '-', $status['key']) }}">{{ $status['label'] }} <strong>{{ $status['count'] }}</strong></span>
                    @endforeach
                </td>
                <td class="employee-meta">
                    @if ($group['department'])<span class="meta-item">Department: <strong>{{ $group['department'] }}</strong></span>@endif
                    @if ($group['work_location'])<span class="meta-item">Work Location: <strong>{{ $group['work_location'] }}</strong></span>@endif
                    @if ($group['shift'])<span class="meta-item">Shift: <strong>{{ $group['shift'] }}</strong></span>@endif
                </td>
            </tr>
        </table>

        <table class="attendance">
            <thead>
                <tr>
                    <th class="date">Date</th>
                    <th class="time">Check In</th>
                    <th class="time">Check Out</th>
                    <th class="worked">Worked Time</th>
                    <th class="minutes">Late Minutes</th>
                    <th class="worked">Overtime</th>
                    <th class="status">Status</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($group['records'] as $record)
                    <tr class="status-{{ str_replace('_', '-', $record['status_code']) }}">
                        <td>{{ \Illuminate\Support\Carbon::parse($record['date'])->format('d M Y') }}</td>
                        <td>{{ $record['check_in'] ?: '-' }}</td>
                        <td>{{ $record['check_out'] ?: '-' }}</td>
                        <td>{{ $record['worked'] ?: '-' }}</td>
                        <td>{{ $record['late_minutes'] }}</td>
                        <td>{{ $record['overtime'] ?: '-' }}</td>
                        <td>{{ $record['status'] ?: '-' }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    </section>
@empty
    <header class="report-header">
        <h1 class="report-title">Attendance Daily Details</h1>
        <div class="report-period">{{ $from->format('d M Y') }} to {{ $to->format('d M Y') }}</div>
    </header>
    <div class="empty">No attendance data was found for the selected filters.</div>
@endforelse
</body>
</html>
