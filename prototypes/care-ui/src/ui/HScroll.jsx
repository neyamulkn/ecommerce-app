// Mouse wheel scrolls sideways rows (chips, tabs, categories) — site-wide, no per-row code.
// A row qualifies when it scrolls sideways but not up/down (e.g. `no-scrollbar overflow-x-auto`). Touchpads and
// phones already swipe sideways; this is for a plain mouse wheel, which only sends up/down.
import { useEffect } from 'react';

function sidewaysRow(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
        if (n.scrollWidth > n.clientWidth + 1) {
            const cs = getComputedStyle(n);
            // (overflow-x:auto makes overflow-y auto too, so check real up/down room instead)
            if (/(auto|scroll)/.test(cs.overflowX) && n.scrollHeight <= n.clientHeight + 1) return n;
        }
    }
    return null;
}

export function HScroll() {
    useEffect(() => {
        const onWheel = (e) => {
            if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // zoom / real sideways swipe
            const row = sidewaysRow(e.target);
            if (!row) return;
            const max = row.scrollWidth - row.clientWidth;
            const next = Math.max(0, Math.min(max, row.scrollLeft + e.deltaY));
            if (next === row.scrollLeft) return; // at the end → let the page scroll
            e.preventDefault();
            row.scrollLeft = next;
        };
        document.addEventListener('wheel', onWheel, { passive: false });
        return () => document.removeEventListener('wheel', onWheel);
    }, []);
    return null;
}
