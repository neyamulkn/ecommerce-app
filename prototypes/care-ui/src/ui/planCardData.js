// Data for the plan cards (ui/PlanCards.jsx) — the SAME for every portal, built from what Admin already set, so the
// cards change by themselves when Admin changes anything:
//   the plans, their order, name, "কার জন্য", limits, own lines, button, "সবচেয়ে জনপ্রিয়" ... plan_list (lib/planList.js)
//   price per month / year ............ adm_fees.prices[`${portal}_${id}`] (+ `_year`, else 10 months)
//   what each plan adds ............... plan_menus (lib/planMenus.js) / sup_planFeatures
//   SMS a month ....................... SMS_INCLUDED + adm_fees.smsIncluded
//   AI ................................ use_free (lib/allowance.js): "দিনে ৩টা …" on limited plans, else "AI সীমাহীন"
// A plan with auto = false shows only its own lines. The caller passes its own menu and handles "choose".

import { plansFor, feesOf, planPriceYear } from '../mock/slices/fees';
import { SMS_INCLUDED } from '../lib/smsWallet';
import { METERS } from '../lib/usage';
import { FREE_DEFAULTS } from '../lib/allowance';
import { planCfg, planOfItem, planRows } from '../lib/planMenus';
import { feeKey, planOf } from '../lib/planList';
import { featureLabel } from '../mock/slices/supplierOps';
import { fmtNum, lx } from '../lib/format';

const EVERY = { day: 'দিনে', week: 'সপ্তাহে', month: 'মাসে' };
const EVERY_EN = { day: 'a day', week: 'a week', month: 'a month' };
// plain names on the cards (the meter names are written for Admin)
const AI_BN = { 'ai:care': { patient: 'AI স্বাস্থ্য যাচাই', _: 'AI রোগী সেবা' }, 'ai:doctor_rx': { _: 'AI Rx খসড়া' }, 'ai:trade_chat': { _: 'AI দিয়ে চ্যাট থেকে অর্ডার' }, 'ai:med_info': { _: 'AI "ওষুধ জানুন"' } };
const AI_EN = { 'ai:care': { patient: 'AI health checks', _: 'AI patient care' }, 'ai:doctor_rx': { _: 'AI Rx drafts' }, 'ai:trade_chat': { _: 'AI orders from chat' }, 'ai:med_info': { _: 'AI "Know your medicine"' } };

/** The first plan's one line of daily work (every plan has it). */
export const DAILY_BN = {
    get pharmacy() { return lx('রোজের সব কাজ — বিক্রি, স্টক, কেনা, বাকি, হিসাব', 'All daily work — sales, stock, buying, dues, accounts'); },
    get doctor() { return lx('প্রেসক্রিপশন, সিরিয়াল, রোগী, ফলো-আপ', 'Prescriptions, serials, patients, follow-ups'); },
    get provider() { return lx('পরামর্শপত্র, রোগী, ফলো-আপ', 'Advice slips, patients, follow-ups'); },
    get supplier() { return lx('অর্ডার, দোকান ও বাকি, টাকা, মেসেজ, স্টক', 'Orders, pharmacies & dues, payments, messages, stock'); },
};

/** The limited-plan AI line: "দিনে ৩টা AI স্বাস্থ্য যাচাই ফ্রি" — or null when the plan has no limit. */
function aiLine(st, freeKey, audience) {
    const rules = (st.use_free || FREE_DEFAULTS)[freeKey];
    if (!rules) return null;
    const first = Object.entries(rules).sort((a, b) => (a[1].per === 'day' ? 0 : 1) - (b[1].per === 'day' ? 0 : 1))[0]; // a daily rule first
    if (!first) return null;
    const [k, r] = first;
    const name = AI_BN[k]?.[audience] || AI_BN[k]?._ || String(METERS[k]?.bn || k);
    const en = AI_EN[k]?.[audience] || AI_EN[k]?._;
    return lx(`${EVERY[r.per]} ${fmtNum(r.n)}টা ${name} ফ্রি`, `${r.n} free ${en || name} ${EVERY_EN[r.per] || ''}`.trim());
}

/** Extras a plan adds on top of the one before (labels of menu items Admin put on that plan). */
function addsOf(st, audience, menu, id) {
    if (audience === 'supplier') return Object.keys(st.sup_planFeatures || {}).filter((k) => st.sup_planFeatures[k] === id).map((k) => featureLabel(k, menu));
    const cfg = planCfg(st, audience);
    if (!cfg || !menu) return [];
    const map = st.plan_menus?.[audience] || {};
    return planRows(menu, audience)
        .filter((r) => r.movable && !r.addon && planOfItem(cfg, map, r.m) === id)
        .map((r) => r.m.bn);
}

/**
 * → [{ id, name, price, priceYear, tag, popular, button, bullets: [], paid, line }] for one portal (smallest first).
 * audience: pharmacy | doctor | provider | patient | supplier · menu: the portal's sidebar
 */
export function planCardsFor(st, audience, { menu } = {}) {
    const sms = { ...SMS_INCLUDED, ...(feesOf(st).smsIncluded || {}) };
    const base = plansFor(st, audience);
    return base.map((p, i) => {
        const e = planOf(st, audience, p.id) || {};
        const auto = e.auto !== false;
        const prev = base[i - 1];
        const k = feeKey(audience, p.id);
        const bullets = [
            i > 0 && auto ? lx(`${prev.name}-এর সব, সাথে:`, `Everything in ${prev.name}, plus:`) : null,
            audience === 'pharmacy'
                ? [e.outlets ? lx(`${fmtNum(e.outlets)} আউটলেট`, `${e.outlets} outlets`) : lx('যত খুশি আউটলেট', 'Unlimited outlets'), e.users ? lx(`${fmtNum(e.users)} জন`, `${e.users} users`) : lx('যত খুশি স্টাফ', 'Unlimited staff'), e.limits].filter(Boolean).join(' · ')
                : e.limits || (audience === 'supplier' && e.users > 1 ? lx(`${fmtNum(e.users)} জন পর্যন্ত`, `Up to ${e.users} users`) : null),
            auto && i === 0 ? DAILY_BN[audience] : null,
            ...(e.lines || []),
            auto ? p.line : null,
            ...(auto && i > 0 ? addsOf(st, audience, menu, p.id) : []),
            auto && sms[k] ? lx(`মাসে ${fmtNum(sms[k])}টা SMS`, `${sms[k]} SMS a month`) : null,
            auto && audience === 'supplier' ? (e.connectPerMonth ? lx(`মাসে ${fmtNum(e.connectPerMonth)}টা নতুন দোকানে অনুরোধ`, `${e.connectPerMonth} new pharmacy requests a month`) : lx('নতুন দোকানে অনুরোধ সীমাহীন', 'Unlimited new pharmacy requests')) : null,
            // pharmacy AI is an add-on on every plan → it goes in the "সব প্ল্যানে" line, not on one card
            auto && audience !== 'pharmacy' ? aiLine(st, k, audience) || (i > 0 ? lx('AI সীমাহীন', 'Unlimited AI') : null) : null,
        ].filter(Boolean);
        return { id: p.id, name: p.name, price: p.price || 0, priceYear: p.price ? planPriceYear(st, k) : 0, line: p.line, tag: e.tag, popular: !!e.popular, button: e.button, bullets: [...new Set(bullets)], paid: p.paid ?? i > 0 };
    });
}
