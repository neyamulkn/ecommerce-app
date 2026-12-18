import { useState } from 'react';

import DynamicIcon from '@backend/helpers/DynamicIcon';

const normalizeIconName = (value) => {
    const icon = String(value || '').trim();
    if (!icon) return 'Globe';

    return icon;
};

const getValue = (settings, key, fallback) => settings?.[key] ?? fallback;

export default function SocialLinks({ data = {}, settings = {}, isPreview = false }) {
    const links = Array.isArray(data?.links) ? data.links : [];
    const openInNewTab = getValue(settings, 'openInNewTab', true) !== false;
    const gap = Math.max(0, Number(getValue(settings, 'gap', 12)) || 12);
    const iconShape = getValue(settings, 'iconShape', 'round');
    const iconBorderRadius = Math.max(0, Number(getValue(settings, 'iconBorderRadius', 10)) || 10);
    const iconSize = Math.max(10, Number(getValue(settings, 'iconSize', 18)) || 18);
    const showLabel = getValue(settings, 'showLabel', true) !== false;
    const showBorder = getValue(settings, 'showBorder', true) !== false;
    const [hoveredIndex, setHoveredIndex] = useState(-1);

    const resolveRadius = () => {
        if (iconShape === 'round') return '999px';
        if (iconShape === 'square') return '0px';
        return `${iconBorderRadius}px`;
    };

    const radius = resolveRadius();

    if (links.length === 0) {
        return <p className="text-sm text-gray-500">No social links configured.</p>;
    }

    return (
        <div className="flex flex-wrap items-center" style={{ gap }}>
            {links.map((item, index) => {
                const label = item?.label || `Social ${index + 1}`;
                const url = String(item?.url || '').trim() || '#';
                const visualType = ['image', 'none'].includes(item?.visualType)
                    ? item.visualType
                    : 'icon';

                return (
                    <a
                        key={`${label}-${index}`}
                        href={url}
                        target={openInNewTab ? '_blank' : '_self'}
                        rel={openInNewTab ? 'noopener noreferrer' : undefined}
                        onClick={(event) => {
                            if (!isPreview) {
                                event.preventDefault();
                            }
                        }}
                        className={`inline-flex items-center gap-2 px-3 py-2 no-underline transition-colors ${showBorder ? 'border' : 'border-0'}`}
                        onMouseEnter={() => setHoveredIndex(index)}
                        onMouseLeave={() => setHoveredIndex(-1)}
                        style={{
                            borderColor: showBorder
                                ? item?.borderColor || item?.iconColor || 'currentColor'
                                : 'transparent',
                            color: hoveredIndex === index ? item?.hoverIconColor || item?.iconColor || 'currentColor' : item?.iconColor || 'currentColor',
                            backgroundColor: hoveredIndex === index ? item?.hoverColor || 'transparent' : 'transparent',
                            borderRadius: radius,
                        }}
                    >
                        {visualType === 'image' && item?.image ? (
                            <img
                                src={item.image}
                                alt=""
                                className="shrink-0 object-cover"
                                style={{ width: iconSize, height: iconSize, borderRadius: radius }}
                            />
                        ) : null}
                        {visualType === 'icon' ? (
                            <DynamicIcon name={normalizeIconName(item?.iconName)} size={iconSize} />
                        ) : null}
                        {showLabel && label ? <span className="text-sm font-medium">{label}</span> : null}
                    </a>
                );
            })}
        </div>
    );
}
