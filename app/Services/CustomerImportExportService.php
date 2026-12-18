<?php

namespace App\Services;

use App\Exports\CustomersExport;
use App\Exports\CustomerTemplateExport;
use App\Models\ActivityTimeline;
use App\Models\Customer;
use App\Models\ImportExportOperation;
use App\Models\User;
use App\Services\ImportExport\Contracts\ImportExportResource;
use App\Support\TimezoneDateTime;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Maatwebsite\Excel\Excel as ExcelFormat;
use Maatwebsite\Excel\Facades\Excel;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

class CustomerImportExportService implements ImportExportResource
{
    private const REQUIRED_IMPORT_COLUMNS = ['name', 'phone'];

    public const IMPORT_FIELDS = [
        'customer_code' => 'Customer Code',
        'name' => 'Customer Name',
        'email' => 'Email',
        'phone' => 'Phone',
        'customer_type' => 'Customer Type',
        'company_name' => 'Company Name',
        'contact_person' => 'Contact Person',
        'alternate_phone' => 'Alternate Phone',
        'whatsapp_number' => 'WhatsApp Number',
        'preferred_language' => 'Preferred Language',
        'timezone' => 'Timezone',
        'gender' => 'Gender',
        'date_of_birth' => 'Date of Birth',
        'nationality' => 'Nationality',
        'present_address' => 'Present Address',
        'present_city' => 'Present City',
        'present_state' => 'Present State',
        'present_country' => 'Present Country',
        'present_postal_code' => 'Present Postal Code',
        'customer_group' => 'Customer Group',
        'source' => 'Source',
        'status' => 'Status',
        'priority' => 'Priority',
        'national_id' => 'National ID',
        'notes' => 'Notes',
        'created_at' => 'Created At',
    ];

    public const EXPORT_FIELDS = [
        ...self::IMPORT_FIELDS,
        'orders_count' => 'Orders',
        'lifetime_value' => 'Lifetime Value',
        'last_order_at' => 'Last Order At',
    ];

    private const RECOMMENDED_IMPORT_COLUMNS = [
        'name', 'email', 'phone', 'company_name', 'status',
        'priority', 'present_address', 'present_city', 'present_country', 'source',
    ];

    private const RECOMMENDED_EXPORT_COLUMNS = [
        'customer_code', 'name', 'email', 'phone', 'status',
        'priority', 'present_country', 'orders_count', 'lifetime_value', 'created_at',
    ];

    public function __construct(
        private readonly CustomerService $customers,
        private readonly ActivityTimelineService $activityTimeline,
    ) {}

    public function metadata(): array
    {
        return [
            'import_fields' => $this->fieldOptions(self::IMPORT_FIELDS, self::RECOMMENDED_IMPORT_COLUMNS),
            'export_fields' => $this->fieldOptions(self::EXPORT_FIELDS, self::RECOMMENDED_EXPORT_COLUMNS),
            'recommended_import_columns' => self::RECOMMENDED_IMPORT_COLUMNS,
            'recommended_export_columns' => self::RECOMMENDED_EXPORT_COLUMNS,
            'required_import_columns' => self::REQUIRED_IMPORT_COLUMNS,
            'max_rows' => $this->maxRowsPerImport(),
            'max_upload_size_mb' => max(1, (int) config('import-export.max_upload_size_mb', 10)),
            'supported_import_formats' => array_values(config('import-export.supported_import_formats', ['xlsx', 'xls', 'csv'])),
        ];
    }

    public function template(array $requestedColumns): BinaryFileResponse
    {
        $columns = $requestedColumns === []
            ? self::RECOMMENDED_IMPORT_COLUMNS
            : array_values(array_intersect($requestedColumns, array_keys(self::IMPORT_FIELDS)));
        $selected = array_unique([...self::REQUIRED_IMPORT_COLUMNS, ...$columns]);
        $columns = array_values(array_filter(
            array_column($this->fieldOptions(self::IMPORT_FIELDS, self::RECOMMENDED_IMPORT_COLUMNS), 'key'),
            fn (string $key) => in_array($key, $selected, true),
        ));

        return Excel::download(
            new CustomerTemplateExport($columns),
            'customer-import-template.xlsx',
            ExcelFormat::XLSX,
        );
    }

