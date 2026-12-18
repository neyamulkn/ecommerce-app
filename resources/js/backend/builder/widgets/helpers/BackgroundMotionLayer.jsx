import { useEffect, useRef } from 'react';

import './BackgroundMotionLayer.css';

import { resolveBrandColor } from '@/shared/brandColors';

const MOTION_SPEEDS = {
    slow: '28s',
    normal: '16s',
    fast: '8s',
};

const MOTION_STYLES = new Set([
    'gradient-flow',
    'rotating-glow',
    'soft-pulse',
    'floating-glow',
    'flowing-glow',
]);

const normalizeMotionColor = (color) => {
    const normalized = String(resolveBrandColor(color) || '').trim();

    return /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(normalized)
        ? normalized
        : '#23A9F2';
};

export const getBackgroundMotion = (background = {}) => {
    const motion = background?.motion || {};
    const hasBackground = background?.type && background.type !== 'none';
    const style = hasBackground && MOTION_STYLES.has(motion.style) ? motion.style : 'none';

    return {
        style,
        speed: MOTION_SPEEDS[motion.speed] || MOTION_SPEEDS.normal,
        direction: motion.direction === 'counter-clockwise' ? 'reverse' : 'normal',
        color: normalizeMotionColor(motion.color),
        intensity: Math.max(5, Math.min(60, Number(motion.intensity) || 18)),
        disableOnMobile: motion.disableOnMobile !== false,
    };
};

export const getBackgroundMotionStyle = (background = {}) => {
    const motion = getBackgroundMotion(background);
    if (motion.style === 'none') return {};

    return {
        '--builder-bg-motion-speed': motion.speed,
        '--builder-bg-motion-direction': motion.direction,
        '--builder-bg-motion-color': motion.color,
        '--builder-bg-motion-intensity': `${motion.intensity}%`,
    };
};

export const getBackgroundMotionClassName = (background = {}) => {
    const motion = getBackgroundMotion(background);
    if (motion.style === 'none') return '';

    return [
        'builder-bg-motion-host',
        `builder-bg-motion-${motion.style}`,
        motion.disableOnMobile ? 'builder-bg-motion-mobile-off' : '',
    ].filter(Boolean).join(' ');
};

export default function BackgroundMotionLayer({ background }) {
    const motion = getBackgroundMotion(background);
    const layerRef = useRef(null);

    useEffect(() => {
        const layer = layerRef.current;
        const host = layer?.parentElement;

        if (
            motion.style === 'none' ||
            !host ||
            typeof IntersectionObserver === 'undefined'
        ) {
            return undefined;
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                host.classList.toggle('builder-bg-motion-offscreen', !entry.isIntersecting);
            },
            {
                rootMargin: '160px 0px',
                threshold: 0.01,
            },
        );

        observer.observe(host);

        return () => {
            observer.disconnect();
            host.classList.remove('builder-bg-motion-offscreen');
        };
    }, [motion.style]);

    if (motion.style === 'none') return null;

    return (
        <div
            ref={layerRef}
            aria-hidden="true"
            className="builder-bg-motion-layer"
        />
    );
}
