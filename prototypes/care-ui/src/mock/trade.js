// Shared pharmacy ↔ supplier trade data.
// Supplier ids refer to ./data.js suppliers. Supplier-portal demo user = supplier 1.

import { daysFromNow } from '../lib/format';

const at = (dayOffset, h, m = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
};

export const supplierUser = 1;

// Pharmacy → supplier medicine requests (visibility: private | selected | zone).
export const supplierRequests = [
    {
        id: 'SRQ-11', pharmacyId: 'shifa', at: at(0, 10, 10), visibility: 'selected', supplierIds: [1, 2], urgent: true, status: 'offered',
        lines: [{ medicineId: 8, unit: 'Box', qty: 2 }],
        offers: [
            { id: 'OF-1', supplierId: 1, at: at(0, 10, 25), rate: 420, unit: 'Box', eta: 'আজ সন্ধ্যা ৬টা', note: 'Fresh batch, Exp 2027', status: 'open' },
            { id: 'OF-2', supplierId: 2, at: at(0, 10, 40), rate: 435, unit: 'Box', eta: 'আগামীকাল সকাল', note: '', status: 'open' },
        ],
    },
    {
        id: 'SRQ-09', pharmacyId: 'shifa', at: at(-1, 17, 0), visibility: 'zone', supplierIds: [], urgent: false, status: 'open',
        lines: [
            { medicineId: 7, unit: 'Box', qty: 3 },
            { medicineId: 5, unit: 'Box', qty: 2 },
        ],
        offers: [],
    },
    // Requests from other pharmacies (seen in the Supplier portal demand feed)
    { id: 'SRQ-14', pharmacyId: 'lazz', pharmacyName: 'Lakeside Pharma, Mirpur 2', at: at(0, 9, 5), visibility: 'zone', supplierIds: [], urgent: false, status: 'open', lines: [{ medicineId: 3, unit: 'Box', qty: 5 }], offers: [] },
    { id: 'SRQ-15', pharmacyId: 'popular', pharmacyName: 'Popular Medicine Corner', at: at(0, 11, 20), visibility: 'selected', supplierIds: [1], urgent: true, status: 'open', lines: [{ medicineId: 1, unit: 'Box', qty: 10 }, { medicineId: 2, unit: 'Box', qty: 4 }], offers: [] },
];

// Purchase orders (from accepted offers or created directly).
// status: ordered → dispatched → received (pharmacy confirms accepted qty)
export const purchaseOrders = [
    // a fresh order waiting for supplier 1 — the supplier demo tour dispatches it (step s-orders)
    {
        id: 'PO-79', pharmacyId: 'shifa', supplierId: 1, at: at(0, 10, 15), status: 'ordered', fromRequest: null,
        lines: [
            { medicineId: 1, unit: 'Box', qty: 5, rate: 100 },
            { medicineId: 2, unit: 'Box', qty: 2, rate: 210 },
        ],
    },
    {
        id: 'PO-77', pharmacyId: 'shifa', supplierId: 1, at: at(-1, 15, 0), status: 'dispatched', fromRequest: null,
        lines: [
            { medicineId: 3, unit: 'Box', qty: 4, rate: 480, batch: 'SC2502', expiry: daysFromNow(600) },
            { medicineId: 6, unit: 'Box', qty: 2, rate: 360, batch: 'FX2503', expiry: daysFromNow(640) },
        ],
        dispatchedAt: at(0, 9, 0),
    },
    {
        id: 'PO-74', pharmacyId: 'shifa', supplierId: 2, at: at(-4, 12, 0), status: 'received', receivedAt: at(-3, 13, 0),
        lines: [{ medicineId: 4, unit: 'Box', qty: 3, rate: 330, batch: 'SG2403', expiry: daysFromNow(260), accepted: 3 }],
    },
];

// Monthly statements shared by both sides (connected suppliers only).
export const statements = [
    { id: 'ST-1-09', supplierId: 1, month: 'This month', opening: 20000, purchases: 85000, payments: 70000, returns: 5000, closing: 30000, pharmacyStatus: 'pending' },
    { id: 'ST-2-09', supplierId: 2, month: 'This month', opening: 4000, purchases: 22000, payments: 19800, returns: 0, closing: 6200, pharmacyStatus: 'confirmed' },
];

// Supplier-portal data for supplier 1 (Rahman Medicine Distribution).
export const supplierOutletBook = [
    { id: 'o1', name: 'Shifa Pharmacy', area: 'Mirpur 10', phone: '01811-000111', status: 'connected', outstanding: 18500, lastOrder: daysFromNow(-1), lastVisit: daysFromNow(-2), discountPct: 2, discountByCompany: { Square: 1 }, termsLog: [{ at: daysFromNow(-12), by: 'Office', text: 'সবসময় ২% ছাড়' }, { at: daysFromNow(-40), by: 'Office', text: 'বাকির সীমা ৳৩০,০০০ · ১৫ দিন' }] }, // standing shop discount: 2%, Square only 1% (TakeOrder)
    { id: 'o2', name: 'Popular Medicine Corner', area: 'Mirpur 11', phone: '01822-000222', status: 'connected', outstanding: 9200, lastOrder: daysFromNow(-3), lastVisit: daysFromNow(-3) },
    { id: 'o3', name: 'Lakeside Pharma', area: 'Mirpur 2', phone: '01833-000333', status: 'on_platform', outstanding: 0, lastOrder: daysFromNow(-20), lastVisit: daysFromNow(-6) },
    { id: 'o4', name: 'Maa Pharmacy', area: 'Kazipara', phone: '01844-000444', status: 'unclaimed', outstanding: 12500, lastOrder: daysFromNow(-12), lastVisit: daysFromNow(-5) },
    { id: 'o5', name: 'Bismillah Drug House', area: 'Pallabi', phone: '01855-000555', status: 'unclaimed', outstanding: 4300, lastOrder: daysFromNow(-8), lastVisit: daysFromNow(-8) },
    { id: 'o6', name: 'New Life Pharmacy', area: 'Mirpur 12', phone: '01866-000666', status: 'invited', outstanding: 0, lastOrder: daysFromNow(-30), lastVisit: daysFromNow(-14) },
];

export const supplierTeam = [
    // phone (নমুনা): shown to the shop with "কে নিয়ে আসছেন" when this person carries an order
    { id: 'mr1', name: 'Sohel Rana', role: 'MR / Sales Rep', territory: 'Mirpur 10–11', visitsToday: 6, ordersToday: 4, phone: '01713-220011' },
    { id: 'mr2', name: 'Kamrul Islam', role: 'MR / Sales Rep', territory: 'Mirpur 1–2, Kazipara', visitsToday: 5, ordersToday: 2, phone: '01713-220012' },
    { id: 'zm1', name: 'Arif Hossain', role: 'Zone Manager', territory: 'Dhaka North (Mirpur zone)', visitsToday: 0, ordersToday: 0, phone: '01713-220013' },
    { id: 'dl1', name: 'Jamal Uddin', role: 'Delivery', territory: 'Mirpur (ভ্যান)', visitsToday: 0, ordersToday: 0, phone: '01713-220014' },
];

export const supplierZones = ['Dhaka → Mirpur → Mirpur 10', 'Dhaka → Mirpur → Mirpur 11', 'Dhaka → Mirpur → Pallabi', 'Dhaka → Mirpur → Kazipara'];