    public function preview(UploadedFile $file, array $mapping = []): array
    {
        $analysis = $this->analyse($file, $mapping);

        return $this->publicAnalysis($analysis);
    }

    public function import(
        UploadedFile $file,
        string $duplicateStrategy,
        array $mapping = [],
        ?User $actor = null,
    ): array {
        $analysis = $this->analyse($file, $mapping);

        if ($analysis['missing_required'] !== []) {
            throw ValidationException::withMessages([
                'mapping' => 'Match the required columns before importing: '.implode(', ', $analysis['missing_required']).'.',
            ]);
        }

        $result = [
            'processed' => $analysis['processed'],
            'created' => 0,
            'updated' => 0,
            'skipped' => 0,
            'failed' => $analysis['invalid'],
            'errors' => $analysis['errors'],
            'skipped_rows' => [],
            'skipped_columns' => $analysis['unmapped_headers'],
        ];

        foreach ($analysis['valid_rows'] as $item) {
            try {
                $outcome = DB::transaction(function () use ($item, $duplicateStrategy, $actor): string {
                    $row = $item['data'];
                    $existing = $this->findExisting($row);

                    if ($existing && $duplicateStrategy === 'skip') {
                        return 'skipped';
                    }

                    if ($existing) {
                        $data = $this->updateData($row, $existing, $duplicateStrategy);
                        if ($data !== []) {
                            $this->customers->update($existing, $data, $actor);
                        }

                        return 'updated';
                    }

                    $data = array_filter($row, static fn ($value) => $value !== null);
                    $data['customer_type'] ??= 'individual';
                    $data['status'] ??= 'active';
                    $data['priority'] ??= 'medium';
                    $this->createImportedCustomer($data, $actor);

                    return 'created';
                });

                $result[$outcome]++;
                if ($outcome === 'skipped') {
                    $result['skipped_rows'][] = [
                        'row' => $item['row'],
                        'message' => 'Matched an existing customer and was skipped.',
                        'data' => $item['data'],
                    ];
                }
            } catch (Throwable $exception) {
                report($exception);
                $result['failed']++;
                $this->recordError(
                    $result,
                    $item['row'],
                    'The row could not be imported. Check for duplicate codes or invalid values.',
                    $item['data'],
                );
            }
        }

        $this->activityTimeline->record(
            eventKey: 'customers.imported',
            moduleKey: 'customers',
            title: 'Customers imported',
            description: sprintf('%d customers created and %d updated.', $result['created'], $result['updated']),
            userId: $actor?->id,
            group: 'customer_management',
            type: 'import',
            data: Arr::except($result, ['errors', 'skipped_rows']),
            icon: 'Upload',
            color: 'emerald',
            severity: $result['failed'] > 0 ? ActivityTimeline::SEVERITY_WARNING : ActivityTimeline::SEVERITY_INFO,
        );

        return $result;
    }

    public function prepareOperation(
        ImportExportOperation $operation,
        UploadedFile $file,
        array $mapping = [],
    ): array {
        $analysis = $this->analyse($file, $mapping);
        $preview = $this->publicAnalysis($analysis);

        if ($analysis['missing_required'] !== []) {
            return $preview;
        }

        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $stageDirectory = "imports/customers/staged/{$operation->id}";
        $disk->deleteDirectory($stageDirectory);
        $batchSize = max(50, min(1000, (int) config('import-export.rows_per_batch', 250)));
        $chunks = array_chunk($analysis['valid_rows'], $batchSize);

        foreach ($chunks as $index => $rows) {
            $stored = $disk->put(
                sprintf('%s/chunk-%05d.json', $stageDirectory, $index),
                json_encode($rows, JSON_THROW_ON_ERROR),
            );
            if (! $stored) {
                throw new RuntimeException('The prepared import data could not be stored.');
            }
        }

        $reports = [];
        if ($analysis['errors'] !== []) {
            $reports['problems'] = "imports/customers/reports/{$operation->id}-problems.csv";
            $this->storeRowsReport($reports['problems'], 'Problem', $analysis['errors']);
        }

        $options = $operation->options ?? [];
        $options['stage_directory'] = $stageDirectory;
        $options['chunk_count'] = count($chunks);
        $options['next_chunk'] = 0;
        $options['reports'] = $reports;

        $inputPath = $operation->input_path;
        $operation->update([
            'options' => $options,
            'input_path' => null,
            'summary' => [
                'processed' => $analysis['processed'],
                'created' => 0,
                'updated' => 0,
                'skipped' => 0,
                'failed' => $analysis['invalid'],
                'new' => $analysis['new'],
                'existing' => $analysis['existing'],
                'reports' => array_keys($reports),
                'skipped_columns' => $analysis['unmapped_headers'],
            ],
            'progress_total' => count($analysis['valid_rows']),
            'progress_processed' => 0,
        ]);

        if ($inputPath) {
            $disk->delete($inputPath);
        }

        return $preview;
    }

