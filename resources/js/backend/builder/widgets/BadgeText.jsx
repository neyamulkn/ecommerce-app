import RichTextContent from '@backend/components/text-editor/RichTextContent';
import DynamicIcon from '@backend/helpers/DynamicIcon';

import { resolveTypographyStyle } from './helpers/typographyStyle';
import { clampNumber, resolveActiveDevice } from './helpers/useInlineStyle';
import { getResponsiveValue } from '../settings/utils/responsiveValues';

export default function BadgeText({ data = {}, settings = {}, deviceType }) {
    const design = settings.badgeText || {};
    const device = resolveActiveDevice(deviceType);
    const responsive = (key, fallback) => getResponsiveValue(design[key], device, fallback);
    const position = responsive('position', 'left');
    const vertical = ['top', 'bottom'].includes(position);
    const alignment = responsive('align', 'center');
    const align = { left: 'flex-start', center: 'center', right: 'flex-end' }[alignment] || 'center';
    const size = clampNumber(responsive('mediaSize', 18), 8, 200, 18);
    const media = data.media || {};
    const hasMedia = media.imageSource !== 'none' && Boolean(media.image);
    const href = String(data.link || '').trim();
    const safeHref = /^(https?:\/\/|mailto:|tel:|\/|#|\?)/i.test(href) ? href : '';
    const textStyle = {
        ...resolveTypographyStyle(settings, device, { color: '#404040', fontSize: 16, lineHeight: 1.6 }),
        ...(design.textSize != null ? { fontSize: clampNumber(responsive('textSize', 16), 10, 80, 16) } : {}),
        ...(design.textColor ? { color: design.textColor } : {}),
        ...(design.lineHeight != null ? { lineHeight: clampNumber(design.lineHeight, 1, 3, 1.6) } : {}),
    };
    const symbol = hasMedia ? (
        <span className={`inline-flex shrink-0 ${design.iconFilled ? '[&_svg]:fill-current' : ''}`} style={{ color: design.mediaColor || 'currentColor' }} aria-hidden={!data.imageAlt || media.imageSource === 'icon'}>
            {media.imageSource === 'icon' ? <DynamicIcon name={media.image} size={size} /> : (
                <img src={media.image} alt={data.imageAlt || ''} width={size} height={size} loading="lazy" decoding="async"
                    style={{ width: size, height: size, objectFit: design.imageFit === 'cover' ? 'cover' : 'contain', borderRadius: clampNumber(design.imageRadius, 0, 100, 0) }} />
            )}
        </span>
    ) : null;
    const hasBadge = Boolean(data.badgeText);
    const badge = hasBadge || hasMedia ? (
        <div className="inline-flex max-w-full shrink-0 items-center" style={{
            gap: clampNumber(design.badgeGap, 0, 40, 4),
            ...(hasBadge ? {
                color: design.badgeTextColor || '#ffffff', backgroundColor: design.badgeColor || '#0067ee',
                borderRadius: clampNumber(design.badgeRadius, 0, 100, 50),
                padding: `${clampNumber(design.badgePaddingY, 0, 40, 2)}px ${clampNumber(design.badgePaddingX, 0, 60, 8)}px`,
                fontSize: clampNumber(design.badgeSize, 10, 60, 14), fontWeight: 600,
            } : {}),
        }}>
            {symbol}
            {hasBadge ? <span className="min-w-0 break-words">{data.badgeText}</span> : null}
        </div>
    ) : null;

    return (
        <div className="flex w-full min-w-0" style={{
            ...textStyle, textAlign: alignment,
            flexDirection: vertical ? 'column' : 'row',
            alignItems: vertical ? align : 'center', justifyContent: vertical ? undefined : align,
            flexWrap: 'wrap', gap: clampNumber(responsive('gap', 10), 0, 100, 10),
        }}>
            {['left', 'top'].includes(position) ? badge : null}
            {data.html ? <RichTextContent value={data.html} className="min-w-0" style={{ maxWidth: '100%', overflowWrap: 'anywhere', flex: vertical ? undefined : '0 1 auto' }} /> : null}
            {['right', 'bottom'].includes(position) ? badge : null}
            {safeHref && data.linkText ? <a href={safeHref} title={data.linkText} target={data.newTab ? '_blank' : undefined} rel={data.newTab ? 'noopener noreferrer' : undefined}
                className="max-w-full break-words underline underline-offset-2" style={{ color: design.linkColor || '#0067ee' }}>{data.linkText}</a> : null}
        </div>
    );
}
