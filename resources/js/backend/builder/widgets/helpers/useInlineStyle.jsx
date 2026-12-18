import { useState, useEffect } from 'react';

import { resolveBrandColor } from '@/shared/brandColors';
import { backgroundImageUrl } from '@/shared/responsiveImage';

import { getBackgroundMotionStyle } from './BackgroundMotionLayer';
import { normalizeBoxShadow } from '../../settings/controls/BoxShadowControl';
import { normalizeOpacity } from '../../settings/controls/OpacityControl';
import { normalizeTransform } from '../../settings/controls/TransformControl';
import { normalizeTransition } from '../../settings/controls/TransitionControl';
import { normalizeVisibility } from '../../settings/controls/VisibilityControl';


export function clampNumber(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
}

export function resolveDevice(width) {
    if (width <= 767) return 'mobile';
    if (width <= 1023) return 'tablet';
    return 'desktop';
}

export function resolveActiveDevice(incomingDevice) {
    if (['desktop', 'tablet', 'mobile'].includes(incomingDevice)) return incomingDevice;
    if (typeof window !== 'undefined') return resolveDevice(window.innerWidth);
    return 'desktop';
}

export function resolveResponsiveValue(responsiveMap, activeDevice, fallback) {
    const map = responsiveMap && typeof responsiveMap === 'object' ? responsiveMap : {};

    if (map?.[activeDevice] != null) return map[activeDevice];
    if (map?.desktop != null) return map.desktop;

    return fallback;
}

export function resolveResponsiveNumber(responsiveMap, activeDevice, fallback, min, max) {
    return clampNumber(
        resolveResponsiveValue(responsiveMap, activeDevice, fallback),
        min,
        max,
        fallback
    );
}

/**
 * How many columns / cards / slides to show on a device. A value saved for that device wins; otherwise it
 * follows the desktop value but never crowds a small screen: at most 2 on tablet and 1 on mobile.
 */
export function resolveCountByDevice(responsiveMap, activeDevice, desktopFallback, min = 1, max = 8) {
    const map = responsiveMap && typeof responsiveMap === 'object' ? responsiveMap : {};
    const desktop = clampNumber(map.desktop, min, max, desktopFallback);
    const auto = { desktop, tablet: Math.min(desktop, 2), mobile: 1 }[activeDevice] ?? desktop;

    return clampNumber(map[activeDevice] ?? auto, min, max, auto);
}

/** How much spacing shrinks on smaller screens when only the desktop value is set (60 -> 48 -> 40). */
const SPACING_SCALE = {
    desktop: { vertical: 1, horizontal: 1 },
    tablet: { vertical: 0.8, horizontal: 0.75 },
    mobile: { vertical: 0.66, horizontal: 0.5 },
};
const BOX_SIDES = ['top', 'right', 'bottom', 'left'];
const filled = (value) => value !== undefined && value !== null && String(value).trim() !== '';

/** A px value scaled for the device; auto, %, em and other units are kept as set. */
function scaleSpacing(value, factor) {
    const match = /^\s*(-?\d+(?:\.\d+)?)px\s*$/.exec(String(value));
    if (!match || factor === 1) return value;

    return `${Math.round(Number(match[1]) * factor)}px`;
}

/**
 * The margin / padding / border box for a device. Each side the device sets wins; a missing side follows desktop,
 * and for margin and padding it shrinks on tablet and mobile so a desktop-only setting still reads well on a phone.
 */