    public function processOperationBatch(int $operationId, ?int $batchSize = null): ImportExportOperation
    {
        $lock = Cache::lock("customer-import-operation:{$operationId}", 120);

        return $lock->block(5, function () use ($operationId, $batchSize): ImportExportOperation {
            $operation = DB::transaction(function () use ($operationId, $batchSize): ImportExportOperation {
                $operation = ImportExportOperation::query()->lockForUpdate()->findOrFail($operationId);
                if (in_array($operation->status, [ImportExportOperation::STATUS_COMPLETED, ImportExportOperation::STATUS_FAILED], true)) {
                    return $operation;
                }

                $options = $operation->options ?? [];
                $nextChunk = (int) ($options['next_chunk'] ?? 0);
                $chunkCount = (int) ($options['chunk_count'] ?? 0);
                $stageDirectory = $options['stage_directory'] ?? null;
                if (! is_string($stageDirectory)) {
                    throw new RuntimeException('The prepared customer import is no longer available.');
                }

                if ($chunkCount === 0) {
                    $this->completeOperation($operation);

                    return $operation->refresh();
                }

                $limit = max(1, $batchSize ?? 1);
                for ($processedChunks = 0; $processedChunks < $limit && $nextChunk < $chunkCount; $processedChunks++, $nextChunk++) {
                    $this->processStagedChunk($operation, $stageDirectory, $nextChunk);
                }

                $options = $operation->options ?? $options;
                $options['next_chunk'] = $nextChunk;
                $operation->options = $options;

                if ($nextChunk >= $chunkCount) {
                    $this->completeOperation($operation);
                } else {
                    $operation->status = ImportExportOperation::STATUS_PROCESSING;
                    $operation->started_at ??= now();
                    $operation->save();
                }

                return $operation->refresh();
            });

            if ($operation->status === ImportExportOperation::STATUS_COMPLETED) {
                $this->cleanupOperationFiles($operation);
            }

            return $operation;
        });
    }

    public function storeExport(
        array $payload,
        string $path,
        string $disk = 'local',
        ?User $actor = null,
    ): void {
        $scope = $payload['scope'];
        $filters = $scope === 'filtered' ? $payload : [];
        $query = $this->customers->filteredQuery($filters, true, $actor);

        if ($scope === 'selected') {
            $query->whereKey($payload['ids']);
        }

        $columns = array_values(array_intersect(
            $payload['columns'],
            array_keys(self::EXPORT_FIELDS),
        ));
        $format = $payload['format'];

        $stored = Excel::store(
            new CustomersExport($query, $columns, self::EXPORT_FIELDS),
            $path,
            $disk,
            $format === 'csv' ? ExcelFormat::CSV : ExcelFormat::XLSX,
        );

        if (! $stored) {
            throw new RuntimeException('The customer export file could not be stored.');
        }

        $this->activityTimeline->record(
            eventKey: 'customers.exported',
            moduleKey: 'customers',
            title: 'Customers exported',
            description: 'An administrator exported customer records.',
            userId: $actor?->id,
            group: 'customer_management',
            type: 'export',
            data: ['scope' => $scope, 'format' => $format, 'columns' => $columns],
            icon: 'Download',
            color: 'blue',
        );

    }

