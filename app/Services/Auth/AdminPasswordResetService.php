<?php

namespace App\Services\Auth;

use App\Models\User;
use App\Notifications\AdminPasswordResetNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AdminPasswordResetService
{
    public function requestResetLink(string $email): void
    {
        $user = $this->activeAdministrator($email);

        if (! $user) {
            return;
        }

        Password::broker('users')->sendResetLink(
            ['email' => $user->email],
            fn (User $notifiable, string $token) => $notifiable->notify(
                new AdminPasswordResetNotification($token),
            ),
        );
    }

    public function resetPassword(array $data): void
    {
        if (! $this->activeAdministrator($data['email'])) {
            throw ValidationException::withMessages([
                'token' => ['This reset link is invalid or expired.'],
            ]);
        }

        DB::transaction(function () use ($data): void {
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
                throw ValidationException::withMessages([
                    'token' => ['This reset link is invalid or expired. Request a new link.'],
                ]);
            }
        });
    }

    private function activeAdministrator(string $email): ?User
    {
        return User::query()
            ->where('email', $email)
            ->where('user_type', 'admin')
            ->where('status', 'active')
            ->first();
    }
}
