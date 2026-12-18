<?php

namespace Tests\Feature;

use App\Models\Currency;
use App\Models\Invoice;
use App\Models\Quotation;
use App\Models\Role;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\URL;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class QuotationApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs($this->superAdmin());
        Currency::query()->create([
            'code' => 'BDT', 'name' => 'Bangladeshi Taka', 'symbol' => '৳', 'symbol_position' => 'before',
            'decimal_places' => 2, 'decimal_separator' => '.', 'thousand_separator' => ',', 'exchange_rate' => 1,
            'is_base' => true, 'status' => Currency::STATUS_ACTIVE,
        ]);
    }

    public function test_walk_in_quotation_can_be_accepted_and_converted_once(): void
    {
        $quotationId = $this->postJson('/api/v1/admin/quotations', $this->payload())
            ->assertCreated()
            ->assertJsonPath('data.customer_type', 'walk_in')
            ->assertJsonPath('data.status', 'sent')
            ->assertJsonPath('data.subject', 'Visa Consultation')
            ->assertJsonPath('data.content', '<p>Service scope</p>')
            ->assertJsonPath('data.total', '220.00')
            ->json('data.id');

        $this->postJson("/api/v1/admin/quotations/{$quotationId}/status", ['status' => 'accepted'])
            ->assertOk()->assertJsonPath('data.status', 'accepted');

        $conversion = [
            'invoice_date' => CarbonImmutable::today()->toDateString(),
            'due_date' => CarbonImmutable::today()->addDays(7)->toDateString(),
            'action' => 'issue',
            'receive_payment' => false,
        ];

        $invoiceId = $this->postJson("/api/v1/admin/quotations/{$quotationId}/convert", $conversion)
            ->assertOk()
            ->assertJsonPath('data.customer_id', null)
            ->assertJsonPath('data.source_type', 'quotation')
            ->assertJsonPath('data.total', '220.00')
            ->json('data.id');

        $this->postJson("/api/v1/admin/quotations/{$quotationId}/convert", $conversion)
            ->assertOk()->assertJsonPath('data.id', $invoiceId);

        $this->assertSame(1, Invoice::query()->count());
        $this->assertSame('converted', Quotation::query()->findOrFail($quotationId)->status);
    }

    public function test_walk_in_quotation_requires_a_contact_method(): void
    {
        $payload = $this->payload();
        $payload['billing_phone'] = null;

        $this->postJson('/api/v1/admin/quotations', $payload)
            ->assertUnprocessable()->assertJsonValidationErrors(['billing_phone']);
    }

    public function test_customer_can_open_signed_link_and_accept_quotation(): void
    {
        $quotationId = $this->postJson('/api/v1/admin/quotations', $this->payload())
            ->assertCreated()->json('data.id');
        $quotation = Quotation::query()->findOrFail($quotationId);
        $reviewUrl = URL::signedRoute('quotations.public.show', ['quotation' => $quotationId]);

        $this->get($reviewUrl)
            ->assertOk()
            ->assertSee($quotation->quotation_no)
            ->assertSee('Service scope')
            ->assertSee('Accept Quotation');

        $decisionUrl = URL::signedRoute('quotations.public.decision', [
            'quotation' => $quotationId,
            'decision' => 'accepted',
        ]);
        $this->post($decisionUrl, ['comment' => 'Please proceed with the service.'])
            ->assertRedirect();

        $this->assertSame('accepted', $quotation->refresh()->status);
        $this->assertDatabaseHas('activity_timelines', [
            'subject_type' => 'quotation',
            'subject_id' => $quotationId,
            'event_key' => 'quotation.customer_accepted',
        ]);
    }

    public function test_unsigned_customer_link_is_rejected(): void
    {
        $quotationId = $this->postJson('/api/v1/admin/quotations', $this->payload())
            ->assertCreated()->json('data.id');

        $this->get("/quotation/{$quotationId}/review")->assertForbidden();
    }

    public function test_sent_quotation_can_be_revised_without_overwriting_history(): void
    {
        $quotationId = $this->postJson('/api/v1/admin/quotations', $this->payload())
            ->assertCreated()->json('data.id');

        $revisionId = $this->postJson("/api/v1/admin/quotations/{$quotationId}/revisions")
            ->assertCreated()
            ->assertJsonPath('data.revision_no', 1)
            ->assertJsonPath('data.revised_from_id', $quotationId)
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonCount(1, 'data.items')
            ->json('data.id');

        $this->assertDatabaseHas('sales_documents', ['document_type' => 'quotation', 'id' => $quotationId, 'status' => 'superseded']);

        $this->deleteJson("/api/v1/admin/quotations/{$revisionId}")->assertOk();
        $this->assertDatabaseHas('sales_documents', ['document_type' => 'quotation', 'id' => $quotationId, 'status' => 'sent']);

        $this->postJson("/api/v1/admin/quotations/{$quotationId}/revisions")
            ->assertCreated()
            ->assertJsonPath('data.revision_no', 2)
            ->assertJsonPath('data.status', 'draft');
    }

    private function payload(): array
    {
        return [
            'customer_type' => 'walk_in', 'customer_id' => null, 'billing_name' => 'Walk-in Client',
            'billing_phone' => '01700000000', 'billing_email' => null, 'billing_address' => 'Dhaka',
            'quotation_date' => CarbonImmutable::today()->toDateString(),
            'content' => '<p>Service scope</p><script>alert(1)</script>',
            'expiry_date' => CarbonImmutable::today()->addDays(7)->toDateString(),
            'items' => [['title' => 'Visa Consultation', 'description' => null, 'quantity' => 2, 'unit_price' => 100]],
            'discount_type' => 'fixed', 'discount_value' => 0, 'tax_type' => 'percentage', 'tax_value' => 10,
            'additional_charge' => 0, 'round_off' => 0, 'action' => 'issue',
        ];
    }

    private function superAdmin(): User
    {
        $user = User::factory()->create();
        $role = Role::query()->create(['name' => 'Super Admin', 'slug' => 'super-admin', 'role_for' => 'admin', 'is_active' => true]);
        $user->roles()->attach($role);

        return $user;
    }
}
