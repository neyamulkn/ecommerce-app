import { meter } from '../../../lib/usage';
// Paper due-khata photo → rows. The only "reader"; make it real by replacing readKhata() with one API call.
// Future API: POST /api/v1/pharmacy/customers/khata-scan (multipart: image[]) — add-on ai_scan (first 3 pages free
// during onboarding). Response = what this resolves with:
// { scanId, rows: [{ id, raw, name, phone|'', due, conf: 0-100, customerId|null /* phone match */ }] }
// Backend: handwriting OCR (Bangla + English) → row parser (name · phone · amount, crossed-out lines ignored) →
// phone match against this pharmacy's customers → confidence. Keep the photo + raw JSON (customer_imports) for audit.

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function readKhata({ customers = [] }) {
    meter('ph:shifa', 'ai:khata_scan'); // one AI read (lib/usage.js)
    await wait(1500);
    const match = (phone) => customers.find((c) => (c.phone || '').replace(/\D/g, '') === phone.replace(/\D/g, ''))?.id ?? null;
    const rows = [
        { id: 'k1', raw: 'রফিক ভাই (চায়ের দোকান) 01711-223344 — ৬৫০', name: 'রফিক (চায়ের দোকান)', phone: '01711-223344', due: 650, conf: 97 },
        { id: 'k2', raw: 'সালমা আপা 01822-556677 — ১,২৪০', name: 'সালমা আপা', phone: '01822-556677', due: 1240, conf: 95 },
        { id: 'k3', raw: 'করিম মাস্টার — ৩৮০', name: 'করিম মাস্টার', phone: '', due: 380, conf: 90 },
        { id: 'k4', raw: 'জসিম 0193?-44?211 — ৯৫০', name: 'জসিম', phone: '0193', due: 950, conf: 62 },
        { id: 'k5', raw: 'Rahim Uddin 01819123456 — 300', name: 'Rahim Uddin', phone: '01819123456', due: 300, conf: 98 },
    ];
    return { scanId: `KS-${Date.now().toString().slice(-5)}`, rows: rows.map((r) => ({ ...r, customerId: r.phone.length >= 11 ? match(r.phone) : null })) };
}
