import { useEffect, useMemo, useState } from 'react';

import RichTextContent from '@backend/components/text-editor/RichTextContent';
import DynamicIcon from '@backend/helpers/DynamicIcon';

import { resolveActiveDevice, resolveResponsiveValue } from './helpers/useInlineStyle';

/*
 * Tabs data
 *   tab:      { title, mediaType: 'none' | 'icon' | 'image', iconName, image, content }
 *   settings: variant ('underline' | 'boxed' | 'timeline'), tabPositionByDevice, fullWidthTabs, contentAlign,
 *             contentAnimation, mediaPosition, mediaGap, iconSize, iconColor, imageShape, imageSize, imageRadius,
 *             tabsVisibleByDevice, autoplay, autoplayDelay
 * Responsive: every device-wise setting has an automatic value, so a widget that was never adjusted still fits
 * small screens (tabs visible 6 / 4 / 2, a side tab bar moves to the top on mobile).
 */

const MEDIA_FLEX = { above: 'flex-col', below: 'flex-col-reverse', left: 'flex-row', right: 'flex-row-reverse' };

const TABS_VISIBLE_AUTO = { desktop: 6, tablet: 4, mobile: 2 };

/** How many timeline tabs show at once on a device: the saved value, else the automatic one for that size. */
export const tabsVisibleFor = (settings = {}, device = 'desktop') => (
    Math.min(8, Math.max(1, Number(settings.tabsVisibleByDevice?.[device]) || TABS_VISIBLE_AUTO[device] || 6))
);

export const getTabSettings = (settings = {}, device = 'desktop') => {
    const variant = ['underline', 'boxed', 'timeline'].includes(settings.variant) ? settings.variant : 'underline';
    const timeline = variant === 'timeline';
    // A side tab bar needs width, so on mobile it moves to the top unless the mobile position was chosen on purpose.
    const position = device === 'mobile' ? (settings.tabPositionByDevice?.mobile || 'top') : resolveResponsiveValue(settings.tabPositionByDevice, device, 'top');

    return {
        variant,
        timeline,
        position: timeline ? (position === 'bottom' ? 'bottom' : 'top') : (['top', 'bottom', 'left', 'right'].includes(position) ? position : 'top'),
        fullWidth: settings.fullWidthTabs === true,
        align: ['left', 'center', 'right'].includes(settings.contentAlign) ? settings.contentAlign : (timeline ? 'center' : 'left'),
        animation: settings.contentAnimation === 'fade' || settings.contentAnimation === 'slide' ? settings.contentAnimation : 'none',
        mediaPosition: MEDIA_FLEX[settings.mediaPosition] ? settings.mediaPosition : (timeline ? 'above' : 'left'),
        mediaGap: Math.min(40, Math.max(0, Number(settings.mediaGap ?? 8))),
        iconSize: Number(settings.iconSize) || 18,
        iconColor: settings.iconColor || undefined,
        imageShape: ['circle', 'rounded', 'square'].includes(settings.imageShape) ? settings.imageShape : 'circle',
        imageSize: Number(settings.imageSize) || (timeline ? 96 : 28),
        imageRadius: Number(settings.imageRadius ?? 12),
        tabsVisible: tabsVisibleFor(settings, device),
        autoplay: timeline && settings.autoplay === true,
        autoplayDelay: Math.max(1500, Number(settings.autoplayDelay) || 4000),
    };
};

export const mediaFlexClass = (position) => MEDIA_FLEX[position];

/** Selected tab index, advanced on a timer when autoplay is on. */
export const useActiveTab = (count, { autoplay, autoplayDelay }) => {
    const [active, setActive] = useState(0);

    useEffect(() => {
        if (!autoplay || count < 2) return undefined;

        const timer = window.setInterval(() => setActive((current) => (current + 1) % count), autoplayDelay);

        return () => window.clearInterval(timer);
    }, [autoplay, autoplayDelay, count]);

    return [Math.min(active, Math.max(count - 1, 0)), setActive];
};

export const TAB_ANIMATION_CSS = `
    @keyframes builder-tab-fade { from { opacity: 0; } to { opacity: 1; } }
    @keyframes builder-tab-slide { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
`;

export const tabAnimationStyle = (animation) => (animation === 'none' ? undefined : { animation: `builder-tab-${animation} 0.45s ease both` });

