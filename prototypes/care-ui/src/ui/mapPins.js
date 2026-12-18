// Shared bits for the nearby-pharmacy map: pin colours, legends and pharmacy → map item.
// Kept free of Leaflet so list screens can import it without loading the map library.

import { SHARING_SHORT, stockPin, withGeo } from '../mock/slices/network';
import { distanceKm, hoursText, isOpenNow } from '../lib/geo';
import { lx } from '../lib/format';

/** Pin colours (fixed hex so dark mode never re-maps them). */
export const PIN = {
    yes: { bg: '#059669', fg: '#ffffff', get text() { return lx('স্টকে আছে, খোলা', 'In stock, open'); } },
    maybe: { bg: '#f59e0b', fg: '#1f2937', get text() { return lx('হয়তো আছে / কম', 'Maybe / low'); } },
    no: { bg: '#64748b', fg: '#ffffff', get text() { return lx('তথ্য নেই', 'No info'); } },
    closed: { bg: '#94a3b8', fg: '#1e293b', get text() { return lx('এখন বন্ধ', 'Closed now'); } },
    info: { bg: '#0f766e', fg: '#ffffff', text: '' },
    gap: { bg: '#e11d48', fg: '#ffffff', get text() { return lx('ফাঁকা এলাকা', 'Gap area'); } },
};

/** The plain three-colour legend (stock screens). */
export const STOCK_LEGEND = [
    { status: 'yes', get label() { return lx('আছে ও খোলা', 'In stock & open'); } },
    { status: 'maybe', get label() { return lx('হয়তো আছে / কম', 'Maybe / low'); } },
    { status: 'closed', get label() { return lx('নেই বা বন্ধ', 'None or closed'); } },
];

/**
 * One network pharmacy → map item. `view` = nearbyView(...) result (sharing already applied),
 * `from` = origin for distance (our shop at the counter; default = the patient demo location).
 */
export function toMapItem(p, { from, view, price, status, pinLabel, stockLabel } = {}) {
    const g = withGeo(p);
    const open = isOpenNow(g);
    return {
        id: g.id,
        name: g.name,
        lat: g.lat,
        lng: g.lng,
        area: g.area,
        address: g.address,
        phone: g.phone,
        open,
        hoursLabel: hoursText(g),
        distanceKm: from ? distanceKm(from, g) : g.distanceKm,
        sharingLabel: g.live ? lx('লাইভ স্টক', 'Live stock') : SHARING_SHORT[g.sharing || 'availability'],
        status: status ?? stockPin(open, view),
        price,
        pinLabel,
        stockLabel: stockLabel ?? (view ? (view.fresh ? view.label : lx('নিশ্চিত নয় — ফোন করুন', 'Not sure — call')) : null),
        verified: !!(g.live || g.connected),
        raw: g,
    };
}
