import RichTextContent from '@backend/components/text-editor/RichTextContent';

import { resolveActiveDevice } from './helpers/useInlineStyle';

/*
 * Timeline settings
 *   layout:        'vertical' | 'horizontal'
 *   side:          vertical only: 'alternate' (both sides) | 'one' | 'dated' (date left of the line)
 *   horizontalSide horizontal only: 'one' | 'alternate' (cards above and below the line)
 *   contentAlign:  'line' (towards the line, both-sides layout) | 'left' | 'center' | 'right'
 *   markerStyle:   'dot' | 'number',  lineColor, markerColor
 * Alternating layouts fall back to one side below desktop width.
 */
const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);

/** "Towards the line" only exists in the vertical both-sides layout. */
const pickAlign = (value, alternate, horizontal) => {
    const align = pick(value, ['line', 'left', 'center', 'right'], alternate && !horizontal ? 'line' : 'left');

    return align === 'line' && (horizontal || !alternate) ? 'left' : align;
};

export const getTimelineSettings = (settings = {}, device = 'desktop') => {
    const horizontal = settings.layout === 'horizontal';
    const side = pick(settings.side, ['alternate', 'one', 'dated'], 'alternate');
    const desktop = device === 'desktop';
    const alternate = desktop && (horizontal ? settings.horizontalSide === 'alternate' : side === 'alternate');

    return {
        horizontal,
        alternate,
        // The date column needs room: on a phone the label goes back inside the card.
        dated: !horizontal && side === 'dated' && device !== 'mobile',
        align: pickAlign(settings.contentAlign, alternate, horizontal),
        numbered: settings.markerStyle === 'number',
        lineColor: settings.lineColor || '#d1d5db',
        markerColor: settings.markerColor || '#2563eb',
    };
};

export default function Timeline({ data = {}, settings = {}, deviceType }) {
    const items = (Array.isArray(data.items) ? data.items : []).filter((item) => String(item?.title || item?.label || item?.description || '').trim());
    const { horizontal, alternate, dated, align, numbered, lineColor, markerColor } = getTimelineSettings(settings, resolveActiveDevice(deviceType));

    if (!items.length) return <p className="text-sm text-gray-500">No timeline items added yet.</p>;

    const marker = (index, className = '') => (numbered ? (
        <span aria-hidden="true" className={`flex h-6 w-6 items-center justify-center rounded-full border-2 bg-white text-xs font-semibold ${className}`} style={{ borderColor: markerColor, color: markerColor }}>{index + 1}</span>
    ) : (
        <span aria-hidden="true" className={`h-3.5 w-3.5 rounded-full ${className}`} style={{ backgroundColor: markerColor }} />
    ));

    // "line" alignment points the text at the line: cards on the left lean right, cards on the right lean left.
    const textAlign = (onLeft) => (align === 'line' ? (onLeft ? 'right' : 'left') : align);

    const card = (item, onLeftOrAbove = false) => (
        <div style={{ textAlign: textAlign(onLeftOrAbove) }}>
            {item.label && !dated ? <span className="text-sm font-semibold" style={{ color: markerColor }}>{item.label}</span> : null}
            {item.title ? <h4 className="mt-1 text-lg font-semibold">{item.title}</h4> : null}
            {item.image ? <img src={item.image} alt="" className="mt-3 w-full rounded-lg object-cover" style={{ maxHeight: 220 }} /> : null}
            {item.description ? <RichTextContent value={item.description} className="mt-2 text-sm leading-relaxed" /> : null}
        </div>
    );

    let list;

    if (horizontal && alternate) {
        // One shared grid: cards above (row 1) or below (row 3), markers and the line on row 2.
        list = (
            <ol className="relative grid gap-x-6 overflow-x-auto" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(14rem, 1fr))`, gridTemplateRows: 'auto auto auto' }}>
                <span aria-hidden="true" className="h-px self-center" style={{ gridRow: 2, gridColumn: '1 / -1', backgroundColor: lineColor }} />
                {items.map((item, index) => (
                    <li key={index} className="contents">
                        <div className="flex justify-center self-center" style={{ gridRow: 2, gridColumn: index + 1 }}>{marker(index, 'relative z-10')}</div>
                        <div className={index % 2 === 0 ? 'pb-4' : 'pt-4'} style={{ gridRow: index % 2 === 0 ? 1 : 3, gridColumn: index + 1, alignSelf: index % 2 === 0 ? 'end' : 'start' }}>{card(item, index % 2 === 0)}</div>
                    </li>
                ))}
            </ol>
        );
    } else if (horizontal) {
        list = (
            <ol className="relative flex gap-6 overflow-x-auto pt-8">
                <span aria-hidden="true" className="absolute inset-x-0 top-[11px] h-px" style={{ backgroundColor: lineColor }} />
                {items.map((item, index) => (
                    <li key={index} className="relative min-w-56 flex-1 shrink-0">
                        {marker(index, 'absolute -top-8 left-0')}
                        {card(item)}
                    </li>
                ))}
            </ol>
        );
    } else if (dated) {
        list = (
            <ol className="relative space-y-8">
                <span aria-hidden="true" className="absolute bottom-0 top-0 w-px" style={{ backgroundColor: lineColor, left: 'calc(7rem + 1.5rem + 12px)' }} />
                {items.map((item, index) => (
                    <li key={index} className="relative grid items-start gap-6" style={{ gridTemplateColumns: '7rem 1.5rem 1fr' }}>
                        <span className="pt-0.5 text-right text-sm text-gray-600">{item.label}</span>
                        <span className="relative z-10 flex justify-center pt-0.5">{marker(index)}</span>
                        {card(item)}
                    </li>
                ))}
            </ol>
        );
    } else {
        list = (
            <ol className="relative space-y-8">
                <span aria-hidden="true" className={`absolute bottom-0 top-0 w-px ${alternate ? 'left-1/2' : 'left-[11px]'}`} style={{ backgroundColor: lineColor }} />
                {items.map((item, index) => {
                    const right = alternate && index % 2 === 1;

                    return (
                        <li key={index} className={`relative ${alternate ? 'grid grid-cols-2 gap-12' : 'pl-10'}`}>
                            {marker(index, `absolute top-1 ${alternate ? 'left-1/2 -translate-x-1/2' : 'left-0'}`)}
                            <div className={right ? 'col-start-2' : alternate ? 'col-start-1' : ''}>{card(item, alternate && !right)}</div>
                        </li>
                    );
                })}
            </ol>
        );
    }

    return (
        <section className="space-y-6">
            {(data.title || data.description) ? (
                <header className="space-y-2 text-center">
                    {data.title ? <h3 className="text-2xl font-semibold">{data.title}</h3> : null}
                    {data.description ? <p className="text-sm text-gray-600">{data.description}</p> : null}
                </header>
            ) : null}
            {list}
        </section>
    );
}
