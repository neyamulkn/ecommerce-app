import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';

import { getBuilderLinkItems, getBuilderLinkVisual, resolveBuilderLink } from '@/shared/builderLink';

import DynamicIcon from '@backend/helpers/DynamicIcon';

import { resolveActionAppearance } from './helpers/actionAppearance';
import { clampNumber, resolveActiveDevice, resolveResponsiveValue } from './helpers/useInlineStyle';

export default function Link({ data = {}, settings = {}, deviceType, isPreview }) {
    const [hoveredIndex, setHoveredIndex] = useState(null);
    const design = settings.link || {};
    const device = resolveActiveDevice(deviceType);
    const alignment = resolveResponsiveValue(settings.alignment, device, 'left');
    const orientation = design.orientation === 'horizontal' ? 'horizontal' : 'vertical';
    const align = { left: 'flex-start', center: 'center', right: 'flex-end' }[alignment] || 'flex-start';
    const number = (key, fallback, min = 0, max = 999) => clampNumber(design[key], min, max, fallback);
    const legacy = !design.appearance;
    const variant = ['filled', 'outline', 'text'].includes(design.appearance) ? design.appearance : 'text';

    return <div className="flex min-w-0 max-w-full" style={{
        flexDirection: orientation === 'horizontal' ? 'row' : 'column', flexWrap: 'wrap',
        alignItems: orientation === 'horizontal' ? 'center' : design.fullWidth ? 'stretch' : align,
        justifyContent: align, gap: number('itemGap', 20, 0, 100),
    }}>
        {getBuilderLinkItems(data).map((item, index) => {
            const visual = getBuilderLinkVisual(item);
            const label = String(item.label || '').trim();
            const smallText = String(item.typeLabel || '').trim();
            const hasVisual = visual.type !== 'none' && Boolean(visual.value);
            if (!label && !smallText && !hasVisual) return null;
            const href = resolveBuilderLink({ type: item.linkType, value: item.value });
            const target = item.openInNewTab ? '_blank' : undefined;
            const rel = [target ? 'noopener noreferrer' : '', item.nofollow ? 'nofollow' : ''].filter(Boolean).join(' ') || undefined;
            const hovered = hoveredIndex === index;
            const position = ['right', 'top', 'bottom'].includes(item.iconPosition) ? item.iconPosition : 'left';
            const stacked = position === 'top' || position === 'bottom';
            const appearance = resolveActionAppearance({
                variant, color: design.backgroundColor || '#2563eb', textColor: design.textColor || '#111827',
                hoverBackground: design.hoverBgColor || (legacy ? 'rgba(15, 23, 42, 0.05)' : undefined),
                hoverText: design.hoverTextColor, hoverBorder: design.hoverBorderColor,
                borderWidth: number('borderWidth', 1.5, 0, 10),
            }, hovered);
            const visualNode = !hasVisual ? null : visual.type === 'image' ? <img
                src={visual.value} alt={String(item.imageAlt || '')} loading="lazy" decoding="async" className="block shrink-0 object-contain"
                style={{ width: number('imageWidth', 160, 8, 600), maxWidth: '100%', height: design.imageHeight ? number('imageHeight', 24, 8, 600) : 'auto', borderRadius: number('imageRadius', 0, 0, 100) }}
            /> : <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center" style={{
                width: number('iconBoxSize', 54, 8, 160), height: number('iconBoxSize', 54, 8, 160),
                borderRadius: number('iconBoxRadius', 16, 0, 100), color: design.iconColor || 'currentColor',
                backgroundColor: design.iconBackground || 'transparent', border: `${number('iconBoxBorderWidth', 0, 0, 10)}px solid ${design.iconBorderColor || '#cbd5e1'}`,
            }}><DynamicIcon name={visual.value} size={number('iconSize', 20, 8, 80)} /></span>;
            const small = smallText ? <span className="block break-words" style={{
                color: hovered ? design.hoverSmallTextColor || design.hoverTextColor || design.typeLabelColor || 'inherit' : design.typeLabelColor || 'inherit',
                fontSize: number('typeLabelSize', 13, 8, 40), fontWeight: number('typeLabelWeight', 500, 100, 900),
                letterSpacing: number('typeLabelSpacing', 0.6, 0, 10), lineHeight: 1.3,
            }}>{smallText}</span> : null;
            return <a key={item.id || index} href={href} target={target} rel={rel}
                download={item.linkType === 'file' && item.download ? '' : undefined}
                aria-label={String(item.ariaLabel || label || smallText || 'Link')} title={String(item.title || label || smallText || 'Link')}
                onClick={(event) => { if (isPreview === false || href === '#') event.preventDefault(); }}
                onMouseEnter={() => setHoveredIndex(index)} onMouseLeave={() => setHoveredIndex(null)}
                onFocus={() => setHoveredIndex(index)} onBlur={() => setHoveredIndex(null)}
                className="inline-flex min-w-0 max-w-full items-center transition-colors duration-200"
                style={{ ...appearance, gap: number('contentGap', 14, 0, 80),
                    flexDirection: stacked ? 'column' : 'row', textDecoration: design.underline ? 'underline' : 'none',
                    padding: `${number('paddingY', legacy ? 8 : variant === 'text' ? 0 : 10, 0, 80)}px ${number('paddingX', legacy ? 12 : variant === 'text' ? 0 : 20, 0, 100)}px`,
                    borderRadius: number('radius', legacy ? 18 : 6, 0, 100), boxSizing: 'border-box',
                    width: design.fullWidth || (legacy && orientation === 'vertical') ? '100%' : undefined,
                    minWidth: design.itemMinWidth ? `min(100%, ${number('itemMinWidth', 0, 0, 600)}px)` : undefined,
                    justifyContent: design.fullWidth ? 'center' : undefined,
                }}>
                {['left', 'top'].includes(position) ? visualNode : null}
                {label || smallText ? <span className="min-w-0" style={{ textAlign: stacked ? 'center' : 'left', overflowWrap: 'anywhere' }}>
                    {design.smallTextPosition !== 'below' ? small : null}
                    {label ? <span className="block" style={{ fontSize: number('fontSize', 16, 8, 80), fontWeight: number('fontWeight', 600, 100, 900), lineHeight: number('lineHeight', 1.35, 1, 3) }}>{label}</span> : null}
                    {design.smallTextPosition === 'below' ? small : null}
                </span> : null}
                {['right', 'bottom'].includes(position) ? visualNode : null}
                {design.showLinkArrow ? <ArrowUpRight aria-hidden="true" size={15} className="ml-auto shrink-0" /> : null}
            </a>;
        })}
    </div>;
}
