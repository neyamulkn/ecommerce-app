<?php

namespace App\Services\Communication\Email;

use App\Services\Communication\Contracts\EmailProvider;
use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Illuminate\Support\Facades\Mail;

class SmtpEmailProvider implements EmailProvider
{
    public function key(): string
    {
        return 'smtp';
    }

    public function label(): string
    {
        return 'SMTP';
    }

    public function description(): string
    {
        return 'Gmail, Outlook, Zoho, your hosting mailbox, or any mail server.';
    }

    public function docsUrl(): ?string
    {
        return null;
    }

    public function fields(): array
    {
        return [
            ProviderField::text('host', 'SMTP host', true, ['placeholder' => 'smtp.example.com']),
            ProviderField::number('port', 'Port', true, ['default' => 587]),
            ProviderField::text('username', 'Username'),
            ProviderField::secret('password', 'Password'),
            ProviderField::select('encryption', 'Encryption', ['tls' => 'TLS (STARTTLS)', 'ssl' => 'SSL', 'none' => 'None'], 'tls'),
            ...ProviderField::emailSender(),
        ];
    }

    /** Known mail services, so the admin picks one instead of looking up host and port. */
    public function presets(): array
    {
        return [
            ['key' => 'gmail', 'label' => 'Gmail / Google Workspace', 'host' => 'smtp.gmail.com', 'port' => 587, 'encryption' => 'tls',
                'help' => 'Turn on 2-Step Verification, then use an App Password (not your Google password). Gmail allows about 500 emails a day; Workspace about 2,000.'],
            ['key' => 'outlook', 'label' => 'Outlook / Microsoft 365', 'host' => 'smtp.office365.com', 'port' => 587, 'encryption' => 'tls',
                'help' => 'SMTP AUTH must be turned on for the mailbox in Microsoft 365 admin.'],
            ['key' => 'zoho', 'label' => 'Zoho Mail', 'host' => 'smtp.zoho.com', 'port' => 587, 'encryption' => 'tls',
                'help' => 'Use smtp.zoho.eu or smtp.zoho.in if your account is in those regions.'],
            ['key' => 'yahoo', 'label' => 'Yahoo Mail', 'host' => 'smtp.mail.yahoo.com', 'port' => 587, 'encryption' => 'tls',
                'help' => 'Generate an app password in your Yahoo account security settings.'],
            ['key' => 'hostinger', 'label' => 'Hostinger / hosting mailbox', 'host' => 'smtp.hostinger.com', 'port' => 465, 'encryption' => 'ssl',
                'help' => 'For cPanel and other hosts, use the outgoing server shown in your email account settings, often mail.yourdomain.com.'],
            ['key' => 'mailtrap', 'label' => 'Mailtrap', 'host' => 'live.smtp.mailtrap.io', 'port' => 587, 'encryption' => 'tls',
                'help' => 'Use sandbox.smtp.mailtrap.io to capture test emails instead of sending them.'],
            // Sending services that also offer an API are listed as their own providers, which work better.
        ];
    }

    public function mailerConfig(array $config): array
    {
        $encryption = (string) ($config['encryption'] ?? 'tls');

        return [
            'transport' => 'smtp',
            'host' => $config['host'] ?? null,
            'port' => (int) ($config['port'] ?? 587),
            'encryption' => $encryption !== 'none' ? $encryption : null,
            'username' => $config['username'] ?? null,
            'password' => $config['password'] ?? null,
            'timeout' => (int) ($config['timeout'] ?? 30),
            'local_domain' => config('mail.mailers.smtp.local_domain'),
        ];
    }

    public function verify(array $config): void
    {
        foreach (['host', 'port', 'from_address'] as $key) {
            throw_unless(filled($config[$key] ?? null), new ProviderRequestException("Email {$key} is required."));
        }

        $mailer = 'communication_verify_smtp';
        config(["mail.mailers.{$mailer}" => $this->mailerConfig($config)]);
        app('mail.manager')->purge($mailer);
        $transport = Mail::mailer($mailer)->getSymfonyTransport();

        if (method_exists($transport, 'start')) {
            $transport->start();
            $transport->stop();
        }
    }
}
