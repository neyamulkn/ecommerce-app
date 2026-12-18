<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Invoice;
use App\Models\User;
use App\Services\CustomerPortal\CustomerAccountService;
use App\Services\CustomerPortalSettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

/** Someone who ordered as a guest and later opens an account keeps one customer record, with their history. */
class GuestCustomerClaimTest extends TestCase
{
    use RefreshDatabase;

    private Customer $guest;

    protected function setUp(): void
    {
        parent::setUp();

        Notification::fake();
        $this->guest = Customer::query()->create(['customer_code' => 'C-3001', 'name' => 'Nusrat Jahan', 'email' => 'nusrat@example.com', 'phone' => '01711000000']);
        Invoice::query()->create([
            'invoice_no' => 'INV-000901', 'customer_id' => $this->guest->id, 'billing_name' => 'Nusrat Jahan', 'billing_email' => 'nusrat@example.com',
            'currency' => 'BDT', 'subtotal' => 5000, 'total' => 5000, 'paid_amount' => 0, 'due_amount' => 5000,
            'status' => 'sent', 'payment_status' => 'unpaid', 'issue_date' => now()->toDateString(), 'issued_at' => now(),
        ]);
    }

    public function test_the_guest_record_is_claimed_only_once_the_email_is_verified(): void
    {
        $this->partialMock(CustomerPortalSettingsService::class, fn ($mock) => $mock->shouldReceive('requiresEmailVerification')->andReturn(true));
        $user = app(CustomerAccountService::class)->register(['first_name' => 'Nusrat', 'last_name' => 'Jahan', 'email' => 'nusrat@example.com', 'password' => 'Secret-pass-123']);
        $signUpRecord = $user->customer;

        // Not verified yet: typing someone's email must not hand over their record.
        $this->assertNotSame($this->guest->id, $signUpRecord->id);
        $this->assertNull($this->guest->fresh()->portal_user_id);

        $this->get(URL::temporarySignedRoute('customer.verification.verify', now()->addHour(), ['id' => $user->id, 'hash' => sha1($user->email)]))->assertRedirect();

        $this->assertSame($this->guest->id, (int) $user->fresh()->customer->id);
        $this->assertTrue((bool) $this->guest->fresh()->portal_enabled);
        $this->assertSoftDeleted('customers', ['id' => $signUpRecord->id]);
        $this->assertSame(1, Customer::query()->where('email', 'nusrat@example.com')->count());
    }

    public function test_a_verified_sign_up_claims_it_straight_away(): void
    {
        $user = app(CustomerAccountService::class)->register(['first_name' => 'Nusrat', 'email' => 'nusrat@example.com', 'password' => 'Secret-pass-123'], true);

        $this->assertSame($this->guest->id, (int) $user->customer->id);
        // Blanks on the guest record are filled from the sign-up.
        $this->assertSame('Nusrat', $this->guest->fresh()->first_name);
    }

    public function test_a_record_another_account_already_has_is_left_alone(): void
    {
        $other = User::factory()->create(['user_type' => 'customer', 'email' => 'someone@example.com']);
        $this->guest->forceFill(['portal_user_id' => $other->id, 'portal_enabled' => true])->save();

        $user = app(CustomerAccountService::class)->register(['first_name' => 'Nusrat', 'email' => 'nusrat@example.com', 'password' => 'Secret-pass-123'], true);

        $this->assertNotSame($this->guest->id, (int) $user->customer->id);
        $this->assertSame($other->id, (int) $this->guest->fresh()->portal_user_id);
    }
}
