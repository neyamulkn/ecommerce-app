import { resolveActiveDevice, resolveResponsiveValue } from './useInlineStyle';

export function resolveTypographyStyle(settings = {}, deviceType, defaults = {}) {
    const activeDevice = resolveActiveDevice(deviceType);
    const fontStyle = settings?.fontStyle || {};
    const textControl = settings?.textControl || {};
    const alignment = resolveResponsiveValue(settings?.alignment, activeDevice, defaults.textAlign);
    const style = {};

    const color = textControl?.color ?? defaults.color;
    if (color) style.color = color;

    const fontSize = resolveResponsiveValue(fontStyle.fontSizeByDevice, activeDevice, fontStyle?.fontSize ?? defaults.fontSize);
    if (fontSize) style.fontSize = `${Number(fontSize)}px`;

    const fontWeight = fontStyle?.fontWeight ?? defaults.fontWeight;
    if (fontWeight) style.fontWeight = fontWeight;

    const lineHeight = fontStyle?.lineHeight ?? defaults.lineHeight;
    if (lineHeight) style.lineHeight = lineHeight;

    const letterSpacing = fontStyle?.letterSpacing ?? defaults.letterSpacing;
    if (letterSpacing !== undefined && letterSpacing !== null) style.letterSpacing = `${Number(letterSpacing)}px`;

    const textTransform = fontStyle?.textTransform ?? defaults.textTransform;
    if (textTransform) style.textTransform = textTransform;

    const textDecoration = fontStyle?.textDecoration ?? defaults.textDecoration;
    if (textDecoration) style.textDecoration = textDecoration;

    if (alignment) style.textAlign = alignment;

    if (textControl.textShadowX !== undefined || textControl.textShadowY !== undefined || textControl.textShadowBlur !== undefined) {
        const x = Number(textControl?.textShadowX) || 0;
        const y = Number(textControl?.textShadowY) || 0;
        const blur = Math.max(0, Number(textControl?.textShadowBlur) || 0);
        const colorValue = textControl?.textShadowColor || '#00000040';
        style.textShadow = `${x}px ${y}px ${blur}px ${colorValue}`;
    }

    return style;
}
