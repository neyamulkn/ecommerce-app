import { useEffect, useMemo, useRef, useState } from 'react';

import { getNavigationItemAnchor } from '@/shared/builderSectionAnchors';

import { resolveActiveDevice, resolveResponsiveNumber } from './helpers/useInlineStyle';

const NAVIGATION_Z_INDEX = 40;

const getScrollRoot = (element) => {
    for (let parent = element?.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        if (/^(auto|scroll)$/.test(window.getComputedStyle(parent).overflowY)) return parent;
    }
    return window;
};

const getScrollTop = (root) => root === window ? window.scrollY : root.scrollTop;
const getViewportTop = (root) => root === window ? 0 : root.getBoundingClientRect().top + root.clientTop;

const targetFor = (anchor) => {
    if (!String(anchor || '').startsWith('#') || anchor.length < 2) return null;
    try { return document.getElementById(decodeURIComponent(anchor.slice(1))); }
    catch { return null; }
};

export default function SectionNavigation({ data = {}, settings = {}, deviceType, isPreview }) {
    const design = settings.sectionNavigation || {};
    const items = useMemo(() => (Array.isArray(data.items) ? data.items : []).map((item) => ({ ...item, anchor: getNavigationItemAnchor(item) })).filter((item) => String(item.label || '').trim() && /^#[^\s]+$/.test(item.anchor)), [data.items]);
    const navRef = useRef(null);
    const scrollRootRef = useRef(null);
    const lockedUntil = useRef(0);
    const [active, setActive] = useState(0);
    const device = resolveActiveDevice(deviceType);
    const overlap = resolveResponsiveNumber(design.overlapByDevice, device, 0, 0, 200);
    const offset = Math.max(0, Number(design.headerOffset ?? 72));
    const maxWidth = Math.max(280, Number(design.maxWidth ?? 900));
    const gap = Math.max(0, Number(design.itemGap ?? 18));
    const radius = Math.max(0, Number(design.radius ?? 40));
    const fontSize = resolveResponsiveNumber(design.fontSizeByDevice, device, 16, 10, 30);
    const padding = Math.max(4, Number(design.itemPadding ?? 16));
    const sticky = design.sticky !== false;
    const stickyOnMobile = design.stickyOnMobile === true;

    useEffect(() => {
        const nav = navRef.current;
        if (!nav) return undefined;
        const scrollRoot = getScrollRoot(nav);
        scrollRootRef.current = scrollRoot;
        const host = nav.closest('[data-builder-section-id]') || nav;
        const previous = { position: host.style.position, top: host.style.top, zIndex: host.style.zIndex, overflow: host.style.overflow };
        let frame = 0;
        const targets = items.map((item) => ({ anchor: item.anchor, element: targetFor(item.anchor) }));
        const applySticky = () => {
            const currentDevice = resolveActiveDevice(deviceType);
            const stickyEnabled = sticky && (currentDevice === 'desktop' || stickyOnMobile);
            const currentOverlap = resolveResponsiveNumber(design.overlapByDevice, currentDevice, 0, 0, 200);
            host.style.position = stickyEnabled ? 'sticky' : previous.position;
            host.style.top = stickyEnabled ? `${offset + (host === nav ? 0 : currentOverlap)}px` : previous.top;
            host.style.zIndex = stickyEnabled ? String(NAVIGATION_Z_INDEX) : previous.zIndex;
            host.style.overflow = stickyEnabled ? 'visible' : previous.overflow;
        };
        const update = () => {
            frame = 0;
            if (Date.now() < lockedUntil.current) return;
            let current = 0;
            const threshold = getViewportTop(scrollRoot) + offset + nav.offsetHeight + 4;
            targets.forEach((entry, index) => {
                if (!entry.element?.isConnected) entry.element = targetFor(entry.anchor);
                if (entry.element && entry.element.getBoundingClientRect().top <= threshold) current = index;
            });
            setActive((previousIndex) => previousIndex === current ? previousIndex : current);
        };
        const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
        const resize = () => { applySticky(); schedule(); };
        applySticky();
        update();
        scrollRoot.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', resize);
        return () => {
            window.cancelAnimationFrame(frame);
            scrollRoot.removeEventListener('scroll', schedule);
            window.removeEventListener('resize', resize);
            scrollRootRef.current = null;
            Object.assign(host.style, previous);
        };
    }, [items, sticky, stickyOnMobile, offset, design.overlapByDevice, deviceType]);

    const navigate = (event, item, index) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const target = targetFor(item.anchor);
        if (!target) return;
        event.preventDefault();
        setActive(index);
        const smooth = design.smoothScroll !== false && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        lockedUntil.current = smooth ? Date.now() + 900 : 0;
        const scrollRoot = scrollRootRef.current || getScrollRoot(navRef.current);
        scrollRoot.scrollTo({ top: Math.max(0, getScrollTop(scrollRoot) + target.getBoundingClientRect().top - getViewportTop(scrollRoot) - offset - (navRef.current?.offsetHeight || 0)), behavior: smooth ? 'smooth' : 'instant' });
    };

    if (!items.length) return isPreview === false ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">
            Choose page sections from Content → Navigation links to build this navigation.
        </div>
    ) : null;
    return (
        <nav ref={navRef} aria-label={data.label || 'Page sections'} className="relative mx-auto w-full overflow-x-auto border"
            style={{ maxWidth, borderRadius: radius, backgroundColor: design.backgroundColor || '#ffffff', borderColor: design.borderColor || '#e5e7eb', top: -overlap, marginBottom: -overlap }}>
            <div className="flex min-w-max" style={{ gap, justifyContent: ({ left: 'flex-start', right: 'flex-end' }[design.align] || 'center'), paddingInline: padding }}>
                {items.map((item, index) => <a key={`${item.anchor}-${index}`} href={item.anchor} title={item.label}
                    aria-current={index === active ? 'location' : undefined} onClick={(event) => navigate(event, item, index)}
                    className="whitespace-nowrap border-b-2 font-medium transition-colors"
                    style={{ padding: `${padding}px 6px`, fontSize, color: index === active ? design.activeColor || '#0067ee' : design.textColor || '#111827', borderColor: index === active ? design.activeColor || '#0067ee' : 'transparent' }}>
                    {item.label}
                </a>)}
            </div>
        </nav>
    );
}
