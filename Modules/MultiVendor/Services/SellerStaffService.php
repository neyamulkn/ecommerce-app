<?php

namespace Modules\MultiVendor\Services;

use App\Models\Role;
use App\Models\User;
use Illuminate\Contracts\Pagination\CursorPaginator;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerMembership;

class SellerStaffService
{
    public function __construct(
        private readonly SellerRoleService $roles,
        private readonly SellerPermissionService $permissions,
        private readonly SellerEntitlementService $entitlements,
    ) {}

    public function paginate(Seller $seller, array $filters): CursorPaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));

        return SellerMembership::query()
            ->select(['id', 'seller_id', 'user_id', 'role_id', 'job_title', 'status'])
            ->with([
                'user:id,name,email,photo,status',
                'role:id,name',
            ])
            ->where('seller_id', $seller->id)
            ->when(! empty($filters['role_id']), fn ($query) => $query->where('role_id', (int) $filters['role_id']))
            ->when(isset($filters['status']) && $filters['status'] !== '', fn ($query) => $query->where('status', $filters['status']))
            ->when($search !== '', fn ($query) => $query->whereHas('user', fn ($user) => $user
                ->where('name', 'like', "%{$search}%")
                ->orWhere('email', 'like', "%{$search}%")))
            ->orderBy('id')
            ->cursorPaginate(min(50, max(1, (int) ($filters['per_page'] ?? 20))));
    }

    public function create(Seller $seller, array $data): SellerMembership
    {
        $role = $this->roles->owned($seller, Role::query()->findOrFail($data['role_id']));
        $this->ensureActiveRole($role);

        try {
            return DB::transaction(function () use ($seller, $data, $role): SellerMembership {
                Seller::query()->whereKey($seller->id)->lockForUpdate()->firstOrFail();
                $staffCount = SellerMembership::query()
                    ->where('seller_id', $seller->id)
                    ->count();
                $this->entitlements->assertWithinLimit(
                    $seller,
                    'staff_account_limit',
                    $staffCount,
                    1,
                    'Staff account',
                );

                $email = strtolower(trim($data['email']));
                $user = User::query()->where('email', $email)->first();

                if (! $user) {
                    if (empty($data['password'])) {
                        throw ValidationException::withMessages(['password' => ['Set a temporary password for a new staff account.']]);
                    }
                    $user = User::query()->create([
                        'name' => $data['name'],
                        'email' => $email,
                        'password' => $data['password'],
                        'user_type' => 'vendor',
                        'status' => 'active',
                        'email_verified_at' => now(),
                    ]);
                }

                if ((int) $seller->user_id === (int) $user->id) {
                    throw ValidationException::withMessages(['email' => ['The seller owner already has full access.']]);
                }

                if ($user->status !== 'active') {
                    throw ValidationException::withMessages(['email' => ['This user account is inactive. Activate it before adding seller access.']]);
                }

                if (SellerMembership::query()->where('seller_id', $seller->id)->where('user_id', $user->id)->exists()) {
                    throw ValidationException::withMessages(['email' => ['This user is already a staff member of this seller.']]);
                }

                $membership = SellerMembership::query()->create([
                    'seller_id' => $seller->id,
                    'user_id' => $user->id,
                    'role_id' => $role->id,
                    'job_title' => $data['job_title'] ?? null,
                    'status' => $data['status'] ?? 'active',
                ]);
                $this->permissions->forget($seller, $user);

                return $membership->load(['user:id,name,email,photo,status', 'role:id,name']);
            });
        } catch (QueryException $exception) {
            if ($this->isUniqueConstraintViolation($exception)) {
                throw ValidationException::withMessages([
                    'email' => ['This account is already a staff member of this seller. Refresh the list and try again.'],
                ]);
            }

            throw $exception;
        }
    }

    public function update(Seller $seller, SellerMembership $membership, array $data): SellerMembership
    {
        $this->owned($seller, $membership);
        $role = $this->roles->owned($seller, Role::query()->findOrFail($data['role_id']));
        $this->ensureActiveRole($role);
        $membership->update([
            'role_id' => $role->id,
            'job_title' => $data['job_title'] ?? null,
            'status' => $data['status'] ?? 'active',
        ]);
        $this->permissions->forget($seller, $membership->user_id);

        return $membership->load(['user:id,name,email,photo,status', 'role:id,name']);
    }

    public function delete(Seller $seller, SellerMembership $membership): void
    {
        $this->owned($seller, $membership);
        $userId = $membership->user_id;
        $membership->delete();
        $this->permissions->forget($seller, $userId);
    }

    private function owned(Seller $seller, SellerMembership $membership): void
    {
        abort_unless((int) $membership->seller_id === (int) $seller->id, 404);
    }

    private function ensureActiveRole(Role $role): void
    {
        if (! $role->is_active) {
            throw ValidationException::withMessages(['role_id' => ['Select an active seller role.']]);
        }
    }

    private function isUniqueConstraintViolation(QueryException $exception): bool
    {
        $sqlState = (string) ($exception->errorInfo[0] ?? $exception->getCode());
        $driverCode = (int) ($exception->errorInfo[1] ?? 0);
        $message = strtolower($exception->getMessage());

        return $sqlState === '23505'
            || ($sqlState === '23000' && ($driverCode === 1062 || str_contains($message, 'unique')));
    }
}
