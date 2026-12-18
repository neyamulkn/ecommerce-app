<?php

namespace App\Services;

use App\Models\NewsletterSubscriber;

class NewsletterService
{
    public function subscribe(array $data): void
    {
        if (filled($data['website'] ?? null)) {
            return;
        }

        // A repeated signup must neither duplicate the address nor undo an unsubscribe.
        NewsletterSubscriber::query()->firstOrCreate(
            ['email' => $data['email']],
            ['name' => $data['name'] ?? null, 'subscribed_at' => now()],
        );
    }

    public function unsubscribe(NewsletterSubscriber $subscriber): void
    {
        if ($subscriber->unsubscribed_at === null) {
            $subscriber->update(['unsubscribed_at' => now()]);
        }
    }
}
