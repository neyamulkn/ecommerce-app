// Out-of-stock + demand network slice (chat 11, Q14–Q16).
// - One-click demand capture, aggregated per medicine (never duplicate requests).
// - "Why needed?": customer waiting → nearby pharmacies; need today → suppliers (pharmacy chooses, no first-accept-wins);
//   normal restock → demand feed (auto-share to connected/preferred suppliers, manual publish for public network).
// - Stock sharing privacy: none | availability (default) | approximate | quantity.

import * as care from '../care';
import { kmText, osmLink } from '../../lib/geo';
import { fmtNum } from '../../lib/format';

const now = () => new Date().toISOString();

export const SHARING = [
    { value: 'none', label: 'কিছুই দেখাবে না', hint: 'অন্য ফার্মেসি / রোগী আপনার স্টক দেখবে না' },
    { value: 'availability', label: 'শুধু আছে / নেই', hint: '"Napa Extra — আছে", কতটা আছে তা নয়' },
    { value: 'approximate', label: 'অনেক / অল্প', hint: '"অনেক আছে" বা "অল্প আছে"' },
    { value: 'quantity', label: 'কতটা আছে', hint: '"১৭৩ স্ট্রিপ আছে"' },
];

/**
 * The shop's choice for the supplier market ("ফার্মেসি খুঁজুন" on the supplier side):
 *   listed   — new suppliers can find the shop (connected suppliers always can)
 *   level    — show a sales LEVEL per medicine (বেশি / মাঝারি / কম; real numbers are never shown)
 *   firstMsg — who may send the first message: 'all' suppliers or only 'connected' ones
 */
export const MARKET_PREFS = { listed: true, level: true, firstMsg: 'all' };
export const marketPrefsOf = (s) => ({ ...MARKET_PREFS, ...(s.net_settings?.market || {}) });

export const NEED = {
    waiting: { label: 'কাস্টমার অপেক্ষায়', short: 'অপেক্ষায়', tone: 'red', dot: '🔴' },
    today: { label: 'আজই দরকার', short: 'আজই', tone: 'amber', dot: '🟠' },
    normal: { label: 'সাধারণ রিস্টক', short: 'Restock', tone: 'green', dot: '🟢' },
};

/** What another pharmacy lets us see for a medicine (respects their sharing level). */
export function nearbyView(pharmacy, med, need = 1) {
    const qty = pharmacy.stock?.[med.id] || 0;
    const level = pharmacy.sharing || 'availability';
    if (level === 'none' || qty <= 0) return null;
    const fresh = pharmacy.syncedMinsAgo == null || pharmacy.syncedMinsAgo <= 120;
    if (level === 'quantity') return { label: `${qty} ${med.pack[med.pack.length - 1].unit} আছে`, qty, fresh };
    if (level === 'approximate') return { label: qty >= need * 10 ? 'অনেক আছে' : 'অল্প আছে', fresh };
    return { label: 'আছে ✓', fresh };
}

/* ---------- nearby map helpers (reuse nearbyView — never re-implement sharing rules) ---------- */

const SEED_BY_ID = Object.fromEntries(care.networkPharmacies.map((p) => [p.id, p]));

/** Fill coords / hours from the seed when an older saved demo state has none. */
export function withGeo(p) {
    if (!p || p.lat != null) return p;
    const s = SEED_BY_ID[p.id];
    return s ? { ...s, ...p, lat: s.lat, lng: s.lng, hours: p.hours ?? s.hours, open24: p.open24 ?? s.open24, address: p.address ?? s.address } : p;
}

/** Our own shop (the counter's map centre). */
export const ownShop = (list) => withGeo((list || []).find((p) => p.live) || SEED_BY_ID.shifa);

/** Short plain-Bangla sharing label for a pin / card. */
export const SHARING_SHORT = { none: 'স্টক দেখায় না', availability: 'শুধু আছে/নেই', approximate: 'আনুমানিক', quantity: 'পরিমাণসহ' };

