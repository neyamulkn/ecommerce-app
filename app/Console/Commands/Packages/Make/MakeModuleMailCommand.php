<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;
use Illuminate\Support\Str;

class MakeModuleMailCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-mail {name} {module} {--force}';

    protected $description = 'Create a mailable inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName());
        $subject = Str::headline($class);
        $view = Str::kebab($class);
        $path = $this->modulePath($module['studly'], "Mail/{$class}.php");
        $viewPath = $this->modulePath($module['studly'], "Resources/views/mail/{$view}.blade.php");

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Mail;

use Illuminate\\Bus\\Queueable;
use Illuminate\\Mail\\Mailable;
use Illuminate\\Mail\\Mailables\\Content;
use Illuminate\\Mail\\Mailables\\Envelope;
use Illuminate\\Queue\\SerializesModels;

class {$class} extends Mailable
{
    use Queueable;
    use SerializesModels;

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: '{$subject}'
        );
    }

    public function content(): Content
    {
        return new Content(
            view: '{$module['slug']}::mail.{$view}',
            with: [
                'appName' => config('app.name'),
            ],
        );
    }
}
PHP;

        $created = $this->writeGeneratedFile($path, $contents, $this->force());

        if ($created || $this->force()) {
            $viewContents = <<<BLADE
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{$subject}</title>
</head>
<body style="margin:0;background:#f4f7fb;color:#1f2937;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f7fb;padding:32px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
                    <tr>
                        <td style="padding:28px 32px;background:#0f766e;color:#ffffff;">
                            <div style="font-size:14px;text-transform:uppercase;letter-spacing:.04em;">{{ \$appName }}</div>
                            <h1 style="margin:10px 0 0;font-size:24px;line-height:1.3;">{$subject}</h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:32px;">
                            <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Hello,</p>
                            <p style="margin:0;font-size:15px;line-height:1.7;color:#374151;">
                                Your {$module['title']} email message is ready.
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:20px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:1.6;">
                            This email was sent from {{ \$appName }}.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
BLADE;

            $this->writeGeneratedFile($viewPath, $viewContents, $this->force());
        }

        return self::SUCCESS;
    }
}
