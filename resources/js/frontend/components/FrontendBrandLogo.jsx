import { useFrontendSettings } from '@frontend/context/FrontendSettingsContext';
import useColorMode from '@frontend/hooks/useColorMode';

const DEFAULT_LOGO = '/assets/images/logo/main-logo.svg';
const DEFAULT_DARK_LOGO = '/assets/images/logo/main-logo-dark.svg';

/** Site logo. In dark mode it uses the dark logo: the uploaded one, or the light-text default when the default logo is in use. */
export default function FrontendBrandLogo({
    fallback: Fallback = null,
    className = 'h-9',
    alt = '',
}) {
    const { branding, site } = useFrontendSettings();
    const { dark } = useColorMode();
    const mainLogo = String(branding?.main_logo || DEFAULT_LOGO).trim();
    const darkLogo = String(branding?.dark_logo || (mainLogo === DEFAULT_LOGO ? DEFAULT_DARK_LOGO : '')).trim();
    const logo = dark && darkLogo ? darkLogo : mainLogo;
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
