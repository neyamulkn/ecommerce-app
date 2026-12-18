<?php

namespace App\Services\CustomerPortal;

use App\Services\CustomerPortalSettingsService;
use Illuminate\Validation\ValidationException;

class CustomerPhoneNumberService
{
    public function __construct(private readonly CustomerPortalSettingsService $settings) {}

    public function normalize(?string $value, string $field = 'phone'): ?string
    {
        $value = trim((string) $value);

        if ($value === '') {
            return null;
        }

        $compact = preg_replace('/[^0-9+]/', '', $value);
        if (str_starts_with($compact, '00')) {
            $compact = '+'.substr($compact, 2);
        }

        if (! str_starts_with($compact, '+')) {
            $country = $this->country($this->settings->phoneDefaultCountryCode());
            if (! $country) {
                $this->fail($field, 'The default phone country is not configured with a phone code.');
            }

            $compact = $country['phone_code'].ltrim($compact, '0');
        }

        $digits = preg_replace('/\D/', '', $compact);
        $country = $this->countryForInternationalNumber($digits);

        if (! $country) {
            $this->fail($field, 'Enter a phone number with a supported country code.');
        }

        $callingCode = ltrim($country['phone_code'], '+');
        $nationalNumber = ltrim(substr($digits, strlen($callingCode)), '0');
        $normalized = '+'.$callingCode.$nationalNumber;

        if (! preg_match('/^\+[1-9][0-9]{7,14}$/', $normalized)) {
            $this->fail($field, 'Enter a valid international phone number containing 8 to 15 digits.');
        }

        return $normalized;
    }

    private function country(string $countryCode): ?array
    {
        $countryCode = strtoupper(trim($countryCode));

        return collect($this->settings->phoneCountryOptions())
            ->first(fn (array $country): bool => $country['country_code'] === $countryCode);
    }

    private function countryForInternationalNumber(string $digits): ?array
    {
        $countries = collect($this->settings->phoneCountryOptions())
            ->filter(function (array $country) use ($digits): bool {
                $callingCode = ltrim($country['phone_code'], '+');

                return $callingCode !== '' && str_starts_with($digits, $callingCode);
            })
            ->sortByDesc(fn (array $country): int => strlen($country['phone_code']));

        if ($this->settings->phoneCountryMode() === 'specific') {
            $allowed = array_flip($this->settings->allowedPhoneCountryCodes());
            $countries = $countries->filter(
                fn (array $country): bool => isset($allowed[$country['country_code']]),
            );
        }

        return $countries->first();
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => [$message]]);
    }
}