/** Icon or image of one tab. */
export function TabMedia({ tab, config }) {
    if (tab?.mediaType === 'icon' && tab.iconName) {
        return <span style={{ display: 'inline-flex', color: config.iconColor }}><DynamicIcon name={tab.iconName} size={config.iconSize} /></span>;
    }

    if (tab?.mediaType !== 'image' || !tab.image) return null;

    const radius = config.imageShape === 'circle' ? '50%' : config.imageShape === 'square' ? 0 : config.imageRadius;

    return <img src={tab.image} alt="" style={{ width: config.imageSize, maxWidth: '100%', height: 'auto', aspectRatio: '1 / 1', borderRadius: radius, objectFit: 'cover', display: 'block', flexShrink: 0 }} />;
}

export default function Tabs({ data = {}, settings = {}, deviceType }) {
    const tabs = useMemo(() => (Array.isArray(data.tabs) ? data.tabs : []).filter((tab) => String(tab?.title || tab?.content || '').trim()), [data.tabs]);
    const config = getTabSettings(settings, resolveActiveDevice(deviceType));
    const [active, setActive] = useActiveTab(tabs.length, config);

    if (!tabs.length) return <p className="text-sm text-gray-500">No tabs added yet.</p>;

    const { timeline, position } = config;
    const sideBar = position === 'left' || position === 'right';
    const current = tabs[active];

    const button = (tab, index, className, style) => (
        <button key={index} type="button" role="tab" aria-selected={index === active} onClick={() => setActive(index)} className={className} style={style}>
            <TabMedia tab={tab} config={config} />
            <span className={timeline ? `text-lg font-medium ${index === active ? 'text-blue-600' : 'text-gray-900'}` : undefined}>{tab.title || `Tab ${index + 1}`}</span>
            {timeline ? <span aria-hidden="true" className={`absolute bottom-0 h-3.5 w-3.5 rounded-full ${index === active ? 'bg-blue-600' : 'bg-blue-300'}`} /> : null}
        </button>
    );

    const nav = timeline ? (
        <div role="tablist" className="relative flex overflow-x-auto pb-2">
            <span aria-hidden="true" className="absolute inset-x-0 bottom-[7px] h-px bg-gray-200" />
            {tabs.map((tab, index) => button(
                tab,
                index,
                `relative flex shrink-0 items-center bg-transparent px-2 pb-5 ${mediaFlexClass(config.mediaPosition)}`,
                { width: `${100 / config.tabsVisible}%`, minWidth: config.imageSize + 16, gap: config.mediaGap, justifyContent: 'center' },
            ))}
        </div>
    ) : (
        <div role="tablist" className={sideBar ? 'flex w-full max-w-56 shrink-0 flex-col gap-1' : `flex gap-1 ${config.fullWidth ? 'w-full' : 'flex-wrap'}`}>
            {tabs.map((tab, index) => button(
                tab,
                index,
                `inline-flex items-center rounded px-3 py-2 text-sm font-medium transition-colors ${mediaFlexClass(config.mediaPosition)} ${config.fullWidth && !sideBar ? 'flex-1 justify-center' : ''} ${
                    config.variant === 'boxed'
                        ? (index === active ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200')
                        : (index === active ? 'border-b-2 border-blue-600 text-blue-700' : 'border-b-2 border-transparent text-gray-700 hover:text-gray-900')
                }`,
                { gap: config.mediaGap },
            ))}
        </div>
    );

    return (
        <section className="space-y-3">
            <style>{TAB_ANIMATION_CSS}</style>
            {data.title || data.description ? (
                <header className={`space-y-2 ${timeline ? 'text-center' : ''}`}>
                    {data.title ? <h3 className="text-2xl font-semibold">{data.title}</h3> : null}
                    {data.description ? <p className="text-sm text-gray-600">{data.description}</p> : null}
                </header>
            ) : null}
            <div className={sideBar ? `flex items-start gap-4 ${position === 'right' ? 'flex-row-reverse' : ''}` : `flex gap-4 ${position === 'bottom' ? 'flex-col-reverse' : 'flex-col'}`}>
                {nav}
                <div key={active} className={timeline ? 'mx-auto max-w-3xl' : 'min-h-24 flex-1 rounded border border-gray-200 bg-white p-4'} style={{ textAlign: config.align, ...tabAnimationStyle(config.animation) }}>
                    {current.content ? <RichTextContent value={current.content} className="text-sm leading-relaxed" /> : null}
                </div>
            </div>
        </section>
    );
}
