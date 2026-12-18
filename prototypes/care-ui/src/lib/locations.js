// Locations — ONE tree for the whole site (owner 2026-11-25; design: docs/cross/locations.md). Built on the core
// project's `locations` table idea (parent + type + country), made better for us:
//   • levels per country (Bangladesh: বিভাগ → জেলা → উপজেলা/থানা → ইউনিয়ন/ওয়ার্ড → গ্রাম/বাজার/এলাকা) — COUNTRIES
//   • every name in ONE list per place, the GeoNames way: { locale, name } for a language (bn, ar …, as many as needed)
//     and { kind: 'alias', name } for other spellings (Chittagong / Chattogram, Pallobi / Pallabi). No name_bn column.
//   • search reads the main name + every language + every spelling, and answers with the full path
//   • a new village / bazar works at once (review: 'pending'); Admin approves or merges it into an existing place
// Prototype store: adm_locations (the tree under Bangladesh — the real build has the country as the root row),
// node = { id, name, type: division|district|upazila|union|area, market?, names: [], lat?, lng?, code?, review?, children }.
// Real build: locations (+ level, kind, code, path, review, created_by) · location_names (location_id, locale|null,
// name, kind: translation|alias|old, is_preferred) · location_levels · addresses · service_areas.

import { normalize } from './search';

export const COUNTRIES = [
    {
        code: 'BD',
        name: 'Bangladesh',
        names: [{ locale: 'bn', name: 'বাংলাদেশ' }],
        language: 'bn', // the country's own language — shown when the person's language has no name
        active: true,
        levels: [
            { type: 'division', bn: 'বিভাগ', en: 'Division', pick: false }, // never picked by people — comes from the district
            { type: 'district', bn: 'জেলা', en: 'District' },
            { type: 'upazila', bn: 'উপজেলা / থানা', en: 'Upazila / Thana' },
            { type: 'union', bn: 'ইউনিয়ন / ওয়ার্ড', en: 'Union / Ward', optional: true },
            { type: 'area', bn: 'গ্রাম / বাজার / এলাকা', en: 'Village / Bazar / Area', locality: true },
        ],
    },
];
export const TYPE_BN = Object.fromEntries(COUNTRIES[0].levels.map((l) => [l.type, l.bn]));

/** The name to show: the person's language → the country's language (Bangla) → the main name. */
export function nameOf(node, lang = 'bn') {
    if (!node) return '';
    const list = node.names || [];
    return list.find((x) => x.locale === lang && x.kind !== 'alias')?.name || (lang !== 'en' && list.find((x) => x.locale === COUNTRIES[0].language && x.kind !== 'alias')?.name) || node.name;
}

/** Every place in one flat list with its path (ids + nodes), for search and "everything inside". */
export function flatLocations(tree) {
    const out = [];
    const walk = (nodes, trail) =>
        (nodes || []).forEach((n) => {
            const row = { node: n, id: n.id, type: n.type, trail: [...trail, n] };
            out.push(row);
            walk(n.children, row.trail);
        });
    walk(tree, []);
    return out;
}

/** "মিরপুর ১০ · মিরপুর · ঢাকা" — the place, then upward (division left out: everybody knows it). */
export const pathText = (row, lang = 'bn') =>
    [...row.trail]
        .reverse()
        .filter((n, i, all) => n.type !== 'division' && !(i > 0 && nameOf(n, lang) === nameOf(all[i - 1], lang)))
        .map((n) => nameOf(n, lang))
        .join(' · ');

const hay = (row) => normalize([row.node.name, ...(row.node.names || []).map((x) => x.name), ...row.trail.slice(0, -1).map((n) => n.name)].join(' '));

/**
 * Search by any language or spelling ("mirpur", "মিরপুর", "Pallobi"). Best first: the name itself starts with the words,
 * then smaller places (area before district). types: only these levels (e.g. areas a person lives in).
 */
export function searchLocations(tree, q, { types, limit = 12 } = {}) {
    const words = normalize(q).split(/\s+/).filter(Boolean);
    const rank = { area: 0, union: 1, upazila: 2, district: 3, division: 4 };
    return flatLocations(tree)
        .filter((r) => (!types || types.includes(r.type)) && r.node.review !== 'merged')
        .filter((r) => !words.length || words.every((w) => hay(r).includes(w)))
        .map((r) => {
            const own = normalize([r.node.name, ...(r.node.names || []).map((x) => x.name)].join(' '));
            return { r, s: (words.length && own.startsWith(words[0]) ? 0 : 10) + (rank[r.type] ?? 5) };
        })
        .sort((a, b) => a.s - b.s)
        .slice(0, limit)
        .map((x) => x.r);
}

export const findLocation = (tree, id) => flatLocations(tree).find((r) => r.id === id) || null;
/** A place by its main name or any other name (old string data: "Mirpur 10", "Pallobi"). */
export const locationByName = (tree, name) => {
    const k = normalize(name);
    return flatLocations(tree).find((r) => normalize(r.node.name) === k || (r.node.names || []).some((x) => normalize(x.name) === k)) || null;
};
/** Is `inner` the place itself or inside `outer` (an upazila covers all its areas)? */
export const isInside = (tree, innerId, outerId) => !!findLocation(tree, innerId)?.trail.some((n) => n.id === outerId);

const km = (a, b) => {
    const r = (d) => (d * Math.PI) / 180;
    const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
};

/**
 * The point a place stands for: its own lat / lng, else the nearest place above it that has one (a new village shows
 * at its upazila). Picking an area sets this as the address's rough point. → { lat, lng, exact: own point? } | null
 */
export function centerOf(tree, id) {
    const row = findLocation(tree, id);
    if (!row) return null;
    const n = [...row.trail].reverse().find((x) => x.lat != null);
    return n ? { lat: n.lat, lng: n.lng, exact: n.id === id } : null;
}

/**
 * The place a GPS point is in — the closest village / area within 3 km, else upazila within 15 km, else district
 * within 40 km (real build: the point inside the boundary, or the nearest centre the same way). → { row, km } | null
 */
export function nearestLocation(tree, at) {
    if (at?.lat == null) return null;
    const rows = flatLocations(tree).filter((r) => r.node.lat != null && r.node.review !== 'merged');
    for (const [types, max] of [[['area', 'union'], 3], [['upazila'], 15], [['district'], 40]]) {
        const best = rows
            .filter((r) => types.includes(r.type))
            .map((r) => ({ row: r, km: km(at, { lat: r.node.lat, lng: r.node.lng }) }))
            .sort((a, b) => a.km - b.km)[0];
        if (best && best.km <= max) return best;
    }
    return null;
}
export const kmBetween = km;