    private function analyse(UploadedFile $file, array $mapping): array
    {
        [$rawHeaders, $rawRows] = $this->readSpreadsheet($file);
        $resolved = $this->resolveHeaders($rawHeaders, $mapping);
        $mappedColumns = array_values(array_filter($resolved['columns']));
        $missingRequired = array_values(array_diff(self::REQUIRED_IMPORT_COLUMNS, $mappedColumns));

        $analysis = [
            'processed' => 0,
            'new' => 0,
            'existing' => 0,
            'invalid' => 0,
            'errors' => [],
            'unmapped_headers' => $resolved['unmapped'],
            'missing_required' => $missingRequired,
            'valid_rows' => [],
        ];

        if ($missingRequired !== []) {
            $analysis['processed'] = collect($rawRows)
                ->reject(fn (array $row) => $this->rowIsEmpty($row))
                ->count();

            if ($analysis['processed'] > $this->maxRowsPerImport()) {
                throw ValidationException::withMessages([
                    'file' => 'A maximum of '.$this->maxRowsPerImport().' customer rows can be imported at once.',
                ]);
            }

            return $analysis;
        }

        $seen = [];
        $validatedRows = [];
        foreach ($rawRows as $index => $values) {
            if ($this->rowIsEmpty($values)) {
                continue;
            }

            if ($analysis['processed'] >= $this->maxRowsPerImport()) {
                throw ValidationException::withMessages([
                    'file' => 'A maximum of '.$this->maxRowsPerImport().' customer rows can be imported at once.',
                ]);
            }

            $analysis['processed']++;
            $rowNumber = $index + 2;
            $row = [];
            foreach ($resolved['columns'] as $columnIndex => $column) {
                if ($column !== null) {
                    $row[$column] = $this->cleanValue($values[$columnIndex] ?? null, $column);
                }
            }

            try {
                $validated = $this->validateRow($row);
                $identities = $this->identities($validated);
                if (array_intersect($identities, $seen) !== []) {
                    throw ValidationException::withMessages(['file' => 'This customer is duplicated in another row of the file.']);
                }
                $seen = [...$seen, ...$identities];

                $validatedRows[] = ['row' => $rowNumber, 'data' => $validated];
            } catch (ValidationException $exception) {
                $analysis['invalid']++;
                $this->recordError(
                    $analysis,
                    $rowNumber,
                    collect($exception->errors())->flatten()->implode(' '),
                    $row,
                );
            }
        }

        foreach (array_chunk($validatedRows, 250) as $rows) {
            foreach ($this->findExistingBatch($rows) as $index => $match) {
                $item = $rows[$index];
                if ($match['error']) {
                    $analysis['invalid']++;
                    $this->recordError($analysis, $item['row'], $match['error'], $item['data']);

                    continue;
                }

                $analysis[$match['customer'] ? 'existing' : 'new']++;
                $analysis['valid_rows'][] = $item;
            }
        }

        if ($analysis['processed'] === 0) {
            throw ValidationException::withMessages(['file' => 'The file does not contain any customer rows.']);
        }

        return $analysis;
    }

    private function publicAnalysis(array $analysis): array
    {
        return [
            'processed' => $analysis['processed'],
            'ready' => $analysis['new'] + $analysis['existing'],
            'new' => $analysis['new'],
            'existing' => $analysis['existing'],
            'invalid' => $analysis['invalid'],
            'errors' => $analysis['errors'],
            'unmapped_headers' => $analysis['unmapped_headers'],
            'missing_required' => array_map(fn (string $key) => self::IMPORT_FIELDS[$key], $analysis['missing_required']),
            'mapping_required' => $analysis['missing_required'] !== [],
            'field_options' => $this->fieldOptions(self::IMPORT_FIELDS),
        ];
    }

    private function maxRowsPerImport(): int
    {
        return max(1, (int) config('import-export.max_rows_per_import', 5000));
    }

    private function readSpreadsheet(UploadedFile $file): array
    {
        try {
            $reader = IOFactory::createReaderForFile($file->getRealPath());
            $reader->setReadDataOnly(true);
            $spreadsheet = $reader->load($file->getRealPath());
            $rows = $spreadsheet->getSheet(0)->toArray(null, false, false, false);
            $spreadsheet->disconnectWorksheets();
        } catch (Throwable $exception) {
            report($exception);
            throw ValidationException::withMessages(['file' => 'The uploaded spreadsheet could not be read.']);
        }

        $rawHeaders = array_shift($rows);
        if (! is_array($rawHeaders)) {
            throw ValidationException::withMessages(['file' => 'The file must include a header row.']);
        }

        return [array_map(static fn ($header) => trim((string) $header), $rawHeaders), $rows];
    }

