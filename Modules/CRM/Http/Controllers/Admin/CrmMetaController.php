<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Models\SettingOption;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\CRM\Http\Requests\SearchCrmRelatedRecordsRequest;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmPipelineStage;
use Modules\CRM\Services\CrmRecordAccessService;
use Modules\CRM\Services\CrmSettingsService;

class CrmMetaController extends Controller
{
    public function __construct(
        private readonly CrmSettingsService $crmSettings,
        private readonly CrmRecordAccessService $access,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        $staticGroups = $this->csv($request, 'static_groups');
        $settingOptionGroups = $this->settingOptionGroupsFor($request, $staticGroups);
        $pipelineEntities = $this->pipelineEntitiesFor($request, $staticGroups);
        $includeEnabledModules = $request->boolean('include_enabled_modules', true);
        $includeCustomerProfile = $request->boolean('include_customer_profile', true);
        $includeSettingOptions = $request->boolean('include_setting_options', true);
        $includePipelineStages = $request->boolean('include_pipeline_stages', true);
        $enabledModules = ($includeEnabledModules || $includeCustomerProfile) ? $this->enabledModules() : [];
        $settingOptions = $this->settingOptions($settingOptionGroups);
        $pipelineStages = $this->pipelineStages($pipelineEntities);

        return ApiResponse::success([
            'enabled_modules' => $enabledModules,
            'customer_profile' => $includeCustomerProfile ? [
                'optional_sections' => $this->optionalCustomerSections($enabledModules),
            ] : [],
            'setting_options' => $includeSettingOptions ? $settingOptions : [],
            'pipeline_stages' => $includePipelineStages ? $pipelineStages : [],
            'related_records' => $request->boolean('include_related_records', true)
                ? $this->defaultRelatedRecords($request->user())
                : [],
            'crm_settings' => $request->boolean('include_settings', true) ? $this->crmSettings->all() : [],
            'notification_channels' => $request->boolean('include_settings', true)
                ? $this->crmSettings->availableFollowUpReminderChannelOptions()
                : [],
            'staff' => $request->boolean('include_staff', true) ? $this->staffOptions($request->user()) : [],
            'static' => $this->staticOptions($settingOptions, $pipelineStages, $staticGroups, $request->user()),
        ]);
    }

    private function staticOptions($settingOptions, $pipelineStages, ?array $onlyGroups = null, ?User $user = null): array
    {
        $groups = [
            'customer_types' => $this->settingOptionValues($settingOptions, 'customer_types'),
            'customer_statuses' => $this->settingOptionValues($settingOptions, 'customer_statuses'),
            'customer_groups' => $this->settingOptionValues($settingOptions, 'customer_groups'),
            'customer_sources' => $this->settingOptionValues($settingOptions, 'lead_sources'),
            'lead_sources' => $this->settingOptionValues($settingOptions, 'lead_sources'),
            'lead_statuses' => $this->pipelineStageValues($pipelineStages, 'lead'),
            'lead_quality_ratings' => ['cold', 'warm', 'hot', 'qualified', 'unqualified'],
            'tags' => $this->settingOptionValues($settingOptions, 'tags', $user),
            'lead_tags' => $this->settingOptionValues($settingOptions, 'tags', $user),
            'interested_services' => $this->settingOptionValues($settingOptions, 'interested_services'),
            'follow_up_statuses' => $this->settingOptionValues($settingOptions, 'follow_up_statuses'),
            'priorities' => $this->settingOptionValues($settingOptions, 'priorities') ?: ['low', 'medium', 'high', 'urgent'],
            'preferred_contact_channels' => ['phone', 'email', 'whatsapp', 'sms'],
            'preferred_languages' => ['en', 'bn', 'ar', 'hi'],
            'follow_up_types' => $this->settingOptionValues($settingOptions, 'follow_up_types'),
            'document_types' => $this->settingOptionValues($settingOptions, 'document_types'),
        ];

        if ($onlyGroups === null) {
            return $groups;
        }

        return collect($groups)
            ->only($onlyGroups)
            ->all();
    }

    private function settingOptions(?array $groups)
    {
        return SettingOption::query()
            ->whereIn('module', ['global', 'crm'])
            ->where('is_active', true)
            ->when($groups !== null, fn ($query) => $query->whereIn('group', $groups))
            ->orderByRaw("CASE WHEN module = 'global' THEN 0 ELSE 1 END")
            ->orderBy('group')
            ->orderBy('sort_order')
            ->get()
            ->groupBy('group')
            ->map->values();
    }

