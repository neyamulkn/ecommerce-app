<?php

namespace App\Support;

class EmailBrand
{
    /**
     * Resolve the shared brand details used by customer-facing emails.
     *
     * @return array{siteName: string, siteUrl: string, emailLogo: string, primaryColor: string, contactEmail: string, contactPhone: string, officeAddress: string}
     */
    public static function details(): array
    {
        $site = site_settings('site_settings', [], null, true);
        $branding = site_settings('branding_settings', [], null, true);
        $theme = site_settings('theme_settings', [], null, true);

        $siteName = trim((string) data_get($site, 'site_name', config('app.name', 'Website')));
        $logo = trim((string) (data_get($branding, 'email_logo') ?: data_get($branding, 'main_logo')));
        $primaryColor = trim((string) data_get($theme, 'primary_color', '#2563eb'));

        if ($logo !== '' && ! filter_var($logo, FILTER_VALIDATE_URL)) {
            $logo = asset(ltrim($logo, '/'));
        }

        if (! preg_match('/^#[0-9a-f]{6}$/i', $primaryColor)) {
            $primaryColor = '#2563eb';
        }

        return [
            'siteName' => $siteName !== '' ? $siteName : 'Website',
            'siteUrl' => url('/'),
            'emailLogo' => $logo,
            'primaryColor' => $primaryColor,
            'contactEmail' => trim((string) (data_get($site, 'support_email') ?: data_get($site, 'contact_email'))),
            'contactPhone' => trim((string) data_get($site, 'phone')),
            'officeAddress' => trim((string) data_get($site, 'office_address')),
        ];
    }
}
