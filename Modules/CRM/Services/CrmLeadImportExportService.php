<?php

namespace Modules\CRM\Services;

use App\Models\Customer;
use App\Models\ImportExportOperation;
use App\Models\User;
use App\Services\ImportExport\Contracts\ImportExportResource;
use App\Services\SettingOptionService;
use App\Support\TimezoneDateTime;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Maatwebsite\Excel\Excel as ExcelFormat;
use Maatwebsite\Excel\Facades\Excel;
use Modules\CRM\Exports\CrmLeadsExport;
use Modules\CRM\Exports\CrmLeadTemplateExport;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmPipelineStage;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

class CrmLeadImportExportService implements ImportExportResource
{
    private const REQUIRED_IMPORT_COLUMNS = ['name', 'source'];

    public const IMPORT_FIELDS = [
        'lead_code' => 'Lead Code',
        'name' => 'Lead Name',
        'company_name' => 'Company Name',
        'email' => 'Email',
        'phone' => 'Phone',
        'whatsapp_number' => 'WhatsApp Number',
        'source' => 'Source',
        'status' => 'Status',
        'priority' => 'Priority',
        'subject' => 'Subject',
        'description' => 'Description',
        'tags' => 'Tags',
        'interested_module' => 'Interested Service',
        'lead_score' => 'Lead Score',
        'quality_rating' => 'Quality Rating',
        'estimated_deal_value' => 'Estimated Deal Value',
        'country' => 'Country',
        'state' => 'State',
        'city' => 'City',
        'address' => 'Address',
        'website' => 'Website',
        'expected_closing_date' => 'Expected Closing Date',
        'last_contacted_at' => 'Last Contacted At',
        'follow_up_at' => 'Next Follow-up At',
        'customer_code' => 'Linked Customer Code',
        'assigned_to_email' => 'Assigned Staff Email',
        'converted_at' => 'Converted At',
        'lost_at' => 'Lost At',
        'lost_reason' => 'Lost Reason',
        'lost_reason_note' => 'Lost Reason Note',
        'created_at' => 'Created At',
    ];

    public const EXPORT_FIELDS = [
        ...self::IMPORT_FIELDS,
        'customer_name' => 'Linked Customer Name',
        'assigned_to_name' => 'Assigned Staff Name',
    ];

    private const RECOMMENDED_IMPORT_COLUMNS = [
        'name', 'source', 'phone', 'email', 'status', 'priority', 'lead_score', 'tags',
    ];

    private const RECOMMENDED_EXPORT_COLUMNS = [
        'lead_code', 'name', 'email', 'phone', 'company_name', 'source', 'status',
        'priority', 'interested_module', 'assigned_to_name', 'follow_up_at', 'created_at',
    ];

    public function __construct(
        private readonly CrmRecordService $records,
        private readonly SettingOptionService $settingOptions,
    ) {}

