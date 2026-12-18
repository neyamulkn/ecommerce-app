<?php

namespace Modules\MultiVendor\Services;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Notifications\SellerEmailVerificationNotification;
use Throwable;

class SellerPortalAccountService
{
    public function __construct(private readonly SellerPortalSettings $settings) {}

    public function register(array $data): Seller
    {
        $settings = $this->settings->all();

        $seller = DB::transaction(function () use ($data, $settings): Seller {
            $user = User::query()->create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'user_type' => 'vendor',
                'status' => 'active',
            ]);

            if (! $settings['require_email_verification']) {
                $user->forceFill(['email_verified_at' => now()])->save();
            }

            return Seller::query()->create([
                'user_id' => $user->id,
                'display_name' => $data['shop_name'],
                'slug' => (Str::slug($data['shop_name']) ?: 'seller').'-'.$user->id,
                'contact_email' => $data['email'],
                'status' => $settings['require_admin_approval'] ? 'pending' : 'active',
            ]);
        });

        if ($settings['require_email_verification']) {
            $this->sendVerification($seller->user);
        }

        return $seller;
    }

    public function authenticate(string $email, string $password): Seller
    {
        $user = User::query()
            ->where('email', $email)
            ->first();

        if (! $user || ! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages(['email' => ['Invalid email or password.']]);
        }

        $seller = $this->accessibleSellersQuery($user)->first();

        if (! $seller || $user->status !== 'active') {
            throw ValidationException::withMessages(['email' => ['This seller account is not active.']]);
        }

        if ($this->settings->all()['require_email_verification'] && ! $user->hasVerifiedEmail()) {
            throw ValidationException::withMessages(['verification' => ['Verify your email address before signing in.']]);
        }

        $user->forceFill(['last_login_at' => now()])->save();

        return $seller->setRelation('user', $user);
    }

    public function activeSeller(User $user): Seller
    {
        abort_unless($user->status === 'active', 403);

        $activeSellerId = request()->hasSession()
            ? (int) request()->session()->get('seller_active_id', 0)
            : 0;

        if ($user->relationLoaded('sellerPortalAccount')) {
            /** @var Seller $seller */
            $seller = $user->getRelation('sellerPortalAccount');
            if ($seller->status === 'active' && ($activeSellerId === 0 || $activeSellerId === (int) $seller->id)) {
                return $seller->setRelation('user', $user);
            }
        }

        $query = $this->accessibleSellersQuery($user);
        if ($activeSellerId > 0) {
            $query->whereKey($activeSellerId);
        }

        $seller = $query->first();
        abort_unless($seller, 403);

        if (request()->hasSession()) {
            request()->session()->put('seller_active_id', $seller->id);
        }
        $user->setRelation('sellerPortalAccount', $seller);

        return $seller->setRelation('user', $user);
    }

    /** @return list<Seller> */
    public function availableSellers(User $user): array
    {
        return $this->accessibleSellersQuery($user)
            ->select(['sellers.id', 'sellers.user_id', 'sellers.display_name', 'sellers.slug', 'sellers.status'])
            ->limit(100)
            ->get()
            ->all();
    }

    public function switchSeller(User $user, int $sellerId): Seller
    {
        $seller = $this->accessibleSellersQuery($user)->whereKey($sellerId)->firstOrFail();
        request()->session()->put('seller_active_id', $seller->id);
        $user->unsetRelation('sellerPortalAccount');

        return $seller->setRelation('user', $user);
    }

    private function accessibleSellersQuery(User $user): Builder
    {
        return Seller::query()
            ->where('sellers.status', 'active')
            ->where(function (Builder $query) use ($user): void {
                $query->where('sellers.user_id', $user->id)
                    ->orWhereHas('memberships', function (Builder $membership) use ($user): void {
                        $membership->where('user_id', $user->id)->where('status', 'active');
                    });
            })
            ->orderByRaw('CASE WHEN sellers.user_id = ? THEN 0 ELSE 1 END', [$user->id])
            ->orderBy('sellers.id');
    }

    public function sendVerification(User $user): void
    {
        try {
            $user->notify(new SellerEmailVerificationNotification);
        } catch (Throwable $exception) {
            report($exception);
        }
    }

    public function resendVerification(string $email): void
    {
        if (! $this->settings->all()['require_email_verification']) {
            return;
        }

        $user = User::query()->where('email', $email)->first();
        $hasSellerAccess = $user && $this->accessibleSellersQuery($user)->exists();
        if ($user && $hasSellerAccess && ! $user->hasVerifiedEmail()) {
            $this->sendVerification($user);
        }
    }
}
