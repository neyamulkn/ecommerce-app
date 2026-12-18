<?php

namespace App\Services;

use App\Mail\CustomerPortalSetupMail;
use App\Models\Customer;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class CustomerPortalService
{
    public function __construct(private readonly NotificationService $notifications) {}

    public function provision(Customer $customer, array $data, ?User $actor = null): ?User
    {
        if (! (bool) ($data['portal_enabled'] ?? false)) {
            $customer->forceFill(['portal_enabled' => false, 'updated_by' => $actor?->id])->save();

            return null;
        }

        $email = trim((string) ($data['portal_email'] ?? $customer->email));
        $phone = trim((string) ($data['portal_phone'] ?? $customer->phone));
        if ($email === '' && $phone === '') {
            throw ValidationException::withMessages(['portal_identifier' => ['Portal login email or phone is required.']]);
        }

        $user = $customer->portalUser;
        $emailOwner = $email !== '' ? User::query()->where('email', $email)->first() : null;

        if ($emailOwner && (! $user || $emailOwner->id !== $user->id)) {
            throw ValidationException::withMessages([
                'portal_email' => ['This portal login email is already in use.'],
            ]);
        }

        $phoneOwner = $phone !== '' ? User::query()->where('phone', $phone)->first() : null;

        if ($phoneOwner && (! $user || $phoneOwner->id !== $user->id)) {
            throw ValidationException::withMessages([
                'portal_phone' => ['This portal login phone number is already in use.'],
            ]);
        }

        if ($user && $user->user_type !== 'customer') {
            throw ValidationException::withMessages(['portal_email' => ['This email already belongs to a non-customer user account.']]);
        }

        $sendSetupEmail = (bool) ($data['send_set_password_email'] ?? false);
        $password = $data['portal_password'] ?? null;
        $user ??= new User;
        $user->forceFill([
            'name' => $customer->name,
            'email' => $email !== '' ? $email : null,
            'phone' => $phone !== '' ? $phone : null,
            'password' => filled($password) ? Hash::make((string) $password) : ($user->exists ? $user->password : Hash::make(Str::random(40))),
            'user_type' => 'customer',
            'status' => 'active',
            'reset_key' => $sendSetupEmail ? Str::random(48) : null,
            'temp_password' => null,
        ])->save();

        $roleId = Role::query()->where('role_for', 'customer')->where('is_active', true)->orderBy('id')->value('id');
        if ($roleId) {
            $user->roles()->syncWithoutDetaching([$roleId]);
        }

        $metadata = (array) $customer->metadata;
        $metadata['portal_setup'] = [
            'status' => $sendSetupEmail ? 'pending' : 'password_set_by_admin',
            'invited_at' => $sendSetupEmail ? now()->toISOString() : null,
            'invited_by' => $sendSetupEmail ? $actor?->id : null,
        ];

        $customer->forceFill([
            'portal_enabled' => true,
            'portal_user_id' => $user->id,
            'metadata' => $metadata,
            'updated_by' => $actor?->id,
        ])->save();

        return $user;
    }

    public function sendSetupInvitation(Customer $customer, User $portalUser, ?User $actor = null): void
    {
        if (blank($portalUser->email) || blank($portalUser->reset_key)) {
            return;
        }

        $setupUrl = url('/login?setup='.urlencode((string) $portalUser->reset_key));

        try {
            $this->notifications->sendToUser(
                userId: $portalUser->id,
                type: 'customer_portal_invite',
                title: 'Your customer account is ready',
                message: 'Set your password to access your customer account.',
                notifiable: $customer,
                data: ['customer_id' => $customer->id, 'setup_url' => $setupUrl],
                createdBy: $actor?->id,
                panel: 'customer',
            );
            Mail::to($portalUser->email)->queue(new CustomerPortalSetupMail($portalUser, $customer, $setupUrl));
        } catch (Throwable $exception) {
            Log::warning('Customer portal setup invitation could not be queued.', [
                'customer_id' => $customer->id,
                'exception' => $exception->getMessage(),
            ]);
        }
    }
}
