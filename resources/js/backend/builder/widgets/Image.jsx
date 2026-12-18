import { responsiveImageProps } from '@/shared/responsiveImage';

import { clampNumber, resolveActiveDevice } from './helpers/useInlineStyle';
import { getResponsiveValue } from '../settings/utils/responsiveValues';

const resolveImageLayout = (data = {}, settings = {}, deviceType) => {
    const image = settings?.image || {};
    const device = resolveActiveDevice(deviceType);
    const responsive = (key, fallback) => getResponsiveValue(image[key], device, fallback);
    const captionPosition = image?.captionPosition === 'top' ? 'top' : 'bottom';
    const captionAlignments = ['left', 'center', 'right'];
    const captionAlign = captionAlignments.includes(image?.captionAlign) ? image.captionAlign : 'left';

    return {
        fit: image?.objectFit || data?.objectFit || 'cover',
        width: clampNumber(responsive('width', data.width || 100), 10, 100, 100),
        height: clampNumber(responsive('height', data.height || 420), 80, 1800, 420),
        autoHeight: responsive('heightMode', image.height != null || data.height != null ? 'fixed' : 'auto') === 'auto',
        align: responsive('align', 'left'),
        positionX: responsive('positionX', 'center'),
        positionY: responsive('positionY', 'center'),
        position: `${responsive('positionX', 'center')} ${responsive('positionY', 'center')}`,
        captionPosition,
        captionAlign,
    };
};

function ImageContent({ data = {}, layout }) {
    const src = String(data?.src || '').trim();
    const alt = data?.alt || 'Image';
    const eager = data?.loading === 'eager' || data?.fetchPriority === 'high';

    if (!src) {
        return (
            <div className="flex min-h-28 items-center justify-center rounded border border-dashed border-gray-300 bg-gray-50 text-sm text-gray-500">
                Image URL not set
            </div>
        );
    }

    return (
        <img
            loading={eager ? 'eager' : 'lazy'}
            fetchPriority={eager ? 'high' : 'auto'}
            decoding="async"
            alt={alt}
            // At its natural size the image's own width matters, so that case keeps the original.
            {...(layout.attachCaption && layout.fit === 'none' ? { src } : responsiveImageProps(src))}
            className="rounded"
            style={{
                width: layout.attachCaption && layout.fit === 'none' ? 'auto' : '100%',
                maxWidth: '100%',
                height: layout.autoHeight || layout.attachCaption ? 'auto' : `${layout.height}px`,
                maxHeight: layout.attachCaption ? `${layout.height}px` : undefined,
                marginLeft: layout.attachCaption && ['center', 'right'].includes(layout.positionX) ? 'auto' : 0,
                marginRight: layout.attachCaption && ['center', 'left'].includes(layout.positionX) ? 'auto' : 0,
                objectFit: layout.autoHeight ? 'contain' : layout.fit,
                objectPosition: layout.position,
                display: 'block',
            }}
        />
    );
}

export default function Image({ data = {}, settings = {}, deviceType }) {
    const href = String(data?.link || '').trim();
    const caption = String(data?.caption || '').trim();
    const layout = resolveImageLayout(data, settings, deviceType);
    layout.attachCaption = Boolean(caption && !layout.autoHeight && ['contain', 'none'].includes(layout.fit));
    const captionNode = caption ? (
        <figcaption
            className={`${layout.captionPosition === 'top' ? 'mb-2' : 'mt-2'} text-sm opacity-80`}
            style={{ textAlign: layout.captionAlign }}
        >
            {caption}
        </figcaption>
    ) : null;
    const imageNode = href ? (
        <a href={href} className="block">
            <ImageContent data={data} layout={layout} />
        </a>
    ) : (
        <ImageContent data={data} layout={layout} />
    );

    const figureStyle = {
        width: `${layout.width}%`,
        marginLeft: ['center', 'right'].includes(layout.align) ? 'auto' : 0,
        marginRight: ['center', 'left'].includes(layout.align) ? 'auto' : 0,
    };
    const figure = (
        <figure className="m-0 max-w-full" style={layout.attachCaption ? { width: '100%' } : figureStyle}>
            {layout.captionPosition === 'top' ? captionNode : null}
            {imageNode}
            {layout.captionPosition === 'bottom' ? captionNode : null}
        </figure>
    );

    return layout.attachCaption ? <div className="flex max-w-full flex-col" style={{
        ...figureStyle, minHeight: layout.height,
        justifyContent: { top: 'flex-start', center: 'center', bottom: 'flex-end' }[layout.positionY] || 'center',
    }}>{figure}</div> : figure;
}
