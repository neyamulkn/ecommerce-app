<?php

namespace App\Services;

use App\Models\Customer;
use App\Models\CustomerStoreCreditAccount;
use App\Models\CustomerStoreCreditTransaction;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StoreCreditService
{
    public function __construct(private readonly CurrencyService $currencies) {}

    public function balance(Customer $customer, ?string $currency = null): float
    {
        $currency = $this->currencies->resolveCode($currency);

        return max(0, (float) CustomerStoreCreditAccount::query()
            ->where('customer_id', $customer->id)
            ->where('currency', $currency)
            ->value('balance'));
    }

    public function credit(
        Customer $customer,
        float $amount,
        ?string $currency,
        string $idempotencyKey,
        ?Model $source = null,
        ?string $description = null,
        ?int $createdBy = null,
        array $meta = [],
    ): CustomerStoreCreditTransaction {
        return $this->change(
            $customer,
            $amount,
            $currency,
            'credit',
            $idempotencyKey,
            $source,
            $description,
            $createdBy,
            $meta,
        );
    }

    public function debit(
        Customer $customer,
        float $amount,
        ?string $currency,
        string $idempotencyKey,
        ?Model $source = null,
        ?string $description = null,
        array $meta = [],
        ?int $createdBy = null,
    ): CustomerStoreCreditTransaction {
        return $this->change(
            $customer,
            $amount,
            $currency,
            'debit',
            $idempotencyKey,
            $source,
            $description,
            $createdBy,
            $meta,
        );
    }

    public function clawback(
        Customer $customer,
        float $amount,
        ?string $currency,
        string $idempotencyKey,
        ?Model $source = null,
        ?string $description = null,
        array $meta = [],
    ): CustomerStoreCreditTransaction {
        return $this->change(
            $customer,
            $amount,
            $currency,
            'debit',
            $idempotencyKey,
            $source,
            $description,
            null,
            $meta,
            true,
        );
    }

    private function change(
        Customer $customer,
        float $amount,
        ?string $currency,
        string $type,
        string $idempotencyKey,
        ?Model $source,
        ?string $description,
        ?int $createdBy,
        array $meta,
        bool $allowNegative = false,
    ): CustomerStoreCreditTransaction {
        $amount = round($amount, 2);
        if ($amount <= 0) {
            throw ValidationException::withMessages(['amount' => 'Store Credit amount must be greater than zero.']);
        }
        $currency = $this->currencies->resolveCode($currency);

        return DB::transaction(function () use ($customer, $amount, $currency, $type, $idempotencyKey, $source, $description, $createdBy, $meta, $allowNegative): CustomerStoreCreditTransaction {
            $existing = CustomerStoreCreditTransaction::query()
                ->where('idempotency_key', $idempotencyKey)
                ->first();
            if ($existing) {
                return $existing;
            }

            CustomerStoreCreditAccount::query()->insertOrIgnore([
                'customer_id' => $customer->id,
                'currency' => $currency,
                'balance' => 0,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $account = CustomerStoreCreditAccount::query()
                ->where('customer_id', $customer->id)
                ->where('currency', $currency)
                ->lockForUpdate()
                ->firstOrFail();
            $existing = CustomerStoreCreditTransaction::query()
                ->where('idempotency_key', $idempotencyKey)
                ->first();
            if ($existing) {
                return $existing;
            }
            $balance = (float) $account->balance;

            if ($type === 'debit' && ! $allowNegative && $amount > $balance + 0.001) {
                throw ValidationException::withMessages([
                    'store_credit' => 'Your available Store Credit is no longer enough for this payment.',
                ]);
            }

            $balanceAfter = round($type === 'credit' ? $balance + $amount : $balance - $amount, 2);
            $account->update(['balance' => $balanceAfter]);

            return $account->transactions()->create([
                'type' => $type,
                'amount' => $amount,
                'balance_after' => $balanceAfter,
                'source_type' => $source?->getMorphClass(),
                'source_id' => $source?->getKey(),
                'description' => $description,
                'idempotency_key' => $idempotencyKey,
                'created_by' => $createdBy,
                'meta' => $meta,
            ]);
        });
    }
}
