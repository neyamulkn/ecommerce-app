<?php

namespace Modules\MultiVendor\Services;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Notifications\SellerPasswordResetNotification;

class SellerPasswordResetService
{
    public function requestLink(string $email): void
    {
        $user = $this->sellerUser($email);
        if (! $user) {
            return;
        }

        Password::broker('users')->sendResetLink(
            ['email' => $user->email],
            fn (User $notifiable, string $token) => $notifiable->notify(new SellerPasswordResetNotification($token)),
        );
    }

    public function reset(array $data): void
    {
        if (! $this->sellerUser($data['email'])) {
            throw ValidationException::withMessages(['token' => ['This reset link is invalid or expired.']]);
        }

        $status = Password::broker('users')->reset(
            $data,
            function (User $user, string $password): void {
                $user->forceFill([
                    'password' => Hash::make($password),
                    'remember_token' => Str::random(60),
                ])->save();
                $user->tokens()->delete();
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['token' => ['This reset link is invalid or expired. Request a new link.']]);
        }
    }

    private function sellerUser(string $email): ?User
    {
        return User::query()
            ->where('email', $email)
            ->where('status', 'active')
            ->where(function ($query): void {
                $query->whereExists(fn ($owner) => $owner
                    ->selectRaw('1')
                    ->from('sellers')
                    ->whereColumn('sellers.user_id', 'users.id')
                    ->where('sellers.status', 'active')
                    ->whereNull('sellers.deleted_at'))
                    ->orWhereExists(fn ($member) => $member
                        ->selectRaw('1')
                        ->from('seller_memberships')
                        ->join('sellers', 'sellers.id', '=', 'seller_memberships.seller_id')
                        ->whereColumn('seller_memberships.user_id', 'users.id')
                        ->where('seller_memberships.status', 'active')
                        ->where('sellers.status', 'active')
                        ->whereNull('sellers.deleted_at'));
            })
            ->first();
    }
}