/**
 * Pin colour from what we are allowed to see: green = in stock & open, amber = maybe
 * (low / not synced for a while), grey = none, closed = shop shut now.
 */
export function stockPin(open, view) {
    if (!open) return 'closed';
    if (!view) return 'no';
    if (!view.fresh || view.label === 'অল্প আছে') return 'maybe';
    return 'yes';
}

/**
 * Suppliers that can supply this medicine: those carrying its company first (preferred → connected → local),
 * then connected suppliers that may get it from elsewhere.
 */
export function suppliersFor(suppliers, med) {
    const rank = (s) => (s.companies.includes(med.company) ? 0 : 10) + (s.preferred ? 0 : s.status === 'connected' ? 1 : 2);
    return suppliers
        .filter((s) => s.companies.includes(med.company))
        .concat(suppliers.filter((s) => !s.companies.includes(med.company) && s.status === 'connected'))
        .filter((s, i, a) => a.findIndex((x) => x.id === s.id) === i)
        .sort((a, b) => rank(a) - rank(b));
}

/* ---------- who gets a request (owner's rules) ---------- */

/** "নিজে কিনে আনব" — the owner buys it himself (market / another shop); no supplier is asked. */
export const SELF = 'self';

/**
 * Where a medicine's request goes: the owner's company rule first, else the best supplier (preferred → connected).
 * mode 'auto' = goes by itself to that supplier's running list · 'manual' = waits in "চাহিদা যাচাই".
 * Rules: net_settings.rules = { [company]: { supplierId | 'self', mode } }.
 */
/** শর্ট লিস্ট requests to a supplier on the app: 'auto' (default) or 'manual' (the owner checks and sends). */
export const requestModeOf = (st) => st.net_settings?.requestMode || 'auto';

export function routeFor(st, med) {
    if (!med) return { supplierId: null, supplier: null, mode: 'manual', by: 'none' };
    // ONE "who brings it" rule (owner 2026-11-24): the medicine's own choice in অটো অর্ডার (rs_rules) wins, then its
    // company's — so the শর্ট লিস্ট request and the low-stock signal always go to the same supplier.
    const own = st.rs_rules?.[med.id]?.supplierId;
    if (own === 'off') return { supplierId: SELF, supplier: null, mode: 'manual', by: 'rule' };
    if (typeof own === 'number') {
        const sp = st.suppliers.find((s) => s.id === own);
        if (sp) return { supplierId: sp.id, supplier: sp, mode: sp.status === 'connected' ? requestModeOf(st) : 'manual', by: 'rule' };
    }
    const rule = st.net_settings?.rules?.[med.company];
    if (rule?.supplierId === SELF) return { supplierId: SELF, supplier: null, mode: 'manual', by: 'rule' };
    const supplier = (rule && st.suppliers.find((s) => s.id === rule.supplierId)) || suppliersFor(st.suppliers, med)[0] || null;
    // ONE shop-wide choice (owner 2026-11-24): শর্ট লিস্ট সেটিং → "অটো যাবে / আমি দেখে পাঠাব"; off-app = always manual
    const mode = !supplier || supplier.status !== 'connected' ? 'manual' : requestModeOf(st);
    return { supplierId: supplier?.id ?? null, supplier, mode, by: rule ? 'rule' : 'auto' };
}

/** Suppliers for a dropdown: the ones carrying this company first, then everyone else. */
export function supplierChoices(suppliers, med) {
    const first = med ? suppliersFor(suppliers, med) : [];
    return [...first, ...suppliers.filter((s) => !first.some((f) => f.id === s.id))];
}

/** Supplier preselected on a request line: what was chosen before → owner's rule → best supplier. */
export function defaultPick(st, req, med) {
    if (req.pick === SELF) return SELF;
    if (typeof req.supplierId === 'number') return req.supplierId;
    const route = routeFor(st, med);
    // no rule of the owner → whoever it was last bought from (real life: the same medicine often comes from different
    // suppliers; the last one is the best guess — ChatGPT §3). The owner never has to map 3,000 medicines by hand.
    if (route.by !== 'rule') {
        const last = lastBoughtFrom(st, med);
        if (last != null) return last;
    }
    return route.supplierId;
}

