import { useEffect } from 'react';

export function useReveal(refreshKey = null) {
    useEffect(() => {
        let intersectionObserver = null;
        const observed = new WeakSet();

        if ('IntersectionObserver' in window) {
            intersectionObserver = new IntersectionObserver(
                (entries) => {
                    entries.forEach((entry) => {
                        if (!entry.isIntersecting) return;

                        entry.target.classList.add('gf-in');
                        intersectionObserver.unobserve(entry.target);
                    });
                },
                { threshold: 0.1, rootMargin: '0px 0px -6% 0px' },
            );
        }

        const observeElements = (root = document) => {
            const elements = [];

            if (root instanceof Element && root.matches('[data-reveal]')) {
                elements.push(root);
            }
            elements.push(...root.querySelectorAll('[data-reveal]'));

            elements.forEach((element) => {
                if (observed.has(element)) return;

                observed.add(element);
                if (intersectionObserver) {
                    intersectionObserver.observe(element);
                } else {
                    element.classList.add('gf-in');
                }
            });
        };

        observeElements();

        const mutationObserver = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                mutation.addedNodes.forEach((node) => {
                    if (node instanceof Element) observeElements(node);
                });
            });
        });
        mutationObserver.observe(document.body, { childList: true, subtree: true });

        const viewportHeight = window.innerHeight || 800;
        const initialFrame = requestAnimationFrame(() => {
            document.querySelectorAll('[data-reveal]').forEach((element) => {
                if (element.getBoundingClientRect().top < viewportHeight * 0.92) {
                    element.classList.add('gf-in');
                }
            });
        });

        const fallbackTimer = setTimeout(() => {
            const elements = Array.from(document.querySelectorAll('[data-reveal]'));
            const probe = elements[0];

            if (probe && Number.parseFloat(getComputedStyle(probe).opacity) < 0.9) {
                elements.forEach((element) => {
                    element.style.transition = 'none';
                    element.style.opacity = '1';
                    element.style.transform = 'none';
                });
            }
        }, 1600);

        return () => {
            intersectionObserver?.disconnect();
            mutationObserver.disconnect();
            cancelAnimationFrame(initialFrame);
            clearTimeout(fallbackTimer);
        };
    }, [refreshKey]);
}
