<?php

namespace App\Services\CustomerPortal;

use App\Models\User;
use App\Services\Communication\CommunicationSender;
use App\Services\CommunicationProviderTemplateService;
use App\Services\CustomerPortalSettingsService;
use App\Services\CustomerService;
use App\Services\NotificationSettingsService;
use App\Services\WhatsAppTemplateMessageService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class CustomerContactChangeService
{
    public function __construct(
        private readonly CustomerPortalSettingsService $settings,
        private readonly NotificationSettingsService $notificationSettings,
        private readonly CommunicationSender $sender,
        private readonly CommunicationProviderTemplateService $providerTemplates,
        private readonly WhatsAppTemplateMessageService $whatsApp,
        private readonly CustomerPhoneNumberService $phoneNumbers,
        private readonly CustomerService $customers,
    ) {}

    public function request(
        User $user,
        string $type,
        string $value,
        ?string $deliveryChannel = null,
        string $purpose = 'change',
    ): array {
        $value = $this->normalize($type, $value);
        $this->validatePurpose($user, $type, $value, $purpose);

        if ($purpose === 'change' && ! $this->settings->requiresContactChangeVerification($type)) {
            return [
                'updated' => true,
                'account' => $this->apply($user, $type, $value, false),
            ];
        }

        $channel = $this->deliveryChannel($type, $deliveryChannel);
        $key = $this->cacheKey($user, $type, $value, $purpose);
        $cooldownKey = $key.':cooldown';
        $cooldownUntil = (int) Cache::get($cooldownKey, 0);

        if ($cooldownUntil > now()->timestamp) {
            return [
                'updated' => false,
                'destination' => $this->masked($type, $value),
                'expires_in' => $this->settings->otpExpiresMinutes() * 60,
                'resend_after' => $cooldownUntil - now()->timestamp,
                'delivery_channel' => $channel,
                'already_sent' => true,
            ];
        }

        $length = $this->settings->otpCodeLength();
        $code = str_pad((string) random_int(0, (10 ** $length) - 1), $length, '0', STR_PAD_LEFT);
        $expiresMinutes = $this->settings->otpExpiresMinutes();
        $resendSeconds = $this->settings->otpResendSeconds();

        Cache::put($key, [
            'hash' => $this->hash($code),
            'attempts' => 0,
            'expires_at' => now()->addMinutes($expiresMinutes)->timestamp,
        ], now()->addMinutes($expiresMinutes));
        Cache::put($cooldownKey, now()->timestamp + $resendSeconds, $resendSeconds);

        try {
            $this->send($channel, $value, $code, $expiresMinutes, $purpose);
        } catch (Throwable $exception) {
            Cache::forget($key);
            Cache::forget($cooldownKey);

            report($exception);

            throw ValidationException::withMessages([
                'value' => ['The verification code could not be sent. Please try again later.'],
            ]);
        }

        return [
            'updated' => false,
            'destination' => $this->masked($type, $value),
            'expires_in' => $expiresMinutes * 60,
            'resend_after' => $resendSeconds,
            'delivery_channel' => $channel,
            'purpose' => $purpose,
        ];
    }

    public function verify(
        User $user,
        string $type,
        string $value,
        string $code,
        string $purpose = 'change',
    ): User {
        $value = $this->normalize($type, $value);
        $key = $this->cacheKey($user, $type, $value, $purpose);
        $challenge = Cache::get($key);

        if (! is_array($challenge)) {
            throw ValidationException::withMessages([
                'code' => ['The code is invalid or expired. Request a new code.'],
            ]);
        }

        $attempts = (int) ($challenge['attempts'] ?? 0) + 1;
        if ($attempts > $this->settings->otpMaxAttempts()) {
            Cache::forget($key);

            throw ValidationException::withMessages([
                'code' => ['Too many incorrect attempts. Request a new code.'],
            ]);
        }

        $challenge['attempts'] = $attempts;
        Cache::put(
            $key,
            $challenge,
            now()->addSeconds(max(1, (int) ($challenge['expires_at'] ?? 0) - now()->timestamp)),
        );

        if (! hash_equals((string) ($challenge['hash'] ?? ''), $this->hash($code))) {
            throw ValidationException::withMessages([
                'code' => ['The code is invalid or expired.'],
            ]);
        }

        $this->validatePurpose($user, $type, $value, $purpose);
        $updated = $purpose === 'verify'
            ? $this->markCurrentContactVerified($user, $type, $value)
            : $this->apply($user, $type, $value, true);
        Cache::forget($key);
        Cache::forget($key.':cooldown');

        return $updated;
    }

    private function apply(User $user, string $type, string $value, bool $verified): User
    {
        return DB::transaction(function () use ($user, $type, $value, $verified): User {
            $lockedUser = User::query()->lockForUpdate()->findOrFail($user->getKey());
            $this->ensureAvailable($lockedUser, $type, $value);

            $lockedUser->forceFill([
                $type => $value,
                "{$type}_verified_at" => $verified ? now() : null,
            ])->save();

            $customer = $lockedUser->customer;
            abort_unless($customer, 404, 'Customer profile not found.');
            $this->customers->update($customer, [$type => $value], $lockedUser);

            return $lockedUser->refresh()->load('customer');
        });
    }

    private function markCurrentContactVerified(User $user, string $type, string $value): User
    {
        return DB::transaction(function () use ($user, $type, $value): User {
            $lockedUser = User::query()->lockForUpdate()->findOrFail($user->getKey());
            $this->ensureCurrentContactCanBeVerified($lockedUser, $type, $value);

            $lockedUser->forceFill(["{$type}_verified_at" => now()])->save();

            return $lockedUser->refresh()->load('customer');
        });
    }

    private function validatePurpose(User $user, string $type, string $value, string $purpose): void
    {
        if ($purpose === 'verify') {
            $this->ensureCurrentContactCanBeVerified($user, $type, $value);

            return;
        }

        if ($purpose !== 'change') {
            throw ValidationException::withMessages(['purpose' => ['Unsupported verification purpose.']]);
        }

        $this->ensureAvailable($user, $type, $value);
    }

    private function ensureCurrentContactCanBeVerified(User $user, string $type, string $value): void
    {
        if (blank($user->{$type}) || (string) $user->{$type} !== $value) {
            throw ValidationException::withMessages([
                'value' => ['The contact value no longer matches your account. Refresh and try again.'],
            ]);
        }

        if ($user->{"{$type}_verified_at"} !== null) {
            throw ValidationException::withMessages([
                'value' => [ucfirst($type).' is already verified.'],
            ]);
        }
    }

    private function ensureAvailable(User $user, string $type, string $value): void
    {
        if ((string) $user->{$type} === $value) {
            throw ValidationException::withMessages([
                'value' => ['Enter a different '.($type === 'email' ? 'email address' : 'phone number').'.'],
            ]);
        }

        if (User::query()->where($type, $value)->whereKeyNot($user->getKey())->exists()) {
            throw ValidationException::withMessages([
                'value' => ['This '.($type === 'email' ? 'email address' : 'phone number').' is already in use.'],
            ]);
        }
    }

    private function normalize(string $type, string $value): string
    {
        abort_unless(in_array($type, ['email', 'phone'], true), 422);

        if ($type === 'email') {
            $value = strtolower(trim($value));
            if (! filter_var($value, FILTER_VALIDATE_EMAIL)) {
                throw ValidationException::withMessages(['value' => ['Enter a valid email address.']]);
            }

            return $value;
        }

        return $this->phoneNumbers->normalize($value, 'value');
    }

    private function deliveryChannel(string $type, ?string $requested): string
    {
        if ($type === 'email') {
            $channel = 'email';
        } else {
            $available = $this->settings->phoneOtpDeliveryChannels();
            $channel = $requested ?: (count($available) === 1 ? $available[0] : '');

            if (! in_array($channel, $available, true)) {
                throw ValidationException::withMessages([
                    'delivery_channel' => ['Choose an available SMS or WhatsApp delivery method.'],
                ]);
            }
        }

        if (! $this->notificationSettings->isChannelConfigured($channel)) {
            throw ValidationException::withMessages([
                'delivery_channel' => [ucfirst($channel).' delivery is not configured. Please contact support.'],
            ]);
        }

        return $channel;
    }

    private function send(
        string $channel,
        string $destination,
        string $code,
        int $expiresMinutes,
        string $purpose,
    ): void {
        match ($channel) {
            'email' => $this->sendEmail($destination, $code, $expiresMinutes, $purpose),
            'sms' => $this->sendSms($destination, $code, $expiresMinutes, $purpose),
            'whatsapp' => $this->sendWhatsApp($destination, $code),
            default => throw new RuntimeException('Unsupported OTP delivery channel.'),
        };
    }

    private function sendEmail(string $email, string $code, int $expiresMinutes, string $purpose): void
    {
        $heading = $purpose === 'change' ? 'Confirm your new email address' : 'Verify your email address';
        $html = '<h2>'.e($heading).'</h2><p>Your verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">'.e($code).'</p><p>This code expires in '.e((string) $expiresMinutes).' minutes.</p>';

        $this->sender->transactionalEmail($email, $heading, $html);
    }

    private function sendSms(string $phone, string $code, int $expiresMinutes, string $purpose): void
    {
        $this->sender->transactionalSms($phone, $purpose === 'change'
            ? "Your contact change verification code is {$code}. Expires in {$expiresMinutes} minutes."
            : "Your phone verification code is {$code}. Expires in {$expiresMinutes} minutes.");
    }

    private function sendWhatsApp(string $phone, string $code): void
    {
        $templateId = $this->settings->whatsAppOtpTemplateId();
        $template = $templateId
            ? $this->providerTemplates->resolveApprovedById($templateId, 'authentication')
            : null;

        if (! $template || ! $template->account?->is_active) {
            throw new RuntimeException('No approved WhatsApp Authentication template is configured.');
        }

        $this->whatsApp->send($template->account, $template, $phone, [$code]);
    }

    private function cacheKey(User $user, string $type, string $value, string $purpose): string
    {
        return 'customer-contact-change:'.$user->getKey().':'.$purpose.':'.$type.':'.hash('sha256', $value);
    }

    private function hash(string $code): string
    {
        return hash_hmac('sha256', $code, (string) config('app.key'));
    }

    private function masked(string $type, string $value): string
    {
        if ($type === 'email') {
            [$name, $domain] = explode('@', $value, 2);

            return mb_substr($name, 0, 2).str_repeat('*', max(2, mb_strlen($name) - 2)).'@'.$domain;
        }

        return str_repeat('*', max(4, strlen($value) - 4)).substr($value, -4);
    }
}
