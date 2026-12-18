import { ChevronRight } from 'lucide-react';

import BackgroundMotionLayer, { getBackgroundMotionClassName } from '@backend/builder/widgets/helpers/BackgroundMotionLayer';
import BackgroundVideo from '@backend/builder/widgets/helpers/BackgroundVideo';
import { resolveActiveDevice, resolveResponsiveValue, useInlineStyle } from '@backend/builder/widgets/helpers/useInlineStyle';

import FrontendLink from '@frontend/components/navigation/FrontendLink';

const separatorCharacters = {
    chevron: null,
    'double-arrow': null,
    slash: '/',
    dot: '•',
    arrow: '→',
};

// Two stacked arrows, as in the theme templates' page banners.
const DoubleArrowIcon = ({ size }) => (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
        <path d="M6.18836 13.9101L13.8084 8.28506C13.8682 8.23644 13.9165 8.17508 13.9496 8.10545C13.9828 8.03582 14 7.95967 14 7.88256C14 7.80544 13.9828 7.72929 13.9496 7.65966C13.9165 7.59003 13.8682 7.52867 13.8084 7.48005L6.18836 1.85505C5.73036 1.68606 5.46586 1.81472 5.39486 2.24105L12.4934 7.48005C12.5532 7.52867 12.6015 7.59003 12.6346 7.65966C12.6678 7.72929 12.685 7.80544 12.685 7.88256C12.685 7.95967 12.6678 8.03582 12.6346 8.10545C12.6015 8.17508 12.5532 8.23644 12.4934 8.28506L5.39836 13.5216C5.40299 13.6112 5.43147 13.6979 5.48086 13.7729C5.53024 13.8478 5.59874 13.9082 5.67927 13.9478C5.7598 13.9874 5.84945 14.0048 5.93895 13.9981C6.02844 13.9915 6.11455 13.9611 6.18836 13.9101ZM3.18836 1.85555L5.05236 3.23106L6.18236 4.06505L10.8094 7.48005C10.8724 7.52653 10.9237 7.58716 10.959 7.65708C10.9943 7.72699 11.0127 7.80422 11.0127 7.88256C11.0127 7.96089 10.9943 8.03812 10.959 8.10803C10.9237 8.17795 10.8724 8.23858 10.8094 8.28506L6.18186 11.7001L5.05236 12.5341L3.18886 13.9091L3.18786 13.9101C3.09786 13.9725 2.98997 14.0039 2.88052 13.9996C2.77106 13.9953 2.666 13.9554 2.58123 13.886C2.49647 13.8166 2.43663 13.7215 2.41076 13.615C2.38489 13.5086 2.3944 13.3966 2.43786 13.2961L4.96436 7.88256L2.43836 2.46906C2.40738 2.40285 2.39133 2.33065 2.39136 2.25756C2.39291 2.16566 2.41953 2.07594 2.46834 1.99807C2.51716 1.92021 2.58632 1.85715 2.66836 1.81573C2.7504 1.7743 2.84219 1.75606 2.93384 1.76299C3.02548 1.76992 3.11349 1.80226 3.18836 1.85555Z" />
    </svg>
);

const firstText = (...values) => values
    .map((value) => String(value || '').trim())
    .find(Boolean) || '';

