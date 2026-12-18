<?php

namespace Modules\HRM\Services;

use Symfony\Component\HttpFoundation\StreamedResponse;

class AttendanceCsvService
{
    public function __construct(private readonly AttendanceService $attendance) {}

    public function exportMonthly(array $filters): StreamedResponse
    {
        $month = (int) ($filters['month'] ?? now(business_timezone())->month);
        $year = (int) ($filters['year'] ?? now(business_timezone())->year);
        $sheet = $this->attendance->monthlySheet($month, $year, $filters);
        $filename = sprintf('attendance-%04d-%02d.csv', $year, $month);

        return response()->streamDownload(function () use ($sheet): void {
            $stream = fopen('php://output', 'w');
            fwrite($stream, "\xEF\xBB\xBF");

            $dayHeaders = array_map(
                fn (int $day) => str_pad((string) $day, 2, '0', STR_PAD_LEFT),
                range(1, $sheet['days']),
            );
            fputcsv($stream, [
                'Employee ID', 'Employee Name', 'Department', 'Work Location',
                ...$dayHeaders,
                'Present', 'Absent', 'Late', 'Half Day', 'WFH', 'Leave', 'Holiday',
                'Total Worked', 'Total Overtime',
            ]);

            foreach ($sheet['rows'] as $row) {
                $dayValues = array_map(
                    fn (int $day) => $row['cells'][$day] ?? '-',
                    range(1, $sheet['days']),
                );
                $summary = $row['summary'];

                fputcsv($stream, array_map($this->safeCsvValue(...), [
                    $row['employee_number'],
                    $row['name'],
                    $row['department'],
                    $row['work_location'],
                    ...$dayValues,
                    $summary['present'],
                    $summary['absent'],
                    $summary['late'],
                    $summary['half_day'],
                    $summary['wfh'],
                    $summary['leave'],
                    $summary['holiday'],
                    $this->formatMinutes((int) $summary['worked_minutes']),
                    $this->formatMinutes((int) $summary['overtime_minutes']),
                ]));
            }

            fclose($stream);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function safeCsvValue(mixed $value): string
    {
        return \App\Support\CsvCell::safe($value);
    }

    private function formatMinutes(int $minutes): string
    {
        return sprintf('%dh %02dm', intdiv($minutes, 60), $minutes % 60);
    }
}
