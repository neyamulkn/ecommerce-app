// Which page the AI was opened on → what that page is and the questions people really ask there (owner 2026-11-18:
// "ai jeh page a open hobe oy page ki jonne ai ageh thake jante pare tare ki bisoy ask kora hote pare").
// The header ✨ passes the current route; the panel opens straight on this page's questions. The answers come from the
// site's own data (lib/ai/dataAnswers.js) — never a guess. `topic` instead of `asks` = the page is about a patient /
// report / doctor, so the matching chat starts (health · report · doctor).
// Admin can switch AI off per page (Admin → AI → পাতা অনুযায়ী): st.adm_aiPages[key] === false.

export const PAGE_AI = [
    // pharmacy
    { key: 'ph.pos', portal: 'pharmacy', re: /^\/pharmacy\/pos/, bn: 'বিক্রি (POS)', asks: ['আজ কত বিক্রি হলো?', 'Napa কোন দোকানে আছে?', 'কী অর্ডার করা উচিত?'] },
    { key: 'ph.stock', portal: 'pharmacy', re: /^\/pharmacy\/(stock|medicines|expiry-claims|adjustments|stock-count|movements|buy-list|transfers)/, bn: 'স্টক ও মেয়াদ', asks: ['মেয়াদ কাছে কোনগুলো?', 'কী অর্ডার করা উচিত?', 'কত টাকার স্টক আটকে আছে?'] },
    { key: 'ph.due', portal: 'pharmacy', re: /^\/pharmacy\/customers/, bn: 'কাস্টমার ও বাকি', asks: ['কার কাছে সবচেয়ে বেশি বাকি?', 'মোট কত বাকি পাওনা?'] },
    { key: 'ph.money', portal: 'pharmacy', re: /^\/pharmacy(\/(finance|reports|profit-loss|today|day-close|sales|registers|assistant))?\/?$/, bn: 'দোকানের হিসাব', asks: ['আজ আমার ব্যবসার অবস্থা কেমন?', 'এই মাসে আসল লাভ কত?', 'কোন খাতে বেশি খরচ?'] },
    { key: 'ph.buy', portal: 'pharmacy', re: /^\/pharmacy\/(purchase|purchase-orders|buy-list|purchase-returns|suppliers|find-suppliers|requests)/, bn: 'কেনাকাটা', asks: ['কী অর্ডার করা উচিত?', 'সাপ্লায়ারকে কত দেনা?'] },
    // patient
    { key: 'pt.meds', portal: 'patient', re: /^\/patient\/(medicines|reminders|rx|today)/, bn: 'আমার ওষুধ', asks: ['আমার কী কী ওষুধ চলছে?', 'আমার অর্ডার কোথায়?', 'Napa কোন দোকানে আছে?'] },
    { key: 'pt.orders', portal: 'patient', re: /^\/patient\/orders/, bn: 'আমার অর্ডার', asks: ['আমার অর্ডার কোথায়?', 'Napa কোন দোকানে আছে?'] },
    { key: 'pt.reports', portal: 'patient', re: /^\/patient\/(records|lab)/, bn: 'রিপোর্ট', topic: 'report' },
    { key: 'pt.doctors', portal: 'patient', re: /^\/patient\/(doctors|waiting)/, bn: 'ডাক্তার', topic: 'doctor' },
];

/** The page entry for a route in this portal (null = no page questions → the AI home). */
export function pageAiFor(path, portalKey, st) {
    const p = String(path || '').split('?')[0];
    const hit = PAGE_AI.find((x) => x.portal === portalKey && x.re.test(p));
    if (!hit || st?.adm_aiPages?.[hit.key] === false) return null;
    return hit;
}
export const pageByKey = (key) => PAGE_AI.find((x) => x.key === key) || null;
