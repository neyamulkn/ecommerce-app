<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\CustomerStoreCreditTransaction;
use App\Services\StoreCreditService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class StoreCreditServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_credit_and_debit_update_the_cached_balance_and_ledger(): void
    {
        $customer = $this->customer();
        $credits = app(StoreCreditService::class);

        $credits->credit($customer, 100, 'USD', 'credit-one', description: 'Refund');
        $credits->debit($customer, 35.50, 'USD', 'debit-one', description: 'Checkout');

        $this->assertSame(64.50, $credits->balance($customer, 'USD'));
        $this->assertDatabaseHas('customer_store_credit_transactions', [
            'idempotency_key' => 'debit-one',
            'type' => 'debit',
            'amount' => 35.50,
            'balance_after' => 64.50,
        ]);
    }

    public function test_an_idempotency_key_cannot_apply_credit_twice(): void
    {
        $customer = $this->customer();
        $credits = app(StoreCreditService::class);

        $first = $credits->credit($customer, 75, 'USD', 'same-refund');
        $second = $credits->credit($customer, 75, 'USD', 'same-refund');

        $this->assertSame($first->id, $second->id);
        $this->assertSame(75.0, $credits->balance($customer, 'USD'));
        $this->assertSame(1, CustomerStoreCreditTransaction::query()->count());
    }

    public function test_store_credit_cannot_be_overspent(): void
    {
        $customer = $this->customer();
        $credits = app(StoreCreditService::class);
        $credits->credit($customer, 25, 'USD', 'opening-credit');

        try {
            $credits->debit($customer, 30, 'USD', 'overspend');
            $this->fail('Overspending Store Credit must be rejected.');
        } catch (ValidationException) {
            $this->assertSame(25.0, $credits->balance($customer, 'USD'));
            $this->assertDatabaseMissing('customer_store_credit_transactions', [
                'idempotency_key' => 'overspend',
            ]);
        }
    }

    public function test_balances_are_isolated_by_currency(): void
    {
        $customer = $this->customer();
        $credits = app(StoreCreditService::class);

        $credits->credit($customer, 20, 'USD', 'usd-credit');
        $credits->credit($customer, 500, 'BDT', 'bdt-credit');

        $this->assertSame(20.0, $credits->balance($customer, 'USD'));
        $this->assertSame(500.0, $credits->balance($customer, 'BDT'));
    }

    private function customer(): Customer
    {
        return Customer::query()->create([
            'customer_code' => 'CUS-'.str()->upper(str()->random(8)),
            'name' => 'Store Credit Customer',
            'status' => 'active',
        ]);
    }
}
