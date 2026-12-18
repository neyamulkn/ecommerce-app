<?php

namespace App\Jobs;

use App\Models\InboxMessageDelivery;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Mail;
use Throwable;

class SendInboxEnquiryReply implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    public int $backoff = 30;

    public function __construct(public readonly int $deliveryId) {}

    public function handle(): void
    {
        $delivery = InboxMessageDelivery::query()
            ->with(['message.item.contact'])
            ->findOrFail($this->deliveryId);
        $message = $delivery->message;
        $recipient = $message?->item?->contact?->email;

        if (! $message || blank($recipient)) {
            $this->failDelivery($delivery, 'The enquiry does not have a valid email recipient.');

            return;
        }

        $delivery->increment('attempts');
        $delivery->update(['last_attempt_at' => now(), 'status' => 'sending', 'error_message' => null]);

        try {
            Mail::raw((string) $message->body, function ($mail) use ($recipient, $message): void {
                $mail->to($recipient)
                    ->subject('Re: '.$message->item->subject);
            });

            $now = now();
            $delivery->update(['status' => 'sent', 'sent_at' => $now]);
            $message->update(['status' => 'sent', 'sent_at' => $now]);
        } catch (Throwable $exception) {
            $this->failDelivery($delivery, $exception->getMessage());
            throw $exception;
        }
    }

    private function failDelivery(InboxMessageDelivery $delivery, string $error): void
    {
        $delivery->update([
            'status' => 'failed',
            'error_message' => mb_substr($error, 0, 2000),
            'last_attempt_at' => now(),
        ]);
        $delivery->message?->update(['status' => 'failed', 'failed_at' => now()]);
    }
}