    private function pipelineStages(?array $entities)
    {
        return CrmPipelineStage::query()
            ->when($entities !== null, fn ($query) => $query->whereIn('entity_type', $entities))
            ->orderBy('entity_type')
            ->orderBy('sort_order')
            ->get()
            ->groupBy('entity_type')
            ->map->values();
    }

    private function staffOptions(?User $currentUser = null)
    {
        return User::query()
            ->select('id', 'name', 'email')
            ->where('user_type', 'admin')
            ->orderBy('name')
            ->get()
            ->map(fn (User $user): array => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'is_default' => $currentUser && (int) $user->id === (int) $currentUser->id,
            ]);
    }

    private function csv(Request $request, string $key): ?array
    {
        if (! $request->has($key)) {
            return null;
        }

        return collect(explode(',', (string) $request->query($key)))
            ->map(fn (string $value): string => trim($value))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function settingOptionGroupsFor(Request $request, ?array $staticGroups): ?array
    {
        $groups = $this->csv($request, 'setting_option_groups');

        if ($staticGroups === null && $groups === null) {
            return null;
        }

        $mappedGroups = collect($staticGroups ?? [])
            ->map(fn (string $group): ?string => match ($group) {
                'customer_types' => 'customer_types',
                'customer_statuses' => 'customer_statuses',
                'customer_groups', 'customer_sources', 'lead_sources' => 'lead_sources',
                'tags', 'lead_tags' => 'tags',
                'interested_services' => 'interested_services',
                'follow_up_statuses' => 'follow_up_statuses',
                'priorities' => 'priorities',
                'follow_up_types' => 'follow_up_types',
                'document_types' => 'document_types',
                default => null,
            })
            ->filter();

        return $mappedGroups
            ->merge($groups ?? [])
            ->unique()
            ->values()
            ->all();
    }

    private function pipelineEntitiesFor(Request $request, ?array $staticGroups): ?array
    {
        $entities = $this->csv($request, 'pipeline_entities');

        if ($staticGroups === null && $entities === null) {
            return null;
        }

        $needsLeadStages = in_array('lead_statuses', $staticGroups ?? [], true);

        return collect($entities ?? [])
            ->when($needsLeadStages, fn ($items) => $items->push('lead'))
            ->unique()
            ->values()
            ->all();
    }

    public function relatedRecords(SearchCrmRelatedRecordsRequest $request): JsonResponse
    {
        $data = $request->validated();

        return ApiResponse::success(
            $this->relatedRecordOptions(
                $data['related_entity'],
                $request->user(),
                $data['search'] ?? null,
                $data['selected_id'] ?? null
            )
        );
    }

    private function defaultRelatedRecords(?User $user): array
    {
        return [
            'lead' => $this->relatedRecordOptions('lead', $user),
            'customer' => $this->relatedRecordOptions('customer', $user),
        ];
    }

    private function relatedRecordOptions(string $relatedEntity, ?User $user, ?string $search = null, mixed $selectedId = null): array
    {
        $entity = $relatedEntity === 'customer' ? 'customers' : 'leads';
        $query = $relatedEntity === 'customer' ? CrmCustomer::query() : CrmLead::query();
        $this->access->scopeToVisibleRecords($query, $entity, $user);

        $search = trim((string) $search);
        $selectedId = $selectedId ? (int) $selectedId : null;

        if ($search !== '' || $selectedId) {
            $query->where(function ($query) use ($relatedEntity, $search, $selectedId): void {
                if ($search !== '') {
                    $like = '%'.$search.'%';
                    $codeColumn = $relatedEntity === 'customer' ? 'customer_code' : 'lead_code';

                    $query->where(function ($query) use ($codeColumn, $like): void {
                        $query->where('name', 'like', $like)
                            ->orWhere('email', 'like', $like)
                            ->orWhere('phone', 'like', $like)
                            ->orWhere($codeColumn, 'like', $like);
                    });
                }

                if ($selectedId) {
                    $search === ''
                        ? $query->whereKey($selectedId)
                        : $query->orWhere($query->getModel()->getQualifiedKeyName(), $selectedId);
                }
            });
        }

        return $query
            ->latest()
            ->limit(20)
            ->get($relatedEntity === 'customer'
                ? ['id', 'customer_code', 'name', 'email', 'phone']
                : ['id', 'lead_code', 'name', 'email', 'phone'])
            ->map(fn (CrmLead|CrmCustomer $record): array => $this->relatedRecordOption($relatedEntity, $record))
            ->values()
            ->all();
    }

    private function relatedRecordOption(string $relatedEntity, CrmLead|CrmCustomer $record): array
    {
        $code = $relatedEntity === 'customer' ? $record->customer_code : $record->lead_code;
        $fallbackLabel = $relatedEntity === 'customer' ? 'Untitled Customer' : 'Untitled Lead';

        return [
            'value' => $record->id,
            'label' => trim($record->name ?: $fallbackLabel),
            'description' => $record->email ?: $record->phone,
        ];
    }

    private function settingOptionValues($settingOptions, string $group, ?User $user = null): array
    {
        $values = collect($settingOptions->get($group, []))
            ->filter(fn (SettingOption $option): bool => filled($option->key))
            ->map(fn (SettingOption $option): array => [
                'id' => $option->id,
                'key' => $option->key,
                'value' => $option->key,
                'name' => $option->name,
                'label' => $option->name,
                'color' => $option->color,
                'icon' => $option->icon,
                'is_default' => $option->is_default,
                'metadata' => $option->metadata ?? [],
            ])
            ->values();

        if ($group !== 'tags') {
            return $values->all();
        }

        $existing = $values
            ->flatMap(fn (array $option): array => array_filter([
                strtolower((string) $option['key']),
                strtolower((string) $option['name']),
            ]))
            ->all();

        return $values
            ->merge($this->leadTagValues($existing, $user))
            ->values()
            ->all();
    }

    private function leadTagValues(array $except = [], ?User $user = null): array
    {
        $query = CrmLead::query();
        $this->access->scopeToVisibleRecords($query, 'leads', $user);

        return $query
            ->whereNotNull('tags')
            ->pluck('tags')
            ->flatMap(fn (mixed $tags): array => $this->normalizeLeadTags($tags))
            ->map(fn (mixed $tag): string => trim((string) $tag))
            ->filter()
            ->unique(fn (string $tag): string => strtolower($tag))
            ->reject(fn (string $tag): bool => in_array(strtolower($tag), $except, true))
            ->sort()
            ->map(fn (string $tag): array => [
                'key' => $tag,
                'value' => $tag,
                'name' => str($tag)->headline()->toString(),
                'label' => str($tag)->headline()->toString(),
            ])
            ->values()
            ->all();
    }

    private function normalizeLeadTags(mixed $tags): array
    {
        if (is_array($tags)) {
            return array_values($tags);
        }

        if (is_string($tags)) {
            $decoded = json_decode($tags, true);

            if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
                return array_values($decoded);
            }

            return collect(explode(',', $tags))
                ->map(fn (string $tag): string => trim($tag))
                ->filter()
                ->values()
                ->all();
        }

        return [];
    }

    private function pipelineStageValues($pipelineStages, string $entityType): array
    {
        return collect($pipelineStages->get($entityType, []))
            ->pluck('key')
            ->filter()
            ->values()
            ->all();
    }

    private function enabledModules(): array
    {
        return app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE);
    }

    private function optionalCustomerSections(array $enabledModules): array
    {
        return collect(config('crm.customer_profile.optional_sections', []))
            ->map(fn (array $section, string $key): array => $this->optionalCustomerSection($key, $section, $enabledModules))
            ->all();
    }

    private function optionalCustomerSection(string $key, array $section, array $enabledModules): array
    {
        $modules = collect($section['modules'] ?? [])
            ->filter()
            ->values();

        $enabled = $modules->isEmpty() || $modules
            ->intersect($enabledModules)
            ->isNotEmpty();

        return [
            'key' => $key,
            'enabled' => $enabled,
            'title' => $section['title'] ?? str($key)->headline()->toString(),
            'modules' => $modules->all(),
            'customer_types' => array_values((array) ($section['customer_types'] ?? [])),
            'fields' => collect($section['fields'] ?? [])
                ->map(fn (array|string $field): ?array => $this->optionalCustomerField($field))
                ->filter()
                ->values()
                ->all(),
        ];
    }

    private function optionalCustomerField(array|string $field): ?array
    {
        $field = is_string($field) ? ['name' => $field] : $field;
        $name = (string) ($field['name'] ?? '');

        if ($name === '') {
            return null;
        }

        return [
            'name' => $name,
            'label' => $field['label'] ?? str($name)->headline()->toString(),
            'type' => $field['type'] ?? $this->defaultFieldType($name),
            'storage' => $field['storage'] ?? 'custom_fields',
            'required' => (bool) ($field['required'] ?? false),
            'placeholder' => $field['placeholder'] ?? null,
            'options' => array_values((array) ($field['options'] ?? [])),
        ];
    }

    private function defaultFieldType(string $name): string
    {
        if (str($name)->endsWith(['_date', '_at'])) {
            return 'date';
        }

        return 'text';
    }
}
