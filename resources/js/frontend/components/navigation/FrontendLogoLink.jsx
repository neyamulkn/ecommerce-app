import FrontendBrandLogo from '@frontend/components/FrontendBrandLogo';

import FrontendLink from './FrontendLink';

export default function FrontendLogoLink({
    href = '/',
    title = 'Home',
    fallback = null,
    logoClassName = 'h-9',
    alt = '',
    ...props
}) {
    return (
        <FrontendLink href={href} title={title} {...props}>
            <FrontendBrandLogo
                fallback={fallback}
                className={logoClassName}
                alt={alt}
            />
        </FrontendLink>
    );
}
