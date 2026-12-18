<?php

namespace App\Services;

use App\Models\Review;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Support\Facades\DB;
use Throwable;

class AdminReviewService
{
    public function __construct(private readonly MediaService $media) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        return Review::query()->withCount('images')
            ->when($filters['module_key'] ?? null, fn ($query, $module) => $query->where('module_key', $module))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when($filters['rating'] ?? null, fn ($query, $rating) => $query->where('rating', $rating))
            ->when(trim($filters['search'] ?? '') !== '', function ($query) use ($filters): void {
                $search = '%'.trim($filters['search']).'%';
                $query->where(fn ($query) => $query->where('name', 'like', $search)->orWhere('email', 'like', $search)->orWhere('title', 'like', $search)->orWhere('comment', 'like', $search));
            })
            ->orderByDesc('id')->paginate($filters['per_page'] ?? 15);
    }

    /**
     * Adds what each review is about (title and public page) as `subject_summary`: one query per reviewed type, and
     * nothing for a type whose module is not installed, so the list never breaks on an uninstalled module.
     *
     * @param  iterable<Review>  $reviews
     */
    public function attachSubjects(iterable $reviews): void
    {
        $paths = collect(config('reviews.modules', []))->mapWithKeys(fn (array $definition, string $key): array => [$key => $definition['path'] ?? null]);

        collect($reviews)->groupBy('reviewable_type')->each(function ($group, string $type) use ($paths): void {
            $class = Relation::getMorphedModel($type) ?? $type;

            if (! class_exists($class)) {
                return;
            }

            $records = $class::query()->whereKey($group->pluck('reviewable_id')->unique()->all())->get()->keyBy(fn ($record) => $record->getKey());

            foreach ($group as $review) {
                $record = $records->get($review->reviewable_id);
                $path = $paths->get($review->module_key);

                $review->setAttribute('subject_summary', $record ? [
                    'title' => $record->getAttribute('title') ?? $record->getAttribute('name'),
                    'url' => $path && $record->getAttribute('slug') ? rtrim($path, '/').'/'.$record->getAttribute('slug') : null,
                ] : null);
            }
        });
    }

    public function modules(): array
    {
        return collect(array_keys(config('reviews.modules', [])))
            ->merge(Review::query()->whereNotNull('module_key')->distinct()->pluck('module_key'))
            ->unique()->sort()->map(fn ($key): array => ['value' => $key, 'label' => ucwords(str_replace('_', ' ', $key))])->values()->all();
    }

    public function status(Review $review, string $status, int $userId): Review
    {
        $review->update([
            'status' => $status,
            'approved_by' => $status === 'approved' ? $userId : null,
            'approved_at' => $status === 'approved' ? now() : null,
        ]);

        return $review;
    }

    public function reply(Review $review, ?string $reply, int $userId): Review
    {
        $reply = trim($reply ?? '');
        $review->update([
            'reply' => $reply ?: null,
            'replied_by' => $reply !== '' ? $userId : null,
            'replied_at' => $reply !== '' ? now() : null,
        ]);

        return $review;
    }

    public function delete(Review $review): void
    {
        DB::transaction(function () use ($review): void {
            $images = $review->images()->get();
            $review->images()->detach();
            $review->forceDelete();

            DB::afterCommit(function () use ($images): void {
                foreach ($images as $image) {
                    if ($image->library_visible || DB::table('mediables')->where('media_id', $image->id)->exists()) {
                        continue;
                    }
                    try {
                        $this->media->deleteFiles($image);
                        $image->forceDelete();
                    } catch (Throwable $exception) {
                        report($exception);
                    }
                }
            });
        });
    }

    public function bulkAction(array $payload, int $userId): array
    {
        return DB::transaction(function () use ($payload, $userId): array {
            $reviews = Review::query()->whereKey($payload['selection']['ids'])->lockForUpdate()->get();
            foreach ($reviews as $review) {
                if ($payload['action'] === 'delete') {
                    $this->delete($review);
                } else {
                    $status = match ($payload['action']) {
                        'approve' => 'approved',
                        'reject' => 'rejected',
                        default => 'pending',
                    };
                    $this->status($review, $status, $userId);
                }
            }

            return ['processed_count' => $reviews->count(), 'skipped_count' => count($payload['selection']['ids']) - $reviews->count()];
        });
    }
}
