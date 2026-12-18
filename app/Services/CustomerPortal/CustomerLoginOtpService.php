<?php

namespace App\Services\CustomerPortal;

use App\Models\User;
use App\Services\Communication\CommunicationSender;
use App\Services\CommunicationProviderTemplateService;
use App\Services\CustomerPortalSettingsService;
use App\Services\NotificationSettingsService;
use App\Services\WhatsAppTemplateMessageService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class CustomerLoginOtpService
{
    public function __construct(
        private readonly CustomerPortalSettingsService $settings,
        private readonly NotificationSettingsService $notificationSettings,
        private readonly CommunicationSender $sender,
        private readonly CommunicationProviderTemplateService $providerTemplates,
        private readonly WhatsAppTemplateMessageService $whatsApp,
        private readonly CustomerPhoneNumberService $phoneNumbers,
    ) {}

    public function request(string $identifier, ?string $deliveryChannel = null): array
    {
        [$type, $identifier] = $this->identifier($identifier);

        if (! $this->settings->otpChannelEnabled($type)) {
            throw ValidationException::withMessages([
                'identifier' => [ucfirst($type).' OTP login is not enabled.'],
            ]);
        }

        $channel = $this->resolveDeliveryChannel($type, $deliveryChannel);

        if (! $this->notificationSettings->isChannelConfigured($channel)) {
            throw ValidationException::withMessages([
                'identifier' => [ucfirst($channel).' delivery is not configured. Please contact support.'],
            ]);
        }

        $cooldownKey = $this->cacheKey('cooldown', $identifier);
        $cooldownUntil = (int) Cache::get($cooldownKey, 0);
        if ($cooldownUntil > now()->timestamp) {
            return [
                'destination' => $this->maskedIdentifier($type, $identifier),
                'expires_in' => $this->settings->otpExpiresMinutes() * 60,
                'resend_after' => $cooldownUntil - now()->timestamp,
                'already_sent' => true,
                'delivery_channel' => $channel,
            ];
        }

        $resendSeconds = $this->settings->otpResendSeconds();
        Cache::put($cooldownKey, now()->timestamp + $resendSeconds, $resendSeconds);

        $user = $this->eligibleUser($type, $identifier);
        if ($user) {
            try {
                $this->issue($user, $type, $identifier, $channel);
            } catch (Throwable $exception) {
                Cache::forget($cooldownKey);

                throw $exception;
            }
        }

        return [
            'destination' => $this->maskedIdentifier($type, $identifier),
            'expires_in' => $this->settings->otpExpiresMinutes() * 60,
            'resend_after' => $resendSeconds,
            'delivery_channel' => $channel,
        ];
    }

    public function verify(string $identifier, string $code): User
    {
        [$type, $identifier] = $this->identifier($identifier);

        if (! $this->settings->otpChannelEnabled($type)) {
            throw ValidationException::withMessages(['code' => ['OTP login is not available for this identifier.']]);
        }

        $key = $this->cacheKey('challenge', $identifier);
        $challenge = Cache::get($key);

        if (! is_array($challenge)) {
            throw ValidationException::withMessages(['code' => ['The code is invalid or expired.']]);
        }

        $attempts = (int) ($challenge['attempts'] ?? 0) + 1;
        if ($attempts > $this->settings->otpMaxAttempts()) {
            Cache::forget($key);
            throw ValidationException::withMessages(['code' => ['Too many incorrect attempts. Request a new code.']]);
        }

        $challenge['attempts'] = $attempts;
        Cache::put($key, $challenge, now()->addSeconds(max(1, (int) ($challenge['expires_at'] ?? 0) - now()->timestamp)));

        if (! hash_equals((string) $challenge['hash'], $this->hash($code))) {
            throw ValidationException::withMessages(['code' => ['The code is invalid or expired.']]);
        }

        $user = User::query()->with('customer')->find($challenge['user_id'] ?? null);
        if (! $user || $user->user_type !== 'customer' || $user->status !== 'active' || ! $user->customer?->portal_enabled) {
            Cache::forget($key);
            throw ValidationException::withMessages(['code' => ['This account cannot sign in. Please contact support.']]);
        }

        if ($type === 'email') {
            $user->forceFill(['email_verified_at' => $user->email_verified_at ?: now()]);
        } else {
            $user->forceFill(['phone_verified_at' => $user->phone_verified_at ?: now()]);
        }

        if ($this->settings->requiresEmailVerification() && ! $user->hasVerifiedEmail()) {
            throw ValidationException::withMessages(['code' => ['Verify your email address before signing in.']]);
        }

        $user->last_login_at = now();
        $user->save();
        Cache::forget($key);

        // A code sent to the email proves it: their guest orders come with them.
        if ($type === 'email') {
            app(CustomerAccountService::class)->claimGuestCustomer($user);
        }

        return $user;
    }

    private function issue(
        User $user,
        string $type,
        string $identifier,
        string $deliveryChannel,
    ): void {
        $length = $this->settings->otpCodeLength();
        $code = str_pad((string) random_int(0, (10 ** $length) - 1), $length, '0', STR_PAD_LEFT);
        $expiresMinutes = $this->settings->otpExpiresMinutes();
        $key = $this->cacheKey('challenge', $identifier);

        Cache::put($key, [
            'user_id' => $user->getKey(),
            'type' => $type,
            'delivery_channel' => $deliveryChannel,
            'hash' => $this->hash($code),
            'attempts' => 0,
            'expires_at' => now()->addMinutes($expiresMinutes)->timestamp,
        ], now()->addMinutes($expiresMinutes));

        try {
            match ($deliveryChannel) {
                'email' => $this->sendEmail($identifier, $code, $expiresMinutes),
                'sms' => $this->sendSms($identifier, $code, $expiresMinutes),
                'whatsapp' => $this->sendWhatsApp($identifier, $code),
                default => throw new RuntimeException('Unsupported OTP delivery channel.'),
            };
        } catch (Throwable $exception) {
            Cache::forget($key);
            Log::warning('Customer login OTP could not be queued.', [
                'user_id' => $user->getKey(),
                'channel' => $type,
                'exception' => $exception->getMessage(),
            ]);

            throw ValidationException::withMessages([
                'identifier' => ['The login code could not be sent. Please try again later.'],
            ]);
        }
    }

    private function sendEmail(string $email, string $code, int $expiresMinutes): void
    {
        $html = '<h2>Your login code</h2><p>Use this code to sign in:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">'.e($code).'</p><p>This code expires in '.e((string) $expiresMinutes).' minutes.</p>';

        $this->sendTransactionalEmail($email, 'Your '.config('app.name').' login code', $html);
    }

    /** A short transactional email (codes, sign-in links) through the configured transactional sender. */
    public function sendTransactionalEmail(string $email, string $subject, string $html): void
    {
        $this->sender->transactionalEmail($email, $subject, $html);
    }

    private function sendSms(string $phone, string $code, int $expiresMinutes): void
    {
        $this->sender->transactionalSms($phone, 'Your '.config('app.name')." login code is {$code}. Expires in {$expiresMinutes} minutes.");
    }

    private function sendWhatsApp(string $phone, string $code): void
    {
        $templateId = $this->settings->whatsAppOtpTemplateId();
        $template = $templateId
            ? $this->providerTemplates->resolveApprovedById(
                $templateId,
                'authentication',
            )
            : null;

        if (! $template || ! $template->account?->is_active) {
            throw new RuntimeException(
                'No approved WhatsApp Authentication template is configured.',
            );
        }

        $this->whatsApp->send($template->account, $template, $phone, [$code]);
    }

    private function resolveDeliveryChannel(
        string $identifierType,
        ?string $requestedChannel,
    ): string {
        if ($identifierType === 'email') {
            if ($requestedChannel !== null && $requestedChannel !== 'email') {
                throw ValidationException::withMessages([
                    'delivery_channel' => ['Email OTP must be delivered by email.'],
                ]);
            }

            return 'email';
        }

        $available = $this->settings->phoneOtpDeliveryChannels();
        if ($requestedChannel === null || $requestedChannel === '') {
            if (count($available) === 1) {
                return $available[0];
            }

            throw ValidationException::withMessages([
                'delivery_channel' => ['Choose SMS or WhatsApp for the login code.'],
            ]);
        }

        if (! in_array($requestedChannel, $available, true)) {
            throw ValidationException::withMessages([
                'delivery_channel' => ['The selected phone OTP delivery method is not available.'],
            ]);
        }

        return $requestedChannel;
    }

    private function eligibleUser(string $type, string $identifier): ?User
    {
        return User::query()
            ->where($type, $identifier)
            ->where('user_type', 'customer')
            ->where('status', 'active')
            ->whereHas('customer', fn ($query) => $query->where('portal_enabled', true))
            ->first();
    }

    private function identifier(string $identifier): array
    {
        $identifier = trim($identifier);
        if (filter_var($identifier, FILTER_VALIDATE_EMAIL)) {
            return ['email', strtolower($identifier)];
        }

        return ['phone', $this->phoneNumbers->normalize($identifier, 'identifier')];
    }

    private function cacheKey(string $type, string $identifier): string
    {
        return 'customer-login-otp:'.$type.':'.hash('sha256', $identifier);
    }

    private function hash(string $code): string
    {
        return hash_hmac('sha256', $code, (string) config('app.key'));
    }

    private function maskedIdentifier(string $type, string $identifier): string
    {
        if ($type === 'email') {
            [$name, $domain] = explode('@', $identifier, 2);

            return mb_substr($name, 0, 2).str_repeat('*', max(2, mb_strlen($name) - 2)).'@'.$domain;
        }

        return str_repeat('*', max(4, strlen($identifier) - 4)).substr($identifier, -4);
    }
}
