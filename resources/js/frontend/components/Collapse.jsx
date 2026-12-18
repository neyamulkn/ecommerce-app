import { useEffect, useRef } from 'react';

import { setCollapse } from '@frontend/utils/collapse';

/** A collapsible panel (template `.accordion-collapse`) whose height animates when `open` changes. */
export default function Collapse({ open, className = 'accordion-collapse', children }) {
    const element = useRef(null);
    // The classes and the hidden style are set once: while the panel moves, the helper owns them.
    const initiallyOpen = useRef(open);
    const mounted = useRef(false);

    useEffect(() => {
        if (!mounted.current) {
            mounted.current = true;

            return;
        }

        setCollapse(element.current, open);
    }, [open]);

    return (
        <div ref={element} className={`${className}${initiallyOpen.current ? ' show' : ''}`} style={initiallyOpen.current ? { visibility: 'visible' } : { display: 'none' }}>
            {children}
        </div>
    );
}
