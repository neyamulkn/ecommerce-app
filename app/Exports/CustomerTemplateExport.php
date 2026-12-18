<?php

namespace App\Exports;

use App\Exports\Concerns\ImportTemplateHelpFormatting;
use App\Services\CustomerImportExportService;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class CustomerTemplateExport implements WithMultipleSheets
{
    public function __construct(private readonly array $columns) {}

    public function sheets(): array
    {
        return [
            new CustomerTemplateDataSheet($this->columns),
            new CustomerTemplateInstructionsSheet,
            new CustomerTemplateReferenceSheet,
        ];
    }
}

class CustomerTemplateDataSheet implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithStyles
{
    public function __construct(private readonly array $columns) {}

    public function headings(): array
    {
        return array_map(fn (string $column) => CustomerImportExportService::IMPORT_FIELDS[$column], $this->columns);
    }

    public function styles(Worksheet $sheet): array
    {
        $sheet->freezePane('A2');
        foreach ($this->columns as $index => $column) {
            $hint = match ($column) {
                'name', 'phone' => 'Required. Enter a value for every customer.',
                'created_at' => 'Optional. Use YYYY-MM-DD or YYYY-MM-DD HH:mm. Date only adds the current business time. Leave empty to use the import date and time for new customers.',
                default => 'Optional. Leave empty if not needed.',
            };
            $sheet->getComment([$index + 1, 1])->getText()->createTextRun($hint);
            if (in_array($column, ['phone', 'alternate_phone', 'whatsapp_number', 'customer_code', 'present_postal_code', 'national_id'], true)) {
                $letter = Coordinate::stringFromColumnIndex($index + 1);
                $sheet->getStyle($letter.'2:'.$letter.(max(1, (int) config('import-export.max_rows_per_import', 5000)) + 1))->getNumberFormat()->setFormatCode('@');
            }
        }

        return [1 => ['font' => ['bold' => true], 'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => 'DBEAFE']]]];
    }

    public function array(): array
    {
        $example = [
            'customer_code' => 'CUS-EXAMPLE',
            'name' => 'Neyamul Kobir',
            'email' => 'neyamulkn@gmail.com',
            'phone' => '8801723826340',
            'customer_type' => 'individual',
            'company_name' => null,
            'contact_person' => null,
            'alternate_phone' => null,
            'whatsapp_number' => '8801723826340',
            'preferred_language' => 'bn',
            'timezone' => 'Asia/Dhaka',
            'gender' => 'male',
            'date_of_birth' => '1990-01-31',
            'nationality' => 'Bangladeshi',
            'present_address' => 'Dhaka',
            'present_city' => 'Dhaka',
            'present_state' => 'Dhaka',
            'present_country' => 'Bangladesh',
            'present_postal_code' => '1207',
            'customer_group' => 'Retail',
            'source' => 'Existing CRM',
            'status' => 'active',
            'priority' => 'medium',
            'national_id' => null,
            'notes' => 'Replace this example row with customer data.',
            'created_at' => now(business_timezone())->format('Y-m-d'),
        ];

        return [array_map(static fn (string $column) => $example[$column] ?? null, $this->columns)];
    }

    public function title(): string
    {
        return 'Customer Data';
    }
}

class CustomerTemplateInstructionsSheet implements FromArray, WithHeadings, WithTitle, WithColumnWidths, WithStyles
{
    use ImportTemplateHelpFormatting;

    public function headings(): array
    {
        return ['Step / Topic', 'What to do', 'Example / Helpful note'];
    }

    public function array(): array
    {
        return [
            ['1. Open Customer Data', 'Enter your customers in the Customer Data sheet only.', 'Instructions and Reference Data are help sheets. They are not imported.'],
            ['2. Replace the example', 'Replace row 2 with a real customer. Add one customer on each new row.', 'Remove the demo customer from your file: it will otherwise be imported as a real customer.'],
            ['3. Fill required information', 'Enter Customer Name and Phone for every customer.', 'Other columns are optional. Keep the headings in row 1 unchanged.'],
            ['4. Check Reference Data', 'Use the examples and allowed values in Reference Data.', 'For Status, Priority and Gender, choose one of the listed values.'],
            ['5. Save and upload', 'Save this workbook, then upload it in Import Customers.', 'Keep Customer Data as the first sheet.'],
            ['6. Choose duplicate handling', 'Use Skip existing to add new customers only.', 'Update existing replaces non-empty values. Update Empty Fields Only keeps information already saved.'],
            ['7. Review and confirm', 'Check new, existing and problem row counts before confirming.', 'Unknown optional columns appear in the skipped list. Choose Match Columns Instead if their data should be included.'],
            ['8. Fix any problem rows', 'Download the problem report, correct those rows, and upload them again.', 'Keep the same Customer Code, Email or Phone when correcting an existing customer.'],
            ['How duplicates are found', 'Customer Code, Email or Phone is used to find an existing customer.', 'If identifiers match different customers, the row has an error. Restore removed customers before importing them.'],
            ['Phone and ID numbers', 'Set phone, National ID and postal code columns to Text before pasting.', '8801723826340. Text formatting preserves leading zeros and long numbers.'],
            ['Customer Code', 'Leave empty for a new customer to receive an automatically generated code.', 'Use an existing customer code when updating. Saved customer codes are kept unchanged.'],
            ['Dates', 'Use year-month-day, for example 2026-10-18.', 'Use this format for Date of Birth. Do not guess missing personal information.'],
            ['Created At', 'Optional original creation date for new customers. Leave empty to use the import date and time.', 'Date only adds the current business time. Use 2026-10-18 14:30 to set a time. Existing customers keep their creation date.'],
            ['Blank cells during updates', 'Leave an optional cell empty to keep its saved information.', 'An empty Email cell will not remove an existing email address.'],
            ['Maximum rows', number_format(max(1, (int) config('import-export.max_rows_per_import', 5000))).' customer rows per import.', 'Split larger lists into smaller files.'],
        ];
    }

    public function title(): string
    {
        return 'Instructions';
    }
}

class CustomerTemplateReferenceSheet implements FromArray, WithHeadings, WithTitle, WithColumnWidths, WithStyles
{
    use ImportTemplateHelpFormatting;

    public function headings(): array
    {
        return ['Field / Display name', 'What to enter', 'Helpful note'];
    }

    public function array(): array
    {
        return [
            ['How to use this sheet', 'Copy or replace the examples in this column.', 'Only fill columns included in your template. Most fields are optional.'],
            ['Customer Name', 'Neyamul Kobir', 'Required. Replace with the real customer name.'],
            ['Phone', '8801723826340', 'Required. Include the country code. Format the cell as Text.'],
            ['Email', 'neyamulkn@gmail.com', 'Enter a valid email address, or leave empty.'],
            ['Status', 'active / pending / inactive / blocked', 'Choose one value. Leave empty for active on a new customer.'],
            ['Priority', 'low / medium / high', 'Choose one value. Leave empty for medium on a new customer.'],
            ['Gender', 'male / female / other', 'Choose one value, or leave empty.'],
            ['Preferred Language', 'bn', 'Example: bn for Bengali, en for English.'],
            ['Timezone', 'Asia/Dhaka', 'Use a valid timezone name, or leave empty.'],
            ['Present Address', 'Dhaka', 'Replace with the real address, or leave empty.'],
            ['Present City', 'Dhaka', 'Replace with the real city, or leave empty.'],
            ['Present Country', 'Bangladesh', 'Use the full country name, or leave empty.'],
            ['Source', 'Existing CRM', 'Free text describing where the customer came from.'],
            ['Customer Group', 'Retail', 'Free text for your customer group, or leave empty.'],
            ['Date of Birth', '1990-01-31', 'Example only. Enter the real date or leave empty.'],
            ['Created At', '2026-10-18', 'Date only adds current business time. You can also enter 2026-10-18 14:30.'],
            ['Orders / Lifetime Value / Last Order At', 'No import value needed.', 'These are export-only fields. If present in an uploaded file, they are listed as skipped.'],
        ];
    }

    public function title(): string
    {
        return 'Reference Data';
    }
}
