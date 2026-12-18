import { useEffect } from 'react';

/**
 * Stick the builder column beside the full details content, rather than its short widget wrapper.
 * `navigationSelector`: a menu the column must stay below (leave out when the menu is in the other column).
 * `gap`: the exact space above the ref's content, whatever margin it has inside the column. Without it the column itself sits 16px below.
 */
export default function useBuilderStickyColumn(ref, { enabled, navigationSelector, gap }) {
    useEffect(() => {
        if (!enabled || window.location.pathname.startsWith('/admin')) return undefined;
        const element = ref.current;
        const host = element?.closest('[class*="customCSS-"][class*="-column-"]')?.parentElement || element;
        if (!host) return undefined;
        const header = document.querySelector('header.header-area');
        const navigation = navigationSelector ? document.querySelector(navigationSelector) : null;
        const previous = { position: host.style.position, top: host.style.top, alignSelf: host.style.alignSelf, zIndex: host.style.zIndex };
        const update = () => {
            if (window.innerWidth < 992) { Object.assign(host.style, previous); return; }
            const inset = gap === undefined ? 0 : element.getBoundingClientRect().top - host.getBoundingClientRect().top;
            Object.assign(host.style, { position: 'sticky', top: `${(header?.offsetHeight || 0) + (navigation?.offsetHeight || 0) + (gap ?? 16) - inset}px`, alignSelf: 'flex-start', zIndex: '20' });
        };
        update();
        const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
        if (header) observer?.observe(header);
        if (navigation) observer?.observe(navigation);
        window.addEventListener('resize', update);
        return () => { observer?.disconnect(); window.removeEventListener('resize', update); Object.assign(host.style, previous); };
    }, [ref, enabled, navigationSelector, gap]);
}
