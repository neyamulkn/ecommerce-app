// পার্টনারের "আজ" — from data the app already has (ui/DayPage.jsx). Nothing typed here.
//   coming: shop visits planned that day (lead.nextVisit), trial shops with setup left (today), commission ready.
//   done:   shops talked to (notes), shops that joined (paid), commission earned / paid out.
// Real build: GET /partner/day?date= (docs/backend/changes-2026-11-16.md §17).

import { MapPin, Wrench, MessageSquare, BadgeCheck, Coins, Banknote } from 'lucide-react';
import { taka, digits } from '../../lib/format';
import { keyOfAt, todayKey } from '../../ui/DayPage';
import { ONBOARDING, STEP_STATUS } from './util';

const n = (v) => digits(v);
const on = (at, key) => keyOfAt(at) === key;
const P = '/partner';

export function partnerComing(st, key) {
    const rows = [];
    const leads = st.ptn_leads || [];
    const isToday = key === todayKey();
    // today also carries visits whose day has passed (still to do)
    const visits = leads.filter((l) => l.status !== 'paid' && l.nextVisit && (l.nextVisit === key || (isToday && l.nextVisit < key)));
    if (visits.length) {
        const late = visits.filter((l) => l.nextVisit < key).length;
        rows.push({ id: 'visit', icon: MapPin, text: `${n(visits.length)}টা দোকানে ভিজিট`, sub: visits.map((l) => `${l.name} (${STEP_STATUS[l.status]?.bn || l.status})`).join(', '), to: `${P}/leads`, tone: late ? 'red' : undefined });
    }
    if (isToday) {
        const setup = leads.filter((l) => l.status === 'trial' && l.onboarding && Object.keys(ONBOARDING).some((k) => !l.onboarding[k]));
        if (setup.length) rows.push({ id: 'setup', icon: Wrench, text: `${n(setup.length)}টা ট্রায়ালের দোকানে সেটআপ বাকি`, sub: 'যে দোকান প্রথম দিনেই বিক্রি করে, সে-ই টাকা দেয়', to: P, tone: 'amber' });
        const ready = (st.ptn_commissions || []).filter((c) => c.status === 'approved');
        if (ready.length) rows.push({ id: 'ready', icon: Coins, text: `${taka(ready.reduce((a, c) => a + c.amount, 0))} কমিশন তোলা যাবে`, sub: `${n(ready.length)}টা দোকানের`, to: `${P}/payouts` });
    }
    return rows;
}

export function partnerDone(st, key) {
    const rows = [];
    const leads = st.ptn_leads || [];
    const talked = leads.filter((l) => (l.notes || []).some((x) => on(x.at, key)));
    if (talked.length) rows.push({ id: 'talk', icon: MessageSquare, text: `${n(talked.length)}টা দোকানে কথা হয়েছে`, sub: talked.map((l) => l.name).join(', '), to: `${P}/leads` });
    const added = leads.filter((l) => on(l.at, key));
    if (added.length) rows.push({ id: 'new', icon: MapPin, text: `${n(added.length)}টা নতুন লিড`, sub: added.map((l) => l.name).join(', '), to: `${P}/leads` });
    const joined = leads.filter((l) => on(l.paidAt, key));
    if (joined.length) rows.push({ id: 'paid', icon: BadgeCheck, text: `${n(joined.length)}টা দোকান প্ল্যান কিনেছে`, sub: joined.map((l) => l.name).join(', '), to: `${P}/pharmacies` });
    const earned = (st.ptn_commissions || []).filter((c) => on(c.at, key));
    if (earned.length) rows.push({ id: 'com', icon: Coins, text: `কমিশন · ${taka(earned.reduce((a, c) => a + c.amount, 0))}`, sub: `${n(earned.length)}টা`, to: `${P}/commissions` });
    const paid = (st.ptn_payouts || []).filter((p) => on(p.at, key));
    if (paid.length) rows.push({ id: 'out', icon: Banknote, text: `টাকা তোলা · ${taka(paid.reduce((a, p) => a + p.amount, 0))}`, sub: paid.map((p) => p.method).join(', '), to: `${P}/payouts` });
    return rows;
}
