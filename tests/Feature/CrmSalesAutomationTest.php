<?php

namespace Tests\Feature;

use App\Models\Currency;
use App\Models\InstalledPackage;
use App\Models\Invoice;
use App\Models\Proposal;
use App\Models\Quotation;
use App\Models\Role;
use App\Models\User;
use App\Services\Invoice\InvoiceManager;
use App\Services\Packages\PackageStatusService;
use App\Services\Proposal\ProposalManager;
use App\Services\Quotation\QuotationManager;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Modules\CRM\Database\Seeders\DefaultSettingsSeeder;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmPipelineStage;
use Modules\CRM\Providers\CRMServiceProvider;
use Modules\CRM\Services\CrmSettingsService;
use Tests\TestCase;

class CrmSalesAutomationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', ['--path' => 'Modules/CRM/Database/Migrations', '--realpath' => false]);
        $this->seed(DefaultSettingsSeeder::class);

        InstalledPackage::query()->updateOrCreate(
            ['slug' => 'crm'],
            ['name' => 'CRM', 'version' => '1.0.0', 'status' => InstalledPackage::STATUS_ENABLED],
        );
        app(PackageStatusService::class)->forget();
        Config::set('crm', require base_path('Modules/CRM/Config/config.php'));

        Sanctum::actingAs($this->superAdmin());
        Currency::query()->create([
            'code' => 'BDT', 'name' => 'Bangladeshi Taka', 'symbol' => 'BDT', 'symbol_position' => 'before',
            'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ',', 'exchange_rate' => 1,
            'is_base' => true, 'status' => Currency::STATUS_ACTIVE,
        ]);
    }

    public function test_sent_and_accepted_quotation_moves_lead_through_default_stages(): void
    {
        $this->enableCrmListeners();
        $lead = $this->lead();

        $quotationId = $this->issueQuotation($lead);
        $this->assertSame('proposal_sent', $lead->refresh()->status);

        $this->postJson("/api/v1/admin/quotations/{$quotationId}/status", ['status' => 'accepted'])->assertOk();
        $this->assertSame('negotiation', $lead->refresh()->status);
        $this->assertSame(2, $lead->notes()->count());
    }

    public function test_stage_mapping_uses_custom_stages_and_blank_rules_do_nothing(): void
    {
        $this->enableCrmListeners();
        CrmPipelineStage::query()->create([
            'entity_type' => 'lead', 'key' => 'visa_docs_check', 'name' => 'Visa Docs Check', 'sort_order' => 90,
        ]);
        $this->saveAutomation(['sent_stage' => null, 'accepted_stage' => 'visa_docs_check']);
        $lead = $this->lead();

        $quotationId = $this->issueQuotation($lead);
        $this->assertSame('new', $lead->refresh()->status);

        $this->postJson("/api/v1/admin/quotations/{$quotationId}/status", ['status' => 'accepted'])->assertOk();
        $this->assertSame('visa_docs_check', $lead->refresh()->status);
    }

    public function test_stage_never_moves_backward_and_closed_leads_do_not_change(): void
    {
        $this->enableCrmListeners();
        $advanced = $this->lead(['status' => 'negotiation']);
        $lost = $this->lead(['status' => 'lost', 'lost_reason' => 'budget', 'lost_at' => now()]);

        $this->issueQuotation($advanced);
        $this->issueQuotation($lost);

        $this->assertSame('negotiation', $advanced->refresh()->status);
        $this->assertSame('lost', $lost->refresh()->status);
        $this->assertSame(1, $lost->notes()->count());
    }

    public function test_first_payment_converts_lead_and_links_sales_records_to_customer(): void
    {
        $this->enableCrmListeners();
        $lead = $this->lead();
        $invoiceId = $this->paidInvoice($this->acceptedQuotation($lead));

        $lead->refresh();
        $this->assertSame('converted', $lead->status);
        $this->assertNotNull($lead->customer_id);
        $this->assertSame($lead->customer_id, Invoice::query()->findOrFail($invoiceId)->customer_id);
        $this->assertSame($lead->customer_id, Invoice::query()->findOrFail($invoiceId)->payments()->first()->customer_id);
        $this->assertSame($lead->customer_id, Quotation::query()->where('lead_id', $lead->id)->first()->customer_id);
    }

    public function test_payment_links_to_the_one_certain_matching_customer(): void
    {
        $this->enableCrmListeners();
        $customer = $this->customer(['phone' => '01711111111', 'email' => null]);
        $lead = $this->lead(['phone' => '01711111111', 'email' => 'new@example.test']);

        $this->paidInvoice($this->acceptedQuotation($lead));

        $this->assertSame($customer->id, $lead->refresh()->customer_id);
        $this->assertSame(1, CrmCustomer::query()->count());
    }

    public function test_payment_finds_the_customer_when_the_same_phone_is_written_differently(): void
    {
        $this->enableCrmListeners();
        $customer = $this->customer(['phone' => '01711-222333', 'email' => null]);
        $lead = $this->lead(['phone' => '+8801711222333', 'email' => 'same-person@example.test']);

        $this->paidInvoice($this->acceptedQuotation($lead));

        $this->assertSame($customer->id, $lead->refresh()->customer_id);
        $this->assertSame(1, CrmCustomer::query()->count());
    }

    public function test_a_similar_number_ending_is_not_treated_as_the_same_customer(): void
    {
        $this->enableCrmListeners();
        $other = $this->customer(['phone' => '+14155222333', 'email' => null]);
        $lead = $this->lead(['phone' => '+8801711222333', 'email' => 'someone-else@example.test']);

        $this->paidInvoice($this->acceptedQuotation($lead));

        $this->assertNotSame($other->id, $lead->refresh()->customer_id);
        $this->assertSame(2, CrmCustomer::query()->count());
    }

    public function test_automatic_stage_move_places_the_lead_last_in_its_new_column(): void
    {
        $this->enableCrmListeners();
        $this->lead(['status' => 'proposal_sent', 'sort_order' => 40]);
        $lead = $this->lead(['sort_order' => 3]);

        $this->issueQuotation($lead);

        $this->assertSame(41, $lead->refresh()->sort_order);
    }

    public function test_conflicting_customer_gets_one_review_follow_up_instead_of_conversion(): void
    {
        $this->enableCrmListeners();
        $this->customer(['phone' => '01711111111', 'email' => 'other@example.test']);
        $lead = $this->lead(['phone' => '01711111111', 'email' => 'new@example.test', 'assigned_to' => User::factory()->create()->id]);

        $this->paidInvoice($this->acceptedQuotation($lead));
        $this->paidInvoice($this->acceptedQuotation($lead));

        $lead->refresh();
        $this->assertNotSame('converted', $lead->status);
        $this->assertNull($lead->customer_id);

        $reviews = CrmFollowUp::query()->where('related_id', $lead->id)->where('metadata->automation', 'sales_conversion_review')->get();
        $this->assertCount(1, $reviews);
        $this->assertSame($lead->assigned_to, $reviews->first()->assigned_to);
    }

    public function test_won_trigger_can_be_accepted_or_manual(): void
    {
        $this->enableCrmListeners();
        $this->saveAutomation(['won_trigger' => 'accepted']);
        $accepted = $this->lead();
        $this->acceptedQuotation($accepted);
        $this->assertSame('converted', $accepted->refresh()->status);

        $this->saveAutomation(['won_trigger' => 'manual']);
        $manual = $this->lead();
        $this->paidInvoice($this->acceptedQuotation($manual));
        $this->assertNotSame('converted', $manual->refresh()->status);
        $this->assertNull($manual->customer_id);
    }

    public function test_rejected_quotation_creates_one_recovery_follow_up_for_the_owner(): void
    {
        $this->enableCrmListeners();
        $owner = User::factory()->create();
        $lead = $this->lead(['assigned_to' => $owner->id]);

        foreach ([1, 2] as $round) {
            $quotationId = $this->issueQuotation($lead);
            $this->postJson("/api/v1/admin/quotations/{$quotationId}/status", ['status' => 'rejected'])->assertOk();
        }

        $this->assertNotSame('lost', $lead->refresh()->status);

        $followUps = $this->recoveryFollowUps($lead);
        $this->assertCount(1, $followUps);
        $this->assertSame($owner->id, $followUps->first()->assigned_to);
        $this->assertTrue($followUps->first()->follow_up_at->isFuture());
        $this->assertDatabaseHas('notifications', ['type' => 'crm_follow_up_assigned']);
    }

    public function test_scheduled_expiry_moves_mapped_stage_and_creates_recovery_follow_up(): void
    {
        $this->enableCrmListeners();
        $this->saveAutomation(['expired_stage' => 'contacted']);
        $lead = $this->lead();
        $quotationId = $this->issueQuotation($lead);
        $lead->refresh()->update(['status' => 'new']);
        Quotation::query()->whereKey($quotationId)->update(['expiry_date' => CarbonImmutable::yesterday()->toDateString()]);

        $this->assertSame(1, app(QuotationManager::class)->expireDueQuotations());

        $this->assertSame('contacted', $lead->refresh()->status);
        $this->assertCount(1, $this->recoveryFollowUps($lead));
    }

    public function test_scheduled_proposal_expiry_creates_recovery_follow_up(): void
    {
        $this->enableCrmListeners();
        $lead = $this->lead();
        Proposal::query()->create([
            'proposal_no' => 'PRO-T1', 'customer_type' => 'lead', 'lead_id' => $lead->id, 'billing_name' => $lead->name,
            'currency' => 'BDT', 'status' => 'sent', 'expiry_date' => CarbonImmutable::yesterday()->toDateString(),
        ]);

        $this->assertSame(1, app(ProposalManager::class)->expireDueProposals());

        $this->assertCount(1, $this->recoveryFollowUps($lead));
    }

    public function test_recovery_follow_up_is_skipped_when_disabled_closed_or_another_document_is_live(): void
    {
        $this->enableCrmListeners();

        $live = $this->lead();
        $this->issueQuotation($live);
        $rejected = $this->issueQuotation($live);
        $this->postJson("/api/v1/admin/quotations/{$rejected}/status", ['status' => 'rejected'])->assertOk();
        $this->assertCount(0, $this->recoveryFollowUps($live));

        $lost = $this->lead(['status' => 'lost', 'lost_reason' => 'budget', 'lost_at' => now()]);
        $rejected = $this->issueQuotation($lost);
        $this->postJson("/api/v1/admin/quotations/{$rejected}/status", ['status' => 'rejected'])->assertOk();
        $this->assertCount(0, $this->recoveryFollowUps($lost));

        $this->saveAutomation(['recovery_follow_up_hours' => 0]);
        $disabled = $this->lead();
        $rejected = $this->issueQuotation($disabled);
        $this->postJson("/api/v1/admin/quotations/{$rejected}/status", ['status' => 'rejected'])->assertOk();
        $this->assertCount(0, $this->recoveryFollowUps($disabled));
    }

    public function test_settings_api_saves_mapping_and_rejects_an_unknown_won_trigger(): void
    {
        Route::middleware(['api', 'auth:sanctum'])->prefix('api/v1/admin')->group(base_path('Modules/CRM/Routes/admin_api.php'));
        $settings = app(CrmSettingsService::class)->all();
        $settings['sales_automation']['accepted_stage'] = 'qualified';

        $this->putJson('/api/v1/admin/crm/settings', ['settings' => $settings])
            ->assertOk()
            ->assertJsonPath('data.settings.sales_automation.accepted_stage', 'qualified');

        $settings['sales_automation']['won_trigger'] = 'someday';
        $this->putJson('/api/v1/admin/crm/settings', ['settings' => $settings])->assertUnprocessable();
    }

    public function test_sales_keep_working_when_crm_listeners_are_not_loaded(): void
    {
        $lead = $this->lead();

        $invoiceId = $this->paidInvoice($this->acceptedQuotation($lead));

        $this->assertSame('new', $lead->refresh()->status);
        $this->assertSame('220.00', (string) Invoice::query()->findOrFail($invoiceId)->paid_amount);
    }

    private function recoveryFollowUps(CrmLead $lead): Collection
    {
        return CrmFollowUp::query()
            ->where('related_id', $lead->id)
            ->where('metadata->automation', 'sales_document_recovery')
            ->get();
    }

    private function enableCrmListeners(): void
    {
        $this->app->register(CRMServiceProvider::class, force: true);
    }

    private function saveAutomation(array $values): void
    {
        $package = InstalledPackage::query()->where('slug', 'crm')->firstOrFail();
        $package->update(['settings' => ['sales_automation' => [...((array) data_get($package->settings, 'sales_automation')), ...$values]]]);
        $this->app->forgetInstance(CrmSettingsService::class);
    }

    private function lead(array $attributes = []): CrmLead
    {
        static $sequence = 0;
        $sequence++;

        return CrmLead::query()->create([
            'lead_code' => "LEAD-T{$sequence}",
            'name' => "Lead {$sequence}",
            'email' => "lead{$sequence}@example.test",
            'phone' => "018000000{$sequence}",
            'status' => 'new',
            ...$attributes,
        ]);
    }

    private function customer(array $attributes): CrmCustomer
    {
        return CrmCustomer::query()->create([
            'customer_code' => 'CUS-T'.uniqid(),
            'name' => 'Existing Customer',
            'status' => 'active',
            ...$attributes,
        ]);
    }

    private function issueQuotation(CrmLead $lead): int
    {
        return $this->postJson('/api/v1/admin/quotations', [
            'customer_type' => 'lead', 'customer_id' => null, 'lead_id' => $lead->id,
            'billing_name' => $lead->name, 'billing_phone' => $lead->phone, 'billing_email' => $lead->email, 'billing_address' => 'Dhaka',
            'quotation_date' => CarbonImmutable::today()->toDateString(),
            'content' => '<p>Service scope</p>',
            'expiry_date' => CarbonImmutable::today()->addDays(7)->toDateString(),
            'items' => [['title' => 'Visa Consultation', 'description' => null, 'quantity' => 2, 'unit_price' => 100]],
            'discount_type' => 'fixed', 'discount_value' => 0, 'tax_type' => 'percentage', 'tax_value' => 10,
            'additional_charge' => 0, 'round_off' => 0, 'action' => 'issue',
        ])->assertCreated()->json('data.id');
    }

    private function acceptedQuotation(CrmLead $lead): int
    {
        $quotationId = $this->issueQuotation($lead);
        $this->postJson("/api/v1/admin/quotations/{$quotationId}/status", ['status' => 'accepted'])->assertOk();

        return $quotationId;
    }

    private function paidInvoice(int $quotationId): int
    {
        $invoiceId = $this->postJson("/api/v1/admin/quotations/{$quotationId}/convert", [
            'invoice_date' => CarbonImmutable::today()->toDateString(),
            'due_date' => CarbonImmutable::today()->addDays(7)->toDateString(),
            'action' => 'issue',
            'receive_payment' => false,
        ])->assertOk()->json('data.id');

        app(InvoiceManager::class)->recordPayment(Invoice::query()->findOrFail($invoiceId), ['amount' => 220, 'method' => 'cash']);

        return $invoiceId;
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::query()->create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]);
        $user->roles()->attach($role);

        return $user;
    }
}