const safeLink = (value, fallback = '#') => {
    const link = firstText(value, fallback);

    return /^(#|\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(link) ? link : fallback;
};

const resolveCurrentLabel = (data, builderContext, entity) => firstText(
    data?.currentLabel,
    entity?.title,
    entity?.name,
    builderContext?.entity?.title,
    builderContext?.entity?.name,
    builderContext?.page?.name,
    builderContext?.page?.title,
    'Current page',
);

export default function Breadcrumbs({
    data = {},
    settings = {},
    deviceType,
    builderContext = null,
    entity = null,
}) {
    const activeDevice = resolveActiveDevice(deviceType);
    const styleSettings = settings?.breadcrumbs || {};
    const isHeader = data.displayStyle === 'header';
    const background = styleSettings.background || { type: isHeader ? 'color' : 'none', color: '#0f2f57' };
    const backgroundStyle = useInlineStyle({ background }, deviceType);
    const responsive = (key, fallback) => Number(resolveResponsiveValue(styleSettings[key + 'ByDevice'], activeDevice, styleSettings[key] ?? fallback));
    const alignment = resolveResponsiveValue(
        styleSettings?.alignment,
        activeDevice,
        'left',
    );
    const currentLabel = resolveCurrentLabel(data, builderContext, entity);
    const title = firstText(data.title, currentLabel);
    const Heading = ['h1', 'h2', 'h3'].includes(data.headingTag) ? data.headingTag : 'h1';
    const homeLabel = firstText(data?.homeLabel, 'Home');
    const homeLink = safeLink(data?.homeLink, '/');
    const parentLabel = firstText(data?.parentLabel);
    const parentLink = safeLink(data?.parentLink, '#');
    const separatorType = separatorCharacters[data?.separator] !== undefined
        ? data.separator
        : 'chevron';
    const fontSize = Math.max(10, responsive('fontSize', 14) || 14);
    const gap = Math.max(2, Number(styleSettings?.gap) || 8);
    const separatorSize = Math.max(10, Number(styleSettings?.separatorSize) || 16);
    const maxWidth = Math.max(280, Number(styleSettings?.maxWidth) || 1180);
    const justifyContent = alignment === 'center'
        ? 'center'
        : alignment === 'right'
            ? 'flex-end'
            : 'flex-start';

    const separator = (
        <span
            aria-hidden="true"
            className="inline-flex shrink-0 items-center justify-center"
            style={{ color: (isHeader ? styleSettings.headerSeparatorColor : styleSettings.separatorColor) || (isHeader ? '#ffffff' : '#94a3b8') }}
        >
            {separatorType === 'double-arrow' ? (
                <DoubleArrowIcon size={separatorSize} />
            ) : separatorType === 'chevron' ? (
                <ChevronRight size={separatorSize} strokeWidth={1.8} />
            ) : (
                <span style={{ fontSize: separatorSize }}>{separatorCharacters[separatorType]}</span>
            )}
        </span>
    );

    const items = [];
    if (data?.showHome !== false) {
        items.push({ label: homeLabel, href: homeLink });
    }
    if (parentLabel) {
        items.push({ label: parentLabel, href: parentLink });
    }

    const navigation = (
        <nav
            aria-label={firstText(data?.ariaLabel, 'Breadcrumb')}
            style={{
                backgroundColor: isHeader ? 'transparent' : styleSettings?.backgroundColor || 'transparent',
                borderColor: styleSettings?.borderColor || 'transparent',
                borderStyle: 'solid',
                borderWidth: Math.max(0, Number(styleSettings?.borderWidth) || 0),
                borderRadius: Math.max(0, Number(styleSettings?.radius) || 0),
                padding: isHeader ? 0 : `${Math.max(0, Number(styleSettings?.verticalPadding ?? 12))}px ${Math.max(0, Number(styleSettings?.horizontalPadding ?? 16))}px`,
            }}
        >
            <ol
                className="mx-auto flex min-w-0 flex-wrap items-center"
                style={{
                    columnGap: gap,
                    rowGap: Math.max(2, Math.round(gap / 2)),
                    fontSize,
                    lineHeight: responsive('lineHeight', 0) || undefined,
                    justifyContent,
                    maxWidth,
                }}
            >
                {items.map((item, index) => (
                    <li key={`${item.label}-${index}`} className="inline-flex min-w-0 items-center" style={{ gap }}>
                        <FrontendLink
                            href={item.href}
                            className="min-w-0 truncate font-medium no-underline transition-opacity hover:opacity-70"
                            style={{ color: (isHeader ? styleSettings.headerLinkColor : styleSettings.linkColor) || (isHeader ? '#ffffff' : '#475569') }}
                        >
                            {item.label}
                        </FrontendLink>
                        {separator}
                    </li>
                ))}
                <li
                    aria-current="page"
                    className="min-w-0 truncate"
                    style={{ fontWeight: Number(styleSettings.currentWeight) || 600, color: (isHeader ? styleSettings.headerCurrentColor : styleSettings.currentColor) || (isHeader ? '#ffffff' : '#0f172a') }}
                >
                    {currentLabel}
                </li>
            </ol>
        </nav>
    );
    return (
        <section className={`builder-breadcrumbs relative isolate overflow-hidden ${getBackgroundMotionClassName(background)}`} style={{ ...backgroundStyle, borderRadius: responsive('radius', 0) }}>
            <BackgroundMotionLayer background={background} />
            {background.type === 'video' && background.video ? <>
                <BackgroundVideo url={background.video} source={background.videoSource || 'local'} />
                <div className="pointer-events-none absolute inset-0" style={{ backgroundColor: background.overlayColor || 'transparent', opacity: background.overlayOpacity ?? 0 }} />
            </> : null}
            <div className="relative z-10" style={isHeader ? {
                display: 'flex', flexDirection: 'column', justifyContent: 'center',
                minHeight: responsive('minHeight', 360),
                padding: responsive('verticalPadding', 80) + 'px ' + responsive('horizontalPadding', 24) + 'px',
            } : undefined}>
                <div className="mx-auto w-full" style={{ maxWidth, textAlign: alignment }}>
                    {isHeader && data.navigationPosition === 'above' ? navigation : null}
                    {isHeader ? <>
                        <Heading className="break-words font-bold" style={{ fontSize: responsive('titleSize', 56), lineHeight: responsive('titleLineHeight', 1.25), color: styleSettings.titleColor || '#ffffff', marginTop: data.navigationPosition === 'above' ? responsive('titleGap', 24) : 0 }}>{title}</Heading>
                        {data.description ? <p className="mt-4 whitespace-pre-line" style={{ fontSize: responsive('descriptionSize', 18), color: styleSettings.descriptionColor || '#ffffff' }}>{data.description}</p> : null}
                    </> : null}
                    {isHeader && data.navigationPosition !== 'above' ? <div style={{ marginTop: responsive('titleGap', 24) }}>{navigation}</div> : null}
                    {!isHeader ? navigation : null}
                </div>
            </div>
        </section>
    );
}
