// The demo API: one row per future Laravel endpoint. A handler gets { params, query, db } and returns the same JSON
// the real endpoint will return (respond.js). Fixed data comes from ./data/*.json (also the Laravel demo seeders);
// changing data comes from db() (the store). Add the endpoint here when a page needs it — never fetch in pages directly.

import { ok, paginate, notFound, matches } from './respond';
import { masterOf, masterById, shopMedOf, packOfMaster } from '../../lib/master';
import { isOpenNow, hoursText, haversineKm } from '../../lib/geo';
import { weekText, nextHoliday } from '../../lib/hours';
import { monographOf } from '../../lib/medInfo';
import { withGeo, nearbyView } from '../slices/network';
import { facilities, hasFeature, typeBn, priceAt, labOptions, reviewStats, AMBULANCE_KINDS } from '../../lib/facilities';
import { sellableIn } from '../store';
import { pharmacyAutoServices, pharmacyKey, seen, servicesOf } from '../../lib/profile';
import { findLocation, nameOf, pathText, searchLocations } from '../../lib/locations';

// JSON files load only when an endpoint first needs them (own small chunk each, then kept in memory) —
// the first page never downloads demo data it does not show.
const files = import.meta.glob('./data/*.json', { import: 'default' });
const loaded = {};
const table = async (name) => (loaded[name] ??= (await files[`./data/${name}.json`]()).data);

const round1 = (n) => (n == null ? null : Math.round(n * 10) / 10);

/* ---------------------------------------------------------------- medicines */

/** Strip price when the pack has strips (people buy by the strip); else per smallest unit. */
const priceOf = (g) => {
    const pack = packOfMaster(g);
    const unit = pack[pack.length - 1]?.unit || 'Piece';
    const strip = pack.find((x) => x.unit === 'Strip');
    return { unit, unit_price: g.mrp, strip_price: strip ? Math.round(g.mrp * strip.base * 100) / 100 : null, strip_size: strip?.base || null };
};

/** Public medicine card — the medicine_master row as the API resource shows it. */
const medicineResource = (g) => ({
    id: g.id, brand: g.brand, name_bn: g.nameBn || null, generic: g.generic, generic_bn: g.genericBn || null,
    strength: g.strength, form: g.form, company: g.company, category: g.category || null, mrp: g.mrp, rx_required: !!g.rx, ...priceOf(g),
});

/** Patient-voice facts (reviewed monograph) — never a dose. */
const infoOf = (g) => {
    const m = monographOf(g.generic);
    return m ? { group: m.group || null, uses: m.use, common_side_effects: m.side, call_doctor_if: m.serious, avoid_if: m.avoid || [], food: m.food || null, pregnancy: m.pregnancy || null, child: m.child || null } : null;
};

/** Stock id at a shop for a master medicine (shop rows link with globalId; seed ids are shared). */
const shopId = (db, g) => shopMedOf(db, g.id)?.id ?? g.id;

/* ---------------------------------------------------------------- pharmacies */

const network = (db) => (db.networkPharmacies || []).map(withGeo);
/** The shop's stock-sharing level — the own (live) shop's comes from its settings (profile studio "কোন ওষুধ দোকানে আছে"). */
const sharingOf = (db, p) => (p.live ? db.net_settings?.sharing : p.sharing) || 'availability';

/** What a shop allows others to see for one medicine (sharing rules live in nearbyView — never re-implemented). */
function stockView(db, ph, g) {
    const id = shopId(db, g);
    if (ph.live) return sellableIn(db, id) > 0 ? { label: 'আছে ✓ (লাইভ)', fresh: true } : null;
    return nearbyView(ph, { id, pack: packOfMaster(g) });
}

// phone / full address only when the shop shows them to the public (profile studio); services = auto + picked
const pharmacyResource = (db, p) => {
    const key = pharmacyKey(p.id);
    const own = p.live ? db.stk_settings?.profile || {} : {};
    const phone = own.phone || p.phone || null;
    const address = own.address || p.address || null;
    return {
    id: p.id, name: p.name, name_bn: p.nameBn || null, area: p.area, area_bn: p.areaBn || null, address: seen(db, 'pharmacy', key, 'address', 'public') ? address : null, lat: p.lat, lng: p.lng,
    // only an area centre and (almost) the same spot → no number; the area name next to it says it ("প্রায় ০ কিমি" misleads)
    distance_km: p.approx && p.distanceKm < 0.5 ? null : round1(p.distanceKm), distance_approx: !!p.approx, open_now: isOpenNow(p), hours_text: hoursText(p), week_text: p.schedule ? weekText(p.schedule) : null, holiday: p.schedule ? nextHoliday(p.schedule) : null, open24: !!p.open24,
    delivery: !!p.delivery, delivery_charge: p.deliveryCharge ?? null, phone: seen(db, 'pharmacy', key, 'phone', 'public') ? phone : null,
    services: servicesOf(db, key, pharmacyAutoServices(db, p)),
    // verified = the drug licence was checked by our team (being on the app is not a licence check)
    verified: !!(p.licenceVerified && p.licence), licence_no: p.licence || null, on_app: !!(p.live || p.connected), shares_stock: sharingOf(db, p) !== 'none', community_key: `ph:${p.id}`,
    recommendations: (db.com_recs || []).filter((r) => r.target === `ph:${p.id}`).length,
    doctors: (db.doctors || []).filter((d) => d.chambers?.some((c) => c.pharmacyId === p.id)).length,
    };
};

