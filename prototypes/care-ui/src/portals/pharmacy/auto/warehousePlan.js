// Warehouse plan — the warehouse sells nothing itself, so its buying follows its shops' sales.
//
//   For every shop (outlet, not warehouse) and medicine:
//     daily      = that shop's sales speed (F_engine.demand(st, shopId): 0.6 × 7-day + 0.4 × 28-day average)
//     shopNeed   = what keeps the shop going SHOP_DAYS days:  daily × SHOP_DAYS − shop stock   (≥ 0)
//                  rounded UP to the shop's selling pack (strip), or the reorder level when it has no sales but is below it.
//   For the warehouse:
//     sendNow    = Σ shopNeed — sent from warehouse stock (shops with the least days left first)
//     buy        = (Σ daily × (WH_DAYS + lead)) + Σ shopNeed − warehouse stock    (≥ 0) → rounded up to whole boxes,
//                  grouped by the supplier who normally brings that company.
//   + season / festival (aheadOf): extra demand that starts inside the window — the warehouse stocks up before the rush.
// Real build: same numbers from the nightly demand table per outlet; a job writes the plan, the warehouse manager approves.

import { demand, history } from '../F_engine';
import { festivalsOf } from './festivals';
import { monthBn } from './demandPlan';
import { digits } from '../../../lib/format';
import { outletStockOf } from '../../../lib/outlets';
import { supplierFor, leadDaysOf, SAFETY_DAYS } from './reorder';

export const SHOP_DAYS = 7; // a shop keeps ~1 week on the shelf
export const WH_DAYS = 21; // the warehouse keeps ~3 weeks for all shops

const baseOf = (m, unit) => m?.pack?.find((p) => p.unit === unit)?.base ?? 1;
const OPEN_TRF = ['draft', 'approved', 'dispatched']; // not received / cancelled yet
const OPEN_PO = ['ordered', 'confirmed', 'dispatched', 'partial'];

/** What is already on its way, so the plan never asks twice: { toShop[shop][med], heldAtWh[med], ordered[med] } (base units). */
function onTheWay(st, warehouseId) {
    const med = (id) => (st.medicines || []).find((m) => m.id === id);
    const toShop = {};
    const heldAtWh = {};
    const ordered = {};
    for (const t of st.stk_transfers || []) {
        if (!OPEN_TRF.includes(t.status)) continue;
        for (const l of t.lines || []) {
            const b = l.qty * baseOf(med(l.medicineId), l.unit);
            ((toShop[t.to] ||= {})[l.medicineId] = (toShop[t.to]?.[l.medicineId] || 0) + b);
            if (t.from === warehouseId && t.status !== 'dispatched') heldAtWh[l.medicineId] = (heldAtWh[l.medicineId] || 0) + b; // dispatched already left the warehouse
        }
    }
    for (const po of st.purchaseOrders || []) {
        if (po.outletId !== warehouseId || !OPEN_PO.includes(po.status)) continue;
        for (const l of po.lines || []) ordered[l.medicineId] = (ordered[l.medicineId] || 0) + l.qty * baseOf(med(l.medicineId), l.unit);
    }
    return { toShop, heldAtWh, ordered };
}

const SEASON_MIN = 0.25; // same threshold as the shop's season card (auto/demandPlan.js)
const d0 = (d) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
};

/**
 * Coming season / festival demand for each shop — the warehouse must hold it BEFORE the speed rises.
 *   season:   lift = (next month ÷ this month) in that shop's past years − 1 (≥ 25%); counted for the days of next month
 *             that fall inside the window.
 *   festival: the calendar's lift for the medicine's category × festival days, when it starts inside the window.
 * extraFor(shopId, m, daily, windowDays) → { base, why: ['ডিসেম্বরে +৩০%', 'ঈদ ১২ দিন পরে'] }
 */
function aheadOf(st) {
    const H = history(st);
    const now = new Date();
    const cur = now.getMonth();
    const next = (cur + 1) % 12;
    const firstOfNext = new Date(now.getFullYear(), cur + 1, 1);
    const daysToNext = Math.ceil((firstOfNext - now) / 864e5);
    const daysInNext = new Date(firstOfNext.getFullYear(), firstOfNext.getMonth() + 1, 0).getDate();
    const sold = {};
    const seen = {};
    for (const row of H.days) {
        const o = row.outletId;
        const mon = Number(row.date.slice(5, 7)) - 1;
        const sk = (seen[o] ||= { days: Array(12).fill(0), keys: new Set() });
        if (!sk.keys.has(row.date)) {
            sk.keys.add(row.date);
            sk.days[mon]++;
        }
        for (const l of row.lines) ((sold[o] ||= {})[l.medicineId] ||= Array(12).fill(0))[mon] += l.qty;
    }
    const t0 = d0(now);
    const fests = festivalsOf(st)
        .filter((x) => !x.off)
        .map((x) => ({ ...x, daysTo: Math.ceil((d0(x.start) - t0) / 864e5) }))
        .filter((x) => x.daysTo >= 0);
    return (shopId, m, daily, windowDays) => {
        let base = 0;
        const why = [];
        if (daily <= 0) return { base, why };
        const hist = sold[shopId]?.[m.id];
        const sd = seen[shopId]?.days;
        if (hist && sd?.[cur] && sd?.[next] && daysToNext < windowDays) {
            const curRate = hist[cur] / sd[cur];
            const lift = curRate > 0 ? hist[next] / sd[next] / curRate - 1 : 0;
            if (lift >= SEASON_MIN) {
                base += daily * lift * Math.min(daysInNext, windowDays - daysToNext);
                why.push({ season: monthBn(next), pct: Math.round(lift * 100) });
            }
        }
        for (const fe of fests) {
            const lift = fe.lifts?.[m.category];
            if (!lift || fe.daysTo >= windowDays) continue;
            base += daily * lift * (fe.days || 1);
            why.push({ text: fe.daysTo === 0 ? `${fe.name} চলছে` : `${fe.name} ${digits(fe.daysTo)} দিন পরে` });
        }
        return { base, why };
    };
}