export function resolveBoxForDevice(box, deviceType, property = 'padding') {
    if (!box || typeof box !== 'object') return undefined;

    const own = box[deviceType] && typeof box[deviceType] === 'object' ? box[deviceType] : {};
    const desktop = box.desktop && typeof box.desktop === 'object' ? box.desktop : {};
    const sides = 'topLeft' in own || 'topLeft' in desktop ? ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] : BOX_SIDES;
    const scale = ['padding', 'margin'].includes(property) ? SPACING_SCALE[deviceType] || SPACING_SCALE.desktop : null;
    const resolved = {};

    for (const side of sides) {
        if (filled(own[side])) {
            resolved[side] = own[side];
        } else if (filled(desktop[side])) {
            const factor = scale ? (side === 'top' || side === 'bottom' ? scale.vertical : scale.horizontal) : 1;
            resolved[side] = scaleSpacing(desktop[side], factor);
        } else {
            resolved[side] = '0px';
        }
    }

    return Object.values(resolved).some((value) => value !== '0px' && value !== '0') || Object.keys(own).length ? resolved : undefined;
}

/** A font size for the device: large desktop sizes come down a little on tablet and phone. */
function responsiveFontSize(size, deviceType) {
    const value = Number(size);
    if (!Number.isFinite(value) || value < 28 || deviceType === 'desktop') return value;

    return Math.max(24, Math.round(value * (deviceType === 'tablet' ? 0.88 : 0.78)));
}

