<?php

namespace Modules\CRM\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmDocument;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmNote;
use Modules\Ecommerce\Models\EcommerceOrder;

class CrmCustomerProfileService
{
    public function __construct(private readonly CrmRecordAccessService $access) {}

    public function profile(CrmCustomer $customer, ?User $user = null): array
    {
        $customer->load(['assignedStaff:id,name,email', 'portalUser:id,name,email']);

        $leadIds = $customer->leads()->pluck('id')->all();
        $leads = $customer->leads()->latest()->limit(10)->get();
        $taskQuery = $this->taskActivityQuery($customer, $leadIds);
        $tasks = $taskQuery ? $taskQuery->latest()->limit(10)->get() : collect();
        $followUps = $this->relatedActivityQuery(CrmFollowUp::class, $customer, $leadIds)->latest('follow_up_at')->limit(10)->get();
        $notes = $this->relatedActivityQuery(CrmNote::class, $customer, $leadIds)->latest('is_pinned')->latest()->limit(10)->get();
        $documents = $this->relatedActivityQuery(CrmDocument::class, $customer, $leadIds)->latest()->limit(10)->get();
        $orderQuery = $this->orderQuery($customer);
        $orders = $orderQuery ? (clone $orderQuery)->latest('created_at')->limit(10)
            ->get(['id', 'order_number', 'customer_name', 'customer_email', 'customer_phone', 'order_status', 'payment_status', 'currency', 'grand_total', 'placed_at', 'created_at'])
            : collect();
        $orderCount = $orderQuery ? (clone $orderQuery)->count() : 0;
        $orderValue = $orderQuery ? (float) (clone $orderQuery)->where('order_status', '!=', 'cancelled')->sum('grand_total') : 0.0;
        $payments = $this->payments($orderQuery);

        return [
            'customer' => $customer,
            'analytics' => [
                'lead_count' => $customer->leads()->count(),
                'task_count' => $taskQuery ? (clone $taskQuery)->count() : 0,
                'follow_up_count' => $this->relatedActivityQuery(CrmFollowUp::class, $customer, $leadIds)->count(),
                'document_count' => $this->relatedActivityQuery(CrmDocument::class, $customer, $leadIds)->count(),
                'order_count' => $orderCount,
                'payment_total' => (float) $payments->sum('amount'),
                'lifetime_value' => (float) max((float) $customer->lifetime_value, $orderValue),
                'repeat_customer' => $orderCount > 1,
            ],
            'duplicates' => $this->duplicates($customer, $user)->values(),
            'related' => [
                'leads' => $leads,
                'tasks' => $tasks,
                'follow_ups' => $followUps,
                'notes' => $notes,
                'documents' => $documents,
                'orders' => $orders,
                'payments' => $payments,
                'invoices' => $this->invoices($customer),
            ],
            'activity_timeline' => $this->timeline($customer, $leads, $tasks, $followUps, $notes),
        ];
    }

    public function duplicates(CrmCustomer $customer, ?User $user = null)
    {
        $query = CrmCustomer::query();
        $this->access->scopeToVisibleRecords($query, 'customers', $user);

        return $query
            ->whereKeyNot($customer->id)
            ->where(function ($query) use ($customer): void {
                $query
                    ->when($customer->email, fn ($query, string $email) => $query->orWhere('email', $email))
                    ->when($customer->phone, fn ($query, string $phone) => $query->orWhere('phone', $phone))
                    ->when($customer->company_name, fn ($query, string $company) => $query->orWhere('company_name', $company))
                    ->orWhere(function ($query) use ($customer): void {
                        $query->where('name', $customer->name)
                            ->when($customer->city, fn ($query, string $city) => $query->where('city', $city));
                    });
            })
            ->latest()
            ->limit(8)
            ->get(['id', 'customer_code', 'name', 'company_name', 'email', 'phone', 'status']);
    }

    private function relatedActivityQuery(string $modelClass, CrmCustomer $customer, array $leadIds): Builder
    {
        $customerTypes = [(new CrmCustomer)->getMorphClass(), CrmCustomer::class];
        $leadTypes = [(new CrmLead)->getMorphClass(), CrmLead::class];

        return $modelClass::query()
            ->where(function (Builder $query) use ($customer, $customerTypes, $leadIds, $leadTypes): void {
                $query->where(function (Builder $query) use ($customer, $customerTypes): void {
                    $query->whereIn('related_type', $customerTypes)
                        ->where('related_id', $customer->id);
                });

                if ($leadIds !== []) {
                    $query->orWhere(function (Builder $query) use ($leadIds, $leadTypes): void {
                        $query->whereIn('related_type', $leadTypes)
                            ->whereIn('related_id', $leadIds);
                    });
                }
            });
    }

    private function taskActivityQuery(CrmCustomer $customer, array $leadIds): ?Builder
    {
        $model = 'Modules\\TaskManagement\\Models\\TaskManagementTask';

        if (! class_exists($model) || ! Schema::hasTable('task_management_tasks')) {
            return null;
        }

        return $this->relatedActivityQuery($model, $customer, $leadIds);
    }

    /** Store orders placed by this customer, matched by email or phone; null when neither is on file. */
    private function orderQuery(CrmCustomer $customer): ?QueryBuilder
    {
        if (! $customer->email && ! $customer->phone) {
            return null;
        }

        return DB::table('ecommerce_orders')
            ->where(function ($query) use ($customer): void {
                $query
                    ->when($customer->email, fn ($query, string $email) => $query->orWhere('customer_email', $email))
                    ->when($customer->phone, fn ($query, string $phone) => $query->orWhere('customer_phone', $phone));
            });
    }

    /** Payments made against the invoices of those orders. */
    private function payments(?QueryBuilder $orderQuery)
    {
        if (! $orderQuery) {
            return collect();
        }

        return DB::table('payment_transactions')
            ->whereIn('invoice_id', DB::table('invoices')
                ->select('id')
                ->where('source_type', EcommerceOrder::MORPH_CLASS)
                ->whereIn('source_id', (clone $orderQuery)->select('id')))
            ->latest('paid_at')
            ->limit(10)
            ->get(['id', 'payment_no', 'invoice_id', 'module_key', 'type', 'direction', 'amount', 'method', 'status', 'paid_at']);
    }

    private function invoices(CrmCustomer $customer)
    {
        return DB::table('invoices')
            ->where('customer_id', $customer->id)
            ->latest('created_at')
            ->limit(10)
            ->get();
    }

    private function timeline(CrmCustomer $customer, ...$collections): array
    {
        $items = collect([[
            'type' => 'customer',
            'label' => 'Customer created',
            'detail' => $customer->name,
            'at' => $customer->created_at?->toISOString(),
        ]]);

        foreach ($collections as $records) {
            foreach ($records as $record) {
                $items->push([
                    'type' => class_basename($record),
                    'label' => $record->title ?? $record->subject ?? $record->channel ?? $record->follow_up_type ?? 'CRM activity',
                    'detail' => $record->status ?? $record->priority ?? null,
                    'at' => optional($record->created_at ?? $record->follow_up_at ?? $record->occurred_at)->toISOString(),
                ]);
            }
        }

        return $items
            ->filter(fn (array $item): bool => filled($item['at']))
            ->sortByDesc('at')
            ->take(15)
            ->values()
            ->all();
    }
}
