import { useFrontendSettings } from '@frontend/context/FrontendSettingsContext';

export default function FrontendBrandLogo({
    fallback: Fallback = null,
    className = 'h-9',
    alt = '',
}) {
    const { branding, site } = useFrontendSettings();
    const logo = String(branding?.main_logo || '/assets/images/logo/main-logo.svg').trim();
    const siteName = String(site?.site_name || alt || 'Online Store').trim();

    if (!logo && Fallback) return <Fallback className={className} />;

    return (
        <img
            src={logo}
            alt={alt || siteName}
            loading="eager"
            decoding="async"
            className={`${className} w-auto object-contain`}
        />
    );
}
