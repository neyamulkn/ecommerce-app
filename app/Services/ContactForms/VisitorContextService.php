<?php

namespace App\Services\ContactForms;

use DateTimeZone;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class VisitorContextService
{
    public function resolve(Request $request, array $client = []): array
    {
        $timezone = $this->validTimezone($client['timezone'] ?? null)
            ?? $this->validTimezone($this->firstHeader($request, [
                'x-vercel-ip-timezone',
                'cloudfront-viewer-time-zone',
            ]));

        return array_filter([
            'city' => $this->firstHeader($request, [
                'x-vercel-ip-city',
                'cloudfront-viewer-city',
                'x-appengine-city',
            ]),
            'region' => $this->firstHeader($request, [
                'x-vercel-ip-country-region',
                'cloudfront-viewer-country-region',
                'x-appengine-region',
            ]),
            'country_code' => $this->countryCode($this->firstHeader($request, [
                'cf-ipcountry',
                'x-vercel-ip-country',
                'cloudfront-viewer-country',
                'x-appengine-country',
                'x-nf-country',
            ])),
            'timezone' => $timezone,
            'browser_language' => $this->clean($client['language'] ?? null, 35),
        ], fn (mixed $value): bool => $value !== null && $value !== '');
    }

    private function firstHeader(Request $request, array $names): ?string
    {
        foreach ($names as $name) {
            $value = $this->clean($request->headers->get($name), 120);
            if ($value !== null) {
                return $value;
            }
        }

        return null;
    }

    private function countryCode(?string $value): ?string
    {
        $value = strtoupper(trim((string) $value));

        return preg_match('/^[A-Z]{2}$/', $value) === 1 ? $value : null;
    }

    private function validTimezone(mixed $value): ?string
    {
        $value = $this->clean($value, 64);

        return $value !== null && in_array($value, DateTimeZone::listIdentifiers(), true)
            ? $value
            : null;
    }

    private function clean(mixed $value, int $limit): ?string
    {
        $value = trim(rawurldecode((string) $value));
        $value = preg_replace('/[\x00-\x1F\x7F]/u', '', $value) ?? '';

        return $value === '' ? null : Str::limit($value, $limit, '');
    }
}
