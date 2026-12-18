import { responsiveImageProps } from '@/shared/responsiveImage';

import BackgroundVideo from './helpers/BackgroundVideo';
import { resolveActiveDevice, resolveResponsiveValue } from './helpers/useInlineStyle';

const normalizeLink = (value) => {
    const link = String(value || '').trim();
    if (!link) return '#';
    return /^(#|\/|https?:\/\/|mailto:|tel:)/i.test(link) ? link : '#';
};

export default function Banner({ data = {}, settings = {}, deviceType }) {
    const banner = settings?.banner || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const contentAlign = String(banner?.contentAlign || 'center');
    const mediaSource = String(data?.mediaSource || 'none');
    const image = String(data?.image || '').trim();
    const isVideo = mediaSource === 'video';
    const mediaPosition = isVideo ? 'background' : String(data.mediaPosition || 'right');
    const hasMedia = isVideo ? Boolean(data.videoUrl) : mediaSource !== 'none' && Boolean(image);
    // `background`: the image fills the banner behind the text instead of sitting beside / under it.
    const isBackground = hasMedia && mediaPosition === 'background';
    const overlay = Math.min(0.9, Math.max(0, Number(banner.overlayOpacity ?? data?.overlayOpacity ?? 0.25)));
    const isSplit = hasMedia && !isBackground && ['left', 'right'].includes(mediaPosition);
    const buttonText = String(data?.buttonText || '').trim();
    const secondaryButtonText = String(data?.secondaryButtonText || '').trim();
    const headingTag = ['h1', 'h2', 'h3'].includes(String(data?.headingTag))
        ? String(data.headingTag)
        : 'h1';
    const HeadingTag = headingTag;
    const headingScale = {
        h1: 1,
        h2: 0.78,
        h3: 0.62,
    }[headingTag];
    const headingMinSize = {
        h1: 32,
        h2: 28,
        h3: 24,
    }[headingTag];

    const maxWidth = Math.max(640, Number(banner?.maxWidth || 1180));
    const contentWidth = Math.max(320, Number(banner?.contentWidth || 760));
    const minHeight = Math.max(220, Number(resolveResponsiveValue(banner.minHeightByDevice, activeDevice, banner.minHeight ?? 520)));
    const gap = Math.max(0, Number(banner?.gap ?? 48));
    const verticalPadding = Math.max(16, Number(resolveResponsiveValue(banner.verticalPaddingByDevice, activeDevice, banner.verticalPadding ?? 72)));
    const titleSize = Math.max(28, Number(resolveResponsiveValue(banner.titleSizeByDevice, activeDevice, banner.titleSize ?? 56)));
    const subtitleSize = Math.max(14, Number(resolveResponsiveValue(banner.subtitleSizeByDevice, activeDevice, banner.subtitleSize ?? 18)));
    const imageHeight = Math.max(180, Number(data?.imageHeight || banner?.imageHeight || 440));
    const imageRadius = Math.max(0, Number(resolveResponsiveValue(banner.imageRadiusByDevice, activeDevice, banner.imageRadius ?? data.imageRadius ?? 24)));
    const videoNode = isVideo && data.videoUrl ? (
        <BackgroundVideo url={data.videoUrl} source={data.videoSource || 'local'} />
    ) : null;

    const contentNode = (
        <div
            className={isSplit ? '' : 'mx-auto'}
            style={{
                maxWidth: isSplit ? undefined : `${contentWidth}px`,
                textAlign: contentAlign,
                position: 'relative',
                zIndex: 1,
                transform: `translateY(${Number(resolveResponsiveValue(banner.contentOffsetByDevice, activeDevice, 0)) || 0}px)`,
            }}
        >
            {data?.eyebrow ? (
                <p
                    className="mb-4 text-xs font-bold uppercase tracking-[0.2em]"
                    style={{ color: banner?.eyebrowColor || '#7dd3fc' }}
                >
                    {data.eyebrow}
                </p>
            ) : null}

            {data?.title ? (
                <HeadingTag
                    className="font-bold leading-[1.08] tracking-tight"
                    style={{
                        color: banner?.titleColor || '#ffffff',
                        fontFamily: banner.titleFontFamily || 'inherit',
                        lineHeight: banner.titleLineHeight || 1.08,
                        letterSpacing: banner.titleLetterSpacing != null ? `${Number(banner.titleLetterSpacing)}px` : undefined,
                        fontSize: `clamp(${headingMinSize}px, 5vw, ${Math.max(
                            headingMinSize,
                            Math.round(titleSize * headingScale)
                        )}px)`,
                    }}
                >
                    {data.title}
                </HeadingTag>
            ) : null}

            {data?.subtitle ? (
                <p
                    className="mt-5 whitespace-pre-line leading-relaxed"
                    style={{ color: banner?.subtitleColor || '#dbeafe', fontSize: `${subtitleSize}px`, fontFamily: banner.subtitleFontFamily || 'inherit', marginTop: banner.subtitleGap ?? 20, lineHeight: banner.subtitleLineHeight || 1.625, fontWeight: banner.subtitleWeight || 400 }}
                >
                    {data.subtitle}
                </p>
            ) : null}

            {buttonText || secondaryButtonText ? (
                <div
                    className={`mt-8 flex flex-wrap gap-3 ${
                        contentAlign === 'center'
                            ? 'justify-center'
                            : contentAlign === 'right'
                                ? 'justify-end'
                                : 'justify-start'
                    }`}
                >
                    {buttonText ? (
                        <a
                            href={normalizeLink(data?.buttonLink)}
                            target={data?.buttonNewTab ? '_blank' : undefined}
                            rel={data?.buttonNewTab ? 'noopener noreferrer' : undefined}
                            className="inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2.5 text-sm font-semibold transition hover:brightness-95"
                            style={{
                                backgroundColor: banner?.primaryButtonBg || '#ffffff',
                                color: banner?.primaryButtonText || '#0f2f57',
                            }}
                        >
                            {buttonText}
                        </a>
                    ) : null}

                    {secondaryButtonText ? (
                        <a
                            href={normalizeLink(data?.secondaryButtonLink)}
                            target={data?.secondaryButtonNewTab ? '_blank' : undefined}
                            rel={data?.secondaryButtonNewTab ? 'noopener noreferrer' : undefined}
                            className="inline-flex min-h-11 items-center justify-center rounded-lg border px-5 py-2.5 text-sm font-semibold transition hover:bg-white/10"
                            style={{
                                backgroundColor: banner?.secondaryButtonBg || 'transparent',
                                borderColor: banner?.secondaryButtonBorder || '#93c5fd',
                                color: banner?.secondaryButtonText || '#ffffff',
                            }}
                        >
                            {secondaryButtonText}
                        </a>
                    ) : null}
                </div>
            ) : null}


        </div>
    );

    const mediaNode = hasMedia && !isBackground ? isVideo ? (
        <div className="relative isolate w-full overflow-hidden" style={{ height: imageHeight, borderRadius: imageRadius }}>{videoNode}</div>
    ) : (
        <img
            loading="eager"
            alt={String(data?.imageAlt || data?.title || 'Banner image')}
            {...responsiveImageProps(image)}
            className="w-full"
            style={{
                height: `${imageHeight}px`,
                objectFit: String(data?.imageObjectFit || banner?.imageObjectFit || 'cover'),
                borderRadius: `${imageRadius}px`,
            }}
        />
    ) : null;

    return (
        <section
            className="relative isolate flex w-full items-center overflow-hidden px-5"
            style={{
                minHeight: `${minHeight}px`,
                paddingTop: `${verticalPadding}px`,
                paddingBottom: `${verticalPadding}px`,
                ...(isBackground ? {
                    backgroundImage: isVideo ? undefined : `linear-gradient(rgba(0, 0, 0, ${overlay}), rgba(0, 0, 0, ${overlay})), url(${image})`,
                    backgroundSize: String(data?.imageObjectFit || 'cover'),
                    backgroundPosition: 'center',
                    borderRadius: `${imageRadius}px`,
                } : {}),
            }}
        >
            {isBackground && isVideo ? <>{videoNode}<div className="pointer-events-none absolute inset-0" style={{ backgroundColor: '#000000', opacity: overlay }} /></> : null}
            <div className="relative z-10 mx-auto w-full" style={{ maxWidth: `${isSplit ? maxWidth : Math.max(maxWidth, contentWidth)}px` }}>
                {isSplit ? (
                    <div className="grid grid-cols-1 items-center lg:grid-cols-2" style={{ gap: `${gap}px` }}>
                        <div className={mediaPosition === 'left' ? 'order-1 lg:order-2' : 'order-1'}>
                            {contentNode}
                        </div>
                        <div className={mediaPosition === 'left' ? 'order-2 lg:order-1' : 'order-2'}>
                            {mediaNode}
                        </div>
                    </div>
                ) : (
                    <>
                        {mediaNode && mediaPosition === 'top' ? (
                            <div className="mx-auto" style={{ maxWidth: `${contentWidth}px`, marginBottom: `${gap}px` }}>
                                {mediaNode}
                            </div>
                        ) : null}
                        {contentNode}
                        {mediaNode && mediaPosition !== 'top' ? (
                            <div className="mx-auto" style={{ maxWidth: `${contentWidth}px`, marginTop: `${gap}px` }}>
                                {mediaNode}
                            </div>
                        ) : null}
                    </>
                )}
            </div>
        </section>
    );
}
