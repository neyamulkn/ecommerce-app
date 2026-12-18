<?php

namespace Modules\MultiVendor\Services;

use App\Models\Category;
use App\Models\User;
use App\Services\CurrencyService;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\SellerCommissionRule;
use Modules\MultiVendor\Models\SellerPayout;

class AdminSellerFinanceService
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly SellerLedgerService $ledger,
        private readonly SellerPayoutAccountingService $accounting,
    ) {}

    public function summary(): array
    {
        $currency = $this->currencies->defaultCode();
        $ledger = DB::table('seller_ledger_entries')
            ->where('currency', $currency)
            ->selectRaw("COALESCE(SUM(CASE WHEN entry_type = 'sale_earning' THEN gross_amount WHEN entry_type = 'return_reversal' THEN -gross_amount ELSE 0 END), 0) as gross_sales")
            ->selectRaw("COALESCE(SUM(CASE WHEN entry_type = 'sale_earning' THEN commission_amount WHEN entry_type = 'return_reversal' THEN -commission_amount ELSE 0 END), 0) as commission_earned")
            ->first();
        $payouts = SellerPayout::query()
            ->where('currency', $currency)
            ->selectRaw("COALESCE(SUM(CASE WHEN status IN ('requested','approved','processing') THEN amount ELSE 0 END), 0) as pending")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) as paid")
            ->first();

        return [
            'currency' => $currency,
            'gross_sales' => round((float) ($ledger?->gross_sales ?? 0), 2),
            'commission_earned' => round((float) ($ledger?->commission_earned ?? 0), 2),
            'pending_payouts' => round((float) ($payouts?->pending ?? 0), 2),
            'paid_payouts' => round((float) ($payouts?->paid ?? 0), 2),
        ];
    }

    public function payouts(array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return SellerPayout::query()
            ->with([
                'seller:id,display_name',
                'payoutMethod:id,seller_id,method_type,label,account_name,details,is_default,is_active',
                'financeExpense:id,expense_no',
                'financePayment:id,payment_no',
            ])
            ->when($search !== '', fn ($query) => $query->where(function ($nested) use ($search): void {
                $nested->where('payout_number', 'like', $search.'%')
                    ->orWhereHas('seller', fn ($seller) => $seller->where('display_name', 'like', '%'.$search.'%'));
            }))
            ->when(filled($filters['seller_id'] ?? null), fn ($query) => $query->where('seller_id', $filters['seller_id']))
            ->when(filled($filters['status'] ?? null), fn ($query) => $query->where('status', $filters['status']))
            ->when(filled($filters['date_from'] ?? null), fn ($query) => $query->where('requested_at', '>=', $filters['date_from'].' 00:00:00'))
            ->when(filled($filters['date_to'] ?? null), fn ($query) => $query->where('requested_at', '<=', $filters['date_to'].' 23:59:59'))
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function transition(SellerPayout $payout, array $data, User $user): SellerPayout
    {
        return DB::transaction(function () use ($payout, $data, $user): SellerPayout {
            $locked = SellerPayout::query()->lockForUpdate()->findOrFail($payout->id);
            $allowed = [
                'requested' => ['approved', 'rejected'],
                'approved' => ['processing', 'paid', 'rejected'],
                'processing' => ['paid', 'rejected'],
            ];
            if (! in_array($data['status'], $allowed[$locked->status] ?? [], true)) {
                throw ValidationException::withMessages(['status' => 'Select the next valid payout status.']);
            }

            $locked->update([
                'status' => $data['status'],
                'payment_method' => $data['status'] === 'paid' ? $data['payment_method'] : $locked->payment_method,
                'payment_reference' => $data['payment_reference'] ?? $locked->payment_reference,
                'admin_note' => filled($data['note'] ?? null) ? trim($data['note']) : $locked->admin_note,
                'processed_by' => $user->id,
                'processed_at' => now(),
                'paid_at' => $data['status'] === 'paid' ? now() : null,
            ]);
            if ($data['status'] === 'paid') {
                $this->ledger->recordPaidPayout($locked);
                $this->accounting->recordPaidPayout($locked, $data, $user);
            }

            return $locked->load(['seller:id,display_name', 'payoutMethod', 'financeExpense:id,expense_no', 'financePayment:id,payment_no']);
        });
    }

    public function rules(array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return SellerCommissionRule::query()
            ->with(['seller:id,display_name', 'category:id,name'])
            ->when($search !== '', fn ($query) => $query->where('name', 'like', '%'.$search.'%'))
            ->when(filled($filters['seller_id'] ?? null), fn ($query) => $query->where('seller_id', $filters['seller_id']))
            ->when(filled($filters['scope'] ?? null), fn ($query) => $query->where('scope', $filters['scope']))
            ->with('priceBands')
            ->orderBy('scope')
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function saveRule(array $data, ?SellerCommissionRule $rule = null): SellerCommissionRule
    {
        return DB::transaction(function () use ($data, $rule): SellerCommissionRule {
            if ($rule?->scope === 'global_default' && $data['scope'] !== 'global_default') {
                throw ValidationException::withMessages([
                    'scope' => 'Global Default scope cannot be changed.',
                ]);
            }
            $bands = collect($data['price_bands'] ?? [])->sortBy('minimum_amount')->values();
            unset($data['price_bands']);
            $data = $this->normalizeRule($data);
            $this->assertRuleDoesNotOverlap($data, $rule);

            $rule ??= new SellerCommissionRule;
            $rule->fill($data)->save();
            $rule->priceBands()->delete();
            if ($data['scope'] === 'global_price_band') {
                $rule->priceBands()->createMany($bands->map(fn (array $band): array => [
                    'minimum_amount' => $band['minimum_amount'],
                    'maximum_amount' => $band['maximum_amount'] ?? null,
                    'calculation_type' => $band['calculation_type'],
                    'percentage_rate' => in_array($band['calculation_type'], ['percentage', 'percentage_plus_fixed'], true)
                        ? $band['percentage_rate']
                        : null,
                    'fixed_amount' => in_array($band['calculation_type'], ['fixed_per_item', 'percentage_plus_fixed'], true)
                        ? $band['fixed_amount']
                        : null,
                ])->all());
            }

            return $rule->load(['seller:id,display_name', 'category:id,name', 'priceBands']);
        });
    }

    public function deleteRule(SellerCommissionRule $rule): void
    {
        if ($rule->scope === 'global_default') {
            throw ValidationException::withMessages([
                'rule' => 'Global Default cannot be removed. Set it to 0% or turn marketplace commission off.',
            ]);
        }

        $rule->delete();
    }

    private function normalizeRule(array $data): array
    {
        if (! in_array($data['scope'], ['seller', 'seller_category'], true)) {
            $data['seller_id'] = null;
        }
        if (! in_array($data['scope'], ['category', 'seller_category'], true)) {
            $data['category_id'] = null;
        }
        if ($data['scope'] === 'global_price_band') {
            $data['calculation_type'] = null;
            $data['percentage_rate'] = null;
            $data['fixed_amount'] = null;
        } elseif ($data['calculation_type'] === 'percentage') {
            $data['fixed_amount'] = null;
        } elseif ($data['calculation_type'] === 'fixed_per_item') {
            $data['percentage_rate'] = null;
        }

        return $data;
    }

    private function assertRuleDoesNotOverlap(array $data, ?SellerCommissionRule $rule): void
    {
        if (! $data['is_active']) {
            return;
        }

        $query = SellerCommissionRule::query()
            ->where('scope', $data['scope'])
            ->where('is_active', true)
            ->when($rule, fn ($builder) => $builder->whereKeyNot($rule->id));
        $data['seller_id'] === null
            ? $query->whereNull('seller_id')
            : $query->where('seller_id', $data['seller_id']);
        $data['category_id'] === null
            ? $query->whereNull('category_id')
            : $query->where('category_id', $data['category_id']);

        if (filled($data['ends_at'] ?? null)) {
            $query->where(fn ($nested) => $nested
                ->whereNull('starts_at')
                ->orWhere('starts_at', '<', $data['ends_at']));
        }
        if (filled($data['starts_at'] ?? null)) {
            $query->where(fn ($nested) => $nested
                ->whereNull('ends_at')
                ->orWhere('ends_at', '>', $data['starts_at']));
        }

        if ($query->exists()) {
            throw ValidationException::withMessages([
                'scope' => 'An active rule already covers this scope and date range.',
            ]);
        }
    }

    public function options(string $search = ''): array
    {
        return [
            'sellers' => DB::table('sellers')
                ->whereNull('deleted_at')
                ->where('status', 'active')
                ->when($search !== '', fn ($query) => $query->where('display_name', 'like', '%'.$search.'%'))
                ->orderBy('display_name')
                ->limit(50)
                ->get(['id as value', 'display_name as label']),
            'categories' => Category::query()
                ->where('module_key', 'ecommerce')
                ->when($search !== '', fn ($query) => $query->where('name', 'like', '%'.$search.'%'))
                ->orderBy('name')
                ->limit(50)
                ->get(['id as value', 'name as label']),
        ];
    }
}