/** Supplier this medicine was last bought from (purchases newest first, then open / past orders) — or null. */
export function lastBoughtFrom(st, med) {
    if (!med) return null;
    const has = (p) => (p.lines || []).some((l) => l.medicineId === med.id);
    const real = (id) => (st.suppliers || []).some((s) => s.id === id && s.kind !== 'shop');
    for (const p of st.purchases || []) if (has(p) && real(p.supplierId)) return p.supplierId;
    for (const p of st.purchaseOrders || []) if (has(p) && real(p.supplierId)) return p.supplierId;
    return null;
}

/** Base units a request stands for (sum of the quantities customers gave). */
function reqBase(req, med) {
    const ev = req.events?.length ? req.events : [{ qty: req.qty, unit: req.unit }];
    return ev.reduce((a, e) => a + (e.qty || 0) * (med.pack.find((p) => p.unit === (e.unit || req.unit))?.base || 1), 0);
}
const topQty = (med, base) => Math.max(1, Math.ceil(base / med.pack[0].base));
const openListOf = (list, sid) => list.find((r) => r.auto && r.status === 'open' && r.supplierIds[0] === sid);

/**
 * Put a request on the supplier's running "জমা চাহিদা" list — one open list per supplier, one line per medicine,
 * asks counted. The supplier sees it in its feed and can quote; once quoted a fresh list starts.
 */
function shareInto(list, { reqId, med, sid, base, asks = 1, urgent, newId }) {
    const add = (lines) => {
        const i = lines.findIndex((l) => l.medicineId === med.id);
        const prev = i >= 0 ? lines[i] : { medicineId: med.id, unit: med.pack[0].unit, base: 0, asks: 0, reqIds: [] };
        const line = { ...prev, base: prev.base + base, asks: prev.asks + asks, reqIds: prev.reqIds.includes(reqId) ? prev.reqIds : [...prev.reqIds, reqId] };
        line.qty = topQty(med, line.base);
        return i >= 0 ? lines.map((l, j) => (j === i ? line : l)) : [...lines, line];
    };
    const open = openListOf(list, sid);
    if (open) return list.map((r) => (r === open ? { ...r, urgent: r.urgent || urgent, updatedAt: now(), lines: add(r.lines) } : r));
    return [{ id: newId, pharmacyId: 'shifa', at: now(), visibility: 'selected', supplierIds: [sid], urgent: !!urgent, status: 'open', offers: [], auto: true, lines: add([]) }, ...list];
}

/** Take a request back off any running list (before it is quoted). */
function unshare(list, reqId) {
    return list
        .map((r) => (r.auto && r.status === 'open' && r.lines.some((l) => l.reqIds?.includes(reqId)) ? { ...r, lines: r.lines.filter((l) => !l.reqIds?.includes(reqId)) } : r))
        .filter((r) => !(r.auto && r.status === 'open' && !r.lines.length));
}

