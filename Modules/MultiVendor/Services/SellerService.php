<?php

namespace Modules\MultiVendor\Services;

use App\Models\User;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\Seller;

class SellerService
{
    public function paginate(array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return Seller::query()
            ->select(['id', 'user_id', 'display_name', 'slug', 'contact_email', 'contact_phone', 'status'])
            ->with('user:id,name,email,status')
            ->when($search !== '', fn ($query) => $query->where(fn ($query) => $query
                ->where('display_name', 'like', $search.'%')
                ->orWhere('slug', 'like', $search.'%')))
            ->when(filled($filters['status'] ?? null), fn ($query) => $query->where('status', $filters['status']))
            ->when($search !== '',
                fn ($query) => $query->orderBy('display_name')->orderBy('id'),
                fn ($query) => $query->orderByDesc('id'))
            ->cursorPaginate(min(100, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function options(array $filters): array
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $selectedId = (int) ($filters['selected_id'] ?? 0);

        return Seller::query()
            ->select(['id', 'display_name', 'status', 'user_id'])
            ->where(fn ($query) => $query
                ->where(fn ($query) => $query->where('status', 'active')
                    ->whereHas('user', fn ($query) => $query->where('status', 'active')))
                ->when($selectedId > 0, fn ($query) => $query->orWhereKey($selectedId)))
            ->when($search !== '', fn ($query) => $query->where('display_name', 'like', $search.'%'))
            ->orderBy('display_name')
            ->orderBy('id')
            ->limit(min(50, max(1, (int) ($filters['limit'] ?? 20))))
            ->get()
            ->map(fn (Seller $seller): array => [
                'id' => $seller->id,
                'name' => $seller->display_name,
                'description' => $seller->status === 'active' ? '' : 'Inactive seller',
            ])
            ->all();
    }

    public function userOptions(array $filters): array
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $selectedId = (int) ($filters['selected_id'] ?? 0);

        return User::query()
            ->select(['id', 'name', 'email', 'status'])
            ->whereIn('user_type', ['admin', 'vendor'])
            ->where(fn ($query) => $query
                ->where(fn ($query) => $query->where('status', 'active')
                    ->whereNotIn('id', Seller::withTrashed()->select('user_id')))
                ->when($selectedId > 0, fn ($query) => $query->orWhereKey($selectedId)))
            ->when($search !== '', fn ($query) => $query->where(fn ($query) => $query
                ->where('name', 'like', $search.'%')
                ->orWhere('email', 'like', $search.'%')))
            ->orderBy('name')
            ->orderBy('id')
            ->limit(min(50, max(1, (int) ($filters['limit'] ?? 20))))
            ->get()
            ->map(fn (User $user): array => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status,
            ])
            ->all();
    }

    public function save(?Seller $seller, array $data): Seller
    {
        $seller ??= new Seller;
        if ($seller->exists && (int) $seller->user_id !== (int) $data['user_id'] && $seller->products()->exists()) {
            throw ValidationException::withMessages([
                'user_id' => 'Reassign this seller’s products before changing the linked account.',
            ]);
        }
        $seller->fill($data);
        if (! $seller->exists) {
            $base = Str::slug($data['display_name']) ?: 'seller';
            $slug = $base;
            $suffix = 2;
            while (Seller::withTrashed()->where('slug', $slug)->exists()) {
                $slug = $base.'-'.$suffix++;
            }
            $seller->slug = $slug;
        }
        $seller->save();

        return $seller->load('user:id,name,email,status');
    }

    public function delete(Seller $seller): void
    {
        if ($seller->products()->exists()) {
            throw ValidationException::withMessages([
                'seller' => 'Reassign this seller’s products before deleting the seller.',
            ]);
        }
        $seller->delete();
    }

    public function approve(Seller $seller): Seller
    {
        $seller->update(['status' => 'active']);

        return $seller->load('user:id,name,email,status');
    }
}
