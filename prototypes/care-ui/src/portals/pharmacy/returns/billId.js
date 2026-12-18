// Bill number / receipt QR → the bill id, when such a bill exists.
// Used by the POS search box (typed number, or a handheld 2D scanner "typing" the receipt QR + Enter), the camera
// scan sheet, and the return drawer. Kept tiny so POS can import it without loading the drawer (that one is lazy).
const toEnDigits = (t) => String(t || '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));

/** What the receipt QR holds — the same bill link the receipt SMS sends ("রসিদ দেখুন: care.app/bill/INV-1904"). */
export const billQrText = (id) => `care.app/bill/${id}`;

/** "1904", "INV-1904", "c1-off-0001", "১৯০৪", "https://care.app/bill/INV-1904" → "INV-1904" (or null). */
export function billIdIn(raw, sales = []) {
    let s = toEnDigits(raw).trim();
    // a scanned receipt QR: take the bill id out of the link
    const fromLink = s.match(/\/bill\/([A-Za-z0-9-]+)/);
    if (fromLink) s = fromLink[1];
    s = s.toUpperCase().replace(/\s+/g, '');
    if (!s) return null;
    const exact = sales.find((x) => x.id.toUpperCase() === s);
    if (exact) return exact.id;
    const num = s.replace(/^INV-?/, '');
    if (/^\d{3,6}$/.test(num)) return sales.find((x) => x.id.toUpperCase() === `INV-${num}`)?.id || null;
    return null;
}