export default {
    seed: () => ({
        net_settings: {
            sharing: 'availability',
            autoShareConnected: true, // connected/preferred suppliers see Normal demand in their feed automatically
            publishPublic: 'manual', // open network needs pharmacy approval
            digestTime: '18:00',
            urgentInstant: true,
            minAsks: 2, // a Normal ask reaches the supplier only after this many asks (or stock 0 / urgent) — no feed flooding
            // Owner's per-company rules (routeFor). Demo: Square → Rahman by itself; Incepta → owner buys himself.
            rules: { Square: { supplierId: 1, mode: 'auto' }, Incepta: { supplierId: SELF, mode: 'manual' } },
            market: { ...MARKET_PREFS }, // what suppliers see in "ফার্মেসি খুঁজুন" (MarketPrivacy.jsx)
        },
        net_reviewLog: [],
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        net_setSettings: (patch) => {
            setState((s) => ({ ...s, net_settings: { ...s.net_settings, ...patch } }));
            notify('নেটওয়ার্ক সেটিং সেভ হয়েছে');
        },

        /** What suppliers see of this shop in their market search (listed / sales level / first message). */
        net_setMarket: (patch) => {
            setState((s) => ({ ...s, net_settings: { ...s.net_settings, market: { ...marketPrefsOf(s), ...patch } } }));
            notify('সেভ হয়েছে — সাপ্লায়াররা এখন এভাবেই দেখবে');
        },

        /** One company rule: { supplierId | 'self', mode } — null removes it (back to the automatic choice). */
        net_setRule: (company, rule) => {
            setState((s) => {
                const rules = { ...(s.net_settings.rules || {}) };
                if (rule) rules[company] = { ...rules[company], ...rule };
                else delete rules[company];
                return { ...s, net_settings: { ...s.net_settings, rules } };
            });
        },

        /**
         * Change where one open request goes — at the counter right after "রিস্টক লিস্টে", or later.
         * choice: supplier id → goes to its running list now · 'self' → owner buys himself · 'later' → waits in চাহিদা যাচাই.
         */
        net_routeRequest: (reqId, choice) => {
            const s0 = getState();
            const req = s0.requests.find((r) => r.id === reqId);
            const med = req && s0.medicines.find((m) => m.id === req.medicineId);
            if (!req || !med) return;
            const sid = choice === SELF || choice === 'later' ? null : Number(choice);
            const sp = sid ? s0.suppliers.find((x) => x.id === sid) : null;
            const cleared = unshare(s0.supplierRequests, reqId);
            const newId = sp && !openListOf(cleared, sid) ? nextId('SRQ') : null;
            setState((s) => {
                let list = unshare(s.supplierRequests, reqId);
                if (sp) list = shareInto(list, { reqId, med, sid, base: reqBase(req, med), asks: (req.events || [1]).length, urgent: req.needType !== 'normal', newId });
                return {
                    ...s,
                    supplierRequests: list,
                    requests: s.requests.map((r) => (r.id === reqId ? { ...r, supplierId: sid, pick: choice === SELF ? SELF : null, sharedTo: sp ? sp.name : null, routedBy: 'you' } : r)),
                };
            });
            notify(sp ? `${med.brand} → ${sp.name}-এর চাহিদা লিস্টে গেছে` : choice === SELF ? `${med.brand} — নিজে কিনবেন, অর্ডারের লিস্টে থাকল` : `${med.brand} — "চাহিদা যাচাই"-এ থাকল, পরে পাঠাবেন`);
        },

        /**
         * Record a demand signal from the counter. Same medicine + still open → aggregate into that
         * request (adds a demand event) instead of creating a duplicate.
         */
        net_recordDemand: ({ med, name, qty, unit, needType = 'normal', customer, phone, needBy, outcome }) => {
            const s0 = getState();
            const named = customer && !['Walk-in', '—'].includes(customer);
            const event = { at: now(), qty: qty || null, unit: unit || null, customer: customer || 'Walk-in', phone: phone || '', needType, outcome: outcome || null, src: named ? 'customer' : 'shop', by: s0.session?.userName || '' };
            const existing = med && s0.requests.find((r) => r.medicineId === med.id && ['requested', 'planned'].includes(r.status));
            const id = existing ? existing.id : nextId('RQ');
            // Where it goes: an existing request keeps the choice already made; a new one follows the owner's rule.
            // Customer-waiting demand is also a restock requirement, so it is routed like any other.
            const route = routeFor(s0, med);
            // Supplier sees a Normal ask only once enough people asked (net_settings.minAsks, default 2) or the shelf is
            // empty; urgent goes at once. Until then it waits in the list, already routed, and joins the supplier's list later.
            const asks = (existing ? existing.events?.length || 1 : 0) + 1;
            const shelf = med ? s0.batches.filter((b) => b.medicineId === med.id).reduce((a, b) => a + b.qty, 0) : 0;
            const reached = needType !== 'normal' || asks >= (s0.net_settings?.minAsks ?? 2) || shelf <= 0;
            const already = existing && typeof existing.supplierId === 'number' && existing.sharedTo;
            const ownerHeld = existing && !already && (existing.routedBy === 'you' || existing.pick === SELF);
            const sid = already ? existing.supplierId : !ownerHeld && route.mode === 'auto' && reached ? route.supplierId : null;
            const sp = sid ? s0.suppliers.find((x) => x.id === sid) : null;
            const sharedTo = sp ? sp.name : null;
            const newSrq = sp && !openListOf(s0.supplierRequests, sid) ? nextId('SRQ') : null;
            const base = med && qty ? qty * (med.pack.find((p) => p.unit === unit)?.base || 1) : 0;
            const share = (list) => (sp ? shareInto(list, { reqId: id, med, sid, base, urgent: needType !== 'normal', newId: newSrq }) : list);
            setState((s) => {
                if (existing) {
                    return {
                        ...s,
                        supplierRequests: share(s.supplierRequests),
                        requests: s.requests.map((r) =>
                            r.id === existing.id
                                ? {
                                      ...r,
                                      events: [...(r.events || [{ at: r.at, qty: r.qty, unit: r.unit, customer: r.customer, phone: r.phone, needType: r.needType || 'normal' }]), event],
                                      urgent: r.urgent || needType !== 'normal',
                                      ...(sp && !r.sharedTo ? { sharedTo, supplierId: sid } : {}),
                                      needType: rankNeed(r.needType) < rankNeed(needType) ? r.needType : needType,
                                  }
                                : r,
                        ),
                    };
                }
                return {
                    ...s,
                    supplierRequests: share(s.supplierRequests),
                    requests: [
                        {
                            id, at: now(), status: 'requested',
                            medicineId: med?.id ?? null, name: med?.brand ?? `${name} (not in catalog)`,
                            qty: qty || null, unit: unit || (med ? med.pack[med.pack.length - 1].unit : 'Strip'),
                            reason: med ? (s.batches.some((b) => b.medicineId === med.id && b.qty > 0) ? 'low_stock' : 'out_of_stock') : 'unknown',
                            customer: customer || 'Walk-in', phone: phone || '', urgent: needType !== 'normal', needType, needBy: needBy || null,
                            sharedTo, supplierId: sid ?? (route.supplierId === SELF ? null : route.supplierId), pick: route.supplierId === SELF ? SELF : null, routedBy: route.by,
                            outcome: outcome || null, events: [event],
                        },
                        ...s.requests,
                    ],
                };
            });
            const held = !sid && !ownerHeld && route.mode === 'auto' && !reached;
            return { id, aggregated: !!existing, sharedTo, by: route.by, self: !existing && route.supplierId === SELF, held, asks, minAsks: s0.net_settings?.minAsks ?? 2, holdFor: held ? s0.suppliers.find((x) => x.id === route.supplierId)?.name : null };
        },

        /** Mark a waiting customer as sent elsewhere — we keep the demand signal. */
        net_logOutcome: (requestId, outcome) =>
            setState((s) => ({ ...s, requests: s.requests.map((r) => (r.id === requestId ? { ...r, outcome } : r)) })),

        /** Ask a nearby pharmacy to hold stock for our customer, or just redirect the patient. */
        net_nearbyAction: ({ pharmacy, med, qty, unit, kind, customer, phone }) => {
            const id = nextId('P2P'); // computed outside setState (StrictMode runs updaters twice)
            const smsId = nextId('SMS');
            const type = kind === 'redirect' ? 'redirect' : 'reserve';
            const ph = withGeo(pharmacy);
            // Redirect SMS: shop name, address and a map link — never the patient's own location.
            const smsText = `${med.brand} পাবেন ${ph.name}, ${ph.address || ph.area} (${kmText(ph.distanceKm)})${ph.phone ? `, ফোন ${ph.phone}` : ''}.${ph.lat != null ? ` ম্যাপ: ${osmLink(ph)}` : ''}`;
            setState((s) => ({
                ...s,
                p2p: [
                    { id, from: pharmacy.id, to: 'shifa', medicineId: med.id, qty: qty || 1, unit: unit || med.pack[med.pack.length - 1].unit, type, status: type === 'redirect' ? 'done' : 'pending', amount: 0, at: now(), direction: 'outgoing', customer: customer || 'Walk-in', note: type === 'redirect' ? 'রোগীকে পাঠানো (হিসাব নেই)' : 'কাস্টমারের জন্য রিজার্ভ' },
                    ...s.p2p,
                ],
                // Same SMS log the POS uses (sales_sendSms) — demo only, nothing is really sent.
                sales_smsLog: type === 'redirect' ? [{ id: smsId, at: now(), to: customer || 'Walk-in', phone: phone || '', kind: 'redirect', text: smsText, ref: id }, ...(s.sales_smsLog || [])] : s.sales_smsLog,
            }));
            notify(
                type === 'redirect'
                    ? `রোগীকে SMS${phone ? ` (${phone})` : ''}: "${smsText}"`
                    : `${pharmacy.name}-কে রিজার্ভ অনুরোধ পাঠানো হয়েছে — কনফার্ম হলে রোগীকে SMS যাবে`,
            );
            return id;
        },

        /** Pharmacy builds the cart for a patient's prescription-photo order → patient confirms in the app. */
        net_quotePhotoOrder: (orderId, lines, note) => {
            setState((s) => {
                const sub = lines.reduce((a, l) => {
                    const m = s.medicines.find((x) => x.id === l.medicineId);
                    const base = m?.pack.find((p) => p.unit === l.unit)?.base || 1;
                    return a + (m ? m.mrp * base * l.qty : 0);
                }, 0);
                return {
                    ...s,
                    orders: s.orders.map((o) => (o.id === orderId ? { ...o, status: 'quote', lines, total: Math.round(sub + (o.deliveryCharge || 0)), pharmacistNote: note || '' } : o)),
                };
            });
            notify('কার্ট রোগীর অ্যাপে পাঠানো হয়েছে — রোগী কনফার্ম করলে অর্ডার শুরু হবে');
        },

        /** Apply a supplier's published MRP change to our catalog (supplier portal `sup_mrpFeed`). */
        net_applySupplierMrp: (feedId) => {
            const f = (getState().sup_mrpFeed || []).find((x) => x.id === feedId);
            if (!f) return;
            setState((s) => {
                const m0 = s.medicines.find((m) => m.id === f.medicineId);
                const at = new Date().toISOString();
                return {
                    ...s,
                    // Same rule as Price update → "শুধু নতুন ব্যাচে": batches on the shelf keep the MRP printed on them.
                    batches: s.batches.map((b) => (b.medicineId === f.medicineId && b.mrp == null ? { ...b, mrp: m0?.mrp } : b)),
                    medicines: s.medicines.map((m) => (m.id === f.medicineId ? { ...m, mrp: f.newMrp } : m)),
                    sup_mrpFeed: s.sup_mrpFeed.map((x) => (x.id === feedId ? { ...x, appliedByShifa: at } : x)),
                    sales_priceHistory: m0 ? [{ id: `PU-${Date.now()}`, at, company: m0.company, scope: 'new_batches', note: 'সাপ্লায়ারের দাম-বদলের খবর থেকে', changes: [{ medicineId: m0.id, brand: m0.brand, old: m0.mrp, new: f.newMrp }], by: s.session?.userName }, ...(s.sales_priceHistory || [])] : s.sales_priceHistory,
                    stk_audit: m0 ? [{ id: `AU-${Date.now()}`, at, who: s.session?.userName || 'Hasan Ali', action: 'Price update', detail: `${m0.brand} ${m0.mrp}→${f.newMrp} (সাপ্লায়ারের খবর)` }, ...(s.stk_audit || [])] : s.stk_audit,
                };
            });
            notify('নতুন MRP ক্যাটালগে বসানো হয়েছে — দোকানে থাকা পুরোনো ব্যাচ পুরোনো দামে');
        },

        /**
         * "চাহিদা যাচাই" → পাঠান: the ticked requests, each to the supplier picked on its line (default = rule /
         * best supplier). One request per supplier, however many medicines. picks[reqId] = supplier id | 'self'.
         * 'self' lines are not sent anywhere — they stay on the buying list ("নিজে কিনব").
         */
        net_publishReview: (requestIds, picks = {}) => {
            const s0 = getState();
            const reqs = s0.requests.filter((r) => requestIds.includes(r.id));
            const bySupplier = {};
            const selfIds = [];
            for (const r of reqs) {
                const med = s0.medicines.find((m) => m.id === r.medicineId);
                if (!med) continue;
                const pick = picks[r.id] ?? defaultPick(s0, r, med);
                if (pick === SELF) { selfIds.push(r.id); continue; }
                if (!pick) continue;
                (bySupplier[pick] ||= []).push(r);
            }
            const created = Object.keys(bySupplier).map(() => nextId('SRQ'));
            const nameOf = (sid) => s0.suppliers.find((x) => x.id === Number(sid))?.name;
            const sentTo = {};
            for (const [sid, list] of Object.entries(bySupplier)) for (const r of list) sentTo[r.id] = Number(sid);
            setState((s) => {
                let supplierRequests = requestIds.reduce((l, id) => unshare(l, id), s.supplierRequests);
                for (const [i, [sid, list]] of Object.entries(bySupplier).entries()) {
                    const rid = created[i];
                    supplierRequests = [
                        {
                            id: rid, pharmacyId: 'shifa', at: now(), visibility: 'selected', supplierIds: [Number(sid)], urgent: list.some((r) => r.needType !== 'normal'), status: 'open', offers: [],
                            // One line per medicine: add up every customer's known quantity (in base units), round up to the top pack.
                            lines: Object.values(
                                list.reduce((acc, r) => {
                                    const med = s.medicines.find((m) => m.id === r.medicineId);
                                    const ev = r.events?.length ? r.events : [{ qty: r.qty, unit: r.unit }];
                                    const base = ev.reduce((a, e) => a + (e.qty || 0) * (med.pack.find((p) => p.unit === (e.unit || r.unit))?.base || 1), 0);
                                    (acc[r.medicineId] ||= { med, base: 0 }).base += base;
                                    return acc;
                                }, {}),
                            ).map(({ med, base }) => ({ medicineId: med.id, unit: med.pack[0].unit, qty: Math.max(1, Math.ceil(base / med.pack[0].base)) })),
                        },
                        ...supplierRequests,
                    ];
                }
                return {
                    ...s,
                    supplierRequests,
                    requests: s.requests.map((r) =>
                        sentTo[r.id]
                            ? { ...r, status: 'planned', supplierId: sentTo[r.id], pick: null, sharedTo: nameOf(sentTo[r.id]) }
                            : selfIds.includes(r.id)
                              ? { ...r, status: 'planned', supplierId: null, pick: SELF, sharedTo: 'নিজে কিনব' }
                              : r,
                    ),
                    net_reviewLog: [{ at: now(), count: requestIds.length, created }, ...s.net_reviewLog],
                };
            });
            const sent = Object.keys(sentTo).length;
            const parts = [sent && `${fmtNum(sent)}টা ওষুধ ${fmtNum(Object.keys(bySupplier).length)} জন সাপ্লায়ারের কাছে গেছে`, selfIds.length && `${fmtNum(selfIds.length)}টা নিজে কিনবেন — "নতুন কেনা"-তে তুলুন`].filter(Boolean);
            notify(parts.join(' · ') || 'কিছু পাঠানো হয়নি');
        },
    }),
};

function rankNeed(n) {
    return n === 'waiting' ? 0 : n === 'today' ? 1 : 2;
}
