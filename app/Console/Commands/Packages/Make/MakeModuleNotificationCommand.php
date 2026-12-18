<?php

namespace App\Console\Commands\Packages\Make;

use App\Console\Commands\Packages\Concerns\GeneratesModuleArtifacts;

class MakeModuleNotificationCommand extends GeneratesModuleArtifacts
{
    protected $signature = 'module:make-notification {name} {module} {--queued} {--force}';

    protected $description = 'Create a notification inside a module.';

    public function handle(): int
    {
        $module = $this->moduleNames($this->targetModule());
        $class = $this->className($this->targetName());
        $path = $this->modulePath($module['studly'], "Notifications/{$class}.php");
        $queuedImport = $this->option('queued') ? "use Illuminate\\Contracts\\Queue\\ShouldQueue;\n" : '';
        $queuedContract = $this->option('queued') ? ' implements ShouldQueue' : '';

        $contents = <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Notifications;

use Illuminate\\Bus\\Queueable;
{$queuedImport}use Illuminate\\Notifications\\Messages\\MailMessage;
use Illuminate\\Notifications\\Notification;

class {$class} extends Notification{$queuedContract}
{
    use Queueable;

    /**
     * Create a new notification instance.
     */
    public function __construct()
    {
        //
    }

    /**
     * Get the notification's delivery channels.
     *
     * @return array<int, string>
     */
    public function via(object \$notifiable): array
    {
        return ['mail'];
    }

    /**
     * Get the mail representation of the notification.
     */
    public function toMail(object \$notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('{$module['title']} Notification')
            ->line('A {$module['title']} notification was triggered.')
            ->action('View Details', url('/'))
            ->line('Thank you for using our application.');
    }

    /**
     * Get the array representation of the notification.
     *
     * @return array<string, mixed>
     */
    public function toArray(object \$notifiable): array
    {
        return [
            //
        ];
    }
}
PHP;

        $this->writeGeneratedFile($path, $contents, $this->force());

        return self::SUCCESS;
    }
}