    public function metadata(): array
    {
        return [
            'import_fields' => $this->fieldOptions(self::IMPORT_FIELDS, self::RECOMMENDED_IMPORT_COLUMNS),
            'export_fields' => $this->fieldOptions(self::EXPORT_FIELDS, self::RECOMMENDED_EXPORT_COLUMNS),
            'recommended_import_columns' => self::RECOMMENDED_IMPORT_COLUMNS,
            'recommended_export_columns' => self::RECOMMENDED_EXPORT_COLUMNS,
            'required_import_columns' => self::REQUIRED_IMPORT_COLUMNS,
            'max_rows' => $this->maxRows(),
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
        $columns = array_values(array_filter(array_column($this->fieldOptions(self::IMPORT_FIELDS, self::RECOMMENDED_IMPORT_COLUMNS), 'key'), fn (string $key) => in_array($key, $selected, true)));

        $options = $this->settingOptions->list('crm', ['lead_sources', 'interested_services'], true);
        $referenceOptions = [
            'Source' => $options->where('group', 'lead_sources')->pluck('name', 'key')->all(),
            'Interested Service' => $options->where('group', 'interested_services')->pluck('name', 'key')->all(),
            'Status' => CrmPipelineStage::query()->where('entity_type', 'lead')->orderBy('sort_order')->pluck('name', 'key')->all(),
        ];

        return Excel::download(new CrmLeadTemplateExport($columns, $referenceOptions), 'lead-import-template.xlsx', ExcelFormat::XLSX);
    }

    public function preview(UploadedFile $file, array $mapping = []): array
    {
        return $this->publicAnalysis($this->analyse($file, $mapping));
    }

    public function import(UploadedFile $file, string $duplicateStrategy, array $mapping = [], ?User $actor = null): array
    {
        $analysis = $this->analyse($file, $mapping, $actor);
        if ($analysis['missing_required'] !== []) {
            throw ValidationException::withMessages(['mapping' => 'Match the required columns before importing.']);
        }

        $result = ['processed' => $analysis['processed'], 'created' => 0, 'updated' => 0, 'skipped' => 0, 'failed' => $analysis['invalid'], 'errors' => $analysis['errors']];
        foreach ($analysis['valid_rows'] as $item) {
            try {
                $outcome = $this->importItem($item['data'], $duplicateStrategy, $actor);
                $result[$outcome]++;
            } catch (Throwable $exception) {
                report($exception);
                $result['failed']++;
                $this->recordError($result, $item['row'], $this->importFailureMessage($exception), $item['data']);
            }
        }

        return $result;
    }

    public function prepareOperation(ImportExportOperation $operation, UploadedFile $file, array $mapping = []): array
    {
        $analysis = $this->analyse($file, $mapping, $operation->creator);
        $preview = $this->publicAnalysis($analysis);
        if ($analysis['missing_required'] !== []) {
            return $preview;
        }

        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $directory = "imports/crm-leads/staged/{$operation->id}";
        $disk->deleteDirectory($directory);
        $chunks = array_chunk($analysis['valid_rows'], max(50, min(1000, (int) config('import-export.rows_per_batch', 250))));
        foreach ($chunks as $index => $rows) {
            if (! $disk->put(sprintf('%s/chunk-%05d.json', $directory, $index), json_encode($rows, JSON_THROW_ON_ERROR))) {
                throw new RuntimeException('The prepared lead import data could not be stored.');
            }
        }

        $reports = [];
        if ($analysis['errors'] !== []) {
            $reports['problems'] = "imports/crm-leads/reports/{$operation->id}-problems.csv";
            $this->storeRowsReport($reports['problems'], 'Problem', $analysis['errors']);
        }

        $options = $operation->options ?? [];
        $options += ['stage_directory' => $directory, 'chunk_count' => count($chunks), 'next_chunk' => 0];
        $options['reports'] = $reports;
        $inputPath = $operation->input_path;
        $operation->update([
            'options' => $options,
            'input_path' => null,
            'summary' => [
                'processed' => $analysis['processed'], 'created' => 0, 'updated' => 0,
                'skipped' => 0, 'failed' => $analysis['invalid'], 'new' => $analysis['new'],
                'existing' => $analysis['existing'], 'reports' => array_keys($reports),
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
        return Cache::lock("crm-lead-import-operation:{$operationId}", 120)->block(5, function () use ($operationId, $batchSize): ImportExportOperation {
            $operation = DB::transaction(function () use ($operationId, $batchSize): ImportExportOperation {
                $operation = ImportExportOperation::query()->lockForUpdate()->findOrFail($operationId);
                if (in_array($operation->status, [ImportExportOperation::STATUS_COMPLETED, ImportExportOperation::STATUS_FAILED], true)) {
                    return $operation;
                }

                $options = $operation->options ?? [];
                $next = (int) ($options['next_chunk'] ?? 0);
                $count = (int) ($options['chunk_count'] ?? 0);
                $directory = $options['stage_directory'] ?? null;
                if (! is_string($directory)) {
                    throw new RuntimeException('The prepared lead import is no longer available.');
                }

                for ($i = 0, $limit = max(1, $batchSize ?? 1); $i < $limit && $next < $count; $i++, $next++) {
                    $this->processChunk($operation, $directory, $next);
                }
                $options = $operation->options ?? $options;
                $options['next_chunk'] = $next;
                $operation->options = $options;

                if ($next >= $count) {
                    $this->completeOperation($operation);
                } else {
                    $operation->status = ImportExportOperation::STATUS_PROCESSING;
                    $operation->started_at ??= now();
                    $operation->save();
                }

                return $operation->refresh();
            });

            if ($operation->status === ImportExportOperation::STATUS_COMPLETED) {
                $this->cleanupStagedFiles($operation);
            }

            return $operation;
        });
    }

    public function storeExport(array $payload, string $path, string $disk = 'local', ?User $actor = null): void
    {
        $filters = $payload['scope'] === 'filtered' ? $payload : ['lead_scope' => 'all'];
        $query = $this->records->leadExportQuery($filters, $actor)->with(['customer:id,customer_code,name', 'assignedStaff:id,name,email']);
        if ($payload['scope'] === 'selected') {
            $query->whereKey($payload['ids']);
        }

        $columns = array_values(array_intersect($payload['columns'], array_keys(self::EXPORT_FIELDS)));
        $stored = Excel::store(
            new CrmLeadsExport($query, $columns, self::EXPORT_FIELDS),
            $path,
            $disk,
            $payload['format'] === 'csv' ? ExcelFormat::CSV : ExcelFormat::XLSX,
        );
        if (! $stored) {
            throw new RuntimeException('The lead export file could not be stored.');
        }
    }

    private function analyse(UploadedFile $file, array $mapping, ?User $actor = null): array
    {
        [$headers, $rows] = $this->readSpreadsheet($file);
        $resolved = $this->resolveHeaders($headers, $mapping);
        $missing = array_values(array_diff(self::REQUIRED_IMPORT_COLUMNS, array_values(array_filter($resolved['columns']))));
        $analysis = ['processed' => 0, 'new' => 0, 'existing' => 0, 'invalid' => 0, 'errors' => [], 'unmapped_headers' => $resolved['unmapped'], 'missing_required' => $missing, 'valid_rows' => []];

        foreach ($rows as $index => $values) {
            if ($this->rowIsEmpty($values)) {
                continue;
            }
            if (++$analysis['processed'] > $this->maxRows()) {
                throw ValidationException::withMessages(['file' => 'A maximum of '.$this->maxRows().' lead rows can be imported at once.']);
            }
            if ($missing !== []) {
                continue;
            }

            $row = [];
            foreach ($resolved['columns'] as $columnIndex => $column) {
                if ($column !== null) {
                    $row[$column] = $this->cleanValue($values[$columnIndex] ?? null, $column);
                }
            }
            try {
                $data = $this->validateRow($row);
                $this->databaseData($data);
                $identities = $this->identities($data);
                if (array_intersect($identities, $analysis['_seen'] ?? []) !== []) {
                    throw ValidationException::withMessages(['file' => 'This lead is duplicated in another row of the file.']);
                }
                $analysis['_seen'] = [...($analysis['_seen'] ?? []), ...$identities];
                $analysis['valid_rows'][] = ['row' => $index + 2, 'data' => $data];
            } catch (ValidationException $exception) {
                $analysis['invalid']++;
                $this->recordError($analysis, $index + 2, collect($exception->errors())->flatten()->implode(' '), $row);
            }
        }

        $readyRows = [];
        foreach (array_chunk($analysis['valid_rows'], 250) as $items) {
            $matches = $this->findExistingBatch($items, $actor);
            foreach ($items as $index => $item) {
                $match = $matches[$index];
                if ($match['error']) {
                    $analysis['invalid']++;
                    $this->recordError($analysis, $item['row'], $match['error'], $item['data']);

                    continue;
                }
                $analysis[$match['lead'] ? 'existing' : 'new']++;
                $readyRows[] = $item;
            }
        }
        $analysis['valid_rows'] = $readyRows;
        unset($analysis['_seen']);
        if ($analysis['processed'] === 0) {
            throw ValidationException::withMessages(['file' => 'The file does not contain any lead rows.']);
        }

        return $analysis;
    }

    private function processChunk(ImportExportOperation $operation, string $directory, int $index): void
    {
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $path = sprintf('%s/chunk-%05d.json', $directory, $index);
        if (! $disk->exists($path)) {
            throw new RuntimeException('A prepared lead import batch is missing. Restart the import.');
        }
        $items = json_decode($disk->get($path), true, 512, JSON_THROW_ON_ERROR);
        $summary = $operation->summary ?? [];
        $strategy = data_get($operation->options, 'duplicate_strategy', 'skip');
        $skipped = [];
        $problems = [];

        foreach ($items as $item) {
            try {
                $outcome = $this->importItem($item['data'], $strategy, $operation->creator);
                $summary[$outcome] = (int) ($summary[$outcome] ?? 0) + 1;
                if ($outcome === 'skipped') {
                    $skipped[] = ['row' => $item['row'], 'message' => 'Matched an existing lead and was skipped.', 'data' => $item['data']];
                }
            } catch (Throwable $exception) {
                report($exception);
                $summary['failed'] = (int) ($summary['failed'] ?? 0) + 1;
                $problems[] = ['row' => $item['row'], 'message' => $this->importFailureMessage($exception), 'data' => $item['data']];
            }
        }

        if ($skipped !== []) {
            $this->storeRowsReport(sprintf('%s/report-skipped-%05d.csv', $directory, $index), 'Reason', $skipped);
        }
        if ($problems !== []) {
            $this->storeRowsReport(sprintf('%s/report-problems-%05d.csv', $directory, $index), 'Problem', $problems);
        }
        $operation->update([
            'summary' => $summary,
            'progress_processed' => min((int) $operation->progress_total, (int) $operation->progress_processed + count($items)),
        ]);
    }

    private function importItem(array $row, string $strategy, ?User $actor): string
    {
        return DB::transaction(function () use ($row, $strategy, $actor): string {
            $existing = $this->findExisting($row, $actor);
            if ($existing && $strategy === 'skip') {
                return 'skipped';
            }
            if ($existing && $this->isConverted($existing)) {
                throw ValidationException::withMessages(['file' => 'Converted leads are protected and cannot be changed by an import.']);
            }

            $data = $this->databaseData($row);
            if ($existing) {
                if ($existing->trashed()) {
                    $existing->restore();
                }
                unset($data['lead_code'], $data['created_at']);
                $data = array_filter($data, static fn ($value) => $value !== null);
                if ($strategy === 'fill_empty') {
                    $data = array_filter($data, static fn ($value, string $field) => blank($existing->{$field}), ARRAY_FILTER_USE_BOTH);
                }
                if ($data !== []) {
                    $previousFollowUpAt = $existing->follow_up_at;
                    $this->records->update('leads', $existing, $data, $actor);
                    if (filled($data['follow_up_at'] ?? null)) {
                        $this->records->syncImportedLeadFollowUp($existing, $previousFollowUpAt, $actor?->id);
                    }
                }

                return 'updated';
            }

            $data = array_filter($data, static fn ($value) => $value !== null);
            $data['priority'] ??= 'medium';
            $createdAt = $data['created_at'] ?? null;
            unset($data['created_at']);
            $data['metadata'] = ['imported' => true];
            $lead = $this->records->create('leads', $data, $actor);
            if ($createdAt !== null) {
                $lead->forceFill(['created_at' => TimezoneDateTime::toUtc($createdAt, business_timezone())])->save();
            }

            return 'created';
        });
    }

    private function databaseData(array $row): array
    {
        $data = $row;
        $customerCode = $data['customer_code'] ?? null;
        $staffEmail = $data['assigned_to_email'] ?? null;
        unset($data['customer_code'], $data['assigned_to_email']);

        if ($customerCode) {
            $customer = Customer::query()->where('customer_code', $customerCode)->first();
            if (! $customer) {
                throw ValidationException::withMessages(['customer_code' => "Customer code {$customerCode} was not found."]);
            }
            $data['customer_id'] = $customer->id;
        }
        if ($staffEmail) {
            $staff = User::query()->where('email', $staffEmail)->where('user_type', 'admin')->first();
            if (! $staff) {
                throw ValidationException::withMessages(['assigned_to_email' => "Staff account {$staffEmail} was not found."]);
            }
            $data['assigned_to'] = $staff->id;
        }

        return $data;
    }

    private function findExisting(array $row, ?User $actor): ?CrmLead
    {
        $items = [['row' => 0, 'data' => $row]];
        $match = $this->findExistingBatch($items, $actor)[0];
        if ($match['error']) {
            throw ValidationException::withMessages(['file' => $match['error']]);
        }

        return $match['lead'];
    }

    private function findExistingBatch(array $items, ?User $actor): array
    {
        $values = ['lead_code' => [], 'email' => [], 'phone' => []];
        $nameSources = [];
        foreach ($items as $item) {
            foreach (array_keys($values) as $field) {
                if (filled($item['data'][$field] ?? null)) {
                    $values[$field][] = $item['data'][$field];
                }
            }
            if (! $this->hasStrongIdentity($item['data'])
                && filled($item['data']['name'] ?? null)
                && filled($item['data']['source'] ?? null)) {
                $nameSources[] = [$item['data']['name'], $item['data']['source']];
            }
        }

        $query = $this->records->leadExportQuery(['lead_scope' => 'all'], $actor)->withTrashed();
        $query->where(function ($query) use ($values, $nameSources): void {
            foreach ($values as $field => $fieldValues) {
                if ($fieldValues !== []) {
                    $query->orWhereIn($field, array_values(array_unique($fieldValues)));
                }
            }
            foreach ($nameSources as [$name, $source]) {
                $query->orWhere(fn ($query) => $query->where('name', $name)->where('source', $source));
            }
        });
        $leads = $query->get();

        return collect($items)->map(function (array $item) use ($leads): array {
            $matches = $leads->filter(fn (CrmLead $lead) => $this->leadMatches($lead, $item['data']));
            if ($matches->count() > 1) {
                return ['lead' => null, 'error' => 'The lead code, email, or phone matches different existing leads.'];
            }
            $lead = $matches->first();

            return ['lead' => $lead, 'error' => null];
        })->all();
    }

    private function leadMatches(CrmLead $lead, array $row): bool
    {
        foreach (['lead_code', 'email', 'phone'] as $field) {
            if (filled($row[$field] ?? null) && Str::lower(trim((string) $lead->{$field})) === Str::lower(trim((string) $row[$field]))) {
                return true;
            }
        }

        return ! $this->hasStrongIdentity($row)
            && filled($row['name'] ?? null) && filled($row['source'] ?? null)
            && Str::lower(trim((string) $lead->name)) === Str::lower(trim((string) $row['name']))
            && Str::lower(trim((string) $lead->source)) === Str::lower(trim((string) $row['source']));
    }

    private function validateRow(array $row): array
    {
        foreach (['priority', 'quality_rating'] as $field) {
            if (isset($row[$field])) {
                $row[$field] = Str::lower($row[$field]);
            }
        }
        if (isset($row['tags'])) {
            $row['tags'] = array_values(array_filter(array_map('trim', explode(',', (string) $row['tags']))));
        }

        $validator = Validator::make($row, [
            'lead_code' => ['nullable', 'string', 'max:255'], 'name' => ['required', 'string', 'max:255'],
            'company_name' => ['nullable', 'string', 'max:255'], 'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'], 'whatsapp_number' => ['nullable', 'string', 'max:30'],
            'source' => ['required', 'string', 'max:100'], 'status' => ['nullable', 'string', 'max:100'],
            'priority' => ['nullable', 'in:low,medium,high,urgent'], 'subject' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:5000'], 'tags' => ['nullable', 'array'], 'tags.*' => ['string', 'max:100'],
            'interested_module' => ['nullable', 'string', 'max:255'], 'lead_score' => ['nullable', 'integer', 'between:0,100'],
            'quality_rating' => ['nullable', 'in:cold,warm,hot,qualified,unqualified'],
            'estimated_deal_value' => ['nullable', 'numeric', 'min:0'], 'country' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'], 'city' => ['nullable', 'string', 'max:100'],
            'address' => ['nullable', 'string', 'max:1000'], 'website' => ['nullable', 'url', 'max:255'],
            'expected_closing_date' => ['nullable', 'date'], 'last_contacted_at' => ['nullable', 'date'],
            'follow_up_at' => ['nullable', 'date'], 'customer_code' => ['nullable', 'string', 'max:255'],
            'assigned_to_email' => ['nullable', 'email', 'max:255'], 'lost_reason' => ['nullable', 'string', 'max:255'],
            'converted_at' => ['nullable', 'date'], 'lost_at' => ['nullable', 'date'],
            'created_at' => ['nullable', 'date'],
            'lost_reason_note' => ['nullable', 'string', 'max:2000'],
        ]);
        $validator->after(function ($validator) use ($row): void {
            $convertedStatus = in_array(Str::lower((string) ($row['status'] ?? '')), ['converted', 'won'], true);
            if (($convertedStatus || filled($row['customer_code'] ?? null)) && blank($row['customer_code'] ?? null)) {
                $validator->errors()->add('customer_code', 'Converted leads must include the linked customer code.');
            }
            if (($convertedStatus || filled($row['customer_code'] ?? null)) && blank($row['converted_at'] ?? null)) {
                $validator->errors()->add('converted_at', 'Converted leads must include the conversion date.');
            }
            if (filled($row['customer_code'] ?? null) && ! $convertedStatus) {
                $validator->errors()->add('status', 'A linked customer can only be used for a converted or won lead.');
            }
        });

        return $validator->validate();
    }

    private function completeOperation(ImportExportOperation $operation): void
    {
        $options = $operation->options ?? [];
        $directory = $options['stage_directory'];
        $reports = $options['reports'] ?? [];
        $files = Storage::disk((string) config('import-export.storage_disk', 'local'))->files($directory);
        foreach (['skipped', 'problems'] as $type) {
            $chunks = array_values(array_filter($files, static fn (string $path) => str_contains($path, "report-{$type}-")));
            $sources = array_values(array_filter([$reports[$type] ?? null, ...$chunks]));
            if ($sources !== []) {
                $reports[$type] = "imports/crm-leads/reports/{$operation->id}-{$type}.csv";
                $this->combineReports($reports[$type], $sources);
            }
        }
        $summary = $operation->summary ?? [];
        $summary['reports'] = array_keys($reports);
        $options['reports'] = $reports;
        $operation->fill(['status' => ImportExportOperation::STATUS_COMPLETED, 'options' => $options, 'summary' => $summary, 'progress_processed' => $operation->progress_total, 'completed_at' => now()])->save();
    }

    private function cleanupStagedFiles(ImportExportOperation $operation): void
    {
        $options = $operation->options ?? [];
        if (is_string($options['stage_directory'] ?? null)) {
            Storage::disk((string) config('import-export.storage_disk', 'local'))->deleteDirectory($options['stage_directory']);
        }
        unset($options['stage_directory'], $options['chunk_count'], $options['next_chunk']);
        $operation->update(['options' => $options]);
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
        $headers = array_shift($rows);
        if (! is_array($headers)) {
            throw ValidationException::withMessages(['file' => 'The file must include a header row.']);
        }

        return [array_map(static fn ($header) => trim((string) $header), $headers), $rows];
    }

    private function resolveHeaders(array $headers, array $mapping): array
    {
        $columns = [];
        $unmapped = [];
        foreach ($headers as $header) {
            $explicit = $mapping[$header] ?? null;
            if ($header === '' || $explicit === '__ignore__') {
                $columns[] = null;

                continue;
            }
            $column = $explicit ?: $this->normalizeHeader($header);
            if (! array_key_exists($column, self::IMPORT_FIELDS)) {
                $unmapped[] = $header;
                $columns[] = null;

                continue;
            }
            $columns[] = $column;
        }
        $duplicates = array_diff_assoc(array_filter($columns), array_unique(array_filter($columns)));
        if ($duplicates !== []) {
            throw ValidationException::withMessages(['mapping' => 'More than one spreadsheet column is mapped to: '.implode(', ', array_unique($duplicates)).'.']);
        }

        return ['columns' => $columns, 'unmapped' => $unmapped];
    }

    private function normalizeHeader(string $header): string
    {
        $normalized = Str::snake(preg_replace('/[^A-Za-z0-9]+/', ' ', preg_replace('/^\xEF\xBB\xBF/', '', trim($header))));

        foreach (self::IMPORT_FIELDS as $key => $label) {
            if ($normalized === Str::snake(preg_replace('/[^A-Za-z0-9]+/', ' ', $label))) {
                return $key;
            }
        }

        return match ($normalized) {
            'code', 'lead_id', 'lead_no', 'lead_number' => 'lead_code',
            'lead', 'lead_name', 'contact_name', 'full_name' => 'name',
            'email_address', 'e_mail' => 'email',
            'mobile', 'mobile_no', 'mobile_number', 'phone_no', 'phone_number' => 'phone',
            'company', 'organization' => 'company_name', 'whatsapp', 'whatsapp_no' => 'whatsapp_number',
            'service', 'module', 'interested_service' => 'interested_module', 'score' => 'lead_score',
            'quality' => 'quality_rating', 'deal_value', 'estimated_value' => 'estimated_deal_value',
            'customer', 'linked_customer', 'linked_customer_code' => 'customer_code',
            'assigned_email', 'staff_email', 'assignee_email' => 'assigned_to_email',
            'follow_up', 'next_follow_up' => 'follow_up_at', default => $normalized,
        };
    }

    private function cleanValue(mixed $value, string $column): mixed
    {
        if ($value === null || $value === '') {
            return null;
        }
        if (is_string($value) && preg_match("/^'[=+\-@]/", $value) === 1) {
            $value = substr($value, 1);
        }
        if (in_array($column, ['expected_closing_date', 'last_contacted_at', 'follow_up_at', 'converted_at', 'lost_at', 'created_at'], true) && is_numeric($value)) {
            try {
                $date = ExcelDate::excelToDateTimeObject((float) $value);
                if ($column === 'created_at' && (float) $value === floor((float) $value)) {
                    return $date->format('Y-m-d').' '.now(business_timezone())->format('H:i:s');
                }

                return $date->format($column === 'expected_closing_date' ? 'Y-m-d' : 'Y-m-d H:i:s');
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

    private function publicAnalysis(array $analysis): array
    {
        return ['processed' => $analysis['processed'], 'ready' => $analysis['new'] + $analysis['existing'], 'new' => $analysis['new'], 'existing' => $analysis['existing'], 'invalid' => $analysis['invalid'], 'errors' => $analysis['errors'], 'unmapped_headers' => $analysis['unmapped_headers'], 'missing_required' => array_map(fn (string $key) => self::IMPORT_FIELDS[$key], $analysis['missing_required']), 'mapping_required' => $analysis['missing_required'] !== [], 'field_options' => $this->fieldOptions(self::IMPORT_FIELDS)];
    }

    private function identities(array $row): array
    {
        $identities = [];
        foreach (['lead_code', 'email', 'phone'] as $field) {
            if (filled($row[$field] ?? null)) {
                $identities[] = $field.':'.Str::lower(trim((string) $row[$field]));
            }
        }
        if (! $this->hasStrongIdentity($row) && filled($row['name'] ?? null) && filled($row['source'] ?? null)) {
            $identities[] = 'name-source:'.Str::lower(trim($row['name'])).'|'.Str::lower(trim($row['source']));
        }

        return $identities;
    }

    private function hasStrongIdentity(array $row): bool
    {
        return filled($row['lead_code'] ?? null)
            || filled($row['email'] ?? null)
            || filled($row['phone'] ?? null);
    }

    private function storeRowsReport(string $path, string $messageHeading, array $rows): void
    {
        $stream = fopen('php://temp', 'w+');
        if ($stream === false) {
            throw new RuntimeException('The import report could not be created.');
        }
        fputcsv($stream, ['Row Number', $messageHeading, ...array_values(self::IMPORT_FIELDS)], ',', '"', '');
        foreach ($rows as $row) {
            fputcsv($stream, [$row['row'] ?? null, $row['message'] ?? null, ...array_map(fn (string $field) => $this->safeCell(data_get($row, "data.{$field}")), array_keys(self::IMPORT_FIELDS))], ',', '"', '');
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
        foreach ($sources as $index => $source) {
            if (! $disk->exists($source)) {
                continue;
            }
            $contents = $disk->get($source);
            $combined .= $index > 0 ? (preg_replace('/^.*\R/', '', $contents, 1) ?? '') : $contents;
        }
        if (! $disk->put($destination, $combined)) {
            throw new RuntimeException('The final import report could not be stored.');
        }
    }

    private function safeCell(mixed $value): mixed
    {
        $value = is_array($value) ? implode(', ', $value) : $value;

        return is_string($value) && preg_match('/^[=+\-@]/', ltrim($value)) === 1 ? "'{$value}" : $value;
    }

    private function importFailureMessage(Throwable $exception): string
    {
        if ($exception instanceof ValidationException) {
            return collect($exception->errors())->flatten()->implode(' ');
        }

        return 'The row could not be imported. Check its identifiers and field values.';
    }

    private function isConverted(CrmLead $lead): bool
    {
        return filled($lead->converted_at) || filled($lead->customer_id) || in_array($lead->status, ['converted', 'won'], true);
    }

    private function rowIsEmpty(array $row): bool
    {
        return collect($row)->every(static fn ($value) => trim((string) $value) === '');
    }

    private function maxRows(): int
    {
        return max(1, (int) config('import-export.max_rows_per_import', 5000));
    }

    private function recordError(array &$result, int $row, string $message, array $data = []): void
    {
        $result['errors'][] = ['row' => $row, 'message' => $message, 'data' => $data];
    }

    private function fieldOptions(array $fields, array $recommended = []): array
    {
        return collect($fields)->map(fn (string $label, string $key) => ['key' => $key, 'label' => $label, 'required' => in_array($key, self::REQUIRED_IMPORT_COLUMNS, true), 'recommended' => in_array($key, $recommended, true)])
            ->sortBy(fn (array $field) => ($field['key'] === 'created_at' ? '3' : ($field['required'] ? '0' : ($field['recommended'] ? '1' : '2'))).strtolower($field['label']))->values()->all();
    }
}
