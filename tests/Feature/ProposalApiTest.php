<?php

namespace Tests\Feature;

use App\Models\Currency;
use App\Models\InstalledPackage;
use App\Models\Proposal;
use App\Models\Role;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Config;
use Laravel\Sanctum\Sanctum;
use Modules\CRM\Models\CrmLead;
use Tests\TestCase;

class ProposalApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', [
            '--path' => 'Modules/CRM/Database/Migrations',
            '--realpath' => false,
        ]);

        Sanctum::actingAs($this->superAdmin());
        Currency::query()->create([
            'code' => 'BDT',
            'name' => 'Bangladeshi Taka',
            'symbol' => 'BDT',
            'symbol_position' => 'before',
            'decimal_places' => 2,
            'decimal_separator' => '.',
            'thousand_separator' => ',',
            'exchange_rate' => 1,
            'is_base' => true,
            'status' => Currency::STATUS_ACTIVE,
        ]);
    }

    public function test_lead_recipient_is_hidden_when_crm_is_not_enabled(): void
    {
        $this->getJson('/api/v1/admin/proposals/options')
            ->assertOk()
            ->assertJsonPath('data.lead_source_available', false);
    }

    public function test_enabled_crm_lead_can_prefill_and_create_a_proposal(): void
    {
        InstalledPackage::query()->create([
            'slug' => 'crm',
            'name' => 'CRM',
            'version' => '1.0.0',
            'status' => InstalledPackage::STATUS_ENABLED,
        ]);
        Config::set('crm', require base_path('Modules/CRM/Config/config.php'));
        $lead = CrmLead::query()->create([
            'lead_code' => 'LEAD-0001',
            'name' => 'Rahim Uddin',
            'company_name' => 'Example Trading',
            'email' => 'rahim@example.test',
            'phone' => '01700000000',
            'address' => 'Banani',
            'city' => 'Dhaka',
            'country' => 'Bangladesh',
        ]);

        $this->getJson('/api/v1/admin/proposals/options')
            ->assertOk()
            ->assertJsonPath('data.lead_source_available', true);

        $prefill = $this->getJson('/api/v1/admin/proposals/prefill?source_type=lead&source_id='.$lead->id)
            ->assertOk()
            ->assertJsonPath('data.lead_id', $lead->id)
            ->assertJsonPath('data.customer_id', null)
            ->assertJsonPath('data.billing_name', 'Rahim Uddin')
            ->assertJsonPath('data.billing_email', 'rahim@example.test')
            ->assertJsonPath('data.billing_phone', '01700000000')
            ->assertJsonPath('data.billing_address', implode(PHP_EOL, ['Banani, Dhaka', 'Bangladesh']))
            ->json('data');

        $proposalId = $this->postJson('/api/v1/admin/proposals', [
            'customer_type' => 'lead',
            'customer_id' => null,
            'lead_id' => $lead->id,
            'billing_name' => $prefill['billing_name'],
            'billing_email' => $prefill['billing_email'],
            'billing_phone' => $prefill['billing_phone'],
            'billing_address' => $prefill['billing_address'],
            'title' => 'Corporate Travel Services',
            'content' => '<h2>Executive Summary</h2><p>Complete travel support.</p>',
            'currency' => 'BDT',
            'proposal_date' => CarbonImmutable::today()->toDateString(),
            'expiry_date' => CarbonImmutable::today()->addDays(14)->toDateString(),
            'items' => [],
            'discount_type' => 'fixed',
            'discount_value' => 0,
            'tax_type' => 'percentage',
            'tax_value' => 0,
            'additional_charge' => 0,
            'action' => 'draft',
        ])
            ->assertCreated()
            ->assertJsonPath('data.customer_type', 'lead')
            ->assertJsonPath('data.customer_id', null)
            ->assertJsonPath('data.lead_id', $lead->id)
            ->assertJsonPath('data.billing_name', 'Rahim Uddin')
            ->json('data.id');

        $this->assertDatabaseHas('sales_documents', [
            'document_type' => 'proposal',
            'id' => $proposalId,
            'customer_type' => 'lead',
            'customer_id' => null,
            'lead_id' => $lead->id,
            'billing_name' => 'Rahim Uddin',
        ]);
        $this->assertSame(0, Proposal::query()->findOrFail($proposalId)->items()->count());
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