const kmSort = (p) => p.distance_km ?? (p.distance_approx ? 0 : 99); // "একই এলাকায়" (no number) sorts as nearest
const byNear = (a, b) => Number(b.open_now) - Number(a.open_now) || kmSort(a) - kmSort(b);

/* ---------------------------------------------------------------- labs, hospitals, ambulances */

/** Labs / diagnostic centres the public can book (prices come from each lab's own portal). */
const testPlaces = (db) => facilities(db).filter((f) => f.active !== false && hasFeature(f, 'tests'));

/** Rating only after MIN_REVIEWS verified reviews (1–2 reviews can't judge a place). */
const ratingOf = (db, id) => {
    const r = reviewStats(db, id);
    return { reviews: r.count, rating: r.show ? r.avg : null };
};

const labResource = (db, f) => ({
    id: f.id, type: f.type, type_bn: typeBn(f.type), name: f.name, name_bn: f.nameBn || null, area: f.area, area_bn: f.areaBn || null,
    phone: f.phone || null, hours_text: f.schedule ? hoursText(f) : f.hours || null, open_now: f.schedule ? isOpenNow(f) : null, week_text: f.schedule ? weekText(f.schedule) : null, verified: !!f.verified, license: f.license || null,
    home_collection: f.homeCollection !== false, home_fee: f.homeCollection === false ? null : f.homeFee ?? null,
    // where the collector goes (Lab → দাম → "কোন এলাকায় নমুনা নিতে যান"); [] = not set
    home_areas: f.homeCollection === false ? [] : (f.homeAreas || []).map((id) => findLocation(db.adm_locations, id)?.node).filter(Boolean).map((n) => nameOf(n, 'bn')),
    address: f.address || null, lat: f.lat ?? null, lng: f.lng ?? null,
    tests_count: Object.keys(f.prices || {}).length, ...ratingOf(db, f.id),
});

/* ---------------------------------------------------------------- order tracking (no login) */

const HOME_STEPS = [['new', 'অর্ডার পাঠানো'], ['accepted', 'দোকান নিয়েছে'], ['preparing', 'প্যাক হচ্ছে'], ['out', 'পথে'], ['delivered', 'পৌঁছেছে']];
const PICKUP_STEPS = [['new', 'অর্ডার পাঠানো'], ['accepted', 'দোকান নিয়েছে'], ['preparing', 'প্যাক হচ্ছে'], ['ready', 'নিতে আসুন'], ['delivered', 'নেওয়া হয়েছে']];
const ORDER_ALIAS = { out_for_delivery: 'out', dispatched: 'out', completed: 'delivered', confirmed: 'accepted', packed: 'preparing' };
const medOf = (db, id) => (db.medicines || []).find((m) => m.id === id) || masterById(db, id);