/** Reasons from one or more shops → short text, no repeats: 'ডিসেম্বর-এ +২৮–৩০%', 'ঈদ ১২ দিন পরে'. */
function whyText(list) {
    const out = [];
    const seasons = {};
    for (const w of list) {
        if (w.season) (seasons[w.season] ||= []).push(w.pct);
        else if (!out.includes(w.text)) out.push(w.text);
    }
    const s = Object.entries(seasons).map(([mon, ps]) => {
        const lo = Math.min(...ps);
        const hi = Math.max(...ps);
        return `${mon}-এ +${digits(lo)}${hi !== lo ? `–${digits(hi)}` : ''}%`;
    });
    return [...s, ...out];
}

const sellPack = (m) => m.pack.find((p) => p.unit === 'Strip') || m.pack[m.pack.length - 1] || { unit: 'Pcs', base: 1 };

/** { shops, rows, send: { [shopId]: lines[] }, buy: { [supplierId]: lines[] }, totals } */
export function warehousePlan(st, warehouseId) {
    const shops = (st.stk_outlets || []).filter((o) => o.type !== 'warehouse');
    const dem = Object.fromEntries(shops.map((o) => [o.id, demand(st, o.id)]));
    const way = onTheWay(st, warehouseId);
    const extraFor = aheadOf(st);
    const rows = [];
    for (const m of st.medicines || []) {
        if (m.service) continue;
        const pack = sellPack(m);
        const per = shops.map((o) => {
            const daily = dem[o.id][m.id]?.daily || 0;
            const coming = way.toShop[o.id]?.[m.id] || 0; // a transfer already on its way to this shop
            const stock = outletStockOf(st, o.id, m.id) + coming;
            const ahead = extraFor(o.id, m, daily, SHOP_DAYS); // season / festival inside the shop's week
            let need = Math.max(0, daily * SHOP_DAYS + ahead.base - stock);
            if (!daily && stock <= (m.reorder || 0) / 2) need = Math.max(need, (m.reorder || 0) - stock); // no sales data but nearly empty
            const packs = need > 0 ? Math.ceil(need / pack.base) : 0;
            return { shop: o, daily, stock, daysLeft: daily > 0 ? stock / daily : Infinity, packs, base: packs * pack.base, why: whyText(ahead.why) };
        });
        const daily = per.reduce((a, p) => a + p.daily, 0);
        const sendBase = per.reduce((a, p) => a + p.base, 0);
        const ordered = way.ordered[m.id] || 0; // open purchase orders for the warehouse
        const wh = Math.max(0, outletStockOf(st, warehouseId, m.id) - (way.heldAtWh[m.id] || 0)); // minus what is promised to shops
        const sp = supplierFor(st, m);
        const lead = leadDaysOf(sp) + SAFETY_DAYS;
        const whAhead = per.map((p) => extraFor(p.shop.id, m, p.daily, WH_DAYS + lead));
        const extra = whAhead.reduce((a, x) => a + x.base, 0);
        const why = whyText(whAhead.flatMap((x) => x.why));
        const buyNeed = Math.max(0, daily * (WH_DAYS + lead) + extra + sendBase - wh - ordered);
        const box = m.pack[0];
        const boxes = buyNeed > 0 ? Math.ceil(buyNeed / box.base) : 0;
        if (!sendBase && !boxes) continue;
        // send what the warehouse has — shops closest to running out first
        let left = wh;
        const sends = per
            .filter((p) => p.base > 0)
            .sort((a, b) => a.daysLeft - b.daysLeft)
            .map((p) => {
                const canPacks = Math.min(p.packs, Math.floor(left / pack.base));
                left -= canPacks * pack.base;
                return { ...p, sendPacks: canPacks, shortPacks: p.packs - canPacks };
            });
        rows.push({ m, pack, per, sends, daily, wh, ordered, extra, why, whDaysLeft: daily > 0 ? wh / daily : Infinity, sendBase, box, boxes, supplier: sp, rate: Math.round((m.cost || 0) * box.base) });
    }
    rows.sort((a, b) => a.whDaysLeft - b.whDaysLeft);

    const send = {};
    for (const r of rows) for (const s of r.sends) if (s.sendPacks > 0) (send[s.shop.id] ||= []).push({ medicineId: r.m.id, unit: r.pack.unit, qty: s.sendPacks, name: r.m.brand, daysLeft: s.daysLeft, why: s.why });
    const buy = {};
    for (const r of rows) if (r.boxes > 0 && r.supplier) (buy[r.supplier.id] ||= []).push({ medicineId: r.m.id, unit: r.box.unit, qty: r.boxes, rate: r.rate, name: r.m.brand, why: r.why });

    const buyValue = Object.values(buy).flat().reduce((a, l) => a + l.qty * l.rate, 0);
    const seasonal = rows.filter((r) => r.why.length).length;
    return { shops, rows, send, buy, totals: { sendLines: Object.values(send).flat().length, buyLines: Object.values(buy).flat().length, buyValue, seasonal } };
}
