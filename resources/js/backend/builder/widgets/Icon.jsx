import { useMemo } from 'react';

import DynamicIcon from '@backend/helpers/DynamicIcon';

import { resolveActiveDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';

export default function Icon({ data = {}, settings = {}, deviceType }) {
    const icon = settings?.icon || {};
    const iconName = data?.iconName || 'Heart';
    const activeDevice = resolveActiveDevice(deviceType);

    const size = useMemo(() => {
        const fallback = Number(icon?.size ?? data?.size) || 40;
        return resolveResponsiveNumber(icon?.iconWidth ?? data?.iconWidth, activeDevice, fallback, 8, 400);
    }, [icon?.size, icon?.iconWidth, data?.size, data?.iconWidth, activeDevice]);

    const gap = Number(icon?.iconGap ?? data?.iconGap ?? 8);
    const rotate = Number(icon?.iconRotate ?? data?.iconRotate ?? 0);
    const scaleX = (icon?.iconFlipX ?? data?.iconFlipX) ? -1 : 1;
    const scaleY = (icon?.iconFlipY ?? data?.iconFlipY) ? -1 : 1;
    const label = String(data?.label || '').trim();
    const href = String(data?.link || '').trim();

    const content = (
        <div className="inline-flex items-center" style={{ gap: `${Math.max(0, gap)}px` }}>
            <span
                className="inline-flex shrink-0"
                style={{ transform: `rotate(${rotate}deg) scale(${scaleX}, ${scaleY})`, transformOrigin: 'center center' }}
            >
                <DynamicIcon name={iconName} size={size} className="shrink-0" />
            </span>
            {label ? <span>{label}</span> : null}
        </div>
    );

    if (!href) {
        return content;
    }

    return <a href={href}>{content}</a>;
}
