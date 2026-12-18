<?php

namespace Database\Seeders\Support;

use App\Models\Review;
use Illuminate\Database\Eloquent\Model;

/** Approved demo reviews for any reviewable record (product, seller...). Re-running replaces the previous demo reviews. */
final class DemoReviews
{
    private const REVIEWERS = [
        'Abigail Elizabeth', 'Daniel Carter', 'Sophia Rahman', 'Liam Johnson', 'Ayesha Khan', 'Noah Williams',
        'Mehedi Hasan', 'Emma Thompson', 'Rafiq Ahmed', 'Olivia Martin', 'Tanvir Islam', 'Isabella Garcia',
    ];

    private const COMMENTS = [
        'ecommerce' => [
            'Exactly as described and the quality is better than I expected. Packaging was neat and delivery arrived a day early.',
            'Great value for money. The size chart was accurate and the fabric feels durable after several washes.',
            'Ordering was simple and the support team answered my question about colour options within minutes.',
            'Bought this as a gift and it was well received. Cash on delivery and order tracking worked smoothly.',
            'Good product overall. The box was slightly dented on arrival, but the item itself was in perfect condition.',
            'Second time ordering from this store. Consistent quality and the return process was easy when I needed an exchange.',
        ],
        'seller' => [
            'Responsive seller with fast dispatch. Items were packed carefully and matched the photos.',
            'Reliable shop. Invoices were clear and the courier tracking number was shared on the same day.',
            'Helpful after-sales support. They replaced a faulty charger without any hassle.',
            'Good communication and fair prices. I would happily buy from this seller again.',
        ],
    ];

    private const TITLES = ['Excellent quality', 'Highly recommended', 'Great value', 'Would buy again', 'Fast delivery', 'As described'];

    private const BREAKDOWN_KEYS = [
        'ecommerce' => ['quality', 'value', 'delivery', 'packaging'],
        'seller' => ['communication', 'dispatch_speed', 'packaging', 'value'],
    ];

    /**
     * @param  array<int, int>  $ratings  star values to cycle through, e.g. [5, 5, 4, 5, 4, 3]
     */
    public static function seed(Model $reviewable, string $module, array $ratings): int
    {
        Review::query()
            ->where('module_key', $module)
            ->where('reviewable_type', $reviewable->getMorphClass())
            ->where('reviewable_id', $reviewable->getKey())
            ->where('source', 'demo')
            ->forceDelete();

        $comments = self::COMMENTS[$module] ?? self::COMMENTS['ecommerce'];
        $keys = self::BREAKDOWN_KEYS[$module] ?? self::BREAKDOWN_KEYS['ecommerce'];
        $offset = (int) $reviewable->getKey();

        foreach (array_values($ratings) as $index => $rating) {
            $name = self::REVIEWERS[($offset + $index) % count(self::REVIEWERS)];
            $createdAt = now()->subDays(3 + $index * 9 + ($offset % 5));

            Review::query()->create([
                'module_key' => $module,
                'reviewable_type' => $reviewable->getMorphClass(),
                'reviewable_id' => $reviewable->getKey(),
                'name' => $name,
                'email' => strtolower(str_replace(' ', '.', $name)).'@example.com',
                'title' => self::TITLES[($offset + $index) % count(self::TITLES)],
                'rating' => $rating,
                'breakdown' => collect($keys)->mapWithKeys(fn (string $key): array => [$key => $rating])->all(),
                'comment' => $comments[($offset + $index) % count($comments)],
                'is_verified' => $index % 3 !== 2,
                'helpful_count' => ($offset * 3 + $index * 2) % 14,
                'source' => 'demo',
                'status' => 'approved',
                'approved_at' => $createdAt,
                'created_at' => $createdAt,
                'updated_at' => $createdAt,
            ]);
        }

        return count($ratings);
    }
}