/** What a tracking-link holder (family) sees: steps with times, shop, total — never the full address or the Rx. */
function trackResource(db, o) {
    const steps = o.delivery === 'home' ? HOME_STEPS : PICKUP_STEPS;
    const status = ORDER_ALIAS[o.status] || o.status;
    const idx = steps.findIndex(([k]) => k === status);
    const ph = network(db).find((p) => p.id === o.pharmacyId);
    const lines = (o.lines || []).map((l) => {
        const m = medOf(db, l.medicineId);
        const base = m?.pack?.find((x) => x.unit === l.unit)?.base || 1;
        return { name: m?.brand || 'ওষুধ', qty: l.qty, unit: l.unit, price: m ? Math.round(base * l.qty * m.mrp) : null };
    });
    const atOf = (k) => (o.log || []).filter((x) => (ORDER_ALIAS[x.s] || x.s) === k).pop()?.at || (k === 'new' ? o.at : null);
    return {
        id: o.id, placed_at: o.at, status, stopped: ['cancelled', 'rejected'].includes(status), reject_reason: o.rejectReason || null,
        // area only — the last part of the address ("…, Mirpur 11"), never the house / road
        delivery: o.delivery, area: o.delivery === 'home' ? String(o.address || '').split(',').pop().trim() || null : null, payment: o.payment,
        off_app: !!o.offApp, confirmed_by: o.confirmedBy || null, photo_order: o.kind === 'photo',
        rider: o.rider && status === 'out' ? { name: o.rider.name, phone: o.rider.phone } : null,
        pharmacy: ph ? { id: ph.id, name: ph.name, name_bn: ph.nameBn || null, phone: ph.phone || null, area: ph.area, area_bn: ph.areaBn || null } : null,
        steps: steps.map(([k, label], i) => ({ key: k, label, done: idx >= i, current: idx === i, at: idx >= i ? atOf(k) : null })),
        lines, delivery_charge: o.deliveryCharge || 0, total: o.total ?? lines.reduce((a, l) => a + (l.price || 0), 0) + (o.deliveryCharge || 0),
    };
}

/** codes "CBC,TSH" → ['CBC', 'TSH'] */
const codesOf = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

