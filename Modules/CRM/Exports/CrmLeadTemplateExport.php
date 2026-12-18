<?php

namespace Modules\CRM\Exports;

use App\Exports\Concerns\ImportTemplateHelpFormatting;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithColumnWidths;
use Modules\CRM\Services\CrmLeadImportExportService;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

class CrmLeadTemplateExport implements WithMultipleSheets
{
    public function __construct(private readonly array $columns, private readonly array $referenceOptions = []) {}

    public function sheets(): array
    {
        return [
            new CrmLeadTemplateDataSheet($this->columns, $this->referenceOptions),
            new CrmLeadTemplateInstructionsSheet,
            new CrmLeadTemplateReferenceSheet($this->referenceOptions),
        ];
    }
}

class CrmLeadTemplateDataSheet implements FromArray, WithHeadings, WithTitle, ShouldAutoSize, WithStyles
{
    public function __construct(private readonly array $columns, private readonly array $referenceOptions = []) {}

    public function headings(): array
    {
        return array_map(fn (string $column) => CrmLeadImportExportService::IMPORT_FIELDS[$column], $this->columns);
    }

    public function styles(Worksheet $sheet): array
    {
        $sheet->freezePane('A2');
        foreach ($this->columns as $index => $column) {
            $hint = match ($column) {
                'name', 'source' => 'Required. Enter a value for every lead.',
                'created_at' => 'Optional. Use YYYY-MM-DD or YYYY-MM-DD HH:mm. A date without time uses the current business time. Leave empty to use the import date and time for new leads.',
                default => 'Optional. Leave empty if not needed.',
            };
            $sheet->getComment([$index + 1, 1])->getText()->createTextRun($hint);
            if (in_array($column, ['phone', 'whatsapp_number', 'lead_code', 'customer_code'], true)) {
                $letter = \PhpOffice\PhpSpreadsheet\Cell\Coordinate::stringFromColumnIndex($index + 1);
                $sheet->getStyle($letter.'2:'.$letter.(max(1, (int) config('import-export.max_rows_per_import', 5000)) + 1))->getNumberFormat()->setFormatCode('@');
            }
        }

        return [1 => ['font' => ['bold' => true], 'fill' => ['fillType' => 'solid', 'startColor' => ['rgb' => 'DBEAFE']]]];
    }

    public function array(): array
    {
        $example = [
            'lead_code' => 'LEAD-EXAMPLE',
            'name' => 'Neyamul Kobir',
            'email' => 'neyamulkn@gmail.com',
            'phone' => '8801723826340',
            'company_name' => 'Example Traders',
            'source' => array_key_first($this->referenceOptions['Source'] ?? []) ?? 'website',
            'status' => array_key_first($this->referenceOptions['Status'] ?? []) ?? 'new',
            'priority' => 'medium',
            'subject' => 'Interested in a bulk order',
            'description' => 'Replace this example row with lead data.',
            'tags' => 'family,hot',
            'lead_score' => 50,
            'created_at' => now(business_timezone())->format('Y-m-d'),
            'interested_module' => array_key_first($this->referenceOptions['Interested Service'] ?? []) ?? 'product_inquiry',
            'country' => 'Bangladesh',
            'city' => 'Dhaka',
            'address' => 'Dhaka',
            'customer_code' => null,
            'assigned_to_email' => null,
            'follow_up_at' => now(business_timezone())->addDay()->format('Y-m-d').' 10:00',
        ];

        return [array_map(static fn (string $column) => $example[$column] ?? null, $this->columns)];
    }

    public function title(): string
    {
        return 'Lead Data';
    }
}

class CrmLeadTemplateInstructionsSheet implements FromArray, WithHeadings, WithTitle, WithColumnWidths, WithStyles
{
    use ImportTemplateHelpFormatting;

    public function headings(): array
    {
        return ['Step / Topic', 'What to do', 'Example / Helpful note'];
    }

