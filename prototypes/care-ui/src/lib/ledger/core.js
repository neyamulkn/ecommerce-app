// Ledger core — one double-entry engine for every book in the platform (pharmacy now; supplier and platform/admin
// later use the same functions with their own chart template + posting rules).
//
// Real build (Laravel): tables `books`, `ledger_accounts`, `journal_entries`, `journal_lines` (docs/backend/changes-2026-11-21.md §ledger).
// A posting rule turns one business event (sale, purchase, payment …) into ONE balanced entry, written in the same
// DB transaction as the event. Posted entries never change — a mistake gets a reversing entry.
//
// Shapes
//   account  { code, name, group, party?, money?, contra?, hint? }   group: asset | liability | equity | income | expense
//   entry    { id, at, key (YYYY-MM-DD), type, title, source?: { kind, id, to? }, outletId?, lines: [line] }
//   line     { code, dr, cr, party?: { type, id, name } }             one of dr / cr is > 0

export const GROUPS = {
    asset: { bn: 'সম্পদ', en: 'Assets', side: 'dr' },
    liability: { bn: 'দায় (দেবো)', en: 'Liabilities', side: 'cr' },
    equity: { bn: 'মালিকের অংশ', en: 'Owner equity', side: 'cr' },
    income: { bn: 'আয়', en: 'Income', side: 'cr' },
    expense: { bn: 'খরচ', en: 'Expenses', side: 'dr' },
};

const r2 = (n) => Math.round((n || 0) * 100) / 100;

/** Debit or credit line; negative amounts flip side (so rules can pass signed numbers). Zero → null (dropped). */
export const dr = (code, amount, party) => (Math.abs(amount) < 0.005 ? null : amount > 0 ? { code, dr: r2(amount), cr: 0, ...(party ? { party } : {}) } : { code, dr: 0, cr: r2(-amount), ...(party ? { party } : {}) });
export const cr = (code, amount, party) => dr(code, -amount, party);

/** Build one entry. Lines with the same code + party are merged; empty lines dropped. */
export function entry({ id, at, key, type, title, source, outletId, tag, lines }) {
    const merged = new Map();
    for (const l of lines.filter(Boolean)) {
        const k = `${l.code}|${l.party?.type || ''}|${l.party?.id ?? ''}`;
        const x = merged.get(k);
        if (x) {
            x.dr += l.dr;
            x.cr += l.cr;
        } else merged.set(k, { ...l });
    }
    const out = [];
    for (const l of merged.values()) {
        const net = r2(l.dr - l.cr);
        if (Math.abs(net) >= 0.005) out.push({ ...l, dr: net > 0 ? net : 0, cr: net < 0 ? -net : 0 });
    }
    return { id, at, key, type, title, source, outletId, ...(tag ? { tag } : {}), lines: out };
}

/** Debits − credits of an entry (0 when balanced). The server refuses an entry whose difference is not 0. */
export const imbalance = (e) => r2(e.lines.reduce((a, l) => a + l.dr - l.cr, 0));

/**
 * Close the small rounding gap of an entry (paisa from % charges, MRP × qty) into `code`.
 * Only for gaps under ৳1 — anything bigger is a rule bug and must stay visible.
 */
export function roundOff(e, code) {
    const d = imbalance(e);
    if (!d || Math.abs(d) >= 1) return e;
    return entry({ ...e, lines: [...e.lines, cr(code, d)] });
}

/** Signed balance of each account (debit − credit) over entries (optionally up to a date key). */
export function balancesOf(entries, { upTo, from } = {}) {
    const b = {};
    for (const e of entries) {
        if (upTo && e.key > upTo) continue;
        if (from && e.key < from) continue;
        for (const l of e.lines) b[l.code] = r2((b[l.code] || 0) + l.dr - l.cr);
    }
    return b;
}

/** Balance per party inside one account (e.g. each customer's due) — the sub-ledger. */
export function partyBalances(entries, code) {
    const m = new Map();
    for (const e of entries)
        for (const l of e.lines) {
            if (l.code !== code || !l.party) continue;
            const k = `${l.party.type}:${l.party.id}`;
            const x = m.get(k) || { party: l.party, bal: 0 };
            x.bal = r2(x.bal + l.dr - l.cr);
            m.set(k, x);
        }
    return [...m.values()];
}

/** Natural (positive) amount of an account: assets/expenses debit-side, others credit-side. */
export const natural = (acc, signed) => (GROUPS[acc.group]?.side === 'cr' ? -signed : signed) * (acc.contra ? -1 : 1);

/** Trial balance rows + totals; `ok` = debits equal credits (the books are whole). */
export function trialBalance(chart, entries, opts) {
    const b = balancesOf(entries, opts);
    const rows = chart
        .map((a) => ({ ...a, bal: b[a.code] || 0 }))
        .filter((a) => Math.abs(a.bal) >= 0.005)
        .map((a) => ({ ...a, dr: a.bal > 0 ? a.bal : 0, cr: a.bal < 0 ? -a.bal : 0 }));
    const unknown = Object.keys(b).filter((c) => !chart.some((a) => a.code === c) && Math.abs(b[c]) >= 0.005);
    const tDr = r2(rows.reduce((a, r) => a + r.dr, 0));
    const tCr = r2(rows.reduce((a, r) => a + r.cr, 0));
    return { rows, tDr, tCr, ok: Math.abs(tDr - tCr) < 0.5 && !unknown.length, unknown };
}

/** One account's rows with running balance (natural sign), newest first — the general-ledger page. */
export function accountRows(chart, entries, code, { from, to } = {}) {
    const acc = chart.find((a) => a.code === code);
    let run = 0;
    let opening = 0;
    const rows = [];
    for (const e of [...entries].sort((a, b) => a.at.localeCompare(b.at))) {
        for (const l of e.lines) {
            if (l.code !== code) continue;
            const amt = l.dr - l.cr;
            if (from && e.key < from) {
                opening += amt;
                run += amt;
                continue;
            }
            if (to && e.key > to) continue;
            run += amt;
            rows.push({ e, l, amount: acc ? natural(acc, amt) : amt, after: acc ? natural(acc, run) : run });
        }
    }
    return { acc, opening: acc ? natural(acc, opening) : opening, rows: rows.reverse(), closing: acc ? natural(acc, run) : run };
}
