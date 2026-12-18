// How an area partner earns — ONE place for the rule, the partner portal, Admin and the public /for/partner page.
// Owner (2026-11-17): "৩০% প্রথম মাস", then "partner jate kaj korte interest thake tamon income process" →
//   1. first      30% of a shop's FIRST month plan payment (once, auto-approved — the invoice is the proof)
//   2. monthly    10% of each later monthly plan payment of that shop, for its first 12 months (keeps the partner
//                 caring that the shop stays and pays)
//   3. target     a bonus when, in one calendar month, 5 / 10 shops make their first payment (৳500 / ৳1,500 in all)
// Never on a trial, never on patient visits, bookings or medicine sales. Refund within 30 days → that row reversed.
// Assistants' shops already pay the main partner in full (assistants don't withdraw), so there is no separate team cut.
// Rates come from Admin → মার্কেটপ্লেস → কমিশনের নিয়ম (cm4 = first %, cm5 = monthly %); months + slabs are fixed here.
// Real build: commission_rules + a SaasInvoicePaid listener (docs/backend/changes-2026-11-17.md §19).

export const PARTNER_RULES = {
    firstPct: 30,
    monthlyPct: 10,
    monthlyMonths: 12,
    slabs: [
        { shops: 5, bonus: 500 },
        { shops: 10, bonus: 1500 },
    ],
};

/** Live rules: Admin's rates over the defaults. */
export function rulesOf(s) {
    const rate = (id) => (s?.adm_commissionRules || []).find((r) => r.id === id)?.rate;
    return { ...PARTNER_RULES, firstPct: Number(rate('cm4') ?? PARTNER_RULES.firstPct), monthlyPct: Number(rate('cm5') ?? PARTNER_RULES.monthlyPct) };
}

const pct = (amount, p) => Math.round(((Number(amount) || 0) * p) / 100);
export const firstCommission = (amount, r = PARTNER_RULES) => pct(amount, r.firstPct);
export const monthlyShare = (amount, r = PARTNER_RULES) => pct(amount, r.monthlyPct);

/** Total target bonus earned for `n` first payments in one month (the highest slab reached; not added up). */
export const slabBonus = (n, r = PARTNER_RULES) => r.slabs.filter((x) => n >= x.shops).reduce((a, x) => Math.max(a, x.bonus), 0);

/** The next slab from `n`: { shops, need, extra } — `extra` = what reaching it adds; null when the top is reached. */
export function nextSlab(n, r = PARTNER_RULES) {
    const x = r.slabs.find((sl) => n < sl.shops);
    return x ? { shops: x.shops, need: x.shops - n, extra: x.bonus - slabBonus(n, r) } : null;
}

/** Old seed rows have no kind — they were first-month commissions. */
export const kindOf = (c) => c.kind || 'first';
export const KIND_BN = { first: 'নতুন দোকান', monthly: 'মাসিক ভাগ', target: 'লক্ষ্য বোনাস' };

const sameMonth = (iso, d) => {
    if (!iso) return false;
    const x = new Date(iso);
    return x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear();
};

/** This month at a glance: what each part brought, how many new shops, and the next bonus. */
export function monthIncome(s, d = new Date()) {
    const r = rulesOf(s);
    const rows = (s.ptn_commissions || []).filter((c) => c.status !== 'reversed' && sameMonth(c.at, d));
    const sum = (k) => rows.filter((c) => kindOf(c) === k).reduce((a, c) => a + c.amount, 0);
    const firstCount = rows.filter((c) => kindOf(c) === 'first').length;
    const first = sum('first');
    const monthly = sum('monthly');
    const bonus = sum('target');
    return { first, monthly, bonus, total: first + monthly + bonus, firstCount, next: nextSlab(firstCount, r), rules: r };
}

/**
 * Shops still inside their monthly-share window: [{ phId, name, until, perMonth }]. perMonth uses the shop's first
 * commission back-calculated to its plan price (first = price × firstPct) — no plan table needed.
 */
export function recurringShops(s, d = new Date()) {
    const r = rulesOf(s);
    const firsts = (s.ptn_commissions || []).filter((c) => kindOf(c) === 'first' && c.status !== 'reversed');
    return firsts
        .map((c) => {
            const until = new Date(c.at);
            until.setMonth(until.getMonth() + r.monthlyMonths);
            const price = r.firstPct ? Math.round((c.amount * 100) / r.firstPct) : 0;
            return { phId: c.phId, leadId: c.leadId, name: c.name, until: until.toISOString(), perMonth: monthlyShare(price, r) };
        })
        .filter((x) => new Date(x.until) > d);
}

/**
 * Public calculator: `shopsPerMonth` new shops on a `price` plan every month, nobody leaving → income in month m
 * (1-based) = new shops × first % + shops paying (joined in the last monthlyMonths, not this month) × monthly % + slab.
 */
export function projectIncome(shopsPerMonth, price, month, r = PARTNER_RULES) {
    const first = shopsPerMonth * firstCommission(price, r);
    const paying = shopsPerMonth * Math.min(month - 1, r.monthlyMonths);
    const monthly = paying * monthlyShare(price, r);
    const bonus = slabBonus(shopsPerMonth, r);
    return { first, monthly, bonus, total: first + monthly + bonus };
}
