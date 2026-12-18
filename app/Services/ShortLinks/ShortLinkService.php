<?php

namespace App\Services\ShortLinks;

use App\Events\ShortLinkClicked;
use App\Models\ShortLink;
use App\Support\TimezoneDateTime;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ShortLinkService
{
    public function paginateManual(array $filters): LengthAwarePaginator
    {
        return ShortLink::query()
            ->where('purpose', ShortLink::PURPOSE_MANUAL)
            ->when($filters['search'] ?? null, function ($query, string $search): void {
                $query->where(function ($builder) use ($search): void {
                    $builder->where('title', 'like', "%{$search}%")
                        ->orWhere('destination_url', 'like', "%{$search}%")
                        ->orWhere('token', 'like', "%{$search}%");
                });
            })
            ->latest()
            ->paginate(min(max((int) ($filters['per_page'] ?? 20), 10), 100));
    }

    public function createManual(array $data, int $userId): ShortLink
    {
        return $this->create(
            destinationUrl: $data['destination_url'],
            title: $data['title'] ?? null,
            expiresAt: filled($data['expires_at'] ?? null)
                ? TimezoneDateTime::toUtc($data['expires_at'])
                : null,
            createdBy: $userId,
        );
    }

    public function createTracked(
        string $destinationUrl,
        Model $linkable,
        string $channel,
        ?int $createdBy = null,
    ): ShortLink {
        $destinationUrl = $this->validatedDestination($destinationUrl);
        $hash = hash('sha256', $destinationUrl);

        return ShortLink::query()->firstOrCreate(
            [
                'purpose' => ShortLink::PURPOSE_SYSTEM,
                'linkable_type' => $linkable->getMorphClass(),
                'linkable_id' => $linkable->getKey(),
                'channel' => $channel,
                'destination_hash' => $hash,
            ],
            [
                'token' => $this->uniqueToken(),
                'destination_url' => $destinationUrl,
                'is_active' => true,
                'created_by' => $createdBy,
            ],
        );
    }

    public function setActive(ShortLink $shortLink, bool $active): ShortLink
    {
        abort_unless($shortLink->purpose === ShortLink::PURPOSE_MANUAL, 404);
        $shortLink->update(['is_active' => $active]);

        return $shortLink->refresh();
    }

    public function deleteManual(ShortLink $shortLink): void
    {
        abort_unless($shortLink->purpose === ShortLink::PURPOSE_MANUAL, 404);
        $shortLink->delete();
    }

    public function bulkManualAction(array $payload): array
    {
        $ids = array_values(array_unique($payload['selection']['ids']));
        $query = ShortLink::query()
            ->where('purpose', ShortLink::PURPOSE_MANUAL)
            ->whereKey($ids);

        $processed = $payload['action'] === 'delete'
            ? $query->delete()
            : $query->update(['is_active' => (bool) $payload['values']['is_active']]);

        return [
            'action' => $payload['action'],
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function follow(string $token): string
    {
        $shortLink = DB::transaction(function () use ($token): ShortLink {
            $link = ShortLink::query()->where('token', $token)->lockForUpdate()->firstOrFail();
            abort_unless($link->is_active && (! $link->expires_at || $link->expires_at->isFuture()), 404);
            $now = now();
            $link->update([
                'click_count' => $link->click_count + 1,
                'first_clicked_at' => $link->first_clicked_at ?? $now,
                'last_clicked_at' => $now,
            ]);

            return $link->refresh();
        });

        event(new ShortLinkClicked($shortLink->id));

        return $shortLink->destination_url;
    }

    public function shortUrl(ShortLink $shortLink): string
    {
        return route('short-links.redirect', ['token' => $shortLink->token]);
    }

    private function create(
        string $destinationUrl,
        ?string $title = null,
        string $purpose = ShortLink::PURPOSE_MANUAL,
        ?Model $linkable = null,
        ?string $channel = null,
        mixed $expiresAt = null,
        ?int $createdBy = null,
    ): ShortLink {
        $destinationUrl = $this->validatedDestination($destinationUrl);

        return ShortLink::query()->create([
            'token' => $this->uniqueToken(),
            'title' => filled($title) ? trim($title) : null,
            'destination_url' => $destinationUrl,
            'destination_hash' => hash('sha256', $destinationUrl),
            'purpose' => $purpose,
            'linkable_type' => $linkable?->getMorphClass(),
            'linkable_id' => $linkable?->getKey(),
            'channel' => $channel,
            'expires_at' => $expiresAt,
            'is_active' => true,
            'created_by' => $createdBy,
        ]);
    }

    private function validatedDestination(string $destinationUrl): string
    {
        $destinationUrl = trim($destinationUrl);
        $scheme = strtolower((string) parse_url($destinationUrl, PHP_URL_SCHEME));

        if (filter_var($destinationUrl, FILTER_VALIDATE_URL) === false
            || ! in_array($scheme, ['http', 'https'], true)) {
            throw ValidationException::withMessages([
                'destination_url' => 'Enter a valid HTTP or HTTPS destination URL.',
            ]);
        }

        return $destinationUrl;
    }

    private function uniqueToken(): string
    {
        do {
            $token = Str::random(10);
        } while (ShortLink::query()->where('token', $token)->exists());

        return $token;
    }
}
