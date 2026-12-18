import { useEffect, useRef, useState } from 'react';

import PageSectionsRenderer from './PageSectionsRenderer';
import useLayoutTemplate from '../../hooks/useLayoutTemplate';

export default function LayoutTemplateRegion({
    context,
    as: Element = 'div',
    fallback: Fallback = null,
    className = '',
    lazy = false,
}) {
    const sentinelRef = useRef(null);
    const [enabled, setEnabled] = useState(!lazy);
    const { sections, loading } = useLayoutTemplate(context, { enabled });

    useEffect(() => {
        if (!lazy || enabled) return undefined;

        const sentinel = sentinelRef.current;
        if (!sentinel || !('IntersectionObserver' in window)) {
            setEnabled(true);
            return undefined;
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setEnabled(true);
                    observer.disconnect();
                }
            },
            { rootMargin: '800px 0px' }
        );
        observer.observe(sentinel);

        return () => observer.disconnect();
    }, [enabled, lazy]);

    if (!enabled) {
        return <div ref={sentinelRef} className="h-px" aria-hidden="true" data-layout-template-sentinel={context} />;
    }

    if (loading) return null;

    if (sections.length === 0) {
        return Fallback ? <Fallback /> : null;
    }

    return (
        <Element className={className} data-layout-template={context}>
            <PageSectionsRenderer
                sections={sections}
                contextData={{ context, sourceType: 'layout-template' }}
            />
        </Element>
    );
}
