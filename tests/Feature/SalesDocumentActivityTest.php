<?php

namespace Tests\Feature;

use App\Models\Currency;
use App\Models\Role;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SalesDocumentActivityTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $user = User::factory()->create();
        $user->roles()->attach(Role::query()->create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]));
        Sanctum::actingAs($user);
        Currency::query()->create([
            'code' => 'BDT', 'name' => 'Bangladeshi Taka', 'symbol' => 'BDT', 'symbol_position' => 'before',
            'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ',', 'exchange_rate' => 1,
            'is_base' => true, 'status' => Currency::STATUS_ACTIVE,
        ]);
    }

    public function test_quotation_details_show_recorded_activity(): void
    {
        $id = $this->postJson('/api/v1/admin/quotations', [
            ...$this->documentFields(),
            'quotation_date' => CarbonImmutable::today()->toDateString(),
            'content' => '<p>Scope</p>',
        ])->assertCreated()->json('data.id');

        $activities = $this->getJson("/api/v1/admin/quotations/{$id}")->assertOk()->json('data.activities');

        $this->assertContains('quotation.created', array_column($activities, 'event_key'));
    }

    public function test_proposal_details_show_recorded_activity(): void
    {
        $id = $this->postJson('/api/v1/admin/proposals', [
            ...$this->documentFields(),
            'title' => 'Travel Services',
            'content' => '<p>Scope</p>',
            'currency' => 'BDT',
            'proposal_date' => CarbonImmutable::today()->toDateString(),
        ])->assertCreated()->json('data.id');

        $activities = $this->getJson("/api/v1/admin/proposals/{$id}")->assertOk()->json('data.activities');

        $this->assertNotEmpty($activities);
    }

    private function documentFields(): array
    {
        return [
            'customer_type' => 'walk_in', 'customer_id' => null, 'billing_name' => 'Walk-in Client',
            'billing_phone' => '01700000000', 'billing_email' => null, 'billing_address' => 'Dhaka',
            'expiry_date' => CarbonImmutable::today()->addDays(7)->toDateString(),
            'items' => [['title' => 'Visa Consultation', 'description' => null, 'quantity' => 1, 'unit' => 'Item', 'unit_price' => 100]],
            'discount_type' => 'fixed', 'discount_value' => 0, 'tax_type' => 'percentage', 'tax_value' => 0,
            'additional_charge' => 0, 'round_off' => 0, 'action' => 'issue',
        ];
    }
}
