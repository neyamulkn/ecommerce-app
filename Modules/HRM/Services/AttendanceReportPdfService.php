<?php

namespace Modules\HRM\Services;

use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;
use Spatie\LaravelPdf\Facades\Pdf;
use Spatie\LaravelPdf\PdfBuilder;

class AttendanceReportPdfService
{
    private const MAX_DATE_RANGE_DAYS = 31;

    public function __construct(private readonly ReportService $reports) {}

    public function build(array $filters): PdfBuilder
    {
        [$from, $to] = $this->dateRange($filters);
        $this->ensureDailyAttendanceReport($filters, $from, $to);
        $format = $filters['pdf_format'] ?? 'details';
        $report = $this->reports->run('attendance_details', [
            ...$filters,
            'view_mode' => $format === 'summary' ? 'summary' : 'details',
        ]);

        if ($format === 'summary') {
            return Pdf::view('hrm::pdf.attendance-daily-overview', [
                'report' => $report,
                'from' => $from,
                'to' => $to,
                'generatedAt' => now(business_timezone()),
            ])->driver('dompdf')->format('a4')->landscape();
        }

        return Pdf::view('hrm::pdf.attendance-daily-summary', [
            'groups' => $this->groups($report['rows']),
            'from' => $from,
            'to' => $to,
            'generatedAt' => now(business_timezone()),
        ])->driver('dompdf')->format('a4')->landscape();
    }

    public function filename(array $filters): string
    {
        [$from, $to] = $this->dateRange($filters);
        $prefix = ($filters['pdf_format'] ?? 'details') === 'summary'
            ? 'attendance-summary'
            : 'attendance-daily-details';

        return "{$prefix}-{$from->format('Y-m-d')}-to-{$to->format('Y-m-d')}.pdf";
    }

    private function dateRange(array $filters): array
    {
        $from = Carbon::parse($filters['date_from'] ?? now(business_timezone())->startOfMonth())->startOfDay();
        $to = Carbon::parse($filters['date_to'] ?? now(business_timezone())->endOfMonth())->startOfDay();

        return [$from, $to];
    }

    private function ensureDailyAttendanceReport(array $filters, Carbon $from, Carbon $to): void
    {
        if (($filters['type'] ?? null) !== 'attendance_details') {
            throw ValidationException::withMessages([
                'type' => 'PDF export is available for Attendance Summary only.',
            ]);
        }

        if ($to->lt($from)) {
            throw ValidationException::withMessages([
                'date_to' => 'The end date must be on or after the start date.',
            ]);
        }

        if ($from->diffInDays($to) + 1 > self::MAX_DATE_RANGE_DAYS) {
            throw ValidationException::withMessages([
                'date_to' => 'Attendance Summary PDF supports a maximum date range of 31 days.',
            ]);
        }
    }

    private function groups(array $rows): Collection
    {
        return collect($rows)
            ->groupBy(fn (array $row): string => (string) ($row[1] ?: $row[2]))
            ->map(function (Collection $employeeRows): array {
                $first = $employeeRows->first();
                $statusCounts = $employeeRows->countBy(fn (array $row): string => $this->statusCode($row[11]));

                return [
                    'employee_number' => $first[1],
                    'name' => $first[2],
                    'department' => $first[3],
                    'work_location' => $first[4],
                    'shift' => $first[5],
                    'status_summary' => collect([
                        ['key' => 'present', 'label' => 'Present'],
                        ['key' => 'late', 'label' => 'Late'],
                        ['key' => 'absent', 'label' => 'Absent'],
                        ['key' => 'half_day', 'label' => 'Half Day'],
                        ['key' => 'wfh', 'label' => 'WFH'],
                        ['key' => 'leave', 'label' => 'Leave'],
                        ['key' => 'holiday', 'label' => 'Holiday'],
                        ['key' => 'week_off', 'label' => 'Week Off'],
                        ['key' => 'not_marked', 'label' => 'Not Marked'],
                    ])->map(fn (array $status): array => [
                        ...$status,
                        'count' => (int) ($statusCounts[$status['key']] ?? 0),
                    ]),
                    'records' => $employeeRows->map(fn (array $row): array => [
                        'date' => $row[0],
                        'check_in' => $row[6],
                        'check_out' => $row[7],
                        'worked' => $row[8],
                        'late_minutes' => $row[9],
                        'overtime' => $row[10],
                        'status' => $row[11],
                        'status_code' => $this->statusCode($row[11]),
                    ])->values(),
                ];
            })
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();
    }

    private function statusCode(string $status): string
    {
        $normalized = str($status)->lower()->toString();

        return match (true) {
            str_starts_with($normalized, 'holiday') => 'holiday',
            $normalized === 'week off' => 'week_off',
            $normalized === 'not marked' => 'not_marked',
            default => str($normalized)->replace(' ', '_')->toString(),
        };
    }
}
