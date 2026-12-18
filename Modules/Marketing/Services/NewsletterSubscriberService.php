<?php

namespace Modules\Marketing\Services;

use App\Models\NewsletterSubscriber;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class NewsletterSubscriberService
{
    private function query(array $filters): Builder
    {
        return NewsletterSubscriber::query()
            ->when($filters['search'] ?? null, fn (Builder $q, string $search) => $q->where(fn (Builder $match) => $match->where('email', 'like', "%{$search}%")->orWhere('name', 'like', "%{$search}%")))
            ->when(($filters['status'] ?? '') === 'subscribed', fn (Builder $q) => $q->whereNull('unsubscribed_at'))
            ->when(($filters['status'] ?? '') === 'unsubscribed', fn (Builder $q) => $q->whereNotNull('unsubscribed_at'));
    }

    public function paginate(array $filters): LengthAwarePaginator
    {
        return $this->query($filters)->latest('id')->paginate($filters['per_page'] ?? 20);
    }

    public function import(array $data): array
    {
        $emails = array_values(array_unique($data['emails']));
        if ($data['preview'] ?? false) {
            $existing = NewsletterSubscriber::query()->whereIn('email', $emails)->pluck('email')->all();

            return [
                'new' => count($emails) - count($existing),
                'existing' => count($existing),
                'duplicates' => count($data['emails']) - count($emails),
                'skipped_addresses' => $existing,
            ];
        }
        $now = now();
        $inserted = DB::transaction(function () use ($emails, $data, $now): int {
            $count = 0;
            foreach (array_chunk($emails, 200) as $chunk) {
                $count += DB::table('newsletter_subscribers')->insertOrIgnore(array_map(fn (string $email) => [
                    'email' => $email,
                    'name' => count($emails) === 1 ? ($data['name'] ?? null) : null,
                    'subscribed_at' => $now,
                    'created_at' => $now,
                    'updated_at' => $now,
                ], $chunk));
            }

            return $count;
        });

        return ['added' => $inserted, 'skipped' => count($emails) - $inserted];
    }

    public function update(NewsletterSubscriber $subscriber, array $data): NewsletterSubscriber
    {
        if ($subscriber->unsubscribed_at !== null && $subscriber->email !== $data['email']) {
            throw ValidationException::withMessages(['email' => 'An unsubscribed address cannot be changed. Add a new subscriber for a different address.']);
        }
        $subscriber->update($data);

        return $subscriber->refresh();
    }

    public function bulk(string $action, array $ids): int
    {
        return DB::transaction(function () use ($action, $ids): int {
            $query = NewsletterSubscriber::query()->whereIn('id', $ids);

            return $action === 'delete'
                ? $query->delete()
                : $query->whereNull('unsubscribed_at')->update(['unsubscribed_at' => now()]);
        });
    }

    public function export(array $filters): StreamedResponse
    {
        return response()->streamDownload(function () use ($filters): void {
            $output = fopen('php://output', 'w');
            fwrite($output, "\xEF\xBB\xBF");
            fputcsv($output, ['Name', 'Email', 'Status', 'Subscribed At', 'Unsubscribed At']);
            $this->query($filters)->select(['id', 'name', 'email', 'subscribed_at', 'unsubscribed_at'])->chunkById(200, function ($subscribers) use ($output): void {
                foreach ($subscribers as $subscriber) {
                    fputcsv($output, array_map(\App\Support\CsvCell::safe(...), [
                        $subscriber->name, $subscriber->email, $subscriber->unsubscribed_at ? 'Unsubscribed' : 'Subscribed',
                        $subscriber->subscribed_at ? \App\Support\TimezoneDateTime::forDisplay($subscriber->subscribed_at, business_timezone())->format('Y-m-d H:i:s') : null,
                        $subscriber->unsubscribed_at ? \App\Support\TimezoneDateTime::forDisplay($subscriber->unsubscribed_at, business_timezone())->format('Y-m-d H:i:s') : null,
                    ]));
                }
            });
            fclose($output);
        }, 'newsletter-subscribers.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
