<?php

namespace Modules\HRM\Services;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\DB;
use App\Support\TimezoneDateTime;
use Maatwebsite\Excel\Facades\Excel;
use Modules\HRM\Exports\EmployeeTemplateExport;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\HRM\Models\Branch;
use Modules\HRM\Models\Department;
use Modules\HRM\Models\Designation;
use Modules\HRM\Models\Employee;
use Modules\HRM\Models\EmploymentType;
use Modules\HRM\Models\Shift;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class EmployeeCsvService
{
    private const MAX_ROWS = 5000;

    private const HEADERS = [
        'employee_number',
        'name',
        'personal_email',
        'phone',
        'joining_date',
        'status',
        'work_mode',
        'branch',
        'department',
        'designation',
        'employment_type',
        'shift',
        'reporting_manager_employee_number',
    ];

    public const FIELDS = [
        'name' => 'Employee Name',
        'joining_date' => 'Joining Date',
        'personal_email' => 'Personal Email',
        'phone' => 'Phone',
        'status' => 'Status',
        'work_mode' => 'Work Mode',
        'branch' => 'Branch',
        'department' => 'Department',
        'designation' => 'Designation',
        'employee_number' => 'Employee Number',
        'employment_type' => 'Employment Type',
        'shift' => 'Shift',
        'reporting_manager_employee_number' => 'Reporting Manager Employee Number',
        'created_at' => 'Created At',
    ];

    private const RECOMMENDED = ['name', 'joining_date', 'personal_email', 'phone', 'status', 'work_mode'];

    private array $referenceMatches = [];

    public function __construct(private readonly EmployeeService $employees) {}

    public function metadata(): array
    {
        return [
            'import_fields' => collect(self::FIELDS)->map(fn (string $label, string $key) => [
                'key' => $key, 'label' => $label,
                'required' => in_array($key, ['name', 'joining_date'], true),
                'recommended' => in_array($key, self::RECOMMENDED, true),
            ])->sortBy(fn (array $field) => ($field['key'] === 'created_at' ? '3' : ($field['required'] ? '0' : ($field['recommended'] ? '1' : '2'))).strtolower($field['label']))->values()->all(),
            'recommended_import_columns' => self::RECOMMENDED,
        ];
    }

    public function export(array $filters): StreamedResponse
    {
        return response()->streamDownload(function () use ($filters): void {
            $stream = fopen('php://output', 'w');
            fwrite($stream, "\xEF\xBB\xBF");
            fputcsv($stream, [...array_map(fn (string $key) => self::FIELDS[$key], self::HEADERS), 'Login Access', 'Created At']);

            Employee::query()
                ->with([
                    'department:id,name',
                    'designation:id,name',
                    'branch:id,name',
                    'employmentType:id,name',
                    'shift:id,name',
                    'reportingManager:id,employee_number',
                ])
                ->search($filters['search'] ?? null)
                ->when($filters['department_id'] ?? null, fn ($query, $value) => $query->where('department_id', $value))
                ->when($filters['designation_id'] ?? null, fn ($query, $value) => $query->where('designation_id', $value))
                ->when($filters['branch_id'] ?? null, fn ($query, $value) => $query->where('branch_id', $value))
                ->when($filters['employment_type_id'] ?? null, fn ($query, $value) => $query->where('employment_type_id', $value))
                ->when($filters['status'] ?? null, fn ($query, $value) => $query->where('status', $value))
                ->when(($filters['login_access'] ?? null) === 'linked', fn ($query) => $query->whereNotNull('user_id'))
                ->when(($filters['login_access'] ?? null) === 'none', fn ($query) => $query->whereNull('user_id'))
                ->chunkById(500, function ($employees) use ($stream): void {
                    foreach ($employees as $employee) {
                        fputcsv($stream, array_map($this->safeCsvValue(...), [
                            $employee->employee_number,
                            $employee->name,
                            $employee->personal_email,
                            $employee->phone,
                            $employee->joining_date?->toDateString(),
                            $employee->status,
                            $employee->work_mode,
                            $employee->branch?->name,
                            $employee->department?->name,
                            $employee->designation?->name,
                            $employee->employmentType?->name,
                            $employee->shift?->name,
                            $employee->reportingManager?->employee_number,
                            $employee->user_id ? 'Linked' : 'No Login',
                            $employee->created_at ? TimezoneDateTime::forDisplay($employee->created_at, business_timezone())->format('Y-m-d H:i:s') : null,
                        ]));
                    }
                });

            fclose($stream);
        }, 'employees-'.now()->format('Y-m-d-His').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function template(array $requestedColumns = [], string $format = 'csv'): StreamedResponse|BinaryFileResponse
    {
        if ($format === 'xlsx') {
            $selected = array_unique(['name', 'joining_date', ...($requestedColumns ?: self::RECOMMENDED)]);
            $columns = array_values(array_filter(array_column($this->metadata()['import_fields'], 'key'), fn (string $key) => in_array($key, $selected, true)));
            $references = [];
            foreach (['Branch' => Branch::class, 'Department' => Department::class, 'Designation' => Designation::class, 'Employment Type' => EmploymentType::class, 'Shift' => Shift::class] as $label => $model) {
                $references[$label] = $model::query()->orderBy('name')->pluck('name')->all();
            }

            return Excel::download(new EmployeeTemplateExport($columns, $references), 'employee-import-template.xlsx');
        }

        return response()->streamDownload(function (): void {
            $stream = fopen('php://output', 'w');
            fwrite($stream, "\xEF\xBB\xBF");
            fputcsv($stream, array_map(fn (string $key) => self::FIELDS[$key], self::HEADERS));
            fputcsv($stream, [
                'EMP-1001',
                'Neyamul Kobir',
                'neyamulkn@gmail.com',
                '8801723826340',
                now()->startOfYear()->toDateString(),
                'active',
                'on_site',
                '',
                '',
                '',
                '',
                '',
                '',
            ]);
            fclose($stream);
        }, 'employee-import-template.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function import(UploadedFile $file, string $duplicateStrategy, ?int $actorId = null, bool $preview = false, array $mapping = []): array
    {
        $handle = fopen($file->getRealPath(), 'r');

        if ($handle === false) {
            throw ValidationException::withMessages(['file' => 'The uploaded file could not be read.']);
        }

        try {
            try {
                $reader = IOFactory::createReaderForFile($file->getRealPath());
                $reader->setReadDataOnly(true);
                if ($reader instanceof \PhpOffice\PhpSpreadsheet\Reader\Csv) {
                    $reader->setDelimiter($this->detectDelimiter($handle));
                }
                $book = $reader->load($file->getRealPath());
                $rows = $book->getSheet(0)->toArray(null, false, false, false);
                $book->disconnectWorksheets();
            } catch (Throwable $exception) {
                throw ValidationException::withMessages(['file' => 'The spreadsheet could not be read. Save it as XLSX or CSV and try again.']);
            }
            $rawHeaders = array_shift($rows);

            if (! is_array($rawHeaders)) {
                throw ValidationException::withMessages(['file' => 'The spreadsheet must include a header row.']);
            }

            if (count(array_filter($rows, fn (array $row) => ! $this->rowIsEmpty($row))) > self::MAX_ROWS) {
                throw ValidationException::withMessages(['file' => 'A maximum of '.self::MAX_ROWS.' employee rows can be imported at once.']);
            }

            $headers = array_map(fn ($header) => ($mapping[$header] ?? null) === '__ignore__' ? null : ($mapping[$header] ?? $this->normalizeHeader($header)), $rawHeaders);
            $known = array_values(array_filter($headers, fn ($header) => array_key_exists($header ?? '', self::FIELDS)));
            $this->validateHeaders($known);
            $missing = array_values(array_diff(['name', 'joining_date'], $known));
            $unmapped = [];
            foreach ($headers as $index => $header) {
                if ($header !== null && ! array_key_exists($header, self::FIELDS)) {
                    $unmapped[] = (string) $rawHeaders[$index];
                }
            }

            $result = [
                'processed' => 0,
                'created' => 0,
                'updated' => 0,
                'skipped' => 0,
                'failed' => 0,
                'errors' => [],
                'skipped_rows' => [],
                'unmapped_headers' => $unmapped,
                'skipped_columns' => $unmapped,
                'missing_required' => array_map(fn (string $key) => self::FIELDS[$key], $missing),
                'mapping_required' => $missing !== [],
                'field_options' => $this->metadata()['import_fields'],
            ];

            if ($missing !== []) {
                if (! $preview) {
                    throw ValidationException::withMessages(['mapping' => 'Match the required columns before importing.']);
                }

                return $result;
            }

            $rowNumber = 1;
            $seen = [];
            foreach ($rows as $values) {
                $rowNumber++;

                if ($this->rowIsEmpty($values)) {
                    continue;
                }

                if ($result['processed'] >= self::MAX_ROWS) {
                    throw ValidationException::withMessages([
                        'file' => 'A maximum of '.self::MAX_ROWS.' employee rows can be imported at once.',
                    ]);
                }

                $result['processed']++;

                if (count($values) !== count($headers)) {
                    $this->recordError($result, $rowNumber, 'The number of values does not match the CSV headers.');

                    continue;
                }

                $row = [];
                foreach ($headers as $index => $header) {
                    if (array_key_exists($header ?? '', self::FIELDS)) {
                        $row[$header] = $this->cleanFieldValue($values[$index] ?? null, $header);
                    }
                }

                try {
                    $number = $row['employee_number'] ?? null;
                    if ($number !== null && in_array(strtolower($number), $seen, true)) {
                        throw ValidationException::withMessages(['employee_number' => 'This employee number is duplicated in another row.']);
                    }
                    $outcome = $this->importRow($row, $duplicateStrategy, $actorId, $preview);
                    if ($number !== null) {
                        $seen[] = strtolower($number);
                    }
                    $result[$outcome]++;
                    if ($outcome === 'skipped') {
                        $result['skipped_rows'][] = ['row' => $rowNumber, 'message' => 'Matched an existing employee number and was skipped.'];
                    }
                } catch (ValidationException $exception) {
                    $message = collect($exception->errors())->flatten()->implode(' ');
                    $this->recordError($result, $rowNumber, $message);
                } catch (Throwable $exception) {
                    report($exception);
                    $this->recordError($result, $rowNumber, 'The row could not be imported. Please verify its values.');
                }
            }

            if ($result['processed'] === 0) {
                throw ValidationException::withMessages(['file' => 'The spreadsheet does not contain any employee rows.']);
            }

            return $result;
        } finally {
            fclose($handle);
        }
    }

    private function importRow(array $row, string $duplicateStrategy, ?int $actorId, bool $preview = false): string
    {
        $validated = Validator::make($row, [
            'employee_number' => ['nullable', 'string', 'max:190'],
            'name' => ['required', 'string', 'max:190'],
            'personal_email' => ['nullable', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:30'],
            'joining_date' => ['required', 'date_format:Y-m-d'],
            'status' => ['nullable', 'in:active,probation,on_notice,resigned,terminated,inactive'],
            'work_mode' => ['nullable', 'in:on_site,remote,hybrid'],
            'branch' => ['nullable', 'string', 'max:190'],
            'department' => ['nullable', 'string', 'max:190'],
            'designation' => ['nullable', 'string', 'max:190'],
            'employment_type' => ['nullable', 'string', 'max:190'],
            'shift' => ['nullable', 'string', 'max:190'],
            'reporting_manager_employee_number' => ['nullable', 'string', 'max:190'],
            'created_at' => ['nullable', 'date'],
        ])->validate();

        $employeeNumber = $validated['employee_number'] ?? null;
        $existing = $employeeNumber
            ? Employee::withTrashed()->where('employee_number', $employeeNumber)->first()
            : null;

        if ($existing?->trashed()) {
            throw ValidationException::withMessages([
                'employee_number' => "Employee number {$employeeNumber} belongs to a removed employee.",
            ]);
        }

        if ($existing && $duplicateStrategy === 'skip') {
            return 'skipped';
        }

        $data = $this->employeeData($validated, $existing);

        if ($preview) {
            return $existing ? 'updated' : 'created';
        }

        if ($existing) {
            $this->employees->update($existing, $data, $actorId);

            return 'updated';
        }

        DB::transaction(function () use ($data, $validated, $actorId): void {
            $employee = $this->employees->create($data, $actorId);
            if (filled($validated['created_at'] ?? null)) {
                $employee->forceFill(['created_at' => TimezoneDateTime::toUtc($validated['created_at'], business_timezone())])->save();
            }
        });

        return 'created';
    }

    private function employeeData(array $row, ?Employee $existing): array
    {
        $data = [
            'name' => $row['name'],
            'joining_date' => $row['joining_date'],
        ];

        foreach (['employee_number', 'personal_email', 'phone', 'status', 'work_mode'] as $field) {
            if (($row[$field] ?? null) !== null) {
                $data[$field] = $row[$field];
            }
        }

        if (! $existing) {
            $data['status'] ??= 'active';
            $data['work_mode'] ??= 'on_site';
            $data['payment_frequency'] = 'monthly';
            $data['staff_access_mode'] = 'none';
        }

        $branch = $this->findReference(Branch::class, $row['branch'] ?? null, 'branch', ['code', 'name']);
        $department = $this->findReference(Department::class, $row['department'] ?? null, 'department', ['code', 'name']);

        if ($branch && $department?->branch_id && $department->branch_id !== $branch->id) {
            throw ValidationException::withMessages([
                'department' => "Department {$department->name} does not belong to branch {$branch->name}.",
            ]);
        }

        $designation = $this->findDesignation($row['designation'] ?? null, $department?->id);
        $employmentType = $this->findReference(EmploymentType::class, $row['employment_type'] ?? null, 'employment type', ['code', 'name']);
        $shift = $this->findReference(Shift::class, $row['shift'] ?? null, 'shift', ['name']);
        $manager = $this->findReference(Employee::class, $row['reporting_manager_employee_number'] ?? null, 'reporting manager', ['employee_number']);

        foreach ([
            'branch_id' => $branch?->id,
            'department_id' => $department?->id,
            'designation_id' => $designation?->id,
            'employment_type_id' => $employmentType?->id,
            'shift_id' => $shift?->id,
            'reporting_manager_id' => $manager?->id,
        ] as $field => $value) {
            if ($value !== null) {
                $data[$field] = $value;
            }
        }

        if ($existing && isset($data['reporting_manager_id']) && $data['reporting_manager_id'] === $existing->id) {
            throw ValidationException::withMessages(['reporting_manager_employee_number' => 'An employee cannot report to themselves.']);
        }

        return $data;
    }

    private function findReference(string $model, ?string $value, string $label, array $columns): mixed
    {
        if ($value === null) {
            return null;
        }

        $cacheKey = json_encode([$model, $value, $columns], JSON_THROW_ON_ERROR);
        $matches = $this->referenceMatches[$cacheKey] ??= $model::query()
            ->where(function ($query) use ($columns, $value): void {
                foreach ($columns as $column) {
                    $query->orWhere($column, $value);
                }
            })
            ->limit(2)
            ->get();

        if ($matches->isEmpty()) {
            throw ValidationException::withMessages([$label => "Unknown {$label}: {$value}. Add it in HRM Settings first."]);
        }

        if ($matches->count() > 1) {
            throw ValidationException::withMessages([$label => "More than one {$label} matches {$value}."]);
        }

        return $matches->first();
    }

    private function findDesignation(?string $value, ?int $departmentId): ?Designation
    {
        if ($value === null) {
            return null;
        }

        $cacheKey = json_encode([Designation::class, $value, $departmentId], JSON_THROW_ON_ERROR);
        $matches = $this->referenceMatches[$cacheKey] ??= Designation::query()
            ->where('name', $value)
            ->when($departmentId, fn ($query) => $query->where('department_id', $departmentId))
            ->limit(2)
            ->get();

        if ($matches->isEmpty()) {
            throw ValidationException::withMessages(['designation' => "Unknown designation: {$value}. Add it in HRM Settings first."]);
        }

        if ($matches->count() > 1) {
            throw ValidationException::withMessages(['designation' => "More than one designation matches {$value}; include the department column."]);
        }

        return $matches->first();
    }

    private function validateHeaders(array $headers): void
    {
        if (count($headers) !== count(array_unique($headers))) {
            throw ValidationException::withMessages(['file' => 'The CSV contains duplicate column headers.']);
        }

    }

    private function normalizeHeader(mixed $header): string
    {
        $header = preg_replace('/^\xEF\xBB\xBF/', '', trim((string) $header));
        $normalized = Str::snake(preg_replace('/[^A-Za-z0-9]+/', ' ', $header));

        foreach (self::FIELDS as $key => $label) {
            if ($normalized === Str::snake($label)) {
                return $key;
            }
        }

        return match ($normalized) {
            'employee_no', 'employee_id' => 'employee_number',
            'email' => 'personal_email',
            'manager_employee_no', 'manager_employee_number' => 'reporting_manager_employee_number',
            default => $normalized,
        };
    }

    private function cleanValue(mixed $value): ?string
    {
        $value = trim((string) $value);

        if (preg_match("/^'[=+\\-@]/", $value) === 1) {
            $value = substr($value, 1);
        }

        return $value === '' ? null : $value;
    }

    private function cleanFieldValue(mixed $value, string $column): ?string
    {
        $value = $this->cleanValue($value);
        if ($value === null) {
            return null;
        }
        if (in_array($column, ['joining_date', 'created_at'], true) && is_numeric($value)) {
            try {
                $date = ExcelDate::excelToDateTimeObject((float) $value);
                $value = $date->format($column === 'joining_date' || (float) $value === floor((float) $value) ? 'Y-m-d' : 'Y-m-d H:i:s');
            } catch (Throwable) {
                return $value;
            }
        }
        if ($column === 'created_at' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1) {
            $value .= ' '.now(business_timezone())->format('H:i:s');
        }

        return $value;
    }

    private function safeCsvValue(mixed $value): string
    {
        return \App\Support\CsvCell::safe($value);
    }

    private function detectDelimiter(mixed $handle): string
    {
        $line = fgets($handle);
        rewind($handle);

        if ($line === false) {
            return ',';
        }

        $delimiters = [',' => 0, ';' => 0, "\t" => 0];
        foreach (array_keys($delimiters) as $delimiter) {
            $delimiters[$delimiter] = count(str_getcsv($line, $delimiter));
        }

        arsort($delimiters);

        return (string) array_key_first($delimiters);
    }

    private function rowIsEmpty(array $values): bool
    {
        return collect($values)->every(fn ($value) => trim((string) $value) === '');
    }

    private function recordError(array &$result, int $row, string $message): void
    {
        $result['failed']++;

        $result['errors'][] = ['row' => $row, 'message' => $message];
    }
}
