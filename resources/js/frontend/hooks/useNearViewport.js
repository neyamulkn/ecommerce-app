import { useEffect, useRef, useState } from 'react';

/** Start fetching before a widget is visible; keep its data when scrolling away. */
export default function useNearViewport() {
    const ref = useRef(null);
    const [enabled, setEnabled] = useState(false);

    useEffect(() => {
        const element = ref.current;
        if (!element) return undefined;

        // Builder previews and browsers without IntersectionObserver load normally.
        if (document.getElementById('builder-preview-root') || !('IntersectionObserver' in window)) {
            setEnabled(true);
            return undefined;
        }

        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) return;
            setEnabled(true);
            observer.disconnect();
        }, { rootMargin: '1000px 0px' });

        observer.observe(element);
        return () => observer.disconnect();
    }, []);

    return { ref, enabled };
}
