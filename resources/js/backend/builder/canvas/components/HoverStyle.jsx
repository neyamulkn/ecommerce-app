import { memo } from 'react';

function buildHoverCss(selector, bg) {
    if (!bg?.hover) return '';

    let css = `${selector}{transition:var(--bg-hover-transition, ${bg.hover.transition || 'background 0.3s ease'}) ;}`;

    if (bg.hover.type === 'color' && bg.hover.color) {
        css += `${selector}{--bg-color:${bg.hover.color};}`;
    }

    if (bg.hover.type === 'image' && bg.hover.image) {
        css += `${selector}{--bg-image:url('${bg.hover.image}');}`;
    }

    if (bg.hover.type === 'gradient' && bg.hover.gradient?.colors?.length) {
        const stops = (bg.hover.gradient.colors || [])
            .slice()
            .sort((a, b) => a.stop - b.stop)
            .map((colorStop) => `${colorStop.color} ${colorStop.stop}%`)
            .join(', ');

        const gradient = bg.hover.gradient.type === 'radial'
            ? `radial-gradient(circle at ${bg.hover.gradient.position || 'center'}, ${stops})`
            : `linear-gradient(${bg.hover.gradient.angle || 180}deg, ${stops})`;

        css += `${selector}{--bg-image:${gradient};}`;
    }

    if (bg.hover.blendMode) {
        css += `${selector}{--bg-blend-mode:${bg.hover.blendMode};}`;
    }

    return css;
}

const HoverStyle = memo(function HoverStyle({ className, settings }) {
    const bg = settings?.background;
    const textHoverColor = settings?.textControl?.textHoverColor;

    if (!bg?.hover && !textHoverColor) return null;

    const selector = `.${className}:hover`;
    let css = buildHoverCss(selector, bg);

    if (textHoverColor) {
        css += `${selector}{--text-color:${textHoverColor};}`;
    }

    return <style>{css}</style>;
});

export default HoverStyle;
