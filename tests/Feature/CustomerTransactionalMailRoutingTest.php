<?php

namespace Tests\Feature;

use App\Models\CommunicationAccount;
use App\Models\User;
use App\Notifications\CustomerEmailVerificationNotification;
use App\Notifications\CustomerPasswordResetNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerTransactionalMailRoutingTest extends TestCase
{
    use RefreshDatabase;

    public function test_customer_account_emails_fall_back_to_the_default_laravel_mailer(): void
    {
        $user = User::factory()->create();

        $verification = (new CustomerEmailVerificationNotification)->toMail($user);
        $passwordReset = (new CustomerPasswordResetNotification('test-token'))->toMail($user);

        $this->assertNull($verification->mailer);
        $this->assertNull($passwordReset->mailer);
    }

    public function test_customer_account_emails_use_the_transactional_smtp_account(): void
    {
        $account = CommunicationAccount::query()->create([
            'label' => 'Transactional SMTP',
            'channel' => 'email',
            'provider' => 'smtp',
            'settings' => [
                'host' => 'smtp.example.test',
                'port' => 587,
                'encryption' => 'tls',
                'from_address' => 'no-reply@example.test',
                'from_name' => 'Example Store',
            ],
            'encrypted_credentials' => [
                'username' => 'smtp-user',
                'password' => 'smtp-password',
            ],
            'is_active' => true,
            'is_verified' => true,
            'is_default_transactional' => true,
            'health_status' => 'healthy',
        ]);
        $user = User::factory()->create();

        $verification = (new CustomerEmailVerificationNotification)->toMail($user);
        $passwordReset = (new CustomerPasswordResetNotification('test-token'))->toMail($user);
        $mailer = 'communication_account_'.$account->id;

        $this->assertSame($mailer, $verification->mailer);
        $this->assertSame($mailer, $passwordReset->mailer);
        $this->assertSame('smtp.example.test', config("mail.mailers.{$mailer}.host"));
        $this->assertSame('smtp-user', config("mail.mailers.{$mailer}.username"));
    }
}
