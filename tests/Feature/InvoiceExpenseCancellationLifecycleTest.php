<?php

namespace Tests\Feature;

use App\Models\Currency;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\PaymentTransaction;
use App\Models\Role;
use App\Models\User;
use App\Services\Expense\ExpenseManager;
use App\Services\Invoice\InvoiceManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InvoiceExpenseCancellationLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private int $sequence = 0;

    protected function setUp(): void
    {
        parent::setUp();

        Sanctum::actingAs($this->superAdmin());
        Currency::query()->create([
            'code' => 'BDT',
            'name' => 'Bangladeshi Taka',
            'symbol' => 'Tk',
            'symbol_position' => 'before',
            'decimal_places' => 2,
            'decimal_separator' => '.',
            'thousand_separator' => ',',
            'exchange_rate' => 1,
            'is_base' => true,
            'status' => Currency::STATUS_ACTIVE,
        ]);
    }

    public function test_cancelling_a_single_invoice_payment_keeps_the_invoice_active(): void
    {
        $invoice = $this->invoice(100);
        $payment = $this->invoicePayment($invoice, 100);

        $this->postJson("/api/v1/admin/transactions/{$payment->id}/void", [
            'reason' => 'Incorrect payment entry',
        ])->assertOk();

        $invoice->refresh();
        $this->assertSame('cancelled', $payment->refresh()->status);
        $this->assertSame('sent', $invoice->status);
        $this->assertSame('0.00', $invoice->paid_amount);
        $this->assertSame('100.00', $invoice->due_amount);
        $this->assertSame('unpaid', $invoice->payment_status);
    }

    public function test_cancelling_an_invoice_cancels_all_of_its_active_payments(): void
    {
        $invoice = $this->invoice(100);
        $firstPayment = $this->invoicePayment($invoice, 30);
        $secondPayment = $this->invoicePayment($invoice, 20);

        $this->postJson("/api/v1/admin/invoices/{$invoice->id}/cancel")
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $invoice->refresh();
        $this->assertSame('cancelled', $firstPayment->refresh()->status);
        $this->assertSame('cancelled', $secondPayment->refresh()->status);
        $this->assertSame('cancelled', $invoice->status);
        $this->assertSame('0.00', $invoice->paid_amount);
        $this->assertSame('0.00', $invoice->due_amount);
    }

    public function test_invoice_cancellation_preserves_a_fully_refunded_payment_ledger(): void
    {
        $invoice = $this->invoice(100);
        $payment = $this->invoicePayment($invoice, 100);
        $refund = $this->payment($invoice, null, 100, 'refund', 'debit', $payment->id);
        app(InvoiceManager::class)->syncPaymentTotals($invoice);

        $this->postJson("/api/v1/admin/invoices/{$invoice->id}/cancel")
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $this->assertSame('completed', $payment->refresh()->status);
        $this->assertSame('completed', $refund->refresh()->status);
        $this->assertSame('cancelled', $invoice->refresh()->status);
    }

    public function test_invoice_delete_requires_cancellation_only_when_payment_history_exists(): void
    {
        $withoutPayment = $this->invoice(100);
        $this->deleteJson("/api/v1/admin/invoices/{$withoutPayment->id}")->assertOk();
        $this->assertSoftDeleted($withoutPayment);

        $withPayment = $this->invoice(100);
        $this->invoicePayment($withPayment, 25);

        $this->deleteJson("/api/v1/admin/invoices/{$withPayment->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->postJson("/api/v1/admin/invoices/{$withPayment->id}/cancel")->assertOk();
        $this->deleteJson("/api/v1/admin/invoices/{$withPayment->id}")->assertOk();
        $this->assertSoftDeleted($withPayment);
    }

    public function test_cancelling_a_single_expense_payment_keeps_the_expense_active(): void
    {
        $expense = $this->expense(100);
        $payment = $this->expensePayment($expense, 100);

        $this->postJson("/api/v1/admin/transactions/{$payment->id}/void", [
            'reason' => 'Incorrect payment entry',
        ])->assertOk();

        $expense->refresh();
        $this->assertSame('cancelled', $payment->refresh()->status);
        $this->assertSame('approved', $expense->status);
        $this->assertSame('0.00', $expense->paid_amount);
        $this->assertSame('100.00', $expense->due_amount);
        $this->assertSame('unpaid', $expense->payment_status);
    }

    public function test_cancelling_an_expense_cancels_all_of_its_active_payments(): void
    {
        $expense = $this->expense(100);
        $firstPayment = $this->expensePayment($expense, 30);
        $secondPayment = $this->expensePayment($expense, 20);

        $this->postJson("/api/v1/admin/expenses/{$expense->id}/cancel")
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $expense->refresh();
        $this->assertSame('cancelled', $firstPayment->refresh()->status);
        $this->assertSame('cancelled', $secondPayment->refresh()->status);
        $this->assertSame('cancelled', $expense->status);
        $this->assertSame('0.00', $expense->paid_amount);
        $this->assertSame('0.00', $expense->due_amount);
    }

    public function test_expense_delete_requires_cancellation_only_when_payment_history_exists(): void
    {
        $withoutPayment = $this->expense(100);
        $this->deleteJson("/api/v1/admin/expenses/{$withoutPayment->id}")->assertOk();
        $this->assertSoftDeleted($withoutPayment);

        $withPayment = $this->expense(100);
        $this->expensePayment($withPayment, 25);

        $this->deleteJson("/api/v1/admin/expenses/{$withPayment->id}")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->postJson("/api/v1/admin/expenses/{$withPayment->id}/cancel")->assertOk();
        $this->deleteJson("/api/v1/admin/expenses/{$withPayment->id}")->assertOk();
        $this->assertSoftDeleted($withPayment);
    }

    private function invoice(float $total): Invoice
    {
        $number = ++$this->sequence;

        return Invoice::query()->create([
            'invoice_no' => "TEST-INV-{$number}",
            'billing_name' => 'Test Customer',
            'currency' => 'BDT',
            'subtotal' => $total,
            'total' => $total,
            'paid_amount' => 0,
            'due_amount' => $total,
            'status' => 'sent',
            'payment_status' => 'unpaid',
            'issue_date' => '2026-09-07',
            'issued_at' => now(),
        ]);
    }

    private function expense(float $total): Expense
    {
        $number = ++$this->sequence;

        return Expense::query()->create([
            'expense_no' => "TEST-EXP-{$number}",
            'paid_to' => 'Test Supplier',
            'expense_date' => '2026-09-07',
            'currency' => 'BDT',
            'subtotal' => $total,
            'total_amount' => $total,
            'paid_amount' => 0,
            'due_amount' => $total,
            'status' => 'approved',
            'payment_status' => 'unpaid',
            'approved_at' => now(),
        ]);
    }

    private function invoicePayment(Invoice $invoice, float $amount): PaymentTransaction
    {
        $payment = $this->payment($invoice, null, $amount, 'payment', 'credit');
        app(InvoiceManager::class)->syncPaymentTotals($invoice);

        return $payment;
    }

    private function expensePayment(Expense $expense, float $amount): PaymentTransaction
    {
        $payment = $this->payment(null, $expense, $amount, 'expense_payment', 'debit');
        app(ExpenseManager::class)->syncPaymentTotals($expense);

        return $payment;
    }

    private function payment(
        ?Invoice $invoice,
        ?Expense $expense,
        float $amount,
        string $type,
        string $direction,
        ?int $originalPaymentId = null,
    ): PaymentTransaction {
        $number = ++$this->sequence;

        return PaymentTransaction::query()->create([
            'payment_no' => "TEST-PAY-{$number}",
            'original_payment_id' => $originalPaymentId,
            'invoice_id' => $invoice?->id,
            'expense_id' => $expense?->id,
            'type' => $type,
            'direction' => $direction,
            'amount' => $amount,
            'currency' => 'BDT',
            'method' => 'cash',
            'status' => 'completed',
            'paid_at' => now(),
        ]);
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::query()->create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $user->roles()->attach($role);

        return $user;
    }
}
