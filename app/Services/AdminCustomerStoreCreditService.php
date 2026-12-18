<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\CustomerStoreCreditAccount;
use App\Models\CustomerStoreCreditTransaction;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Str;

class AdminCustomerStoreCreditService
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly StoreCreditService $storeCredit,
        private readonly NotificationService $notifications,
    ) {}

    /** @return array{currency: string, balance: string, transactions: LengthAwarePaginator} */
    public function statement(Customer $customer, ?string $currency, int $perPage = 15): array
    {
        $currency = $this->currencies->resolveCode($currency);
        $account = CustomerStoreCreditAccount::query()
            ->where('customer_id', $customer->id)
            ->where('currency', $currency)
            ->first(['id', 'balance']);

        $transactions = CustomerStoreCreditTransaction::query()
            ->with('creator:id,name')
            ->when($account, fn ($query) => $query->where('account_id', $account->id))
            ->when(! $account, fn ($query) => $query->whereRaw('1 = 0'))
            ->latest('id')
            ->paginate(min(50, max(10, $perPage)));

        return [
            'currency' => $currency,
            'balance' => number_format((float) ($account?->balance ?? 0), 2, '.', ''),
            'transactions' => $transactions,
        ];
    }

    public function adjust(Customer $customer, array $data, User $actor): CustomerStoreCreditTransaction
    {
        $currency = $this->currencies->resolveCode($data['currency'] ?? null);
        $idempotencyKey = 'admin-store-credit:'.Str::uuid();
        $arguments = [
            $customer,
            (float) $data['amount'],
            $currency,
            $idempotencyKey,
            null,
            trim($data['note']),
        ];

        $transaction = $data['type'] === 'credit'
            ? $this->storeCredit->credit(...$arguments, createdBy: $actor->id, meta: ['source' => 'admin_adjustment'])
            : $this->storeCredit->debit(...$arguments, meta: ['source' => 'admin_adjustment'], createdBy: $actor->id);

        $this->notifyCustomer($customer, $transaction, $actor);

        return $transaction->load('creator:id,name');
    }

    private function notifyCustomer(Customer $customer, CustomerStoreCreditTransaction $transaction, User $actor): void
    {
        if (! $customer->portal_user_id) {
            return;
        }

        $verb = $transaction->type === 'credit' ? 'added to' : 'deducted from';
        $this->notifications->sendToUser(
            userId: $customer->portal_user_id,
            type: 'store_credit_adjusted',
            title: 'Store Credit updated',
            message: "{$transaction->account->currency} {$transaction->amount} was {$verb} your Store Credit.",
            notifiable: $customer,
            data: [
                'transaction_id' => $transaction->id,
                'currency' => $transaction->account->currency,
                'amount' => $transaction->amount,
                'type' => $transaction->type,
                'url' => '/account/store-credit',
            ],
            createdBy: $actor->id,
            panel: 'customer',
            channels: [NotificationService::CHANNEL_DATABASE],
            idempotencyKey: "store-credit-adjustment:{$transaction->id}",
        );
    }
}