    public function array(): array
    {
        return [
            ['1. Open Lead Data', 'Enter your leads in the Lead Data sheet only.', 'Instructions and Reference Data are help sheets. They are not imported.'],
            ['2. Replace the example', 'Replace row 2 with a real lead. Add one lead on each new row.', 'Do not leave the demo lead in your file: it will be imported as a real lead.'],
            ['3. Fill required information', 'Enter Lead Name and Source for every lead.', 'Other columns can be left empty. Keep the headings in row 1 unchanged.'],
            ['4. Check Reference Data', 'Copy the value in What to enter for Source, Status and other listed fields.', 'Use the exact value shown, including any underscores.'],
            ['5. Save and upload', 'Save this workbook, then upload it in Import Leads.', 'Keep Lead Data as the first sheet.'],
            ['6. Choose duplicate handling', 'Use Skip existing to add new leads only.', 'Update existing replaces non-empty values. Update Empty Fields Only keeps information already saved.'],
            ['7. Review and confirm', 'Check the new, existing and problem row counts before confirming.', 'Unrecognized optional columns appear in the skipped list. Use Match Columns Instead to include their data.'],
            ['8. Fix any problem rows', 'Download the problem report after importing. Correct those rows and upload them again.', 'Keep the same Lead Code, Email or Phone when correcting an existing lead to help prevent duplicates.'],
            ['How duplicates are found', 'Lead Code, Email or Phone is used to find an existing lead.', 'If all three are empty, Lead Name and Source are used together.'],
            ['Phone numbers', 'Set Phone and WhatsApp Number cells to Text before pasting numbers.', '8801723826340 - include the country code. Text formatting also preserves leading zeros in local numbers.'],
            ['Dates', 'Use year-month-day. Add hours and minutes when you need a specific time.', '2026-10-18 or 2026-10-18 14:30. Times use the business timezone.'],
            ['Created At', 'Leave empty to use the import date and time for a new lead.', 'Date only: current business time is added. Existing leads keep their original creation date.'],
            ['Next Follow-up At', 'Fill this only when you want to schedule a follow-up.', 'A new lead gets a pending follow-up. For an existing lead, the matching open follow-up is rescheduled, or a new one is created.'],
            ['Staff assignment', 'Use the email of a staff account that already exists.', 'A missing staff account causes a row error. Empty cells use normal CRM assignment rules.'],
            ['Converted leads', 'Include Linked Customer Code and Converted At when Status is converted or won.', 'The customer must already exist. Existing converted leads are protected from import updates.'],
            ['Blank cells during updates', 'Leave a cell empty to keep the information already saved.', 'An empty Phone cell will not delete an existing phone number.'],
        ];
    }

    public function title(): string
    {
        return 'Instructions';
    }
}

class CrmLeadTemplateReferenceSheet implements FromArray, WithHeadings, WithTitle, WithColumnWidths, WithStyles
{
    use ImportTemplateHelpFormatting;

    public function __construct(private readonly array $referenceOptions = []) {}

    public function headings(): array
    {
        return ['Field / Display name', 'What to enter', 'Helpful note'];
    }

    public function array(): array
    {
        $rows = [
            ['How to use this sheet', 'Copy values from this column into Lead Data.', 'Only fill columns included in your template. Most fields are optional.'],
            ['Lead Name', 'Neyamul Kobir', 'Required. Replace with the real lead name.'],
            ['Priority', 'low / medium / high / urgent', 'Choose one value. Do not enter the slashes. Leave empty for medium on a new lead.'],
            ['Quality Rating', 'cold / warm / hot / qualified / unqualified', 'Choose one value, or leave empty.'],
            ['Lead Score', '50', 'A whole number from 0 to 100. Leave empty if unknown.'],
            ['Tags', 'family,hot', 'Separate tags with commas. This example adds two tags: family and hot.'],
            ['Email', 'neyamulkn@gmail.com', 'Use a valid email address, or leave empty.'],
            ['Phone', '8801723826340', 'Include the country code. Format the cell as Text before entering the number.'],
            ['Assigned Staff Email', 'Email of an existing staff account', 'No staff account is created automatically.'],
            ['Created At', '2026-10-18', 'Date only adds the current business time. You can also enter 2026-10-18 14:30.'],
            ['Next Follow-up At', '2026-10-20 10:00', 'Example only. Replace with your planned follow-up date and time, or leave empty.'],
            ['Linked Customer Code', 'Copy an existing customer code from Customers.', 'Used for converted leads. Do not enter an old database ID.'],
        ];
        foreach (['Source', 'Status', 'Interested Service'] as $field) {
            $options = $this->referenceOptions[$field] ?? [];
            if ($options === []) {
                $rows[] = [$field, 'Check CRM settings for available values.', 'No configured values are listed in this template. Ask your administrator for help.'];
            }
            foreach ($options as $key => $name) {
                $rows[] = [$field.' - '.$name, $key, 'Copy this exact value into the '.$field.' column.'];
            }
        }

        return $rows;
    }

    public function title(): string
    {
        return 'Reference Data';
    }
}
