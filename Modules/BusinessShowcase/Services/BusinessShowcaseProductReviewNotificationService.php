<?php

namespace Modules\BusinessShowcase\Services;

use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Log;
use Modules\BusinessShowcase\Models\BusinessShowcaseProductReview;
use Throwable;

class BusinessShowcaseProductReviewNotificationService
{
    private const REVIEW_PERMISSIONS = [
        'business-showcase-reviews',
        'business-showcase-reviews-moderate',
    ];

    public function __construct(private readonly NotificationService $notifications) {}

    public function submitted(BusinessShowcaseProductReview $review): void
    {
        try {
            $recipientIds = $this->recipientIds();

            if ($recipientIds === []) {
                return;
            }

            $review->loadMissing('product:id,name,slug');
            $productName = $review->product?->name ?: 'a product';

            $this->notifications->send(
                type: 'business_showcase_product_review_submitted',
                title: 'New Product Review',
                message: "{$review->reviewer_name} submitted a {$review->rating}-star review for {$productName}.",
                recipientIds: $recipientIds,
                notifiable: $review,
                data: [
                    'review_id' => $review->getKey(),
                    'product_id' => $review->product_id,
                    'product_name' => $productName,
                    'rating' => $review->rating,
                    'status' => $review->status,
                    'route' => '/business-showcase/reviews?status=pending',
                ],
                createdBy: null,
                channel: NotificationService::CHANNEL_DATABASE,
                priority: 2,
                panel: 'admin',
                channels: [NotificationService::CHANNEL_DATABASE],
            );
        } catch (Throwable $exception) {
            Log::warning('Business Showcase product review notification failed.', [
                'review_id' => $review->getKey(),
                'exception' => $exception->getMessage(),
            ]);
        }
    }

    private function recipientIds(): array
    {
        return User::query()
            ->where('status', 'active')
            ->whereHas('roles', fn (Builder $roles): Builder => $roles
                ->where('is_active', true)
                ->where(fn (Builder $role): Builder => $role
                    ->where('slug', 'super-admin')
                    ->orWhereHas('permissions', fn (Builder $permissions): Builder => $permissions
                        ->where('status', true)
                        ->whereIn('permission_key', self::REVIEW_PERMISSIONS))))
            ->distinct()
            ->pluck('id')
            ->map(fn (mixed $id): int => (int) $id)
            ->all();
    }
}
