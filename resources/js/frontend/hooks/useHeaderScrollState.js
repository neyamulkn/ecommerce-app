import { useEffect, useState } from 'react';

export default function useHeaderScrollState(threshold = 0) {
    const [passedThreshold, setPassedThreshold] = useState(() => window.scrollY > threshold);

    useEffect(() => {
        let frame = null;

        const update = () => {
            if (frame !== null) return;

            frame = window.requestAnimationFrame(() => {
                frame = null;
                setPassedThreshold((current) => {
                    const next = window.scrollY > threshold;
                    return current === next ? current : next;
                });
            });
        };

        update();
        window.addEventListener('scroll', update, { passive: true });

        return () => {
            if (frame !== null) window.cancelAnimationFrame(frame);
            window.removeEventListener('scroll', update);
        };
    }, [threshold]);

    return passedThreshold;
}
