import { responsiveImageProps } from '@/shared/responsiveImage';

import RichTextContent from "@backend/components/text-editor/RichTextContent";

import { resolveActiveDevice, resolveResponsiveValue } from "./helpers/useInlineStyle";

import './helpers/ImageContent.css';

const normalizeLink = (value) => {
    const link = String(value || "").trim();
    return /^(#|\/|https?:\/\/|mailto:|tel:)/i.test(link) ? link : "#";
};

export default function ImageContent({ data = {}, settings = {}, deviceType }) {
    const design = settings?.imageContent || {};
    const activeDevice = resolveActiveDevice(deviceType);
    const titleSize = resolveResponsiveValue(
        design.titleSizeByDevice,
        activeDevice,
        design.titleSize || 40
    );
    const descriptionSize = resolveResponsiveValue(
        design.descriptionSizeByDevice,
        activeDevice,
        design.descriptionSize || 17
    );
    const position = String(design.imagePosition || data.mediaPosition || "right");
    const image = String(data?.image || "").trim();
    const hasMedia = data?.mediaSource !== "none" && Boolean(image);
    const imageCaption = String(data.imageCaption || '').trim();
    const isSplit = hasMedia && ["left", "right"].includes(position);
    const align = String(design?.contentAlign || "left");
    const tag = ["h2", "h3"].includes(String(data?.headingTag)) ? data.headingTag : "h2";
    const Heading = tag;

    const responsive = (key, device, fallback) =>
        Number(resolveResponsiveValue(design[key + "ByDevice"], device, design[key] ?? fallback));
    const imageWidth = (device) => Math.min(isSplit ? 80 : 100, Math.max(20, responsive("imageWidth", device, isSplit ? 50 : 100)));
    const imageHeightMode = (device) => resolveResponsiveValue(
        design.imageHeightModeByDevice, device,
        design.imageHeightMode ?? (design.imageHeight != null || design.imageHeightByDevice != null || data.imageHeight != null ? 'fixed' : 'auto')
    );
    const imageHeight = (device) => imageHeightMode(device) === 'auto' ? 'auto' :
        Math.min(1000, Math.max(160, responsive("imageHeight", device, data.imageHeight ?? 420))) + "px";
    const imageRadius = (device) =>
        Math.min(200, Math.max(0, responsive("imageRadius", device, data.imageRadius ?? 20))) +
        "px";
    const columns = (device) => {
        const width = imageWidth(device);
        return position === "left"
            ? "minmax(0, " + width + "fr) minmax(0, " + (100 - width) + "fr)"
            : "minmax(0, " + (100 - width) + "fr) minmax(0, " + width + "fr)";
    };
    const imageFirstOnMobile = design.mobileImagePosition === "above";
    const order = (imageColumn) =>
        deviceType
            ? (
                  activeDevice === "mobile"
                      ? imageFirstOnMobile === imageColumn
                      : (position === "left") === imageColumn
              )
                ? 1
                : 2
            : undefined;

    const content = (
        <div style={{ textAlign: align }}>
            {data?.eyebrow ? (
                <p
                    className={`mb-3 ${design.eyebrowTransform === "none" ? "" : "uppercase tracking-[0.18em]"}`}
                    style={{
                        color: design?.eyebrowColor || "#2563eb",
                        fontSize: `${Number(design.eyebrowSizeByDevice?.[activeDevice] ?? design.eyebrowSizeByDevice?.desktop ?? design.eyebrowSize ?? 12)}px`,
                        fontWeight: Number(design.eyebrowWeight || 700),
                        fontFamily: design.textFont || undefined,
                    }}
                >
                    {data.eyebrow}
                </p>
            ) : null}
            {data?.title ? (
                <Heading
                    className="leading-tight tracking-tight"
                    style={{
                        color: design?.titleColor || "#111827",
                        fontSize: `${Number(titleSize)}px`,
                        fontWeight: Number(design.titleWeight || 700),
                        fontFamily: design.headingFont || undefined,
                    }}
                >
                    {data.title}
                </Heading>
            ) : null}
            {data?.description ? (
                <RichTextContent
                    value={data.description}
                    className="mt-4 leading-relaxed [&_p:not(:last-child)]:mb-[var(--ic-paragraph-gap)]"
                    style={{
                        color: design.descriptionColor || "#4b5563",
                        fontSize: Number(descriptionSize),
                        lineHeight: design.descriptionLineHeight ?? 1.7,
                        fontFamily: design.textFont || undefined,
                        marginTop: design.descriptionGap ?? 16,
                        '--ic-paragraph-gap': design.paragraphGap != null ? `${Math.max(0, Number(design.paragraphGap))}px` : '0.65em',
                    }}
                />
            ) : null}
            {data?.buttonText ? (
                <a
                    href={normalizeLink(data?.buttonLink)}
                    target={data?.buttonNewTab ? "_blank" : undefined}
                    rel={data?.buttonNewTab ? "noopener noreferrer" : undefined}
                    className="builder-content-button inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--ic-button-bg)] px-5 py-2.5 text-[var(--ic-button-text)] transition-colors duration-500 hover:bg-[var(--ic-button-hover-bg)] hover:text-[var(--ic-button-hover-text)] focus-visible:bg-[var(--ic-button-hover-bg)] focus-visible:text-[var(--ic-button-hover-text)]"
                    data-hover-effect={design.buttonHoverEffect === 'slide' ? 'slide' : 'fade'}
                    style={{
                        '--ic-button-bg': design?.buttonBg || "#2563eb",
                        '--ic-button-text': design?.buttonText || "#ffffff",
                        '--ic-button-hover-bg': design.buttonHoverBg || design.buttonBg || '#2563eb',
                        '--ic-button-hover-text': design.buttonHoverText || design.buttonText || '#ffffff',
                        marginTop: design.buttonGap ?? 24,
                        borderRadius: `${Math.max(0, Number(design.buttonRadius ?? 8))}px`,
                        fontSize: `${Number(design.buttonSize || 14)}px`,
                        fontWeight: Number(design.buttonWeight || 600),
                        fontFamily: design.textFont || undefined,
                        padding: `${Math.max(0, Number(design.buttonPaddingY ?? 10))}px ${Math.max(0, Number(design.buttonPaddingX ?? 20))}px`,
                    }}
                >
                    <span className="builder-content-button__label">{data.buttonText}</span>
                    {design.buttonHoverEffect === 'slide' ? <span className="builder-content-button__hover-label" aria-hidden="true">{data.buttonText}</span> : null}
                </a>
            ) : null}
        </div>
    );

    const media = hasMedia ? (
        <figure className="m-0 min-w-0">
        <img
            loading="lazy"
            decoding="async"
            alt={String(data.imageAlt || data.title || "")}
            {...responsiveImageProps(image)}
            className="w-full h-[var(--cm-image-height-mobile)] rounded-[var(--cm-image-radius-mobile)] md:h-[var(--cm-image-height-tablet)] md:rounded-[var(--cm-image-radius-tablet)] lg:h-[var(--cm-image-height-desktop)] lg:rounded-[var(--cm-image-radius-desktop)]"
            style={{
                height: deviceType ? imageHeight(activeDevice) : undefined,
                borderRadius: deviceType ? imageRadius(activeDevice) : undefined,
                objectFit: imageHeightMode(activeDevice) === 'auto' ? 'contain' : String(design.imageObjectFit || data.imageObjectFit || "cover"),
            }}
        />
        {imageCaption ? <figcaption style={{
            marginTop: Math.min(80, Math.max(0, responsive('captionGap', activeDevice, 8))),
            fontSize: Math.min(32, Math.max(10, responsive('captionSize', activeDevice, 14))),
            color: design.captionColor || '#64748b', lineHeight: 1.5,
            textAlign: ['left', 'center', 'right'].includes(design.captionAlign) ? design.captionAlign : 'center',
            overflowWrap: 'anywhere',
        }}>{imageCaption}</figcaption> : null}
        </figure>
    ) : null;

    const stackedImageStyle = {
        width: deviceType ? imageWidth(activeDevice) + '%' : undefined,
        marginLeft: align === 'center' || align === 'right' ? 'auto' : 0,
        marginRight: align === 'center' ? 'auto' : 0,
    };
    const stackedImageClass = 'w-[var(--cm-image-width-mobile)] md:w-[var(--cm-image-width-tablet)] lg:w-[var(--cm-image-width-desktop)]';

    const maxWidth = Math.max(320, Number(design?.maxWidth || 1180));
    const gap = Math.max(0, Number(resolveResponsiveValue(design.gapByDevice, activeDevice, design?.gap ?? 48)));

    return (
        <section
            style={{
                ...Object.fromEntries(
                    ["desktop", "tablet", "mobile"].flatMap((device) => [
                        ["--cm-image-height-" + device, imageHeight(device)],
                        ["--cm-image-radius-" + device, imageRadius(device)],
                        ["--cm-image-width-" + device, imageWidth(device) + "%"],
                    ])
                ),
            }}
        >
            <div className="mx-auto w-full" style={{ maxWidth: `${maxWidth}px` }}>
                {isSplit ? (
                    <div
                        className="grid grid-cols-1 md:grid-cols-[var(--cm-columns-tablet)] lg:grid-cols-[var(--cm-columns-desktop)]"
                        style={{
                            gap,
                            alignItems: design.verticalAlign || "center",
                            "--cm-columns-tablet": columns("tablet"),
                            "--cm-columns-desktop": columns("desktop"),
                            gridTemplateColumns: deviceType
                                ? activeDevice === "mobile"
                                    ? "minmax(0, 1fr)"
                                    : columns(activeDevice)
                                : undefined,
                        }}
                    >
                        <div
                            className={`min-w-0 ${imageFirstOnMobile ? "order-2" : "order-1"} ${position === "left" ? "md:order-2" : "md:order-1"}`}
                            style={{ order: order(false) }}
                        >
                            {content}
                        </div>
                        <div
                            className={`min-w-0 ${imageFirstOnMobile ? "order-1" : "order-2"} ${position === "left" ? "md:order-1" : "md:order-2"}`}
                            style={{ order: order(true) }}
                        >
                            {media}
                        </div>
                    </div>
                ) : (
                    <div>
                        {media && position === "top" ? (
                            <div className={stackedImageClass} style={{ ...stackedImageStyle, marginBottom: gap }}>{media}</div>
                        ) : null}
                        {content}
                        {media && position !== "top" ? (
                            <div className={stackedImageClass} style={{ ...stackedImageStyle, marginTop: gap }}>{media}</div>
                        ) : null}
                    </div>
                )}
            </div>
        </section>
    );
}

