// AnchoredPanel — ONE helper for "open a short form right beside the thing I tapped" (owner 2026-11-21).
//
//   anchor present + still on the page → Popover beside it (flips top / bottom / left / right by free space;
//                                         phone = bottom sheet) — like the POS line-discount box.
//   no anchor, anchor gone, or big=true → Drawer (lists, maps, long forms need room).
//
// Use it for short forms (≤ ~6 fields) opened from a card / row / button. Pass the tapped element:
//   onClick={(e) => open({ ..., anchor: anchorOf(e) })}
// Reference: OutOfStockSheet (portals/pharmacy/flows/OutOfStock.jsx).

import { useLayoutEffect, useState } from 'react';
import { Popover } from './Popover';
import { Drawer } from './Panels';

/** The element a click / key event came from (or null). */
export const anchorOf = (e) => e?.currentTarget || null;

export function AnchoredPanel({ anchor, onClose, title, children, big = false, width = 320, placement = 'right-start', sheetMaxH = '85vh', wide = true, returnFocus = true, footer }) {
    const [connected, setConnected] = useState(!!anchor);
    // the tapped row can vanish (list re-rendered) → fall back to the drawer instead of floating at 0,0
    useLayoutEffect(() => {
        setConnected(!!anchor && anchor.isConnected !== false);
    }, [anchor]);

    if (!big && connected)
        return (
            <Popover anchor={anchor} open onOpenChange={(v) => !v && onClose?.()} title={title} width={width} placement={placement} sheetMaxH={sheetMaxH} returnFocus={returnFocus} footer={footer}>
                {children}
            </Popover>
        );
    return (
        <Drawer open onClose={onClose} title={title} wide={wide} returnFocus={returnFocus} footer={footer}>
            {children}
        </Drawer>
    );
}
