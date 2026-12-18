<?php

namespace App\Services;

use App\Models\Review;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Throwable;

/** Public reviews for any reviewable module record (such as a product). Modules are listed in config/reviews.php. */
class ReviewService
{
    public function __construct(private readonly MediaService $media) {}

    /**
     * Resolve the record being reviewed. `$reference` is an id or a slug. Returns null when the module is not
     * reviewable, not installed, or the record is not publicly visible.
     */
    public function resolve(string $module, string $reference): ?Model
    {
        $definition = config("reviews.modules.{$module}");

        if (! is_array($definition)) {
            return null;
        }

        $class = Relation::getMorphedModel($definition['type']) ?? (class_exists($definition['type']) ? $definition['type'] : null);

        if ($class === null) {
            return null;
        }

        /** @var Model $model */
        $model = new $class;
        $query = $class::query()->where($model->qualifyColumn('status'), $definition['status']);

        if (ctype_digit($reference)) {
            return $query->whereKey((int) $reference)->first();
        }

        // Every reviewable module (see config/reviews.php) has a slug column.
        return $query->where($model->qualifyColumn('slug'), $reference)->first();
    }

    public function paginate(Model $reviewable, string $module, Request $request): LengthAwarePaginator
    {
        $query = $this->approved($reviewable, $module)->with('images')
            ->when($request->integer('rating') >= 1 && $request->integer('rating') <= 5, fn (Builder $builder) => $builder->where('rating', $request->integer('rating')))
            ->when(trim((string) $request->query('search')) !== '', fn (Builder $builder) => $builder->where('comment', 'like', '%'.trim((string) $request->query('search')).'%'));

        match ($request->query('sort')) {
            'highest' => $query->orderByDesc('rating')->orderByDesc('id'),
            'lowest' => $query->orderBy('rating')->orderByDesc('id'),
            default => $query->orderByDesc('id'),
        };

        return $query->paginate(min(max($request->integer('per_page', 10), 1), 50));
    }

    /**
     * Average, count, star distribution and per-aspect averages over approved reviews.
     *
     * @return array{average: float|null, count: int, distribution: array<int, int>, breakdown: array<string, float>}
     */
    public function summary(Model $reviewable, string $module): array
    {
        $base = fn (): Builder => $this->approved($reviewable, $module);
        $count = $base()->count();
        $perStar = $base()->groupBy('rating')->selectRaw('rating, COUNT(*) as total')->pluck('total', 'rating');

        $sums = [];
        $counts = [];

        foreach ($base()->whereNotNull('breakdown')->limit(2000)->pluck('breakdown') as $breakdown) {
            foreach ((array) $breakdown as $key => $value) {
                if (! is_numeric($value)) {
                    continue;
                }

                $sums[$key] = ($sums[$key] ?? 0) + (float) $value;
                $counts[$key] = ($counts[$key] ?? 0) + 1;
            }
        }

        return [
            'average' => $count > 0 ? round((float) $base()->avg('rating'), 1) : null,
            'count' => $count,
            'distribution' => collect([5, 4, 3, 2, 1])->mapWithKeys(fn (int $star): array => [$star => (int) ($perStar[$star] ?? 0)])->all(),
            'breakdown' => collect($sums)->map(fn (float $sum, string $key): float => round($sum / $counts[$key], 1))->all(),
        ];
    }

    /** @param array<string, mixed> $data */
    public function submit(Model $reviewable, string $module, array $data, Request $request): Review
    {
        $approved = (bool) config('reviews.auto_approve');
        // Keep only the aspect keys the site allows (config/reviews.php).
        $breakdown = array_intersect_key((array) ($data['breakdown'] ?? []), array_flip(config('reviews.breakdown_keys', [])));

        $uploads = [];

        try {
            return DB::transaction(function () use ($reviewable, $module, $data, $request, $approved, $breakdown, &$uploads): Review {
                $review = Review::query()->create([
                    'module_key' => $module,
                    'reviewable_type' => $reviewable->getMorphClass(),
                    'reviewable_id' => $reviewable->getKey(),
                    'name' => $data['name'],
                    'email' => $data['email'],
                    'title' => $data['title'] ?? null,
                    'rating' => $data['rating'],
                    'breakdown' => $breakdown ?: null,
                    'comment' => $data['comment'],
                    'source' => 'web',
                    'ip_address' => $request->ip(),
                    'user_agent' => substr((string) $request->userAgent(), 0, 1000),
                    'status' => $approved ? 'approved' : 'pending',
                    'approved_at' => $approved ? now() : null,
                ]);

                foreach ($data['images'] ?? [] as $index => $file) {
                    $image = $this->media->upload($file, [
                        'directory' => 'reviews',
                        'visibility' => 'public',
                        'library_visible' => false,
                        'generate_thumbnail' => true,
                        'strip_metadata' => true,
                    ]);
                    $uploads[] = $image;
                    $review->images()->attach($image->id, ['collection' => 'review_images', 'sort_order' => $index]);
                }

                return $review;
            });
        } catch (Throwable $exception) {
            foreach ($uploads as $image) {
                try {
                    $this->media->deleteFiles($image);
                } catch (Throwable $cleanupException) {
                    report($cleanupException);
                }
            }

            throw $exception;
        }
    }

    public function alreadyReviewed(Model $reviewable, string $email): bool
    {
        return Review::query()
            ->where('reviewable_type', $reviewable->getMorphClass())
            ->where('reviewable_id', $reviewable->getKey())
            ->where('email', $email)
            ->whereIn('status', ['pending', 'approved'])
            ->exists();
    }

    private function approved(Model $reviewable, string $module): Builder
    {
        return Review::query()
            ->where('module_key', $module)
            ->where('reviewable_type', $reviewable->getMorphClass())
            ->where('reviewable_id', $reviewable->getKey())
            ->where('status', 'approved');
    }
}