export const ROUTES = [
    // ---- reference data (JSON files = seeders) ----
    // the one location tree (lib/locations.js) — areas with their Bangla name, district and full path; any spelling matches
    {
        method: 'GET',
        path: '/public/areas',
        handler: ({ query, db }) =>
            ok(
                searchLocations(db.adm_locations || [], query.q || '', { types: ['area'], limit: 200 }).map((r) => ({
                    id: r.id, name: r.node.name, name_bn: nameOf(r.node, 'bn'), district: r.trail.find((n) => n.type === 'district')?.name || null,
                    path_bn: pathText(r, 'bn'), lat: r.node.lat ?? null, lng: r.node.lng ?? null,
                })),
            ),
    },

    // ---- medicine master (live: medicine_master table) ----
    {
        method: 'GET',
        path: '/public/medicines',
        handler: ({ query, db }) =>
            paginate(
                masterOf(db)
                    .filter((g) => g.status !== 'pending' && !g.controlled)
                    .filter((g) => matches(query.q, g.brand, g.nameBn, g.generic, g.genericBn, g.company, ...(g.aliases || [])))
                    .filter((g) => !query.category || g.category === query.category)
                    .filter((g) => !query.generic || g.generic === query.generic)
                    .sort((a, b) => a.brand.localeCompare(b.brand))
                    .map(medicineResource),
                query,
            ),
    },
    {
        method: 'GET',
        path: '/public/medicine-categories',
        handler: ({ db }) => {
            const n = {};
            for (const g of masterOf(db)) if (g.category && !g.controlled) n[g.category] = (n[g.category] || 0) + 1;
            return ok(Object.entries(n).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })));
        },
    },
    {
        method: 'GET',
        path: '/public/medicines/:id',
        handler: ({ params, db }) => {
            const g = masterById(db, params.id);
            return g ? ok({ ...medicineResource(g), info: infoOf(g) }) : notFound('Medicine');
        },
    },
    {
        // nearby shops that show this medicine in stock (each shop's sharing level respected; "none" never listed)
        method: 'GET',
        path: '/public/medicines/:id/availability',
        handler: ({ params, db }) => {
            const g = masterById(db, params.id);
            if (!g) return notFound('Medicine');
            const rows = network(db)
                .filter((p) => sharingOf(db, p) !== 'none')
                .map((p) => ({ p, view: stockView(db, p, g) }))
                .filter((x) => x.view)
                .map(({ p, view }) => ({ pharmacy: pharmacyResource(db, p), stock_label: view.label, fresh: !!view.fresh }))
                .sort((a, b) => byNear(a.pharmacy, b.pharmacy));
            return ok(rows);
        },
    },
    {
        // same generic + strength + form, other brands — cheapest first, with the saving against this one
        method: 'GET',
        path: '/public/medicines/:id/alternatives',
        handler: ({ params, db }) => {
            const g = masterById(db, params.id);
            if (!g) return notFound('Medicine');
            const same = masterOf(db).filter((x) => x.id !== g.id && !x.controlled && x.generic === g.generic && x.strength === g.strength && x.form === g.form);
            return ok(same.sort((a, b) => a.mrp - b.mrp).map((x) => ({ ...medicineResource(x), saving_per_unit: Math.round((g.mrp - x.mrp) * 100) / 100 })));
        },
    },

    {
        // a prescription's medicines (?meds=2,3,8 — read from the photo, then checked by the person) → shops ranked:
        // open + has ALL first, then most found, then nearest. Each shop's stock-sharing level is respected (stockView).
        method: 'GET',
        path: '/public/rx-match',
        handler: ({ query, db }) => {
            const meds = String(query.meds || '').split(',').map((x) => masterById(db, x.trim())).filter((g) => g && !g.controlled);
            if (!meds.length) return ok([]);
            const rows = network(db)
                .filter((p) => sharingOf(db, p) !== 'none')
                .map((p) => {
                    const have = meds.filter((g) => stockView(db, p, g));
                    return { pharmacy: pharmacyResource(db, p), have: have.length, total: meds.length, missing: meds.filter((g) => !have.includes(g)).map((g) => g.brand) };
                })
                .filter((r) => r.have > 0)
                .sort((a, b) => Number(b.pharmacy.open_now && b.have === b.total) - Number(a.pharmacy.open_now && a.have === a.total) || b.have - a.have || byNear(a.pharmacy, b.pharmacy));
            return paginate(rows, query);
        },
    },

    // ---- pharmacies (live: organizations type=pharmacy + pharmacy_public_profiles) ----
    {
        method: 'GET',
        path: '/public/pharmacies',
        handler: ({ query, db }) =>
            paginate(
                network(db)
                    .filter((p) => matches(query.q, p.name, p.nameBn, p.area, p.areaBn, p.address))
                    .map((p) => pharmacyResource(db, p))
                    .filter((p) => !query.open_now || p.open_now)
                    .filter((p) => !query.delivery || p.delivery)
                    .filter((p) => !query.open24 || p.open24)
                    .filter((p) => !query.service || p.services.includes(query.service))
                    .sort(byNear),
                query,
            ),
    },
    {
        method: 'GET',
        path: '/public/pharmacies/:id',
        handler: ({ params, db }) => {
            const p = network(db).find((x) => x.id === params.id);
            if (!p) return notFound('Pharmacy');
            const doctors = (db.doctors || []).flatMap((d) =>
                (d.chambers || []).filter((c) => c.pharmacyId === p.id).map((c) => ({ id: d.id, name: d.name, specialty: d.specialty, degrees: d.degrees || null, chamber_id: c.id, days: c.days, time: c.time })),
            );
            return ok({ ...pharmacyResource(db, p), doctors_list: doctors });
        },
    },
    {
        // what this shop shows as in stock (empty when it does not share stock)
        method: 'GET',
        path: '/public/pharmacies/:id/medicines',
        handler: ({ params, query, db }) => {
            const p = network(db).find((x) => x.id === params.id);
            if (!p) return notFound('Pharmacy');
            if (sharingOf(db, p) === 'none') return { ...paginate([], query), message: 'This pharmacy does not share its stock.' };
            const rows = masterOf(db)
                .filter((g) => !g.controlled && matches(query.q, g.brand, g.nameBn, g.generic, g.genericBn))
                .map((g) => ({ g, view: stockView(db, p, g) }))
                .filter((x) => x.view)
                .map(({ g, view }) => ({ ...medicineResource(g), stock_label: view.label, fresh: !!view.fresh }));
            return paginate(rows, query);
        },
    },

    // ---- lab tests (catalog: data/lab_tests.json = lab_tests seeder; prices: each lab's own list) ----
    {
        method: 'GET',
        path: '/public/lab-tests',
        handler: async ({ query, db }) => {
            const places = testPlaces(db);
            const rows = (await table('lab_tests'))
                .filter((t) => matches(query.q, t.code, t.name, t.name_bn, t.what_for, ...(t.aliases || [])))
                .map((t) => {
                    const prices = places.map((f) => priceAt(f, t.code)).filter((p) => p != null);
                    return { ...t, from_price: prices.length ? Math.min(...prices) : null, places: prices.length };
                });
            return ok(rows);
        },
    },
    {
        // ?tests=CBC,TSH&home=1 → every place that does ALL of them, cheapest total first (home fee added when asked)
        method: 'GET',
        path: '/public/lab-quote',
        handler: async ({ query, db }) => {
            const codes = codesOf(query.tests);
            if (!codes.length) return ok([]);
            const home = query.home === '1';
            const cat = await table('lab_tests');
            return ok(
                labOptions(db, codes, { home }).map((o) => ({
                    lab: labResource(db, o.fac),
                    lines: codes.map((c) => ({ code: c, name_bn: cat.find((t) => t.code === c)?.name_bn || c, price: priceAt(o.fac, c) })),
                    subtotal: o.subtotal, home_available: o.canHome, home_fee: home && o.canHome ? o.fac.homeFee || 0 : 0, total: o.total,
                })),
            );
        },
    },
    {
        method: 'GET',
        path: '/public/labs',
        handler: ({ query, db }) =>
            paginate(
                testPlaces(db)
                    .filter((f) => matches(query.q, f.name, f.nameBn, f.area, f.areaBn))
                    .filter((f) => !query.home || f.homeCollection !== false)
                    .map((f) => labResource(db, f))
                    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.tests_count - a.tests_count),
                query,
            ),
    },
    {
        method: 'GET',
        path: '/public/labs/:id',
        handler: async ({ params, db }) => {
            const f = testPlaces(db).find((x) => x.id === params.id);
            if (!f) return notFound('Lab');
            const cat = await table('lab_tests');
            const r = reviewStats(db, f.id);
            return ok({
                ...labResource(db, f),
                prices: cat.filter((t) => priceAt(f, t.code) != null).map((t) => ({ code: t.code, name_bn: t.name_bn, name: t.name, price: priceAt(f, t.code), home: t.home && f.homeCollection !== false, fasting: t.fasting, report_in: t.report_in })),
                latest_reviews: [...r.rows].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3).map((x) => ({ id: x.id, stars: x.stars, text: x.text || null, at: x.at, reply: x.reply?.text || null })),
            });
        },
    },

    // ---- order tracking link (no login; the secret ?t= code is required — an order number alone shows nothing) ----
    {
        method: 'GET',
        path: '/public/orders/:id',
        handler: ({ params, query, db }) => {
            const o = (db.orders || []).find((x) => x.id === params.id);
            return o && o.track && query.t === o.track ? ok(trackResource(db, o)) : notFound('Order');
        },
    },

    // ---- hospitals + ambulances (hospitals: community directory now; live: facilities type=hospital) ----
    {
        method: 'GET',
        path: '/public/hospitals',
        handler: ({ query, db }) =>
            ok(
                (db.com_hospitals || [])
                    .filter((h) => matches(query.q, h.name, h.nameBn, h.nameEn, h.area, h.areaBn, ...(h.depts || []), ...(h.aliases || [])))
                    .map((h) => ({ id: h.id, name_bn: h.nameBn || h.name, name: h.nameEn || h.en || h.name, type_bn: h.type, area: h.area, area_bn: h.areaBn || null, departments: h.depts || [], phone: h.phone || null, community_key: `hos:${h.id}`, recommendations: (db.com_recs || []).filter((r) => r.target === `hos:${h.id}`).length })),
            ),
    },
    {
        // available first, then the lower starting fare; call only (no in-app booking for an emergency).
        // With ?lat&lng (the visitor): services within NEAR_KM come first (an ambulance in another city is no help),
        // then available, then fare. distance_km from the service's area centre (live: the service's own location).
        method: 'GET',
        path: '/public/ambulances',
        handler: async ({ query, db }) => {
            const areas = await table('areas');
            const at = query.lat != null && query.lng != null ? { lat: Number(query.lat), lng: Number(query.lng) } : null;
            const NEAR_KM = 15;
            return ok(
                facilities(db)
                    .filter((f) => f.type === 'ambulance' && f.active !== false)
                    .filter((f) => matches(query.q, f.name, f.nameBn, f.area, f.areaBn))
                    .map((f) => {
                        const a = areas.find((x) => x.name === f.area);
                        const d = at && a ? round1(haversineKm(at, a)) : null;
                        return { id: f.id, name: f.name, name_bn: f.nameBn || null, area: f.area, area_bn: f.areaBn || null, phone: f.phone, hours_text: f.schedule ? hoursText(f) : f.hours, verified: !!f.verified, available: !!f.available, fare_from: f.fare ?? null, distance_km: d, kinds: (f.fleet || []).map((k) => AMBULANCE_KINDS.find((x) => x.id === k)?.bn || k), ...ratingOf(db, f.id) };
                    })
                    .sort((a, b) => (at ? Number(b.distance_km != null && b.distance_km <= NEAR_KM) - Number(a.distance_km != null && a.distance_km <= NEAR_KM) : 0) || Number(b.available) - Number(a.available) || (a.fare_from ?? 0) - (b.fare_from ?? 0)),
            );
        },
    },
];

/** '/public/medicines/:id' matches '/public/medicines/12' → { id: '12' }. */
export function matchRoute(method, url) {
    for (const r of ROUTES) {
        if (r.method !== method) continue;
        const a = r.path.split('/');
        const b = url.split('/');
        if (a.length !== b.length) continue;
        const params = {};
        if (a.every((part, i) => (part.startsWith(':') ? ((params[part.slice(1)] = decodeURIComponent(b[i])), true) : part === b[i]))) return { route: r, params };
    }
    return null;
}