    private function resolveHeaders(array $headers, array $mapping): array
    {
        $columns = [];
        $unmapped = [];

        foreach ($headers as $header) {
            if ($header === '') {
                $columns[] = null;

                continue;
            }

            $explicit = $mapping[$header] ?? null;
            if ($explicit === '__ignore__') {
                $columns[] = null;

                continue;
            }

            $column = $explicit ?: $this->normalizeHeader($header);
            if (! array_key_exists($column, self::IMPORT_FIELDS)) {
                $unmapped[] = $header ?: '(blank column)';
                $columns[] = null;

                continue;
            }

            $columns[] = $column;
        }

        $duplicates = array_diff_assoc(array_filter($columns), array_unique(array_filter($columns)));
        if ($duplicates !== []) {
            throw ValidationException::withMessages([
                'mapping' => 'More than one spreadsheet column is mapped to: '.implode(', ', array_unique($duplicates)).'.',
            ]);
        }

        return ['columns' => $columns, 'unmapped' => $unmapped];
    }

    private function normalizeHeader(string $header): string
    {
        $header = preg_replace('/^\xEF\xBB\xBF/', '', trim($header));
        $normalized = Str::snake(preg_replace('/[^A-Za-z0-9]+/', ' ', $header));

        foreach (self::IMPORT_FIELDS as $key => $label) {
            if ($normalized === Str::snake(preg_replace('/[^A-Za-z0-9]+/', ' ', $label))) {
                return $key;
            }
        }

        return match ($normalized) {
            'code', 'customer_id', 'customer_no', 'customer_number' => 'customer_code',
            'customer', 'customer_name', 'client', 'client_name', 'full_name' => 'name',
            'email_address', 'e_mail' => 'email',
            'mobile', 'mobile_no', 'mobile_number', 'phone_no', 'phone_number' => 'phone',
            'type' => 'customer_type',
            'company' => 'company_name',
            'whatsapp', 'whatsapp_no' => 'whatsapp_number',
            'language' => 'preferred_language',
            'dob', 'birth_date' => 'date_of_birth',
            'address' => 'present_address',
            'city' => 'present_city',
            'state' => 'present_state',
            'country' => 'present_country',
            'postal_code', 'zip', 'zip_code' => 'present_postal_code',
            'group' => 'customer_group',
            'nid', 'national_id_number' => 'national_id',
            default => $normalized,
        };
    }

