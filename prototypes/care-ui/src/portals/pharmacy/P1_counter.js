// Counter rules for POS / Sales / Day close (Agent P1).
// Role comes from `session.role`; permissions, discount caps and POS settings come from the Staff/Settings
// data in the pharmacyStock slice (`stk_perms`, `stk_settings`) — nothing is hard-coded here.

import { useStore } from '../../mock/store';
import { barcodes } from '../../mock/data';
import { counterMethods } from '../../mock/slices/pharmacyStock';
import { accessOf } from '../../mock/slices/session';

export const digits = (v) => String(v || '').replace(/\D/g, '');

/** session.role ('cashier') → stk_perms key ('Cashier'). */
export const permRole = (role) => (role ? role[0].toUpperCase() + role.slice(1) : 'Cashier');

/** Discount cap (%) of a role from Settings → POS. Owner is unlimited. */
export function roleCap(role, pos = {}) {
    if (role === 'Owner') return Infinity;
    if (role === 'Cashier') return pos.cashierCapPct ?? 5;
    return pos.discountCapPct ?? 10;
}

export function useCounter() {
    const st = useStore();
    const { session, stk_settings = {}, customers, sales_customerTerms = {}, wf_groups = [] } = st;
    const role = permRole(session?.role);
    // one access check for the whole app: role defaults + owner's switches, or a custom role's own switches (accessOf)
    const acc = accessOf(st);
    const perms = acc.perms;
    const pos = stk_settings.pos || {};
    const pay = stk_settings.payments || {};
    // counter buttons = cash + the owner's accounts marked "কাউন্টারে" (their own names) + card (Settings → টাকার অ্যাকাউন্ট)
    const methods = counterMethods(st.stk_accounts || []);
    const defaultCustomer = customers.find((c) => c.name === pos.defaultCustomer) || customers.find((c) => c.id === 0) || customers[0];
    return {
        user: session?.userName || 'Hasan Ali',
        role,
        perms,
        can: acc.can,
        cap: roleCap(role, pos),
        pos,
        methods,
        allowDue: pay.Due !== false,
        roundTo: Number(pos.roundTo) || 0,
        negativeStock: !!pos.negativeStock,
        defaultCustomerId: defaultCustomer?.id ?? 0,
        // The customer's own term or their group's (কাস্টমার → গ্রুপ, e.g. "Senior 5%") — whichever is higher, never both.
        discountOf: (customerId) => Math.max(Number(sales_customerTerms[customerId]?.discountPct) || 0, ...wf_groups.filter((g) => (g.members || []).includes(customerId)).map((g) => Number(g.discountPct) || 0)),
        groupOf: (customerId) => wf_groups.filter((g) => (g.members || []).includes(customerId) && g.discountPct).sort((a, b) => b.discountPct - a.discountPct)[0] || null,
    };
}

/**
 * How a form is taken — a substitute must be taken the same way (owner 2026-11-28 ChatGPT check: Ondansetron 8 mg
 * tablet must never offer the 8 mg injection). Tablet / capsule / syrup … = mouth; the pharmacist still picks.
 */
export function routeOf(form = '') {
    const f = String(form).toLowerCase();
    if (/inj|vial|ampoule|infusion|\b(iv|im)\b/.test(f)) return 'injection';
    if (/cream|ointment|gel|lotion|oint/.test(f)) return 'skin';
    if (/eye|ear|nasal|drop/.test(f)) return f.includes('eye') ? 'eye' : f.includes('ear') ? 'ear' : f.includes('nasal') ? 'nose' : 'drop';
    if (/inhal|rota|spray|nebul/.test(f)) return 'inhale';
    if (/supp/.test(f)) return 'rectal';
    return 'mouth';
}

/** Same generic + strength + way of taking, different brand, in stock. Sorted by price. */
export function findSubstitutes(med, medicines, stockOf) {
    if (!med) return [];
    return medicines
        .filter((m) => m.id !== med.id && m.generic === med.generic && m.strength === med.strength && routeOf(m.form) === routeOf(med.form) && stockOf(m.id) > 0)
        .sort((a, b) => a.mrp - b.mrp);
}

/** Barcode → { medicineId, unit } from the master list or counter-linked codes. */
export function lookupBarcode(code, links = []) {
    const c = String(code || '').trim();
    if (!c) return null;
    return links.find((b) => b.code === c) || barcodes.find((b) => b.code === c) || null;
}

/** Round payable to Settings → POS roundTo (e.g. 1 taka). */
export const roundAmount = (amount, roundTo) => (roundTo > 0 ? Math.round(amount / roundTo) * roundTo : Math.round(amount * 100) / 100);