export function useInlineStyle(settings, deviceType=null) {
    const getInitialWidth = () => (typeof window !== 'undefined' ? window.innerWidth : 1440);
    const [windowWidth, setWindowWidth] = useState(getInitialWidth);

    useEffect(() => {
        if (deviceType) return;
        if (typeof window === 'undefined') return;

        const handleResize = () => setWindowWidth(window.innerWidth);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [deviceType]);

    const device = () => {
        if (deviceType) return resolveActiveDevice(deviceType);
        return resolveDevice(windowWidth);
    };

    return generateInlineStyle(settings, device());
}


export function generateInlineStyle(settings, deviceType = 'desktop') {
    if (!settings) return {};

    const style = {};

    for (const key in settings) {
        const value = settings[key];

        if (!value) continue;
        if (['customCSS', 'customClass', 'cssId', 'horizontalAlign', 'verticalAlign', 'widgetDirection', 'widgetGap', 'minHeight', 'order', 'animation'].includes(key)) continue;

        // Handle box properties (padding, margin, borderWidth, borderRadius)
        if (['padding', 'margin', 'borderWidth', 'borderRadius'].includes(key)) {
            // The device's own sides, else desktop (spacing scaled down for tablet / mobile).
            const box = resolveBoxForDevice(value, deviceType, key);
            if (box) {
                style[key] = formatBoxStyle(box);
            }
        // Alignment properties
        }else if (key === 'alignment') {
            const alignment = resolveResponsiveValue(value, deviceType, null);
            if (alignment) {
                style.textAlign = alignment;
            }
        }else if (['textAlign', 'contentAlign'].includes(key)) {
            const align = value && typeof value === 'object' ? resolveResponsiveValue(value, deviceType, null) : null;
            if (align) {
                style.textAlign = align;
            }
        }else if (key === "background" && value) {

            // Reset all background sub-properties
            style.backgroundSize = undefined;
            style.backgroundPosition = undefined;
            style.backgroundRepeat = undefined;
            style.backgroundAttachment = undefined;
            Object.assign(style, getBackgroundMotionStyle(value));

            if (value.type === "color" && value.color) {
                // use CSS variable so :hover rules can override via variables
                style.backgroundColor = `var(--bg-color, ${value.color || "transparent"})`;

                // blend mode variable
                style.backgroundBlendMode = `var(--bg-blend-mode, ${value.blendMode || 'normal'})`;
            }

            if (value.type === "image") {
                style.backgroundColor = value.color || undefined;
                const hexToRgb = (hex) => {
                    if (!hex) return "0,0,0";

                    const cleanHex = String(resolveBrandColor(hex)).replace("#", "");

                    const bigint = parseInt(cleanHex, 16);
                    const r = (bigint >> 16) & 255;
                    const g = (bigint >> 8) & 255;
                    const b = bigint & 255;

                    return `${r}, ${g}, ${b}`;
                };

                const hasOverlay =
                    value.overlayColor &&
                    value.overlayOpacity !== undefined &&
                    value.overlayOpacity > 0;

                let backgroundImageValue = "";

                if (hasOverlay) {
                    const rgb = hexToRgb(value.overlayColor);

                    backgroundImageValue =
                        `linear-gradient(
                            rgba(${rgb}, ${value.overlayOpacity}),
                            rgba(${rgb}, ${value.overlayOpacity})
                        ), url(${backgroundImageUrl(value?.image)})`;
                } else {
                    backgroundImageValue = `url(${backgroundImageUrl(value?.image)})`;
                }

                // allow hover to override by referencing CSS variable with fallback
                style.backgroundImage = `var(--bg-image, ${backgroundImageValue})`;
                style.backgroundSize = value.size || "cover";
                style.backgroundPosition = value.position || "center";
                style.backgroundRepeat = value.repeat || "no-repeat";

                style.backgroundBlendMode = `var(--bg-blend-mode, ${value.blendMode || 'normal'})`;
                if(value.parallax){
                    style.backgroundAttachment = 'fixed';
                    // scale up the background to prevent edge gaps while shifting
                    const bgScale = Number(value.parallaxScale);
                    if (bgScale > 100) {
                        style.backgroundSize = `${bgScale}%`;
                    }
                }else{
                    style.backgroundAttachment = value.attachment || 'scroll';
                }
                // expose parallax variables for advanced implementations
                if (value.speed !== undefined) style['--bg-parallax-speed'] = String(value.speed);
                if (value.parallaxSpeed !== undefined) style['--bg-parallax-speed'] = String(value.parallaxSpeed);
                if (value.parallaxScale !== undefined) style['--bg-parallax-scale'] = String(value.parallaxScale);
            }

            if (value.type === "gradient" && value.gradient?.colors?.length > 1) {
                const stops = value.gradient.colors
                .slice()
                .map((stop) => ({
                    color: stop.color || 'transparent',
                    stop: Math.max(0, Math.min(100, Number(stop.stop) || 0)),
                }))
                .sort((a, b) => a.stop - b.stop)
                .map(c => `${c.color} ${c.stop}%`)
                .join(", ");

                const gradientStr = value.gradient.type === "radial"
                ? `radial-gradient(circle at ${value.gradient.position || "center"}, ${stops})`
                : `linear-gradient(${value.gradient.angle || 180}deg, ${stops})`;

                // use CSS variable wrapper to allow hover override
                style.backgroundImage = `var(--bg-image, ${gradientStr})`;
                style.backgroundColor = undefined; // remove any fallback color
                style.backgroundBlendMode = `var(--bg-blend-mode, ${value.blendMode || 'normal'})`;
            }

            // VIDEO background
            if (value.type === "video" && value.video) {
                // keep poster as fallback background image
                if (value.poster) style.backgroundImage = `var(--bg-image, url(${value.poster}))`;
                // ensure container can hold absolute video
                style.position = style.position || 'relative';
                style.overflow = style.overflow || 'hidden';


                // expose video properties via CSS custom properties so the wrapper can render the <video>
                style['--bg-video-url'] = value.video;
                if (value.poster) style['--bg-video-poster'] = value.poster;
                if (value.autoplay) style['--bg-video-autoplay'] = 'true';
                if (value.loop) style['--bg-video-loop'] = 'true';
                if (value.muted) style['--bg-video-muted'] = 'true';
                if (value.playbackRate) style['--bg-video-playback-rate'] = String(value.playbackRate);
                if (value.blendMode) style.backgroundBlendMode = `var(--bg-blend-mode, ${value.blendMode})`;
            }

            // PARALLAX support: backgroundAttachment fixed is a simple parallax effect
            if (value.type === 'parallax' && value.image) {
                const hexToRgb = (hex) => {
                    if (!hex) return "0,0,0";
                    const cleanHex = String(resolveBrandColor(hex)).replace("#", "");
                    const bigint = parseInt(cleanHex, 16);
                    const r = (bigint >> 16) & 255;
                    const g = (bigint >> 8) & 255;
                    const b = bigint & 255;
                    return `${r}, ${g}, ${b}`;
                };

                const hasOverlay =
                    value.overlayColor &&
                    value.overlayOpacity !== undefined &&
                    value.overlayOpacity > 0;

                let backgroundImageValue = "";

                if (hasOverlay) {
                    const rgb = hexToRgb(value.overlayColor);
                    backgroundImageValue =
                        `linear-gradient(
                            rgba(${rgb}, ${value.overlayOpacity}),
                            rgba(${rgb}, ${value.overlayOpacity})
                        ), url(${backgroundImageUrl(value.image)})`;
                } else {
                    backgroundImageValue = `url(${backgroundImageUrl(value.image)})`;
                }

                // allow hover override via --bg-image
                style.backgroundImage = `var(--bg-image, ${backgroundImageValue})`;
                style.backgroundSize = value.size || "cover";
                style.backgroundPosition = value.position || "center";
                style.backgroundRepeat = value.repeat || "no-repeat";
                style.backgroundAttachment = 'fixed'; // parallax effect
                // allow parallax speed variable for advanced implementations
                if (value.speed !== undefined) style['--bg-parallax-speed'] = String(value.speed);
            }

            // HOVER background support via CSS variables (actual :hover applied in wrapper components)
            if (value.hover) {
                const h = value.hover;
                if (h.type === 'color' && h.color) style['--bg-hover-color'] = h.color;
                if (h.type === 'image' && h.image) style['--bg-hover-image'] = `url(${h.image})`;
                if (h.type === 'gradient' && h.gradient?.colors?.length) {
                    const stops = (h.gradient.colors || []).slice().sort((a,b)=>a.stop-b.stop).map(c=>`${c.color} ${c.stop}%`).join(', ');
                    const g = h.gradient.type === 'radial'
                        ? `radial-gradient(circle at ${h.gradient.position || 'center'}, ${stops})`
                        : `linear-gradient(${h.gradient.angle || 180}deg, ${stops})`;
                    style['--bg-hover-image'] = g;
                }
                if (h.blendMode) style['--bg-hover-blend-mode'] = h.blendMode;
                if (h.transition) style['--bg-hover-transition'] = h.transition;
            }
        }else if (key === "textControl" && value) {
            if (value.color) {
                style.color = `var(--text-color, ${value.color})`;
            }

            if (value.textShadowX !== undefined || value.textShadowY !== undefined || value.textShadowBlur !== undefined) {
                const x = value?.textShadowX || 0;
                const y = value?.textShadowY || 0;
                const blur = value?.textShadowBlur || 0;
                const color = value?.textShadowColor || '#00000040';
                style.textShadow = `${x}px ${y}px ${blur}px ${color}`;
            }
            if (value.textShadow) {
                // fallback for custom text shadow string
                style.textShadow = value.textShadow;
            }
        }else if (key === "fontStyle" && value) {

            if (value.fontSize) {
                style.fontSize = `${responsiveFontSize(value.fontSize, deviceType)}px`;
            }
            if (value.fontWeight) {
                style.fontWeight = value.fontWeight;
            }
            if (value.lineHeight) {
                style.lineHeight = value.lineHeight;
            }
            if (value.letterSpacing !== undefined) {
                style.letterSpacing = `${value.letterSpacing}px`;
            }
            if (value.textTransform) {
                style.textTransform = value.textTransform;
            }
            if (value.textDecoration) {
                style.textDecoration = value.textDecoration;
            }

            if (value.fontFamily) {
                // map simple names to actual font stacks
                const fontMap = {
                    serif: 'Georgia, serif',
                    monospace: "'Courier New', monospace",
                    'Trebuchet MS': "'Trebuchet MS', sans-serif",
                    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'
                };
                style.fontFamily = fontMap[value.fontFamily] || value.fontFamily;
            }
        }else if (key === "sectionSize" && value) {
            const sectionSize = resolveResponsiveValue(value, deviceType, null);
            if (sectionSize) {
                if (sectionSize.width === "boxed") {
                    style.maxWidth = (sectionSize.containerWidth || 1200) + (sectionSize.widthUnit || "px");
                    style.width = "100%";
                } else {
                    style.width = "100%";
                }

                switch (sectionSize.heightType) {
                    case "min":
                    style.minHeight = `${sectionSize.heightValue}${sectionSize.heightUnit || 'px'}`;
                    break;

                    case "custom":
                    style.height = `${sectionSize.heightValue}${sectionSize.heightUnit || 'px'}`;
                    break;

                    case "fit":
                    style.height = "fit-content";
                    break;

                    case "screen":
                    style.height = "100vh";
                    break;

                    default:
                    style.height = "auto";
                }
            }

        } else if (key === 'boxShadow') {
            if (typeof value === 'string') {
                style.boxShadow = value;
            } else {
                const boxShadow = normalizeBoxShadow(value);
                const x = Number(boxShadow.x) || 0;
                const y = Number(boxShadow.y) || 0;
                const blur = Math.max(0, Number(boxShadow.blur) || 0);
                const spread = Number(boxShadow.spread) || 0;
                const color = boxShadow.color || '#00000026';

                if (x === 0 && y === 0 && blur === 0 && spread === 0) continue;

                const position = boxShadow.position === 'inside' ? 'inset ' : '';
                style.boxShadow = `${position}${x}px ${y}px ${blur}px ${spread}px ${color}`;
            }
        } else if (key === 'opacity') {
            const opacity = normalizeOpacity(value);
            if (opacity === 100) continue;

            style.opacity = opacity / 100;
        } else if (key === 'transform') {
            const transform = normalizeTransform(value);
            const translateX = Number(transform.translateX) || 0;
            const translateY = Number(transform.translateY) || 0;
            const scale = Number(transform.scale) || 100;
            const rotate = Number(transform.rotate) || 0;

            if (translateX === 0 && translateY === 0 && scale === 100 && rotate === 0) continue;

            style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale / 100}) rotate(${rotate}deg)`;
            style.transformOrigin = style.transformOrigin || 'center center';
        } else if (key === 'transition') {
            const transition = normalizeTransition(value);
            const duration = Math.max(0, Number(transition.duration) || 0);

            if (duration === 0) continue;

            style.transitionProperty = transition.property || 'all';
            style.transitionDuration = `${duration}ms`;
            style.transitionTimingFunction = transition.easing || 'ease';
            style.transitionDelay = `${Math.max(0, Number(transition.delay) || 0)}ms`;
        } else if (key === 'visibility') {
            const visibility = normalizeVisibility(value);

            if (visibility[deviceType] === false) {
                style.display = 'none';
            }
        } else if (key === 'position') {
            continue;
        } else if (key === 'zIndex') {
            continue;
        } else if (key === 'borderStyle') {
            style.borderStyle = value;
        } else if (key === 'borderColor') {
            style.borderColor = value;
        } else {
            // Widget-specific settings must not leak into wrapper CSS.
            // Example: a widget's "columns" setting would become CSS columns
            // and break grid/card rendering.
            continue;
        }
    }

    return style;
}

// Generic function for top/right/bottom/left
function formatBoxStyle(box) {
    if (!box) return undefined;

    if ('top' in box && 'right' in box && 'bottom' in box && 'left' in box) {
        return `${box.top} ${box.right} ${box.bottom} ${box.left}`;
    }

    // For border-radius corners
    if ('topLeft' in box && 'topRight' in box && 'bottomRight' in box && 'bottomLeft' in box) {
        return `${box.topLeft} ${box.topRight} ${box.bottomRight} ${box.bottomLeft}`;
    }

    return undefined;
}