    private function validateRow(array $row): array
    {
        foreach (['customer_type', 'status', 'priority', 'gender'] as $field) {
            if (isset($row[$field])) {
                $row[$field] = Str::lower($row[$field]);
            }
        }

        return Validator::make($row, [
            'customer_code' => ['nullable', 'string', 'max:255'],
            'name' => ['required', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['required', 'string', 'max:30'],
            'customer_type' => ['nullable', 'in:individual,company'],
            'company_name' => ['nullable', 'string', 'max:255'],
            'contact_person' => ['nullable', 'string', 'max:255'],
            'alternate_phone' => ['nullable', 'string', 'max:30'],
            'whatsapp_number' => ['nullable', 'string', 'max:30'],
            'preferred_language' => ['nullable', 'string', 'max:50'],
            'timezone' => ['nullable', 'timezone:all'],
            'gender' => ['nullable', 'in:male,female,other'],
            'date_of_birth' => ['nullable', 'date'],
            'nationality' => ['nullable', 'string', 'max:100'],
            'present_address' => ['nullable', 'string', 'max:500'],
            'present_city' => ['nullable', 'string', 'max:100'],
            'present_state' => ['nullable', 'string', 'max:100'],
            'present_country' => ['nullable', 'string', 'max:100'],
            'present_postal_code' => ['nullable', 'string', 'max:30'],
            'customer_group' => ['nullable', 'string', 'max:100'],
            'source' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'in:active,pending,inactive,blocked'],
            'priority' => ['nullable', 'in:low,medium,high'],
            'national_id' => ['nullable', 'string', 'max:50'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'created_at' => ['nullable', 'date'],
        ])->validate();
    }

    private function processStagedChunk(
        ImportExportOperation $operation,
        string $stageDirectory,
        int $chunkIndex,
    ): void {
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $path = sprintf('%s/chunk-%05d.json', $stageDirectory, $chunkIndex);
        if (! $disk->exists($path)) {
            throw new RuntimeException('A prepared import batch is missing. Restart the import.');
        }

        $items = json_decode($disk->get($path), true, 512, JSON_THROW_ON_ERROR);
        $matches = $this->findExistingBatch($items);
        $summary = $operation->summary ?? [];
        $strategy = data_get($operation->options, 'duplicate_strategy', 'skip');
        $skippedRows = [];
        $problemRows = [];

        foreach ($items as $index => $item) {
            $match = $matches[$index] ?? ['customer' => null, 'error' => null];
            if ($match['error']) {
                $summary['failed'] = (int) ($summary['failed'] ?? 0) + 1;
                $problemRows[] = ['row' => $item['row'], 'message' => $match['error'], 'data' => $item['data']];

                continue;
            }

            try {
                $existing = $match['customer'];
                if ($existing && $strategy === 'skip') {
                    $summary['skipped'] = (int) ($summary['skipped'] ?? 0) + 1;
                    $skippedRows[] = [
                        'row' => $item['row'],
                        'message' => 'Matched an existing customer and was skipped.',
                        'data' => $item['data'],
                    ];

                    continue;
                }

                if ($existing) {
                    $data = $this->updateData($item['data'], $existing, $strategy);
                    if ($data !== []) {
                        $this->customers->update($existing, $data, $operation->creator);
                    }
                    $summary['updated'] = (int) ($summary['updated'] ?? 0) + 1;

                    continue;
                }

                $data = array_filter($item['data'], static fn ($value) => $value !== null);
                $data['customer_type'] ??= 'individual';
                $data['status'] ??= 'active';
                $data['priority'] ??= 'medium';
                $this->createImportedCustomer($data, $operation->creator);
                $summary['created'] = (int) ($summary['created'] ?? 0) + 1;
            } catch (Throwable $exception) {
                report($exception);
                $summary['failed'] = (int) ($summary['failed'] ?? 0) + 1;
                $problemRows[] = [
                    'row' => $item['row'],
                    'message' => 'The row could not be imported. Check for duplicate codes or invalid values.',
                    'data' => $item['data'],
                ];
            }
        }

        if ($skippedRows !== []) {
            $this->storeRowsReport(sprintf('%s/report-skipped-%05d.csv', $stageDirectory, $chunkIndex), 'Reason', $skippedRows);
        }
        if ($problemRows !== []) {
            $this->storeRowsReport(sprintf('%s/report-problems-%05d.csv', $stageDirectory, $chunkIndex), 'Problem', $problemRows);
        }

        $operation->summary = $summary;
        $operation->progress_processed = min(
            (int) $operation->progress_total,
            (int) $operation->progress_processed + count($items),
        );
        $operation->save();
    }

    private function completeOperation(ImportExportOperation $operation): void
    {
        $options = $operation->options ?? [];
        $stageDirectory = $options['stage_directory'];
        $reports = $options['reports'] ?? [];
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $stageFiles = $disk->files($stageDirectory);

        foreach (['skipped', 'problems'] as $type) {
            $chunkReports = array_values(array_filter(
                $stageFiles,
                static fn (string $path): bool => str_contains($path, "report-{$type}-"),
            ));
            $sources = array_values(array_filter([$reports[$type] ?? null, ...$chunkReports]));
            if ($sources === []) {
                continue;
            }

            $reports[$type] = "imports/customers/reports/{$operation->id}-{$type}.csv";
            $this->combineReports($reports[$type], $sources);
        }

        $summary = $operation->summary ?? [];
        $summary['reports'] = array_keys($reports);
        $options['reports'] = $reports;

        $operation->fill([
            'status' => ImportExportOperation::STATUS_COMPLETED,
            'options' => $options,
            'summary' => $summary,
            'progress_processed' => $operation->progress_total,
            'completed_at' => now(),
        ])->save();

        $this->activityTimeline->record(
            eventKey: 'customers.imported',
            moduleKey: 'customers',
            title: 'Customers imported',
            description: sprintf('%d customers created and %d updated.', $summary['created'] ?? 0, $summary['updated'] ?? 0),
            userId: $operation->created_by,
            group: 'customer_management',
            type: 'import',
            data: Arr::except($summary, ['reports']),
            icon: 'Upload',
            color: 'emerald',
            severity: ($summary['failed'] ?? 0) > 0 ? ActivityTimeline::SEVERITY_WARNING : ActivityTimeline::SEVERITY_INFO,
        );

    }

    private function cleanupOperationFiles(ImportExportOperation $operation): void
    {
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $stageDirectory = data_get($operation->options, 'stage_directory');
        if (is_string($stageDirectory)) {
            $disk->deleteDirectory($stageDirectory);
        }
        if ($operation->input_path) {
            $disk->delete($operation->input_path);
        }

        $options = $operation->options ?? [];
        unset($options['stage_directory'], $options['chunk_count'], $options['next_chunk']);
        $operation->update(['options' => $options]);
    }

    private function findExistingBatch(array $items): array
    {
        $values = ['customer_code' => [], 'email' => [], 'phone' => []];
        foreach ($items as $item) {
            foreach (array_keys($values) as $field) {
                if ($item['data'][$field] ?? null) {
                    $values[$field][] = $item['data'][$field];
                }
            }
        }

        $matches = Customer::withTrashed()
            ->where(function ($query) use ($values): void {
                foreach ($values as $field => $fieldValues) {
                    if ($fieldValues !== []) {
                        $query->orWhereIn($field, array_values(array_unique($fieldValues)));
                    }
                }
            })
            ->get();

        $identityMap = [];
        foreach ($matches as $customer) {
            foreach ($this->identities($customer->only(array_keys($values))) as $identity) {
                $identityMap[$identity][$customer->getKey()] = $customer;
            }
        }

        return collect($items)->map(function (array $item) use ($identityMap): array {
            $customers = [];
            foreach ($this->identities($item['data']) as $identity) {
                foreach ($identityMap[$identity] ?? [] as $id => $customer) {
                    $customers[$id] = $customer;
                }
            }

            if (count($customers) > 1) {
                return ['customer' => null, 'error' => 'The code, email, or phone matches different existing customers.'];
            }

            $customer = reset($customers) ?: null;
            if ($customer?->trashed()) {
                return ['customer' => null, 'error' => 'This customer matches a removed customer. Restore it before importing.'];
            }

            return ['customer' => $customer, 'error' => null];
        })->all();
    }

    private function storeRowsReport(string $path, string $messageHeading, array $rows): void
    {
        $stream = fopen('php://temp', 'w+');
        if ($stream === false) {
            throw new RuntimeException('The import report could not be created.');
        }

        fputcsv($stream, ['Row Number', $messageHeading, ...array_values(self::IMPORT_FIELDS)], ',', '"', '');
        foreach ($rows as $row) {
            $data = $row['data'] ?? [];
            fputcsv($stream, [
                $row['row'] ?? null,
                $row['message'] ?? null,
                ...array_map(fn (string $field): mixed => $this->safeReportCell($data[$field] ?? null), array_keys(self::IMPORT_FIELDS)),
            ], ',', '"', '');
        }

        rewind($stream);
        $stored = Storage::disk((string) config('import-export.storage_disk', 'local'))->put($path, stream_get_contents($stream));
        fclose($stream);

        if (! $stored) {
            throw new RuntimeException('The import report could not be stored.');
        }
    }

    private function combineReports(string $destination, array $sources): void
    {
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $combined = '';
        $hasHeader = false;
        foreach ($sources as $source) {
            if (! $disk->exists($source)) {
                continue;
            }

            $contents = $disk->get($source);
            if ($hasHeader) {
                $contents = preg_replace('/^.*\R/', '', $contents, 1) ?? '';
            }
            $combined .= $contents;
            $hasHeader = true;
        }

        if (! $disk->put($destination, $combined)) {
            throw new RuntimeException('The final import report could not be stored.');
        }
    }

    private function safeReportCell(mixed $value): mixed
    {
        if (is_string($value) && preg_match('/^[=+\-@]/', ltrim($value)) === 1) {
            return "'{$value}";
        }

        return $value;
    }

    private function findExisting(array $row): ?Customer
    {
        $matches = Customer::withTrashed()
            ->where(function ($query) use ($row): void {
                if ($row['customer_code'] ?? null) {
                    $query->orWhere('customer_code', $row['customer_code']);
                }
                if ($row['email'] ?? null) {
                    $query->orWhere('email', $row['email']);
                }
                if ($row['phone'] ?? null) {
                    $query->orWhere('phone', $row['phone']);
                }
            })
            ->limit(2)
            ->get();

        if ($matches->count() > 1) {
            throw ValidationException::withMessages(['file' => 'The code, email, or phone matches different existing customers.']);
        }

        $existing = $matches->first();
        if ($existing?->trashed()) {
            throw ValidationException::withMessages(['file' => 'This customer matches a removed customer. Restore it before importing.']);
        }

        return $existing;
    }

    private function createImportedCustomer(array $data, ?User $actor): Customer
    {
        return DB::transaction(function () use ($data, $actor): Customer {
            $createdAt = $data['created_at'] ?? null;
            unset($data['created_at']);
            $customer = $this->customers->create($data, $actor);
            if ($createdAt !== null) {
                $customer->forceFill(['created_at' => TimezoneDateTime::toUtc($createdAt, business_timezone())])->save();
            }

            return $customer;
        });
    }

    private function updateData(array $row, Customer $existing, string $strategy): array
    {
        unset($row['customer_code'], $row['created_at']);
        $data = array_filter($row, static fn ($value) => $value !== null);

        if ($strategy === 'fill_empty') {
            $data = array_filter(
                $data,
                static fn ($value, string $field) => blank($existing->{$field}),
                ARRAY_FILTER_USE_BOTH,
            );
        }

        return $data;
    }

    private function identities(array $row): array
    {
        $identities = [];
        foreach (['customer_code', 'email', 'phone'] as $field) {
            if ($row[$field] ?? null) {
                $identities[] = $field.':'.Str::lower(trim((string) $row[$field]));
            }
        }

        return $identities;
    }

    private function cleanValue(mixed $value, string $column): mixed
    {
        if ($value === null || $value === '') {
            return null;
        }

        if (is_string($value) && preg_match("/^'[=+\-@]/", $value) === 1) {
            $value = substr($value, 1);
        }

        if (in_array($column, ['date_of_birth', 'created_at'], true) && is_numeric($value)) {
            try {
                $date = ExcelDate::excelToDateTimeObject((float) $value);
                if ($column === 'created_at') {
                    return (float) $value === floor((float) $value)
                        ? $date->format('Y-m-d').' '.now(business_timezone())->format('H:i:s')
                        : $date->format('Y-m-d H:i:s');
                }

                return $date->format('Y-m-d');
            } catch (Throwable) {
                return $value;
            }
        }

        $value = is_string($value) ? trim($value) : (string) $value;
        if ($column === 'created_at' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1) {
            return $value.' '.now(business_timezone())->format('H:i:s');
        }

        return $value;
    }

    private function rowIsEmpty(array $values): bool
    {
        return collect($values)->every(static fn ($value) => trim((string) $value) === '');
    }

    private function recordError(array &$result, int $row, string $message, array $data = []): void
    {
        $result['errors'][] = [
            'row' => $row,
            'message' => $message,
            'data' => $data,
        ];
    }

    private function fieldOptions(array $fields, array $recommended = []): array
    {
        return collect($fields)->except(['customer_type'])->map(fn (string $label, string $key) => [
            'key' => $key,
            'label' => $label,
            'required' => in_array($key, self::REQUIRED_IMPORT_COLUMNS, true),
            'recommended' => in_array($key, $recommended, true),
        ])->sortBy(fn (array $field) => ($field['key'] === 'created_at' ? '3' : ($field['required'] ? '0' : ($field['recommended'] ? '1' : '2'))).strtolower($field['label']))->values()->all();
    }
}
