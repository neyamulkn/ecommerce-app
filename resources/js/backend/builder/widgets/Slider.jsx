import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { resolveActiveDevice, resolveResponsiveValue } from "./helpers/useInlineStyle";

const getSlides = (items) => {
    if (!Array.isArray(items)) return [];

    return items.filter((item) => {
        return (
            String(item?.title || "").trim() ||
            String(item?.description || "").trim() ||
            String(item?.image || "").trim() ||
            String(item?.tabletImage || "").trim() ||
            String(item?.mobileImage || "").trim()
        );
    });
};

const getSetting = (settings, key, fallback) => settings?.[key] ?? fallback;

const contentAnimationNames = {
    "fade-up": "sliderContentFadeUp",
    "slide-up": "sliderContentSlideUp",
    "slide-left": "sliderContentSlideLeft",
    "zoom-in": "sliderContentZoomIn",
};

export default function Slider({ data = {}, settings = {}, deviceType }) {
    const slides = useMemo(() => getSlides(data?.slides), [data?.slides]);
    const [currentSlide, setCurrentSlide] = useState(0);
    const [isHover, setIsHover] = useState(false);
    const autoplay = getSetting(settings, "autoplay", true) !== false;
    const interval = Math.max(1000, Number(getSetting(settings, "interval", 3500)) || 3500);
    const transitionDuration = Math.max(
        100,
        Number(getSetting(settings, "transitionDuration", 450)) || 450
    );
    const activeDevice = resolveActiveDevice(deviceType);
    const layoutContentAlign = getSetting(settings, "contentAlign", "center");
    const resolvedContentAlign = resolveResponsiveValue(
        settings?.alignment,
        activeDevice,
        layoutContentAlign
    );
    const contentAlign = ["left", "center", "right"].includes(resolvedContentAlign)
        ? resolvedContentAlign
        : "center";
    const sliderWidth = String(getSetting(settings, "sliderWidth", "100%")).trim() || "100%";
    const hasStoredHeight = Boolean(
        settings?.heightByDevice && Object.keys(settings.heightByDevice).length > 0
    ) || String(settings?.sliderHeight || "").trim() !== "";
    const configuredHeightMode = getSetting(
        settings,
        "heightMode",
        hasStoredHeight ? "custom" : "auto"
    );
    const heightMode = configuredHeightMode === "custom" ? "custom" : "auto";
    const responsiveHeight = resolveResponsiveValue(settings?.heightByDevice, activeDevice, "");
    const rawSliderHeight = responsiveHeight || getSetting(settings, "sliderHeight", "");
    const sliderHeight =
        typeof rawSliderHeight === "number"
            ? `${rawSliderHeight}px`
            : String(rawSliderHeight).trim();
    const autoHeightByDevice = {
        desktop: { aspectRatio: "1920 / 650", minHeight: "420px", maxHeight: "650px" },
        tablet: { aspectRatio: "16 / 9", minHeight: "420px", maxHeight: "600px" },
        mobile: { aspectRatio: "6 / 5", minHeight: "280px", maxHeight: "320px" },
    };
    const autoHeightStyle = autoHeightByDevice[activeDevice] || autoHeightByDevice.desktop;
    const objectFit = getSetting(settings, "objectFit", "cover");
    const imageBackgroundColor = getSetting(settings, "imageBackgroundColor", "#e5e7eb");
    const radius = Math.max(0, Number(getSetting(settings, "radius", 0)) || 0);
    const overlayOpacity = Math.min(
        100,
        Math.max(0, Number(getSetting(settings, "overlayOpacity", 35)))
    );
    const showArrows = getSetting(settings, "showArrows", true) !== false;
    const showDots = getSetting(settings, "showDots", true) !== false;
    const loop = getSetting(settings, "loop", true) !== false;
    const pauseOnHover = Boolean(getSetting(settings, "pauseOnHover", false));
    const titleSize = Math.max(
        24,
        Number(
            resolveResponsiveValue(
                settings?.titleSizeByDevice,
                activeDevice,
                activeDevice === "mobile" ? 30 : activeDevice === "tablet" ? 48 : 62
            )
        ) || 62
    );
    const descriptionSize = Math.max(
        13,
        Number(
            resolveResponsiveValue(
                settings?.descriptionSizeByDevice,
                activeDevice,
                activeDevice === "mobile" ? 16 : 19
            )
        ) || 19
    );
    const contentMaxWidth = Math.max(
        280,
        Number(
            resolveResponsiveValue(
                settings?.contentMaxWidthByDevice,
                activeDevice,
                activeDevice === "mobile" ? 520 : 760
            )
        ) || 760
    );
    const contentPadding = Math.max(
        16,
        Number(
            resolveResponsiveValue(
                settings?.contentPaddingByDevice,
                activeDevice,
                activeDevice === "mobile" ? 28 : activeDevice === "tablet" ? 52 : 76
            )
        ) || 76
    );
    const overlayTextColor = getSetting(settings, "overlayTextColor", "#ffffff");
    const contentAnimation = String(
        getSetting(settings, "contentAnimation", getSetting(settings, "titleAnimation", "none"))
    );
    const isCharacterReveal = contentAnimation === "character-reveal";
    const isMaskReveal = contentAnimation === "mask-reveal";
    const contentAnimationName = contentAnimationNames[contentAnimation] || "";
    const contentAnimationDuration = Math.min(
        2000,
        Math.max(
            200,
            Number(
                getSetting(
                    settings,
                    "contentAnimationDuration",
                    getSetting(settings, "titleAnimationDuration", 700)
                )
            ) || 700
        )
    );
    const contentAnimationDelay = Math.min(
        1500,
        Math.max(
            0,
            Number(
                getSetting(
                    settings,
                    "contentAnimationDelay",
                    getSetting(settings, "titleAnimationDelay", 100)
                )
            ) || 0
        )
    );
    const characterDelay = Math.min(
        120,
        Math.max(15, Number(getSetting(settings, "characterDelay", 35)) || 35)
    );
    const animationAccentColor = String(
        getSetting(settings, "contentAnimationAccent", "#00AFCB")
    );
    const imageAnimation = String(getSetting(settings, "imageAnimation", "none"));
    const imageAnimationNames = {
        "gentle-zoom": "sliderImageGentleZoom",
        "zoom-out": "sliderImageZoomOut",
        "pan-left": "sliderImagePanLeft",
        "pan-right": "sliderImagePanRight",
    };
    const imageAnimationName = imageAnimationNames[imageAnimation] || "";
    const imageAnimationDuration = Math.max(1800, interval + transitionDuration);

    useEffect(() => {
        setCurrentSlide(0);
    }, [slides.length]);

    useEffect(() => {
        if (!autoplay || slides.length <= 1 || (pauseOnHover && isHover)) return undefined;

        const timer = setInterval(() => {
            setCurrentSlide((prev) => {
                const next = prev + 1;
                if (next >= slides.length) {
                    return loop ? 0 : prev;
                }
                return next;
            });
        }, interval);

        return () => clearInterval(timer);
    }, [autoplay, interval, slides.length, loop, pauseOnHover, isHover]);

    const nextSlide = () => {
        setCurrentSlide((prev) => {
            const next = prev + 1;
            if (next >= slides.length) return loop ? 0 : prev;
            return next;
        });
    };

    const prevSlide = () => {
        setCurrentSlide((prev) => {
            if (prev <= 0) return loop ? slides.length - 1 : 0;
            return prev - 1;
        });
    };

    if (slides.length === 0) {
        return <div className="py-12 px-6 text-center text-gray-500">No slides available</div>;
    }

    const active = slides[currentSlide] || slides[0];
    const desktopImage = String(active?.image || active?.url || "").trim();
    const tabletImage = String(active?.tabletImage || "").trim();
    const mobileImage = String(active?.mobileImage || "").trim();
    const image = String(
        activeDevice === "mobile"
            ? mobileImage || tabletImage || desktopImage
            : activeDevice === "tablet"
              ? tabletImage || desktopImage || mobileImage
              : desktopImage || tabletImage || mobileImage
    ).trim();
    const buttonText = String(active?.buttonText || "").trim();
    const buttonLink = String(active?.buttonLink || "").trim();
    const openInNewTab = Boolean(active?.openInNewTab);
    const buttonColor = getSetting(settings, "buttonColor", "#ffffff");
    const buttonTextColor = getSetting(settings, "buttonTextColor", "#111827");
    const canGoPrev = loop || currentSlide > 0;
    const canGoNext = loop || currentSlide < slides.length - 1;
    const contentAlignClass =
        contentAlign === "left"
            ? "text-left"
            : contentAlign === "right"
              ? "text-right"
              : "text-center";
    const contentMargin =
        contentAlign === "right" ? "0 0 0 auto" : contentAlign === "center" ? "0 auto" : "0";
    const requestedHeadingTag = String(data?.headingTag || "h3").toLowerCase();
    const HeadingTag = ["h1", "h2", "h3", "h4"].includes(requestedHeadingTag)
        ? requestedHeadingTag
        : "h3";
    const titleText = String(active?.title || "");
    let animatedCharacterCount = 0;
    const titleTokens = titleText.split(/(\s+)/).filter(Boolean).map((token) => {
        if (/^\s+$/.test(token)) return { isSpace: true, text: token };

        const characters = Array.from(token);
        const startIndex = animatedCharacterCount;
        animatedCharacterCount += characters.length;

        return { characters, isSpace: false, startIndex, text: token };
    });
    const contentAnimationEnabled = Boolean(
        contentAnimationName || isCharacterReveal || isMaskReveal
    );
    const animatedContentStyle = (order = 0) =>
        contentAnimationName
            ? {
                  animation: `${contentAnimationName} ${contentAnimationDuration}ms cubic-bezier(.22, 1, .36, 1) ${contentAnimationDelay + order * 140}ms both`,
              }
            : {};
    const titleSequenceEnd = isCharacterReveal && animatedCharacterCount
        ? contentAnimationDelay + ((animatedCharacterCount - 1) * characterDelay) + contentAnimationDuration
        : isMaskReveal
          ? contentAnimationDelay + contentAnimationDuration
          : 0;
    const descriptionAnimationOrder = active?.title ? 1 : 0;
    const buttonAnimationOrder =
        (active?.title ? 1 : 0) + (active?.description ? 1 : 0);
    const followUpAnimationStyle = (order) => {
        if (!isCharacterReveal && !isMaskReveal) return animatedContentStyle(order);

        return {
            animation: `sliderContentFadeUp ${Math.min(contentAnimationDuration, 700)}ms cubic-bezier(.22, 1, .36, 1) ${titleSequenceEnd + (order * 140)}ms both`,
        };
    };

    return (
        <section aria-label={data?.ariaLabel || "Featured content"}>
            <div className="mx-auto" style={{ width: sliderWidth, maxWidth: "100%" }}>
                <div
                    className="relative overflow-hidden"
                    style={{ borderRadius: `${radius}px` }}
                    onMouseEnter={() => setIsHover(true)}
                    onMouseLeave={() => setIsHover(false)}
                >
                    <style>
                        {`
                            @keyframes sliderFadeIn { from { opacity: 0.25; } to { opacity: 1; } }
                            @keyframes sliderContentFadeUp { from { opacity: 0; transform: translate3d(0, 24px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
                            @keyframes sliderContentSlideUp { from { opacity: 0; transform: translate3d(0, 54px, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
                            @keyframes sliderContentSlideLeft { from { opacity: 0; transform: translate3d(-56px, 0, 0); } to { opacity: 1; transform: translate3d(0, 0, 0); } }
                            @keyframes sliderContentZoomIn { from { opacity: 0; transform: scale(.88); } to { opacity: 1; transform: scale(1); } }
                            @keyframes sliderCharacterReveal { from { opacity: 0; transform: translate3d(0, -.75em, 0) rotateX(55deg); } to { opacity: 1; transform: translate3d(0, 0, 0) rotateX(0); } }
                            @keyframes sliderMaskTextReveal { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
                            @keyframes sliderMaskSweep { 0% { transform: translate3d(-105%, 0, 0); } 48% { transform: translate3d(0, 0, 0); } 100% { transform: translate3d(105%, 0, 0); } }
                            @keyframes sliderImageGentleZoom { from { transform: scale(1); } to { transform: scale(1.075); } }
                            @keyframes sliderImageZoomOut { from { transform: scale(1.09); } to { transform: scale(1); } }
                            @keyframes sliderImagePanLeft { from { transform: scale(1.08) translate3d(2.5%, 0, 0); } to { transform: scale(1.08) translate3d(-2.5%, 0, 0); } }
                            @keyframes sliderImagePanRight { from { transform: scale(1.08) translate3d(-2.5%, 0, 0); } to { transform: scale(1.08) translate3d(2.5%, 0, 0); } }
                            @media (prefers-reduced-motion: reduce) { .gofly-slider-content-animated, .gofly-slider-character, .gofly-slider-mask-text, .gofly-slider-mask-sweep, .gofly-slider-image-animated { animation: none !important; } }
                        `}
                    </style>
                    <div
                        className={`${heightMode === "custom" && !sliderHeight ? "aspect-video" : ""} relative flex w-full flex-col justify-center`}
                        style={{
                            ...(heightMode === "auto"
                                ? autoHeightStyle
                                : sliderHeight
                                  ? { height: sliderHeight }
                                  : {}),
                            backgroundColor: imageBackgroundColor,
                        }}
                    >
                        {image ? (
                            <img
                                key={`${image}-${currentSlide}`}
                                src={image}
                                alt={active?.title || `Slide ${currentSlide + 1}`}
                                className={`absolute inset-0 h-full w-full ${imageAnimationName ? "gofly-slider-image-animated" : ""}`}
                                style={{
                                    objectFit,
                                    animation: imageAnimationName
                                        ? `sliderFadeIn ${transitionDuration}ms ease, ${imageAnimationName} ${imageAnimationDuration}ms ease-out both`
                                        : `sliderFadeIn ${transitionDuration}ms ease`,
                                }}
                            />
                        ) : null}
                        <div
                            className="absolute inset-0"
                            style={{ backgroundColor: `rgba(0, 0, 0, ${overlayOpacity / 100})` }}
                        />
                        <div
                            key={`content-${currentSlide}`}
                            className={`relative z-10 w-full ${contentAlignClass}`}
                            style={{
                                color: overlayTextColor,
                                padding: `${contentPadding}px`,
                                animation: `sliderFadeIn ${transitionDuration}ms ease`,
                            }}
                        >
                            <div
                                style={{ maxWidth: `${contentMaxWidth}px`, margin: contentMargin }}
                            >
                                {active?.title ? (
                                    <HeadingTag
                                        className={`mb-4 font-bold ${contentAnimationName ? "gofly-slider-content-animated" : ""}`}
                                        aria-label={isCharacterReveal ? titleText : undefined}
                                        style={{
                                            fontSize: `${titleSize}px`,
                                            lineHeight: 1.08,
                                            perspective: isCharacterReveal ? "700px" : undefined,
                                            ...animatedContentStyle(0),
                                        }}
                                    >
                                        {isCharacterReveal
                                            ? titleTokens.map((token, tokenIndex) => token.isSpace
                                                  ? <span key={`space-${tokenIndex}`} aria-hidden="true"> </span>
                                                  : (
                                                      <span key={`${token.text}-${tokenIndex}`} aria-hidden="true" className="inline-block whitespace-nowrap">
                                                          {token.characters.map((character, characterIndex) => (
                                                              <span
                                                                  key={`${character}-${characterIndex}`}
                                                                  className="gofly-slider-character inline-block"
                                                                  style={{
                                                                      animation: `sliderCharacterReveal ${contentAnimationDuration}ms cubic-bezier(.22, 1, .36, 1) ${contentAnimationDelay + ((token.startIndex + characterIndex) * characterDelay)}ms both`,
                                                                      transformOrigin: "50% 100%",
                                                                  }}
                                                              >
                                                                  {character}
                                                              </span>
                                                          ))}
                                                      </span>
                                                  ))
                                            : isMaskReveal
                                              ? (
                                                  <span className="relative inline-block max-w-full overflow-hidden align-bottom">
                                                      <span
                                                          className="gofly-slider-mask-text inline-block"
                                                          style={{
                                                              animation: `sliderMaskTextReveal ${contentAnimationDuration}ms cubic-bezier(.22, 1, .36, 1) ${contentAnimationDelay}ms both`,
                                                          }}
                                                      >
                                                          {active.title}
                                                      </span>
                                                      <span
                                                          aria-hidden="true"
                                                          className="gofly-slider-mask-sweep absolute inset-0"
                                                          style={{
                                                              animation: `sliderMaskSweep ${contentAnimationDuration}ms cubic-bezier(.76, 0, .24, 1) ${contentAnimationDelay}ms both`,
                                                              backgroundColor: animationAccentColor,
                                                          }}
                                                      />
                                                  </span>
                                              )
                                            : active.title}
                                    </HeadingTag>
                                ) : null}
                                {active?.description ? (
                                    <p
                                        className={`opacity-95 ${contentAnimationEnabled ? "gofly-slider-content-animated" : ""}`}
                                        style={{
                                            fontSize: `${descriptionSize}px`,
                                            lineHeight: 1.65,
                                            whiteSpace: "pre-line",
                                            ...followUpAnimationStyle(descriptionAnimationOrder),
                                        }}
                                    >
                                        {active.description}
                                    </p>
                                ) : null}
                                {buttonText && buttonLink ? (
                                    <a
                                        href={buttonLink}
                                        target={openInNewTab ? "_blank" : "_self"}
                                        rel={openInNewTab ? "noopener noreferrer" : undefined}
                                        className={`inline-block mt-5 rounded-md px-4 py-2 font-semibold no-underline ${contentAnimationEnabled ? "gofly-slider-content-animated" : ""}`}
                                        style={{
                                            backgroundColor: buttonColor,
                                            color: buttonTextColor,
                                            ...followUpAnimationStyle(buttonAnimationOrder),
                                        }}
                                    >
                                        {buttonText}
                                    </a>
                                ) : null}
                            </div>
                        </div>
                    </div>

                    {showArrows && slides.length > 1 ? (
                        <>
                            <button
                                type="button"
                                onClick={prevSlide}
                                disabled={!canGoPrev}
                                aria-label="Previous slide"
                                className={`absolute left-4 top-1/2 z-20 -translate-y-1/2 bg-white/80 hover:bg-white p-2 rounded-full shadow-lg transition-colors ${!canGoPrev ? "cursor-not-allowed opacity-40" : ""}`}
                            >
                                <ChevronLeft className="w-6 h-6" />
                            </button>

                            <button
                                type="button"
                                onClick={nextSlide}
                                disabled={!canGoNext}
                                aria-label="Next slide"
                                className={`absolute right-4 top-1/2 z-20 -translate-y-1/2 bg-white/80 hover:bg-white p-2 rounded-full shadow-lg transition-colors ${!canGoNext ? "cursor-not-allowed opacity-40" : ""}`}
                            >
                                <ChevronRight className="w-6 h-6" />
                            </button>
                        </>
                    ) : null}

                    {showDots && slides.length > 1 ? (
                        <div className="absolute bottom-4 left-1/2 z-20 -translate-x-1/2 flex gap-2">
                            {slides.map((_, index) => (
                                <button
                                    key={index}
                                    onClick={() => setCurrentSlide(index)}
                                    type="button"
                                    aria-label={`Show slide ${index + 1}`}
                                    aria-current={index === currentSlide ? "true" : undefined}
                                    className={`w-2 h-2 rounded-full transition-all ${
                                        index === currentSlide ? "bg-white w-8" : "bg-white/50"
                                    }`}
                                />
                            ))}
                        </div>
                    ) : null}
                </div>
            </div>
        </section>
    );
}
