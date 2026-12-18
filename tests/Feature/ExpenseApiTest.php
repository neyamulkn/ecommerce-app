<?php

namespace Tests\Feature;

use App\Models\Currency;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PaymentMethodSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExpenseApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs($this->superAdmin());
        $this->seed(PaymentMethodSeeder::class);
        Currency::query()->create([
            'code' => 'BDT', 'name' => 'Bangladeshi Taka', 'symbol' => '৳', 'symbol_position' => 'before',
            'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ',', 'exchange_rate' => 1,
            'is_base' => true, 'status' => Currency::STATUS_ACTIVE,
        ]);
    }

    public function test_expense_totals_and_category_name_are_calculated_and_snapshotted_by_backend(): void
    {
        $category = $this->category('Medical Fee');

        $response = $this->postJson('/api/v1/admin/expenses', $this->payload($category->id));

        $response->assertCreated()
            ->assertJsonPath('data.subtotal', '200.00')
            ->assertJsonPath('data.discount_amount', '20.00')
            ->assertJsonPath('data.tax_amount', '18.00')
            ->assertJsonPath('data.total_amount', '200.00')
            ->assertJsonPath('data.payment_status', 'unpaid')
            ->assertJsonPath('data.items.0.item_name', 'Medical Fee');

        $category->update(['name' => 'Renamed Medical Fee']);
        $expense = Expense::query()->firstOrFail();
        $this->getJson("/api/v1/admin/expenses/{$expense->id}")
            ->assertOk()
            ->assertJsonPath('data.items.0.item_name', 'Medical Fee');
    }

    public function test_partial_payment_is_derived_and_overpayment_is_rejected(): void
    {
        $category = $this->category('Courier Fee');
        $expenseId = $this->postJson('/api/v1/admin/expenses', $this->payload($category->id))->json('data.id');

        $this->postJson("/api/v1/admin/expenses/{$expenseId}/payments", [
            'amount' => 50,
            'date' => '2026-07-15',
            'method' => 'cash',
        ])->assertCreated();

        $this->getJson("/api/v1/admin/expenses/{$expenseId}")
            ->assertOk()
            ->assertJsonPath('data.paid_amount', '50.00')
            ->assertJsonPath('data.due_amount', '150.00')
            ->assertJsonPath('data.payment_status', 'partially_paid');

        $this->postJson("/api/v1/admin/expenses/{$expenseId}/payments", [
            'amount' => 151,
            'date' => '2026-07-15',
            'method' => 'cash',
        ])->assertUnprocessable()->assertJsonValidationErrors(['amount']);
    }

    public function test_discount_cannot_exceed_subtotal(): void
    {
        $category = $this->category('Embassy Fee');
        $payload = $this->payload($category->id);
        $payload['discount_type'] = 'fixed';
        $payload['discount_value'] = 201;

        $this->postJson('/api/v1/admin/expenses', $payload)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['discount_value']);
    }

    public function test_general_expense_can_be_created_without_module_key(): void
    {
        $category = $this->category('Office Rent');
        $payload = $this->payload($category->id);
        unset($payload['module_key']);

        $this->postJson('/api/v1/admin/expenses', $payload)
            ->assertCreated()
            ->assertJsonPath('data.module_key', null);
    }

    public function test_other_category_is_a_non_quick_fallback_at_the_end_of_expense_options(): void
    {
        $this->category('Office Rent');
        ExpenseCategory::query()->create([
            'name' => 'Other / Miscellaneous',
            'slug' => 'other-miscellaneous',
            'is_quick' => false,
            'is_other' => true,
            'is_active' => true,
        ]);

        $this->getJson('/api/v1/admin/expenses/options')
            ->assertOk()
            ->assertJsonPath('data.categories.0.label', 'Office Rent')
            ->assertJsonPath('data.categories.1.label', 'Other')
            ->assertJsonPath('data.categories.1.is_quick', false)
            ->assertJsonPath('data.categories.1.is_other', true);
    }

    private function payload(int $categoryId): array
    {
        return [
            'module_key' => null, 'paid_to' => 'Test Supplier', 'expense_date' => '2026-07-15', 'currency' => 'BDT',
            'items' => [['category_id' => $categoryId, 'item_name' => 'Ignored client name', 'description' => 'Two units', 'quantity' => 2, 'unit_price' => 100]],
            'discount_type' => 'percentage', 'discount_value' => 10, 'tax_type' => 'percentage', 'tax_value' => 10,
            'additional_charge' => 2, 'round_off' => 0, 'action' => 'approve', 'pay_now' => false,
        ];
    }

    private function category(string $name): ExpenseCategory
    {
        return ExpenseCategory::query()->create(['name' => $name, 'slug' => str($name)->slug(), 'is_active' => true]);
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::query()->create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]);
        $user->roles()->attach($role);

        return $user;
    }
}
