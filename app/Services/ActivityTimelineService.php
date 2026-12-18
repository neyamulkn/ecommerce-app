<?php

namespace App\Services;

use App\Models\ActivityTimeline;
use App\Models\User;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use InvalidArgumentException;

class ActivityTimelineService
{
    public const RETENTION_DAYS = 30;

    private const RETENTION_CACHE_KEY = 'activity_logs.retention.last_pruned_at';

    private const RETENTION_LOCK_KEY = 'activity_logs.retention.prune_lock';

    public function record(
        string $eventKey,
        ?Model $subject = null,
        ?string $subjectType = null,
        ?string $moduleKey = null,
        ?string $title = null,
        ?string $description = null,
        ?int $userId = null,
        string $group = 'general',
        string $type = 'event',
        ?string $key = null,
        array $data = [],
        ?array $oldValues = null,
        ?array $newValues = null,
        ?string $icon = null,
        ?string $color = null,
        string $visibility = ActivityTimeline::VISIBILITY_INTERNAL,
        ?int $applicantId = null,
        ?string $ipAddress = null,
        ?string $userAgent = null,
        ?string $actorType = null,
        ?string $actorName = null,
        ?string $actorRole = null,
        ?string $requestId = null,
        string $severity = ActivityTimeline::SEVERITY_INFO,
        ?bool $isAuditEvent = null,
    ): ActivityTimeline {
        $moduleKey ??= str($eventKey)->before('.')->toString();
        $title ??= str($eventKey)->after('.')->replace(['_', '.'], ' ')->headline()->toString();

        if (blank($moduleKey) || blank($eventKey) || blank($title)) {
            throw new InvalidArgumentException('Activity module, event key, and title are required.');
        }

        $actor = $this->actorSnapshot($userId, $visibility, $actorType, $actorName, $actorRole);
        $isAuditEvent ??= $group !== 'note' && ! str_contains($type, 'note');

        return ActivityTimeline::query()->create([
            'module_key' => $moduleKey,
            'subject_type' => $subjectType ?? $subject?->getMorphClass(),
            'subject_id' => $subject?->getKey(),
            'applicant_id' => $applicantId,
            'user_id' => $userId,
            'actor_type' => $actor['type'],
            'actor_name' => $actor['name'],
            'actor_role' => $actor['role'],
            'request_id' => $requestId ?? $this->requestId(),
            'severity' => $severity,
            'is_audit_event' => $isAuditEvent,
            'group' => $group,
            'type' => $type,
            'key' => $key,
            'event_key' => $eventKey,
            'title' => $title,
            'description' => $description,
            'data' => $data,
            'old_values' => $oldValues,
            'new_values' => $newValues,
            'icon' => $icon,
            'color' => $color,
            'visibility' => $visibility,
            'ip_address' => $ipAddress ?? $this->requestIpAddress(),
            'user_agent' => $userAgent ?? $this->requestUserAgent(),
        ]);
    }

    public function paginate(array $filters): LengthAwarePaginator
    {
        return $this->filteredQuery($filters)
            ->with(['user.roles:id,name'])
            ->latest('created_at')
            ->latest('id')
            ->paginate((int) ($filters['per_page'] ?? 20));
    }

    public function pruneExpired(): int
    {
        // Retention pruning is the controlled system-level exception to the
        // per-record deletion guard on immutable audit events.
        $deleted = ActivityTimeline::query()
            ->where('created_at', '<', now()->subDays(self::RETENTION_DAYS))
            ->delete();

        Cache::put(self::RETENTION_CACHE_KEY, now()->toIso8601String(), now()->addDay());

        return $deleted;
    }

    public function pruneExpiredIfDue(): int
    {
        if (Cache::has(self::RETENTION_CACHE_KEY)) {
            return 0;
        }

        $lock = Cache::lock(self::RETENTION_LOCK_KEY, 30);

        if (! $lock->get()) {
            return 0;
        }

        try {
            return Cache::has(self::RETENTION_CACHE_KEY) ? 0 : $this->pruneExpired();
        } finally {
            $lock->release();
        }
    }

    public function stats(): array
    {
        $today = TimezoneDateTime::startOfDay();
        $stats = ActivityTimeline::query()
            ->selectRaw('COUNT(*) as total_count')
            ->selectRaw('SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as today_count', [$today])
            ->selectRaw("SUM(CASE WHEN severity IN ('warning', 'critical') OR type LIKE '%failed%' OR type LIKE '%alert%' OR event_key LIKE '%failed%' OR event_key LIKE '%alert%' THEN 1 ELSE 0 END) as alert_count")
            ->selectRaw('COUNT(DISTINCT user_id) as active_user_count')
            ->first();

        return [
            'total' => (int) ($stats?->total_count ?? 0),
            'today' => (int) ($stats?->today_count ?? 0),
            'alerts' => (int) ($stats?->alert_count ?? 0),
            'active_users' => (int) ($stats?->active_user_count ?? 0),
        ];
    }

