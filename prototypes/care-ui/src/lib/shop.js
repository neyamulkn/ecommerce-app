// The pharmacy's own identity for anything printed or sent to a customer (receipt, slips, labels, SMS):
// name, outlet, DGDA licence, phone — from Settings → profile (filled in setup), never the demo's fixed shop.
// A receipt with another shop's licence on it is wrong in law, so every printed paper reads this.

import { pharmacy } from '../mock/data';

/** The shop's id for things kept per shop (its own POS reasons …). The demo has one shop; real build: the org id. */
export const shopIdOf = (st) => (st?.ses_emptyShop ? 'new-shop' : 'shifa');

export function shopOf(st) {
    const p = st?.stk_settings?.profile || {};
    const outletId = st?.session?.outletId && st.session.outletId !== 'all' ? st.session.outletId : 'main';
    const outlet = (st?.stk_outlets || []).find((o) => o.id === outletId);
    const outletName = outlet && outlet.name !== p.name ? outlet.name : outlet?.address || p.address || '';
    return {
        name: p.name || pharmacy.name,
        outlet: outletName || (p.name ? '' : pharmacy.outlet),
        license: p.license || '',
        phone: p.phone || '',
        address: p.address || '',
        /** the shop's own invite / member code — demo shop keeps its seeded one; a new shop gets one from its phone */
        memberCode: p.memberCode || (st?.ses_emptyShop ? `NK${String(p.phone || '').replace(/\D/g, '').slice(-8).padStart(8, '0')}` : 'NK40017725'),
        /** "DGDA Lic: … · 01…" — only the parts the shop filled in */
        line: [p.license && `DGDA Lic: ${p.license}`, p.phone].filter(Boolean).join(' · '),
    };
}
