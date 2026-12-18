<?php

namespace Modules\MultiVendor\Services;

use App\Models\User;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerLedgerEntry;
use Modules\MultiVendor\Models\SellerPayout;
use Modules\MultiVendor\Models\SellerPayoutMethod;

class SellerFinanceService
{
    public function __construct(
        private readonly SellerBalanceService $balances,
        private readonly SellerPortalSettings $settings,
    ) {}

    public function summary(Seller $seller): array
    {
        return [
            ...$this->balances->summary($seller),
            'minimum_payout_amount' => $this->settings->minimumPayoutAmount(),
        ];
    }

    public function transactions(Seller $seller, array $filters): CursorPaginator
    {
        return SellerLedgerEntry::query()
            ->select([
                'id', 'seller_id', 'seller_order_id', 'payout_id', 'entry_type', 'direction',
                'currency', 'amount', 'gross_amount', 'commission_amount', 'description',
                'available_at', 'occurred_at',
            ])
            ->with(['sellerOrder:id,seller_order_number', 'payout:id,payout_number'])
            ->where('seller_id', $seller->id)
            ->when(filled($filters['entry_type'] ?? null), fn ($query) => $query->where('entry_type', $filters['entry_type']))
            ->when(filled($filters['date_from'] ?? null), fn ($query) => $query->where('occurred_at', '>=', $filters['date_from'].' 00:00:00'))
            ->when(filled($filters['date_to'] ?? null), fn ($query) => $query->where('occurred_at', '<=', $filters['date_to'].' 23:59:59'))
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function payouts(Seller $seller, array $filters): CursorPaginator
    {
        return SellerPayout::query()
            ->select([
                'id', 'seller_id', 'payout_method_id', 'payout_number', 'currency', 'amount',
                'status', 'payment_reference', 'seller_note', 'admin_note', 'requested_at',
                'processed_at', 'paid_at',
            ])
            ->with('payoutMethod:id,seller_id,method_type,label,account_name,details,is_default,is_active')
            ->where('seller_id', $seller->id)
            ->when(filled($filters['status'] ?? null), fn ($query) => $query->where('status', $filters['status']))
            ->orderByDesc('id')
            ->cursorPaginate(min(50, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function methods(Seller $seller)
    {
        return SellerPayoutMethod::query()
            ->where('seller_id', $seller->id)
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->get();
    }

    public function saveMethod(Seller $seller, array $data, ?SellerPayoutMethod $method = null): SellerPayoutMethod
    {
        if ($method) {
            $this->ownedMethod($seller, $method);
        }

        return DB::transaction(function () use ($seller, $data, $method): SellerPayoutMethod {
            if ($data['is_default']) {
                SellerPayoutMethod::query()->where('seller_id', $seller->id)->update(['is_default' => false]);
            }

            $method ??= new SellerPayoutMethod(['seller_id' => $seller->id]);
            $method->fill([
                'method_type' => $data['method_type'],
                'label' => trim($data['label']),
                'account_name' => trim($data['account_name']),
                'details' => $data['details'],
                'is_default' => $data['is_default'],
                'is_active' => true,
            ])->save();

            if (! SellerPayoutMethod::query()->where('seller_id', $seller->id)->where('is_default', true)->exists()) {
                $method->update(['is_default' => true]);
            }

            return $method->refresh();
        });
    }

    public function deleteMethod(Seller $seller, SellerPayoutMethod $method): void
    {
        $this->ownedMethod($seller, $method);
        if ($method->payouts()->exists()) {
            $method->update(['is_active' => false, 'is_default' => false]);
        } else {
            $method->delete();
        }

        $hasDefault = SellerPayoutMethod::query()
            ->where('seller_id', $seller->id)
            ->where('is_active', true)
            ->where('is_default', true)
            ->exists();
        if (! $hasDefault) {
            SellerPayoutMethod::query()
                ->where('seller_id', $seller->id)
                ->where('is_active', true)
                ->oldest('id')
                ->first()
                ?->update(['is_default' => true]);
        }
    }

    public function requestPayout(Seller $seller, array $data, User $user): SellerPayout
    {
        return DB::transaction(function () use ($seller, $data, $user): SellerPayout {
            Seller::query()->whereKey($seller->id)->lockForUpdate()->firstOrFail();
            $method = SellerPayoutMethod::query()
                ->where('seller_id', $seller->id)
                ->where('is_active', true)
                ->findOrFail($data['payout_method_id']);
            $amount = round((float) $data['amount'], 2);
            $minimum = $this->settings->minimumPayoutAmount();
            if ($amount < $minimum) {
                throw ValidationException::withMessages([
                    'amount' => 'Minimum payout amount is '.number_format($minimum, 2).'.',
                ]);
            }

            $summary = $this->balances->summary($seller);
            if ($amount > $summary['available_balance']) {
                throw ValidationException::withMessages(['amount' => 'The requested amount exceeds the available balance.']);
            }

            return SellerPayout::query()->create([
                'seller_id' => $seller->id,
                'payout_method_id' => $method->id,
                'payout_number' => $this->payoutNumber(),
                'currency' => $summary['currency'],
                'amount' => $amount,
                'status' => 'requested',
                'seller_note' => filled($data['note'] ?? null) ? trim($data['note']) : null,
                'requested_by' => $user->id,
                'requested_at' => now(),
            ])->load('payoutMethod');
        });
    }

    public function cancelPayout(Seller $seller, SellerPayout $payout): SellerPayout
    {
        return DB::transaction(function () use ($seller, $payout): SellerPayout {
            $locked = SellerPayout::query()->lockForUpdate()->findOrFail($payout->id);
            abort_unless((int) $locked->seller_id === (int) $seller->id, 404);
            if ($locked->status !== 'requested') {
                throw ValidationException::withMessages(['payout' => 'Only a pending payout request can be cancelled.']);
            }
            $locked->update(['status' => 'cancelled', 'processed_at' => now()]);

            return $locked->load('payoutMethod');
        });
    }

    private function ownedMethod(Seller $seller, SellerPayoutMethod $method): void
    {
        abort_unless((int) $method->seller_id === (int) $seller->id, 404);
    }

    private function payoutNumber(): string
    {
        do {
            $number = 'PAY-'.now()->format('ymd').'-'.Str::upper(Str::random(7));
        } while (SellerPayout::query()->where('payout_number', $number)->exists());

        return $number;
    }
}
