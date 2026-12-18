<?php

namespace App\Services\CustomerPortal;

use App\Models\Customer;
use App\Models\CustomerSocialAccount;
use App\Models\User;
use App\Notifications\CustomerPasswordResetNotification;
use App\Services\CustomerPortalService;
use App\Services\CustomerPortalSettingsService;
use App\Services\CustomerService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class CustomerAccountService
{
    public function __construct(
        private readonly CustomerService $customers,
        private readonly CustomerPortalService $portal,
        private readonly CustomerPortalSettingsService $settings,
        private readonly CustomerPhoneNumberService $phoneNumbers,
    ) {}

    public function authenticate(string $identifier, string $password): User
    {
        if (! $this->settings->passwordLoginEnabled()) {
            throw ValidationException::withMessages([
                'identifier' => ['Password login is disabled. Use OTP or an available social login provider.'],
            ]);
        }

        $type = filter_var($identifier, FILTER_VALIDATE_EMAIL) ? 'email' : 'phone';
        if ($type === 'phone') {
            $identifier = $this->phoneNumbers->normalize($identifier, 'identifier');
        }
        if (! $this->settings->passwordIdentifierAllowed($type)) {
            throw ValidationException::withMessages([
                'identifier' => [ucfirst($type).' is not enabled for password login.'],
            ]);
        }

        $user = User::query()
            ->with('customer')
            ->where($type, $identifier)
            ->where('user_type', 'customer')
            ->first();

        if (! $user || ! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages([
                'identifier' => ['The provided credentials are incorrect.'],
            ]);
        }

        if (! $user->customer?->portal_enabled) {
            throw ValidationException::withMessages([
                'identifier' => ['Customer portal access is disabled. Please contact support.'],
            ]);
        }

        if ($user->status !== 'active') {
            throw ValidationException::withMessages([
                'identifier' => [$user->status === 'pending'
                    ? 'Your account is waiting for administrator approval.'
                    : 'Your account is not active. Please contact support.'],
            ]);
        }

        if ($this->requiresEmailVerification() && ! $user->hasVerifiedEmail()) {
            throw ValidationException::withMessages([
                'identifier' => ['Please verify your email address before signing in.'],
            ]);
        }

        $user->forceFill(['last_login_at' => now()])->save();

        return $user;
    }

    public function register(array $data, bool $emailIsVerified = false): User
    {
        $requiresEmailVerification = $this->requiresEmailVerification();
        $registrationStatus = $this->settings->registrationStatus();

        $user = DB::transaction(function () use ($data, $emailIsVerified, $requiresEmailVerification, $registrationStatus): User {
            $name = trim($data['first_name'].' '.($data['last_name'] ?? ''));
            $customer = $this->customers->create([
                'customer_type' => 'individual',
                'first_name' => $data['first_name'],
                'last_name' => $data['last_name'] ?? null,
                'name' => $name,
                'email' => $data['email'] ?? null,
                'phone' => $data['phone'] ?? null,
                'source' => 'customer_portal',
                'status' => $registrationStatus,
            ]);

            $user = $this->portal->provision($customer, [
                'portal_enabled' => true,
                'portal_email' => $data['email'] ?? null,
                'portal_phone' => $data['phone'] ?? null,
                'portal_password' => $data['password'] ?? null,
                'send_set_password_email' => false,
            ]);
            $user->forceFill(['status' => $registrationStatus])->save();

            if (filled($user->email) && (! $requiresEmailVerification || $emailIsVerified)) {
                $user->forceFill(['email_verified_at' => now()])->save();
                $this->claimGuestCustomer($user);
            }

            return $user->load('customer');
        });

        if ($requiresEmailVerification && ! $emailIsVerified && filled($user->email)) {
            try {
                $user->sendEmailVerificationNotification();
            } catch (Throwable $exception) {
                Log::warning('Customer email verification notification could not be sent after registration.', [
                    'user_id' => $user->getKey(),
                    'exception' => $exception->getMessage(),
                ]);
            }
        }

        return $user;
    }

    public function resolveSocialAccount(
        string $provider,
        string $providerUserId,
        string $email,
        string $name,
        string $photo = '',
    ): User {
        $linkedAccount = CustomerSocialAccount::query()
            ->with('user.customer')
            ->where('provider', $provider)
            ->where('provider_user_id', $providerUserId)
            ->first();

        if ($linkedAccount) {
            $user = $linkedAccount->user;

            if (! $user || $user->user_type !== 'customer' || ! $user->customer) {
                throw ValidationException::withMessages([
                    'social' => ['This social account is not linked to a customer account.'],
                ]);
            }

            $linkedAccount->update(['email' => $email]);
            $this->markSocialEmailVerified($user);
            $this->syncSocialPhoto($user, $photo);

            return $user->refresh()->load('customer');
        }

        $user = User::query()->where('email', $email)->first();

        if ($user && ($user->user_type !== 'customer' || ! $user->customer)) {
            throw ValidationException::withMessages([
                'email' => ['An account already uses this email address and cannot use customer social login.'],
            ]);
        }

        if (! $user) {
            if (! $this->settings->registrationEnabled()) {
                throw ValidationException::withMessages([
                    'email' => ['Customer registration is currently disabled.'],
                ]);
            }

            [$firstName, $lastName] = $this->splitCustomerName($name);
            $user = $this->register([
                'first_name' => $firstName,
                'last_name' => $lastName,
                'email' => $email,
                'phone' => null,
                'password' => Str::random(48),
            ], true);
        } else {
            $this->markSocialEmailVerified($user);
        }

        CustomerSocialAccount::query()->updateOrCreate(
            ['user_id' => $user->getKey(), 'provider' => $provider],
            ['provider_user_id' => $providerUserId, 'email' => $email],
        );
        $this->syncSocialPhoto($user, $photo);

        return $user->refresh()->load('customer');
    }

    /**
     * Keeps the provider's photo on the account. Any other photo the account already has is never replaced, and a
     * value the column cannot hold (255 characters, unique) is skipped so it can never block the sign-in.
     */
    private function syncSocialPhoto(User $user, string $photo): void
    {
        $fromProvider = str_ends_with((string) parse_url((string) $user->photo, PHP_URL_HOST), '.googleusercontent.com');

        if ((filled($user->photo) && ! $fromProvider) || ! str_starts_with($photo, 'https://') || strlen($photo) > 255 || $user->photo === $photo) {
            return;
        }

        if (! User::query()->where('photo', $photo)->exists()) {
            $user->forceFill(['photo' => $photo])->save();
        }
    }

    public function updateProfile(User $user, array $data): User
    {
        return DB::transaction(function () use ($user, $data): User {
            unset($data['email'], $data['phone']);

            $name = trim($data['first_name'].' '.($data['last_name'] ?? ''));
            $user->forceFill([
                'name' => $name,
                'timezone' => $data['timezone'] ?? null,
            ])->save();

            $customer = $user->customer;
            abort_unless($customer, 404, 'Customer profile not found.');
            $this->customers->update($customer, [...$data, 'name' => $name], $user);

            return $user->refresh()->load('customer');
        });
    }

    public function updatePassword(User $user, string $currentPassword, string $password): void
    {
        if (! Hash::check($currentPassword, $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['The current password is incorrect.'],
            ]);
        }

        $user->forceFill(['password' => Hash::make($password)])->save();
        $currentTokenId = $user->currentAccessToken()?->id;

        if ($currentTokenId) {
            $user->tokens()->where('id', '!=', $currentTokenId)->delete();
        }
    }

    public function requestPasswordReset(string $email): void
    {
        $user = $this->activePortalUser($email);

        if (! $user) {
            return;
        }

        Password::broker()->sendResetLink(
            ['email' => $user->email],
            fn (User $notifiable, string $token) => $notifiable->notify(
                new CustomerPasswordResetNotification($token),
            ),
        );
    }

    public function resetPassword(array $data): void
    {
        if (! $this->activePortalUser($data['email'])) {
            throw ValidationException::withMessages(['email' => ['This reset link is invalid.']]);
        }

        $status = Password::broker()->reset(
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
            throw ValidationException::withMessages(['email' => [__($status)]]);
        }
    }

    public function resendEmailVerification(User $user): void
    {
        if ($this->requiresEmailVerification() && ! $user->hasVerifiedEmail()) {
            $user->sendEmailVerificationNotification();
        }
    }

    public function requiresEmailVerification(): bool
    {
        return $this->settings->requiresEmailVerification();
    }

    public function requiresAdminApproval(): bool
    {
        return $this->settings->requiresAdminApproval();
    }

    public function sessions(User $user): array
    {
        $currentTokenId = $user->currentAccessToken()?->id;

        return $user->tokens()
            ->latest('last_used_at')
            ->latest('created_at')
            ->get(['id', 'name', 'last_used_at', 'created_at'])
            ->map(fn ($token): array => [
                'id' => $token->id,
                'name' => $token->name,
                'current' => (string) $token->id === (string) $currentTokenId,
                'last_used_at' => $token->last_used_at?->toISOString(),
                'created_at' => $token->created_at?->toISOString(),
            ])
            ->all();
    }

    public function revokeSession(User $user, int $tokenId): void
    {
        $currentTokenId = $user->currentAccessToken()?->id;

        if ((string) $tokenId === (string) $currentTokenId) {
            throw ValidationException::withMessages([
                'session' => ['Use sign out to end the current session.'],
            ]);
        }

        $user->tokens()->whereKey($tokenId)->delete();
    }

    public function revokeOtherSessions(User $user): void
    {
        $currentTokenId = $user->currentAccessToken()?->id;

        if ($currentTokenId) {
            $user->tokens()->where('id', '!=', $currentTokenId)->delete();
        }
    }

    private function activePortalUser(string $email): ?User
    {
        return User::query()
            ->where('email', $email)
            ->where('user_type', 'customer')
            ->where('status', 'active')
            ->whereHas('customer', fn ($query) => $query->where('portal_enabled', true))
            ->first();
    }

    /**
     * Someone who booked as a guest and then opens an account with the same email gets their earlier customer record
     * (and with it their orders, invoices and history) instead of a second one. Only once the email is verified, so
     * typing someone's address never claims their record; and only while the account's own record is still empty
     * (just created at sign-up), which is then retired. Returns whether a record was claimed.
     */
    public function claimGuestCustomer(User $user): bool
    {
        $own = $user->customer()->first();

        if (! $own || blank($user->email) || ! $user->hasVerifiedEmail() || ! $this->isEmpty($own)) {
            return false;
        }

        $guest = Customer::query()
            ->where('email', $user->email)
            ->whereNull('portal_user_id')
            ->whereKeyNot($own->id)
            ->oldest('id')
            ->first();

        if (! $guest) {
            return false;
        }

        DB::transaction(function () use ($user, $own, $guest): void {
            $own->forceFill(['portal_user_id' => null, 'portal_enabled' => false])->save();
            $guest->forceFill([
                'portal_user_id' => $user->id,
                'portal_enabled' => true,
                'status' => $own->status,
                'first_name' => $guest->first_name ?: $own->first_name,
                'last_name' => $guest->last_name ?: $own->last_name,
                'phone' => $guest->phone ?: $own->phone,
                'metadata' => [...(array) $guest->metadata, 'portal_setup' => data_get($own->metadata, 'portal_setup')],
            ])->save();
            $own->delete();
        });

        $user->unsetRelation('customer');

        return true;
    }

    /** Nothing points at this customer yet (a record made at sign-up, before any order or payment). */
    private function isEmpty(Customer $customer): bool
    {
        foreach (['ecommerce_orders', 'invoices', 'payment_transactions', 'support_tickets', 'customer_store_credit_accounts', 'sales_documents'] as $table) {
            if (Schema::hasTable($table) && DB::table($table)->where('customer_id', $customer->id)->exists()) {
                return false;
            }
        }

        return true;
    }

    private function markSocialEmailVerified(User $user): void
    {
        if (! $user->hasVerifiedEmail()) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        $this->claimGuestCustomer($user);
    }

    private function splitCustomerName(string $name): array
    {
        $parts = preg_split('/\s+/', trim($name), 2) ?: [];

        return [
            $parts[0] ?? 'Customer',
            $parts[1] ?? null,
        ];
    }
}
