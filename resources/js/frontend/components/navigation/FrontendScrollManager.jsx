import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const scrollPositions = new Map();
const MAX_SAVED_POSITIONS = 50;

const prefersReducedMotion = () => (
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
);

const saveScrollPosition = (key) => {
    if (!key) return;

    scrollPositions.set(key, { left: window.scrollX, top: window.scrollY });
    if (scrollPositions.size > MAX_SAVED_POSITIONS) {
        scrollPositions.delete(scrollPositions.keys().next().value);
    }
};

export default function FrontendScrollManager() {
    const location = useLocation();
    const navigationType = useNavigationType();
    const previousKeyRef = useRef(location.key);
    const previousLocationRef = useRef(location);

    useLayoutEffect(() => {
        const previousRestoration = window.history.scrollRestoration;
        window.history.scrollRestoration = 'manual';

        return () => {
            window.history.scrollRestoration = previousRestoration;
        };
    }, []);

    useLayoutEffect(() => {
        const key = location.key;
        const handleScroll = () => saveScrollPosition(key);

        window.addEventListener('scroll', handleScroll, { passive: true });

        return () => {
            saveScrollPosition(key);
            window.removeEventListener('scroll', handleScroll);
        };
    }, [location.key]);

    useLayoutEffect(() => {
        const timers = [];
        const hashScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth';
        const previousKey = previousKeyRef.current;
        const previousLocation = previousLocationRef.current;
        const queryOnlyChange = previousLocation.pathname === location.pathname
            && previousLocation.hash === location.hash
            && previousLocation.search !== location.search;
        previousKeyRef.current = location.key;
        previousLocationRef.current = location;

        if (navigationType === 'POP' && location.key !== previousKey) {
            const savedPosition = scrollPositions.get(location.key);
            if (savedPosition) {
                window.scrollTo({ ...savedPosition, behavior: 'auto' });
                return undefined;
            }
        }

        // Filtering/sorting the current page should keep the results in view.
        if (queryOnlyChange) return undefined;

        if (!location.hash || location.hash === '#') {
            window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
            return undefined;
        }

        let targetId = location.hash.slice(1);

        try {
            targetId = decodeURIComponent(targetId);
        } catch {
            // Keep malformed hashes navigable instead of breaking route effects.
        }
        const scrollToTarget = (attempt = 0) => {
            const target = document.getElementById(targetId);
            if (target) {
                target.scrollIntoView({ behavior: hashScrollBehavior, block: 'start' });
                return;
            }

            if (attempt < 8) {
                timers.push(window.setTimeout(() => scrollToTarget(attempt + 1), 75));
            }
        };

        const frame = window.requestAnimationFrame(() => scrollToTarget());

        return () => {
            window.cancelAnimationFrame(frame);
            timers.forEach((timer) => window.clearTimeout(timer));
        };
    }, [location, navigationType]);

    return null;
}
