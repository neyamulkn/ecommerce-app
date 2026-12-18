<?php

namespace Modules\HRM\Exports;

use App\Exports\Concerns\ImportTemplateHelpFormatting;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use Modules\HRM\Services\EmployeeCsvService;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class EmployeeTemplateExport implements WithMultipleSheets
{
    public function __construct(private readonly array $columns, private readonly array $references = []) {}

    public function sheets(): array
    {
        return [new EmployeeTemplateDataSheet($this->columns), new EmployeeTemplateInstructionsSheet, new EmployeeTemplateReferenceSheet($this->references)];
    }
}

class EmployeeTemplateDataSheet implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithStyles
{
    public function __construct(private readonly array $columns) {}

    public function title(): string
    {
        return 'Employee Data';
    }

    public function headings(): array
    {
        return array_map(fn (string $key) => EmployeeCsvService::FIELDS[$key], $this->columns);
    }

    public function array(): array
    {
        $example = [
            'name' => 'Neyamul Kobir', 'personal_email' => 'neyamulkn@gmail.com', 'phone' => '8801723826340',
            'joining_date' => now(business_timezone())->toDateString(), 'status' => 'active', 'work_mode' => 'on_site',
            'created_at' => now(business_timezone())->toDateString(),
        ];

        return [array_map(fn (string $key) => $example[$key] ?? null, $this->columns)];
    }

    public function styles(Worksheet $sheet): array
    {
        $sheet->freezePane('A2');
        foreach ($this->columns as $index => $key) {
            $hint = match ($key) {
                'name', 'joining_date' => 'Required. Joining Date format: YYYY-MM-DD.',
                'created_at' => 'Optional. Use YYYY-MM-DD or YYYY-MM-DD HH:mm. A date without time uses the current business time. Leave empty to use the import date for a new employee.',
                default => 'Optional. Leave empty if not needed. Check Reference Data for HRM setting values.',
            };
            $sheet->getComment([$index + 1, 1])->getText()->createTextRun($hint);
            if (in_array($key, ['phone', 'employee_number', 'reporting_manager_employee_number'], true)) {
                $letter = Coordinate::stringFromColumnIndex($index + 1);
                $sheet->getStyle($letter.'2:'.$letter.'5001')->getNumberFormat()->setFormatCode('@');
            }
        }

        return [1 => ['font' => ['bold' => true], 'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => 'DBEAFE']]]];
    }
}

class EmployeeTemplateInstructionsSheet implements FromArray, WithHeadings, WithTitle, WithColumnWidths, WithStyles
{
    use ImportTemplateHelpFormatting;

    public function title(): string
    {
        return 'Instructions';
    }

    public function headings(): array
    {
        return ['Step / Topic', 'What to do', 'Example / Helpful note'];
    }

    public function array(): array
    {
        return [
            ['1. Enter employee data', 'Open Employee Data and replace the example row.', 'One employee per row. Remove the demo employee before uploading. Keep Employee Data as the first sheet.'],
            ['2. Fill required columns', 'Employee Name and Joining Date are required.', 'Keep row 1 headings unchanged. Joining Date: 2026-10-18. Other columns are optional.'],
            ['3. Check Reference Data', 'Use an existing branch, department, designation, employment type and shift.', 'Missing settings cause a row error. Leave unknown optional values empty. These settings are not created automatically.'],
            ['4. Save and upload', 'Upload the completed XLSX, XLS or CSV file.', 'Maximum 5 MB and 5,000 employee rows. Format phone and employee number cells as Text.'],
            ['5. Match columns', 'Match unrecognized headings to the correct field if needed.', 'Unknown optional columns can be skipped. Required information must be matched before importing.'],
            ['6. Review and confirm', 'Check the new, update, skip and problem counts, then confirm.', 'The preview does not save employees. Skip existing is recommended. Update keeps saved information when optional cells are blank.'],
            ['7. Correct problems', 'Download the problem report, correct the rows in your data file, and upload again.', 'Use the same Employee Number to update an existing employee. Duplicate employee numbers in one file are rejected.'],
            ['Employee Number', 'Leave empty to generate a number for a new employee.', 'Existing employees are matched by Employee Number. Keep this number when importing updates.'],
            ['Staff login', 'Import creates employee profiles only.', 'Link staff login access separately. An exported Login Access column is informational and will be skipped on import.'],
            ['Created At', 'Optional. Leave empty to use the import date and time for a new employee.', 'Date only adds the current business time. Existing employees keep their creation date.'],
        ];
    }
}

class EmployeeTemplateReferenceSheet implements FromArray, WithHeadings, WithTitle, WithColumnWidths, WithStyles
{
    use ImportTemplateHelpFormatting;

    public function __construct(private readonly array $references) {}

    public function title(): string
    {
        return 'Reference Data';
    }

    public function headings(): array
    {
        return ['Field', 'What to enter', 'Helpful note'];
    }

    public function array(): array
    {
        $rows = [
            ['Employee Name', 'Neyamul Kobir', 'Required. Replace with the employee name.'],
            ['Phone', '8801723826340', 'Optional. Include country code and format as Text.'],
            ['Personal Email', 'neyamulkn@gmail.com', 'Optional. Use a valid email address.'],
            ['Joining Date', '2026-10-18', 'Required. Use YYYY-MM-DD.'],
            ['Status', 'active / probation / on_notice / inactive / resigned / terminated', 'Choose one exact value. Leave empty for active on a new employee.'],
            ['Work Mode', 'on_site / remote / hybrid', 'Choose one value. Leave empty for on_site on a new employee.'],
            ['Reporting Manager Employee Number', 'Copy an existing employee number.', 'The manager must already exist. An employee cannot report to themselves.'],
            ['Created At', '2026-10-18', 'Optional. You can also enter 2026-10-18 14:30.'],
        ];
        foreach ($this->references as $field => $values) {
            if ($values === []) {
                $rows[] = [$field, 'No values configured.', 'Add the setting in HRM Settings first, or leave this optional field empty.'];
            }
            foreach ($values as $value) {
                $rows[] = [$field, \App\Support\CsvCell::safe($value), 'Copy this value. Departments must match their branch; include Department if a designation name appears more than once.'];
            }
        }

        return $rows;
    }
}
