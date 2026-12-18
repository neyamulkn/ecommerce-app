import RichTextContent from '@backend/components/text-editor/RichTextContent';

import { clampNumber, resolveActiveDevice } from './helpers/useInlineStyle';
import { hasContent } from '../settings/utils/contentVisibility';
import { getResponsiveValue } from '../settings/utils/responsiveValues';

export default function AvatarGroup({ data = {}, settings = {}, deviceType }) {
    const design = settings.avatarGroup || {};
    const device = resolveActiveDevice(deviceType);
    const responsive = (key, fallback) => getResponsiveValue(design[key], device, fallback);
    const images = (Array.isArray(data.images) ? data.images : []).filter((item) => hasContent(item?.image));
    const hasBadge = hasContent(data.badgeText);
    const hasText = hasContent(data.html);
    const size = clampNumber(responsive('size', 50), 20, 160, 50);
    const overlap = Math.min(size - 4, clampNumber(responsive('overlap', 15), 0, 100, 15));
    const borderWidth = clampNumber(design.borderWidth, 0, 10, 2);
    const alignment = responsive('align', 'left');
    const itemStyle = {
        width: size, height: size, flex: '0 0 auto', borderRadius: '50%',
        border: `${borderWidth}px solid ${design.borderColor || '#ffffff'}`,
        boxSizing: 'border-box',
    };

    if (!images.length && !hasBadge && !hasText) return null;

    return <div className="flex min-w-0 max-w-full flex-wrap items-center" style={{
        gap: clampNumber(responsive('gap', 10), 0, 80, 10),
        justifyContent: { left: 'flex-start', center: 'center', right: 'flex-end' }[alignment] || 'flex-start',
    }}>
        {images.length || hasBadge ? <div className="flex max-w-full min-w-0 items-center overflow-x-auto" aria-label={data.label || 'Happy customers'}>
            {images.map((item, index) => <img key={index} src={item.image} alt={item.alt || ''}
                width={size} height={size} loading="lazy" decoding="async"
                style={{ ...itemStyle, objectFit: 'cover', marginLeft: index ? -overlap : 0 }} />)}
            {hasBadge ? <span className="inline-flex items-center justify-center" style={{
                ...itemStyle, marginLeft: images.length ? -overlap : 0,
                color: design.badgeColor || '#ffffff', backgroundColor: design.badgeBackground || '#0067ee',
                fontSize: clampNumber(design.badgeSize, 10, 60, 30), lineHeight: 1,
            }}>{data.badgeText}</span> : null}
        </div> : null}
        {hasText ? <RichTextContent value={data.html} className="min-w-0" style={{
            flex: '0 1 auto', maxWidth: '100%', overflowWrap: 'anywhere',
            color: design.textColor || '#000000', fontSize: clampNumber(responsive('textSize', 16), 10, 48, 16), lineHeight: 1.5,
        }} /> : null}
    </div>;
}
