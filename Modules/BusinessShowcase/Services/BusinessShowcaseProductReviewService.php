<?php

namespace Modules\BusinessShowcase\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\BusinessShowcase\Models\BusinessShowcaseProductReview;

class BusinessShowcaseProductReviewService
{
    public function counts(): array
    {
        $counts = BusinessShowcaseProductReview::query()
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        return [
            'all' => (int) $counts->sum(),
            'pending' => (int) $counts->get('pending', 0),
            'approved' => (int) $counts->get('approved', 0),
            'rejected' => (int) $counts->get('rejected', 0),
        ];
    }

    public function paginate(array $filters): LengthAwarePaginator
    {
        return BusinessShowcaseProductReview::query()
            ->with('product:id,name,slug,thumbnail')
            ->when($filters['search'] ?? null, fn ($query, string $search) => $query->where(fn ($query) => $query
                ->where('reviewer_name', 'like', "%{$search}%")
                ->orWhere('reviewer_email', 'like', "%{$search}%")
                ->orWhere('review', 'like', "%{$search}%")
                ->orWhereHas('product', fn ($query) => $query->where('name', 'like', "%{$search}%"))))
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('status', $status))
            ->latest('id')
            ->paginate(min(max((int) ($filters['per_page'] ?? 15), 1), 100));
    }

    public function updateStatus(BusinessShowcaseProductReview $review, string $status): BusinessShowcaseProductReview
    {
        $review->update([
            'status' => $status,
            'approved_at' => $status === 'approved' ? ($review->approved_at ?? now()) : null,
        ]);

        return $review->refresh();
    }

    public function delete(BusinessShowcaseProductReview $review): void
    {
        $review->delete();
    }
}
