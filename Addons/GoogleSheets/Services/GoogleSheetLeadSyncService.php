<?php

namespace Addons\GoogleSheets\Services;

use Addons\GoogleSheets\Models\GoogleSheetConnection;
use Addons\GoogleSheets\Models\GoogleSheetSubmission;
use App\Contracts\Integrations\LeadGateway;
use App\Models\InstalledPackage;
use App\Models\SettingOption;
use App\PackageManager\Services\PackageServiceProviderLoader;
use App\Support\ModuleStatus;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class GoogleSheetLeadSyncService
{
    private const STRING_LIMIT = 255;

    private ?Collection $interestedServiceOptions = null;

    public function __construct(
        private readonly Application $app,
        private readonly PackageServiceProviderLoader $providerLoader,
    ) {}

    /**
     * Store a row pushed by the Apps Script and turn it into a CRM lead right away.
     * Rows are keyed per connection, so re-sending the same row never creates a second lead.
     */
    public function receive(GoogleSheetConnection $connection, array $payload): array
    {
        $values = $this->normalizeValues($payload['values'] ?? []);
        $this->rememberColumns($connection, $payload['headers'] ?? array_keys($values));

        if ($payload['test'] ?? false) {
            return [
                'status' => 'connected',
                'columns' => $connection->refresh()->detected_columns ?? [],
            ];
        }

        $submission = GoogleSheetSubmission::query()->createOrFirst(
            [
                'google_sheet_connection_id' => $connection->id,
                'row_key' => (string) $payload['row_key'],
            ],
            [
                'payload' => $values,
                'status' => GoogleSheetSubmission::STATUS_PENDING,
            ],
        );

        if (! $submission->wasRecentlyCreated) {
            // A row that already made a lead is never processed twice. Duplicate rows are
            // re-checked only when the sheet row was edited, and failed rows are always retried.
            $edited = $submission->payload != $values;
            $retry = $submission->status === GoogleSheetSubmission::STATUS_FAILED
                || ($submission->status === GoogleSheetSubmission::STATUS_DUPLICATE && $edited);

            if (! $retry) {
                return $this->result($submission, 'Row already received.');
            }

            $submission->update(['payload' => $values, 'status' => GoogleSheetSubmission::STATUS_PENDING]);
        }

        $connection->forceFill(['last_received_at' => now()])->save();
        $connection->increment('received_count');

        return $this->result($this->process($submission));
    }

    public function process(GoogleSheetSubmission $submission): GoogleSheetSubmission
    {
        try {
            DB::transaction(function () use ($submission): void {
                $locked = GoogleSheetSubmission::query()->lockForUpdate()->findOrFail($submission->id);

                if (in_array($locked->status, [GoogleSheetSubmission::STATUS_PROCESSED, GoogleSheetSubmission::STATUS_DUPLICATE], true)) {
                    return;
                }

                $connection = $locked->connection()->firstOrFail();
                $gateway = $this->leadGateway();
                $attributes = $this->leadAttributes($connection, $locked);

                $duplicate = $connection->skip_duplicate_phone && ! empty($attributes['phone'])
                    ? $this->findLeadByPhone($gateway, $attributes['phone'])
                    : null;

                $lead = $duplicate ?? $gateway->create($attributes);

                if (! isset($lead['id'])) {
                    throw new RuntimeException('CRM lead could not be created.');
                }

                $locked->update([
                    'status' => $duplicate ? GoogleSheetSubmission::STATUS_DUPLICATE : GoogleSheetSubmission::STATUS_PROCESSED,
                    'lead_id' => $lead['id'],
                    'error' => null,
                    'attempts' => $locked->attempts + 1,
                    'processed_at' => now(),
                ]);
            });
        } catch (Throwable $exception) {
            report($exception);

            $submission->update([
                'status' => GoogleSheetSubmission::STATUS_FAILED,
                'error' => Str::limit($exception->getMessage(), 1000),
                'attempts' => $submission->attempts + 1,
            ]);
        }

        return $submission->refresh();
    }

    public function crmAvailable(): bool
    {
        return ModuleStatus::enabled('crm') && $this->resolveGateway(refreshProviders: true)->available();
    }

    /**
     * Build CRM lead attributes from a sheet row using the connection's field mapping.
     */
    public function leadAttributes(GoogleSheetConnection $connection, GoogleSheetSubmission $submission): array
    {
        [$fields, $custom] = $this->mapValues($connection, $submission->payload ?? []);

        return array_filter([
            ...$fields,
            'name' => $fields['name'] ?? $fields['email'] ?? $fields['phone'] ?? 'Google Sheets Lead',
            'source' => $connection->lead_source ?: config('google-sheets.default_lead_source'),
            'status' => $connection->lead_status ?: $this->defaultLeadStatus(),
            'priority' => $fields['priority'] ?? ($connection->lead_priority ?: null),
            'assigned_to' => $connection->assigned_to,
            'custom_fields' => $custom ?: null,
            'created_by' => $connection->created_by,
            'updated_by' => $connection->created_by,
            'metadata' => [
                'origin' => 'google_sheets',
                'google_sheet_connection_id' => $connection->id,
                'google_sheet_submission_id' => $submission->id,
                'google_sheet_row_key' => $submission->row_key,
            ],
        ], fn ($value) => $value !== null && $value !== '');
    }

    /**
     * @return array{0: array<string, mixed>, 1: array<string, string>}
     */
    private function mapValues(GoogleSheetConnection $connection, array $values): array
    {
        $allowed = config('google-sheets.lead_fields', []);
        $joinable = config('google-sheets.joinable_fields', []);
        $fields = [];
        $custom = [];
        $mappedColumns = [];

        foreach ($connection->field_mappings ?? [] as $mapping) {
            $column = $mapping['column'] ?? null;
            $field = $mapping['field'] ?? null;

            if (! $column || ! isset($allowed[$field]) || ! array_key_exists($column, $values)) {
                continue;
            }

            $mappedColumns[$column] = true;
            $value = $values[$column];

            if ($value === '') {
                continue;
            }

            if ($field === 'custom') {
                $custom[($mapping['custom_key'] ?? null) ?: Str::snake($column)] = $value;
            } elseif (isset($fields[$field]) && $field === 'interested_module') {
                $fields[$field] .= ','.$value;
            } elseif (isset($fields[$field]) && in_array($field, $joinable, true)) {
                $fields[$field] .= ($field === 'name' ? ' ' : "\n").$value;
            } else {
                $fields[$field] = $value;
            }
        }

        if ($connection->store_unmapped_columns) {
            $ignored = config('google-sheets.ignored_columns', []);

            foreach ($values as $column => $value) {
                if ($value !== '' && ! isset($mappedColumns[$column]) && ! in_array($column, $ignored, true)) {
                    $custom[Str::snake($column)] ??= $value;
                }
            }
        }

        return [$this->castFields($fields), $custom];
    }

    private function castFields(array $fields): array
    {
        foreach ($fields as $field => $value) {
            $fields[$field] = match ($field) {
                'tags' => array_values(array_filter(array_map('trim', explode(',', $value)))),
                'phone', 'whatsapp_number' => $this->cleanPhone($value),
                'interested_module' => $this->resolveInterestedServices($value),
                'email' => filter_var($value, FILTER_VALIDATE_EMAIL) ? Str::lower($value) : null,
                'priority' => in_array(Str::lower($value), config('google-sheets.priorities', []), true) ? Str::lower($value) : null,
                'estimated_deal_value' => is_numeric($number = preg_replace('/[^\d.\-]/', '', $value)) ? round((float) $number, 2) : null,
                'expected_closing_date' => $this->parseDate($value),
                'description', 'address' => $value,
                default => Str::limit($value, self::STRING_LIMIT, ''),
            };
        }

        return array_filter($fields, fn ($value) => $value !== null && $value !== []);
    }

    /**
     * Turns "Bulk Order, Wholesale" into CRM service keys ("bulk_order,wholesale"). Each name is matched
     * against the existing Interested Service options by key or name; unknown ones are created.
     */
    private function resolveInterestedServices(string $value): ?string
    {
        ['module' => $module, 'group' => $group] = config('google-sheets.interested_services');
        $names = array_values(array_unique(array_filter(array_map('trim', explode(',', $value)))));

        if ($names === []) {
            return null;
        }

        // CRM lists both global and CRM options, so match against both before creating one.
        $this->interestedServiceOptions ??= SettingOption::query()
            ->whereIn('module', ['global', $module])
            ->where('group', $group)
            ->get(['id', 'key', 'name']);

        $keys = [];

        foreach ($names as $name) {
            $key = $this->serviceKey($name);
            $option = $this->interestedServiceOptions->first(fn (SettingOption $option): bool => $option->key === $name
                || $option->key === $key
                || mb_strtolower(trim((string) $option->name)) === mb_strtolower($name)
                || $this->serviceKey((string) $option->name) === $key);

            if (! $option) {
                $option = SettingOption::query()->firstOrCreate(
                    ['module' => $module, 'group' => $group, 'key' => $key],
                    [
                        'name' => Str::limit($name, 190, ''),
                        'is_active' => true,
                        'is_default' => false,
                        'is_system' => false,
                        'sort_order' => (int) $this->interestedServiceOptions->count() + 1,
                    ],
                );
                $this->interestedServiceOptions->push($option);
            }

            $keys[] = $option->key;
        }

        return implode(',', array_unique($keys));
    }

    /**
     * Same key style as existing options: lowercase words joined by "_", Bengali letters kept.
     */
    private function serviceKey(string $name): string
    {
        $key = trim((string) preg_replace('/[^\p{L}\p{M}\p{N}]+/u', '_', mb_strtolower(trim($name))), '_');

        return $key !== '' ? Str::limit($key, 80, '') : 'service_'.substr(md5($name), 0, 8);
    }

    /**
     * Facebook Lead Ads exports numbers as "p:+8801…"; keep only a leading "+" and the digits.
     */
    private function cleanPhone(string $value): ?string
    {
        $value = preg_replace('/^\s*p\s*:\s*/i', '', $value);
        $digits = preg_replace('/\D+/', '', $value);

        if ($digits === '') {
            return null;
        }

        return (str_starts_with(trim($value), '+') ? '+' : '').$digits;
    }

    /**
     * Matches an existing lead however its number was stored (+8801…, 8801…, 01…, p:+8801…)
     * by comparing the last 10 digits, which is the subscriber number without country/trunk prefix.
     */
    private function findLeadByPhone(LeadGateway $gateway, string $phone): ?array
    {
        $digits = preg_replace('/\D+/', '', $phone);

        if (strlen($digits) < 7) {
            return $gateway->findByPhoneCandidates([$phone], '', 1)[0] ?? null;
        }

        $local = substr($digits, -10);
        $candidates = array_values(array_unique([$phone, $digits, '+'.$digits, '0'.$local, $local]));

        foreach ($gateway->findByPhoneCandidates($candidates, $local, 50) as $lead) {
            if (str_ends_with(preg_replace('/\D+/', '', (string) ($lead['phone'] ?? '')), $local)) {
                return $lead;
            }
        }

        return null;
    }

    private function parseDate(string $value): ?string
    {
        try {
            return Carbon::parse($value)->toDateString();
        } catch (Throwable) {
            return null;
        }
    }

    private function normalizeValues(array $values): array
    {
        return collect($values)
            ->mapWithKeys(fn ($value, $column) => [
                trim((string) $column) => trim(is_array($value) ? implode(', ', $value) : (string) $value),
            ])
            ->filter(fn ($value, $column) => $column !== '')
            ->all();
    }

    private function rememberColumns(GoogleSheetConnection $connection, array $columns): void
    {
        $columns = collect($columns)
            ->map(fn ($column) => trim((string) $column))
            ->filter()
            ->unique()
            ->values()
            ->all();

        if ($columns !== [] && $columns !== ($connection->detected_columns ?? [])) {
            $connection->forceFill(['detected_columns' => $columns])->save();
        }
    }

    private function defaultLeadStatus(): string
    {
        $settings = InstalledPackage::query()->where('slug', 'crm')->value('settings');

        return data_get($settings, 'general.default_lead_status') ?: 'new';
    }

    private function leadGateway(): LeadGateway
    {
        if (! $this->crmAvailable()) {
            throw new RuntimeException('The CRM module is not installed or enabled.');
        }

        return $this->resolveGateway();
    }

    private function resolveGateway(bool $refreshProviders = false): LeadGateway
    {
        $gateway = $this->app->make(LeadGateway::class);

        if ($refreshProviders && ! $gateway->available()) {
            $this->providerLoader->registerEnabledProviders();
            $gateway = $this->app->make(LeadGateway::class);
        }

        return $gateway;
    }

    private function result(GoogleSheetSubmission $submission, ?string $message = null): array
    {
        return [
            'status' => $submission->status,
            'lead_id' => $submission->lead_id,
            'message' => $message ?? $submission->error,
        ];
    }
}
