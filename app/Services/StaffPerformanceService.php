<?php

namespace App\Services;

use App\Models\InstalledPackage;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Query\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class StaffPerformanceService
{
    private array $tableAvailability = [];

    public function report(array $filters, ?User $viewer): array
    {
        $staff = User::query()
            ->select(['id', 'name', 'email', 'photo', 'status', 'last_login_at'])
            ->where('user_type', 'admin')
            ->when($filters['staff_id'] ?? null, fn ($query, $staffId) => $query->whereKey($staffId))
            ->when(filled($filters['search'] ?? null), function ($query) use ($filters): void {
                $search = trim((string) $filters['search']);
                $query->where(fn ($query) => $query
                    ->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%"));
            })
            ->get();
        $staffIds = $staff->pluck('id')->map(fn ($id): int => (int) $id)->all();
        $range = $this->resolveDateRange($filters);
        $enabledModules = $this->enabledModules();

        $customers = $this->assignedCounts('customers', $staffIds, $range);
        $orders = $this->orderMetrics($staffIds, $range);
        $sales = $this->salesMetrics($staffIds, $range);
        $activities = $this->activityMetrics($staffIds, $range);
        $crm = $this->moduleEnabled($enabledModules, 'crm', 'crm_leads')
            ? $this->crmMetrics($staffIds, $range)
            : collect();
        $tasks = $this->moduleEnabled($enabledModules, 'task-management', 'task_management_tasks')
            ? $this->taskMetrics($staffIds, $range)
            : collect();
        $tickets = $this->moduleEnabled($enabledModules, 'support-tickets', 'support_tickets')
            ? $this->ticketMetrics($staffIds, $range)
            : collect();
        $conversations = $this->moduleEnabled($enabledModules, 'conversations', 'conversations')
            ? $this->conversationMetrics($staffIds, $range)
            : collect();
        $attendance = $this->moduleEnabled($enabledModules, 'hrm', 'hrm_attendances')
            && $this->tableExists('hrm_employees')
            ? $this->attendanceMetrics($staffIds, $range)
            : collect();

        $rows = $staff->map(function (User $user) use ($customers, $orders, $sales, $activities, $crm, $tasks, $tickets, $conversations, $attendance): array {
            $id = (int) $user->id;

            return [
                'id' => $id,
                'name' => $user->name,
                'email' => $user->email,
                'photo_url' => $user->photo_url,
                'status' => $user->status,
                'last_login_at' => $user->last_login_at?->toISOString(),
                'customers' => (int) ($customers->get($id)->total ?? 0),
                'orders' => (int) ($orders->get($id)->total ?? 0),
                'completed_orders' => (int) ($orders->get($id)->completed ?? 0),
                'order_value' => round((float) ($orders->get($id)->order_value ?? 0), 2),
                'proposals' => [
                    'assigned' => (int) ($sales->get($id)->proposals ?? 0),
                    'accepted' => (int) ($sales->get($id)->accepted_proposals ?? 0),
                ],
                'quotations' => [
                    'assigned' => (int) ($sales->get($id)->quotations ?? 0),
                    'converted' => (int) ($sales->get($id)->converted_quotations ?? 0),
                ],
                'activity' => (int) ($activities->get($id)->total ?? 0),
                'crm' => $crm->has($id) ? [
                    'assigned' => (int) $crm->get($id)->total,
                    'converted' => (int) $crm->get($id)->converted,
                    'open' => (int) $crm->get($id)->open,
                ] : null,
                'tasks' => $tasks->has($id) ? [
                    'assigned' => (int) $tasks->get($id)->total,
                    'completed' => (int) $tasks->get($id)->completed,
                    'overdue' => (int) $tasks->get($id)->overdue,
                ] : null,
                'tickets' => $tickets->has($id) ? [
                    'assigned' => (int) $tickets->get($id)->total,
                    'resolved' => (int) $tickets->get($id)->resolved,
                    'open' => (int) $tickets->get($id)->open,
                ] : null,
                'conversations' => $conversations->has($id) ? [
                    'assigned' => (int) $conversations->get($id)->total,
                    'closed' => (int) $conversations->get($id)->closed,
                    'open' => (int) $conversations->get($id)->open,
                ] : null,
                'attendance' => $attendance->has($id) ? [
                    'employee_id' => (int) $attendance->get($id)->employee_id,
                    'recorded_days' => (int) $attendance->get($id)->recorded_days,
                    'present_days' => (int) $attendance->get($id)->present_days,
                ] : null,
            ];
        });

        $rows = $this->sortRows($rows, $filters);
        $page = max(1, (int) ($filters['page'] ?? 1));
        $perPage = (int) ($filters['per_page'] ?? 20);
        $pageRows = $rows->forPage($page, $perPage)->values();
        $pageStaff = $staff->whereIn('id', $pageRows->pluck('id')->all());
        $pageStaff->load('roles:id,name');
        $rolesByStaff = $pageStaff->mapWithKeys(fn (User $user): array => [
            $user->id => $user->roles->pluck('name')->values()->all(),
        ]);
        $paginator = new LengthAwarePaginator(
            $pageRows->map(fn (array $row): array => [
                ...$row,
                'roles' => $rolesByStaff->get($row['id'], []),
            ]),
            $rows->count(),
            $perPage,
            $page,
            ['path' => LengthAwarePaginator::resolveCurrentPath()]
        );

        return [
            'items' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
                'period' => $range ? [
                    'from' => TimezoneDateTime::forDisplay($range[0], business_timezone())->toDateString(),
                    'to' => TimezoneDateTime::forDisplay($range[1], business_timezone())->toDateString(),
                ] : null,
            ],
            'summary' => [
                'staff' => $rows->count(),
                'active_staff' => $staff->where('status', 'active')->count(),
                'customers' => (int) $rows->sum('customers'),
                'orders' => (int) $rows->sum('orders'),
                'order_value' => round((float) $rows->sum('order_value'), 2),
                'completed_tasks' => (int) $rows->sum(fn (array $row): int => (int) data_get($row, 'tasks.completed', 0)),
                'resolved_tickets' => (int) $rows->sum(fn (array $row): int => (int) data_get($row, 'tickets.resolved', 0)),
            ],
            'areas' => $this->availableAreas($enabledModules, $viewer),
        ];
    }

    public function staffProfile(User $staff, array $filters, ?User $viewer): array
    {
        $report = $this->report([
            ...$filters,
            'staff_id' => $staff->id,
            'page' => 1,
            'per_page' => 10,
            'sort_by' => 'name',
            'sort_direction' => 'asc',
        ], $viewer);

        return [
            'item' => $report['items'][0] ?? null,
            'period' => $report['meta']['period'],
            'areas' => $report['areas'],
        ];
    }

    private function assignedCounts(string $table, array $staffIds, ?array $range): Collection
    {
        if (! $this->tableExists($table) || $staffIds === []) {
            return collect();
        }

        $query = DB::table($table)
            ->select('assigned_to')
            ->selectRaw('COUNT(*) as total')
            ->whereIn('assigned_to', $staffIds)
            ->whereNull('deleted_at');
        $this->applyRange($query, $range);

        return $query->groupBy('assigned_to')->get()->keyBy('assigned_to');
    }

    private function orderMetrics(array $staffIds, ?array $range): Collection
    {
        if (! $this->tableExists('ecommerce_orders') || $staffIds === []) {
            return collect();
        }

        $query = DB::table('ecommerce_orders')
            ->select('assigned_to')
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN order_status = 'completed' THEN 1 ELSE 0 END) as completed")
            ->selectRaw("COALESCE(SUM(CASE WHEN order_status <> 'cancelled' THEN grand_total ELSE 0 END), 0) as order_value")
            ->whereIn('assigned_to', $staffIds);
        $this->applyRange($query, $range);

        return $query->groupBy('assigned_to')->get()->keyBy('assigned_to');
    }

    private function salesMetrics(array $staffIds, ?array $range): Collection
    {
        if (! $this->tableExists('sales_documents') || $staffIds === []) {
            return collect();
        }

        $query = DB::table('sales_documents')
            ->select('assigned_to')
            ->selectRaw("SUM(CASE WHEN document_type = 'proposal' THEN 1 ELSE 0 END) as proposals")
            ->selectRaw("SUM(CASE WHEN document_type = 'proposal' AND status IN ('accepted', 'converted') THEN 1 ELSE 0 END) as accepted_proposals")
            ->selectRaw("SUM(CASE WHEN document_type = 'quotation' THEN 1 ELSE 0 END) as quotations")
            ->selectRaw("SUM(CASE WHEN document_type = 'quotation' AND status = 'converted' THEN 1 ELSE 0 END) as converted_quotations")
            ->whereIn('assigned_to', $staffIds)
            ->whereNotIn('status', ['cancelled', 'superseded'])
            ->whereNull('deleted_at');
        $this->applyRange($query, $range);

        return $query->groupBy('assigned_to')->get()->keyBy('assigned_to');
    }

    private function activityMetrics(array $staffIds, ?array $range): Collection
    {
        if (! $this->tableExists('activity_timelines') || $staffIds === []) {
            return collect();
        }

        $query = DB::table('activity_timelines')
            ->select('user_id')
            ->selectRaw('COUNT(*) as total')
            ->whereIn('user_id', $staffIds);
        $this->applyRange($query, $range);

        return $query->groupBy('user_id')->get()->keyBy('user_id');
    }

    private function crmMetrics(array $staffIds, ?array $range): Collection
    {
        $query = DB::table('crm_leads')
            ->select('assigned_to')
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN converted_at IS NOT NULL OR status IN ('converted', 'won') THEN 1 ELSE 0 END) as converted")
            ->selectRaw("SUM(CASE WHEN converted_at IS NULL AND lost_at IS NULL AND status NOT IN ('converted', 'won', 'lost') THEN 1 ELSE 0 END) as open")
            ->whereIn('assigned_to', $staffIds)
            ->whereNull('deleted_at');
        $this->applyRange($query, $range);

        return $query->groupBy('assigned_to')->get()->keyBy('assigned_to');
    }

    private function taskMetrics(array $staffIds, ?array $range): Collection
    {
        $assignments = DB::table('task_management_tasks')
            ->selectRaw('id as task_id, assigned_to as staff_id')
            ->whereIn('assigned_to', $staffIds);

        if ($this->tableExists('task_management_task_assignees')) {
            $assignments->union(DB::table('task_management_task_assignees')
                ->selectRaw('task_id, user_id as staff_id')
                ->whereIn('user_id', $staffIds));
        }

        $query = DB::query()
            ->fromSub($assignments, 'assignments')
            ->join('task_management_tasks', 'task_management_tasks.id', '=', 'assignments.task_id')
            ->select('assignments.staff_id')
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed")
            ->selectRaw("SUM(CASE WHEN deadline_at < ? AND status NOT IN ('completed', 'cancelled') THEN 1 ELSE 0 END) as overdue", [now()])
            ->whereNull('task_management_tasks.parent_id')
            ->whereNull('task_management_tasks.deleted_at');
        $this->applyRange($query, $range, 'task_management_tasks.created_at');

        return $query->groupBy('assignments.staff_id')->get()->keyBy('staff_id');
    }

    private function ticketMetrics(array $staffIds, ?array $range): Collection
    {
        $query = DB::table('support_tickets')
            ->select('assigned_to')
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as resolved")
            ->selectRaw("SUM(CASE WHEN status IN ('open', 'in_progress', 'pending') THEN 1 ELSE 0 END) as open")
            ->whereIn('assigned_to', $staffIds)
            ->whereNull('deleted_at');
        $this->applyRange($query, $range);

        return $query->groupBy('assigned_to')->get()->keyBy('assigned_to');
    }

    private function conversationMetrics(array $staffIds, ?array $range): Collection
    {
        $query = DB::table('conversations')
            ->select('assigned_to')
            ->selectRaw('COUNT(*) as total')
            ->selectRaw("SUM(CASE WHEN status IN ('closed', 'resolved') THEN 1 ELSE 0 END) as closed")
            ->selectRaw("SUM(CASE WHEN status IN ('open', 'pending') THEN 1 ELSE 0 END) as open")
            ->whereIn('assigned_to', $staffIds);
        $this->applyRange($query, $range);

        return $query->groupBy('assigned_to')->get()->keyBy('assigned_to');
    }

    private function attendanceMetrics(array $staffIds, ?array $range): Collection
    {
        $query = DB::table('hrm_attendances')
            ->join('hrm_employees', 'hrm_employees.id', '=', 'hrm_attendances.employee_id')
            ->select('hrm_employees.user_id')
            ->selectRaw('MIN(hrm_employees.id) as employee_id')
            ->selectRaw('COUNT(*) as recorded_days')
            ->selectRaw("SUM(CASE WHEN hrm_attendances.status IN ('present', 'late', 'half_day') THEN 1 ELSE 0 END) as present_days")
            ->whereIn('hrm_employees.user_id', $staffIds);

        if ($range) {
            $query->whereBetween('hrm_attendances.date', [
                TimezoneDateTime::forDisplay($range[0], business_timezone())->toDateString(),
                TimezoneDateTime::forDisplay($range[1], business_timezone())->toDateString(),
            ]);
        }

        return $query->groupBy('hrm_employees.user_id')->get()->keyBy('user_id');
    }

    private function sortRows(Collection $rows, array $filters): Collection
    {
        $sortBy = (string) ($filters['sort_by'] ?? 'order_value');
        $descending = (string) ($filters['sort_direction'] ?? 'desc') === 'desc';
        $value = fn (array $row) => match ($sortBy) {
            'crm_converted' => (int) data_get($row, 'crm.converted', 0),
            'tasks_completed' => (int) data_get($row, 'tasks.completed', 0),
            'tickets_resolved' => (int) data_get($row, 'tickets.resolved', 0),
            'conversations_closed' => (int) data_get($row, 'conversations.closed', 0),
            'name' => str($row['name'])->lower()->toString(),
            default => $row[$sortBy] ?? 0,
        };

        return $rows->sortBy($value, SORT_REGULAR, $descending)->values();
    }

    private function availableAreas(array $enabledModules, ?User $viewer): array
    {
        $isSuperAdmin = $viewer?->isSuperAdmin() === true;
        $permissionKeys = $isSuperAdmin || ! $viewer
            ? []
            : array_fill_keys($viewer->getPermissionKeys(), true);
        $can = fn (string $permission): bool => $isSuperAdmin || isset($permissionKeys[$permission]);
        $areas = [
            ['key' => 'customers', 'label' => 'Customers', 'enabled' => $this->tableExists('customers'), 'url' => '/admin/customers', 'can_view' => $can('customers')],
            ['key' => 'orders', 'label' => 'Orders', 'enabled' => $this->tableExists('ecommerce_orders'), 'url' => '/admin/ecommerce/orders', 'can_view' => $can('ecommerce-orders')],
            ['key' => 'proposals', 'label' => 'Proposals', 'enabled' => $this->tableExists('sales_documents'), 'url' => '/admin/proposals', 'can_view' => $can('proposals')],
            ['key' => 'quotations', 'label' => 'Quotations', 'enabled' => $this->tableExists('sales_documents'), 'url' => '/admin/quotations', 'can_view' => $can('quotations')],
            ['key' => 'activity', 'label' => 'Activity Logs', 'enabled' => $this->tableExists('activity_timelines'), 'url' => '/admin/activity-logs', 'can_view' => $can('activity-logs')],
        ];
        $optional = [
            ['slug' => 'crm', 'table' => 'crm_leads', 'key' => 'crm', 'label' => 'Lead Performance', 'url' => '/admin/crm/reports/staff-performance', 'permission' => 'crm-reports'],
            ['slug' => 'task-management', 'table' => 'task_management_tasks', 'key' => 'tasks', 'label' => 'Task Performance', 'url' => '/admin/task-management/reports', 'permission' => 'task-management-reports'],
            ['slug' => 'support-tickets', 'table' => 'support_tickets', 'key' => 'tickets', 'label' => 'Support Performance', 'url' => '/admin/support-tickets/tickets', 'permission' => 'support-tickets-list'],
            ['slug' => 'conversations', 'table' => 'conversations', 'key' => 'conversations', 'label' => 'Conversation Performance', 'url' => '/admin/conversations/reports', 'permission' => 'conversations-reports'],
            ['slug' => 'hrm', 'table' => 'hrm_attendances', 'key' => 'attendance', 'label' => 'HRM Attendance', 'url' => '/admin/hrm/reports', 'permission' => 'hrm-reports'],
        ];

        foreach ($optional as $area) {
            $areas[] = [
                'key' => $area['key'],
                'label' => $area['label'],
                'enabled' => $this->moduleEnabled($enabledModules, $area['slug'], $area['table']),
                'url' => $area['url'],
                'can_view' => $can($area['permission']),
            ];
        }

        return array_values(array_filter($areas, fn (array $area): bool => $area['enabled']));
    }

    private function enabledModules(): array
    {
        if (! $this->tableExists('installed_packages')) {
            return [];
        }

        return app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE);
    }

    private function moduleEnabled(array $enabledModules, string $slug, string $table): bool
    {
        return in_array($slug, $enabledModules, true) && $this->tableExists($table);
    }

    private function tableExists(string $table): bool
    {
        return $this->tableAvailability[$table] ??= Schema::hasTable($table);
    }

    private function applyRange(Builder $query, ?array $range, string $column = 'created_at'): void
    {
        if ($range) {
            $query->whereBetween($column, $range);
        }
    }

    private function resolveDateRange(array $filters): ?array
    {
        return TimezoneDateTime::reportRange($filters, business_timezone());
    }
}