    public function options(): array
    {
        $modules = ActivityTimeline::query()->whereNotNull('module_key')->distinct()->orderBy('module_key')->pluck('module_key');
        $types = ActivityTimeline::query()->whereNotNull('type')->distinct()->orderBy('type')->pluck('type');
        $users = User::query()
            ->whereIn('id', ActivityTimeline::query()->select('user_id')->whereNotNull('user_id')->distinct())
            ->orderBy('name')
            ->get(['id', 'name']);

        return [
            'modules' => $modules->values(),
            'types' => $types->values(),
            'users' => $users->map(fn (User $user): array => ['value' => $user->id, 'label' => $user->name])->values(),
        ];
    }

    public function exportQuery(array $filters): Builder
    {
        return $this->filteredQuery($filters)
            ->with('user:id,name');
    }

    private function filteredQuery(array $filters): Builder
    {
        return ActivityTimeline::query()
            ->when($filters['search'] ?? null, function (Builder $query, string $search): void {
                $query->where(function (Builder $query) use ($search): void {
                    $query->where('title', 'like', "%{$search}%")
                        ->orWhere('description', 'like', "%{$search}%")
                        ->orWhere('event_key', 'like', "%{$search}%")
                        ->orWhere('module_key', 'like', "%{$search}%")
                        ->orWhere('actor_name', 'like', "%{$search}%")
                        ->orWhere('actor_role', 'like', "%{$search}%")
                        ->orWhere('request_id', 'like', "%{$search}%")
                        ->orWhere('ip_address', 'like', "%{$search}%")
                        ->orWhereHas('user', fn (Builder $userQuery) => $userQuery->where('name', 'like', "%{$search}%"));
                });
            })
            ->when($filters['module_key'] ?? null, fn (Builder $query, string $moduleKey) => $query->where('module_key', $moduleKey))
            ->when($filters['type'] ?? null, fn (Builder $query, string $type) => $query->where('type', $type))
            ->when($filters['severity'] ?? null, fn (Builder $query, string $severity) => $query->where('severity', $severity))
            ->when($filters['user_id'] ?? null, fn (Builder $query, int $userId) => $query->where('user_id', $userId))
            ->when($filters['date_from'] ?? null, fn (Builder $query, string $date) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn (Builder $query, string $date) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($date)));
    }

    private function requestIpAddress(): ?string
    {
        if (! app()->bound('request')) {
            return null;
        }

        $request = request();

        return app()->runningInConsole() && ! $request->attributes->has('audit_request_id') ? null : $request->ip();
    }

    private function requestUserAgent(): ?string
    {
        if (! app()->bound('request')) {
            return null;
        }

        $request = request();
        if (app()->runningInConsole() && ! $request->attributes->has('audit_request_id')) {
            return null;
        }

        $userAgent = $request->userAgent();

        return $userAgent ? str($userAgent)->limit(1000, '')->toString() : null;
    }

    private function requestId(): ?string
    {
        if (! app()->bound('request')) {
            return null;
        }

        $request = request();
        $requestId = $request->attributes->get('audit_request_id');

        if (app()->runningInConsole() && ! $requestId) {
            return null;
        }

        if (! $requestId) {
            $headerRequestId = trim((string) $request->header('X-Request-ID'));
            $requestId = Str::isUuid($headerRequestId) ? $headerRequestId : (string) Str::uuid();
            $request->attributes->set('audit_request_id', $requestId);
        }

        return $requestId;
    }

    private function actorSnapshot(
        ?int $userId,
        string $visibility,
        ?string $actorType,
        ?string $actorName,
        ?string $actorRole,
    ): array {
        if ($userId) {
            $authenticatedUser = app()->bound('request') ? request()->user() : auth()->user();
            $user = $authenticatedUser?->id === $userId
                ? $authenticatedUser->loadMissing('roles:id,name')
                : User::query()->with('roles:id,name')->find($userId);

            return [
                'type' => $actorType ?? ActivityTimeline::ACTOR_USER,
                'name' => $actorName ?? $user?->name ?? 'Deleted user',
                'role' => $actorRole ?? $user?->roles->pluck('name')->implode(', '),
            ];
        }

        $customerVisible = $visibility === ActivityTimeline::VISIBILITY_CUSTOMER;

        return [
            'type' => $actorType ?? ($customerVisible ? ActivityTimeline::ACTOR_CUSTOMER : ActivityTimeline::ACTOR_SYSTEM),
            'name' => $actorName ?? ($customerVisible ? 'Customer' : 'System'),
            'role' => $actorRole,
        ];
    }
}
