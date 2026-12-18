<?php

namespace Tests\Feature;

use App\Models\ContactFormSubmission;
use App\Services\ContactForms\ContactFormDefinitionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EnquiryFormValidationTest extends TestCase
{
    use RefreshDatabase;

    public function test_an_enquiry_with_script_or_markup_is_rejected_and_not_stored(): void
    {
        $this->submit([
            'full_name' => '<script>alert(1)</script>',
            'email' => 'anika@example.com',
            'phone' => '+880 1700-000000',
            'message' => '<img src=x onerror=alert(1)>',
        ])->assertUnprocessable()->assertJsonValidationErrors(['full_name', 'message']);

        $this->assertSame(0, ContactFormSubmission::query()->count());
    }

    public function test_a_normal_enquiry_is_accepted(): void
    {
        $this->submit([
            'full_name' => "Anika O'Neil-Rahman",
            'email' => 'anika@example.com',
            'phone' => '+880 1700-000000',
            'message' => "Visa for 2 adults & 1 child.\nBudget < 50k.",
        ])->assertOk();

        $this->assertSame(1, ContactFormSubmission::query()->count());
    }

    private function submit(array $values)
    {
        $form = app(ContactFormDefinitionService::class)->enquiry('Visa', 'UK Student Visa');

        return $this->postJson('/api/v1/contact-form/submit', ['token' => $form['submissionToken'], 'values' => $values, 'website' => '']);
    }
}
