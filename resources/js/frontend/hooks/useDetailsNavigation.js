import { useEffect } from 'react';

/** Keep navigation visible through the details section, despite the builder's widget wrappers. */
export default function useDetailsNavigation(ref, { widgetSurface = false, gap = 0 } = {}) {
    useEffect(() => {
        const shell = ref.current;
        const surface = widgetSurface ? shell?.closest('[class*="customCSS-"]') : null;
        const navigation = surface || shell?.firstElementChild;
        const stackHost = shell?.closest('[class*="customCSS-widget-"]');
        const previousStackIndex = stackHost?.style.zIndex;
        const section = shell?.closest('[data-builder-section-id]');
        if (!navigation || !section) return undefined;
        const previousMarginBottom = navigation.style.marginBottom;
        if (surface && gap) surface.style.marginBottom = `calc(${window.getComputedStyle(surface).marginBottom} + ${gap}px)`;
        if (window.location.pathname.startsWith('/admin')) return () => { navigation.style.marginBottom = previousMarginBottom; };
        // Keep the complete builder surface (background/border included) in the fixed bar.
        // A placeholder outside its shrink-to-fit wrapper preserves both width and flow.
        const placeholder = surface ? document.createElement('div') : null;
        if (placeholder) {
            placeholder.hidden = true;
            placeholder.setAttribute('aria-hidden', 'true');
            placeholder.style.margin = window.getComputedStyle(surface).margin;
            surface.before(placeholder);
        }
        const header = document.querySelector('header.header-area');
        const previous = {
            position: navigation.style.position, top: navigation.style.top, left: navigation.style.left,
            width: navigation.style.width, zIndex: navigation.style.zIndex,
            marginTop: navigation.style.marginTop, marginRight: navigation.style.marginRight,
            marginBottom: navigation.style.marginBottom, marginLeft: navigation.style.marginLeft,
        };
        const previousHeight = shell.style.height;
        const previousWidth = shell.style.width;
        let fixed = false;
        let frame = null;
        const restore = () => {
            Object.assign(navigation.style, previous);
            shell.style.height = previousHeight;
            shell.style.width = previousWidth;
            if (placeholder) placeholder.hidden = true;
            if (stackHost && stackHost !== navigation) stackHost.style.zIndex = previousStackIndex;
            fixed = false;
        };
        const update = () => {
            frame = null;
            if (window.innerWidth < 992) { restore(); return; }
            const height = navigation.offsetHeight;
            const bounds = (surface ? (fixed ? placeholder : surface) : shell).getBoundingClientRect();
            const top = header?.offsetHeight || 0;
            if (bounds.top < top) {
                if (placeholder) {
                    placeholder.style.height = `${height}px`;
                    placeholder.style.width = `${bounds.width}px`;
                    placeholder.hidden = false;
                } else {
                    shell.style.height = `${height}px`;
                    shell.style.width = `${bounds.width}px`;
                }
                Object.assign(navigation.style, { position: 'fixed', top: `${Math.min(top, section.getBoundingClientRect().bottom - height)}px`, left: `${bounds.left}px`, width: `${bounds.width}px`, zIndex: '40' });
                if (surface) navigation.style.margin = '0';
                if (stackHost && stackHost !== navigation) stackHost.style.zIndex = '40';
                fixed = true;
            } else restore();
        };
        const schedule = () => { if (frame === null) frame = window.requestAnimationFrame(update); };
        const resize = () => { restore(); schedule(); };
        update();
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', resize);
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
        observer?.observe(navigation);
        if (header) observer?.observe(header);
        return () => {
            observer?.disconnect();
            window.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', resize);
            if (frame !== null) window.cancelAnimationFrame(frame);
            restore();
            navigation.style.marginBottom = previousMarginBottom;
            placeholder?.remove();
        };
    }, [ref, widgetSurface, gap]);
}
