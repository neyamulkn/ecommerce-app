import { useState } from 'react';

import DynamicIcon from '@backend/helpers/DynamicIcon';

import { resolveActionAppearance } from './helpers/actionAppearance';
import { resolveActiveDevice, resolveResponsiveValue } from './helpers/useInlineStyle';

export default function Button({ data = {}, settings = {}, deviceType }) {

    const text = String(data.text ?? 'Click Here');
    const href = String(data?.url || '#').trim() || '#';
    const target = data?.target === '_blank' ? '_blank' : '_self';
    const rel = target === '_blank' ? 'noopener noreferrer' : undefined;
    const buttonSettings = settings?.button || {};
    const getButtonSetting = (key, fallback) => buttonSettings[key] ?? fallback;
    const fullWidth = Boolean(getButtonSetting('fullWidth', false));
    const buttonWidth = Math.max(40, Number(getButtonSetting('buttonWidth', 220)) || 220);
    const iconPosition = data?.iconPosition === 'left' ? 'left' : 'right';
    const buttonStyle = getButtonSetting('buttonStyle', 'filled');
    const buttonColor = getButtonSetting('buttonColor', '#2563eb');
    const textColor = getButtonSetting('textColor', buttonStyle === 'filled' ? '#fff' : buttonColor);
    const hoverBgColor = getButtonSetting('hoverBgColor', buttonStyle === 'filled' ? buttonColor : 'transparent');
    const hoverTextColor = getButtonSetting('hoverTextColor', buttonStyle === 'filled' ? '#fff' : buttonColor);
    const activeDevice = resolveActiveDevice(deviceType);
    const alignment = resolveResponsiveValue(settings?.alignment, activeDevice, 'left');
    const [hovered, setHovered] = useState(false);
    const iconSize = Math.max(8, Math.min(80, Number(buttonSettings.iconSize) || 16));
    const media = data.media ?? (data.iconName ? { imageSource: 'icon', image: data.iconName } : {});
    const buttonIcon = media.imageSource === 'icon' && media.image
        ? <DynamicIcon name={media.image} size={iconSize} className="shrink-0" />
        : media.image && ['url', 'upload'].includes(media.imageSource)
        ? <img src={media.image} alt="" width={iconSize} height={iconSize} className="shrink-0 object-contain" />
        : null;
    if (!text && !buttonIcon) return null;

    const inner = (
        <>
            {iconPosition === 'left' ? buttonIcon : null}
            <span>{text}</span>
            {iconPosition === 'right' ? buttonIcon : null}
        </>
    );

    // Style logic
    let styleProps = {
        maxWidth: '100%',
        width: fullWidth ? '100%' : buttonSettings.autoWidth ? 'auto' : `${buttonWidth}px`,
        fontWeight: buttonSettings.fontWeight || 'bold',
        fontSize: buttonSettings.fontSize || 15,
        lineHeight: buttonSettings.lineHeight || 1.4,
        borderRadius: buttonSettings.radius ?? 6,
        padding: `${buttonSettings.paddingY ?? 6}px ${buttonSettings.paddingX ?? 18}px`,
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        textDecoration: 'none',
        justifyContent: 'center',
        minHeight: '40px',
        transition: 'all 0.15s',
        color: textColor,
    };
    const mergedStyle = {
        ...styleProps,
        ...resolveActionAppearance({ variant: buttonStyle, color: buttonColor, textColor, hoverBackground: hoverBgColor, hoverText: hoverTextColor }, hovered),
    };

    return (
        <div style={{ textAlign: alignment }}>
            <a
                href={href}
                target={target}
                rel={rel}
                className={`inline-flex min-h-10 items-center justify-center gap-2 cursor-pointer rounded-md no-underline ${fullWidth ? 'w-full' : ''}`}
                style={mergedStyle}
                onMouseEnter={() => setHovered(true)}
                onMouseLeave={() => setHovered(false)}
                onFocus={() => setHovered(true)}
                onBlur={() => setHovered(false)}
            >
                {inner}
            </a>
        </div>
    );
}
