// NK account (one phone = one person) + its portal roles. Joining any portal makes the community profile / page
// automatically, so nobody signs up twice. Real app: NK Point identity + community services (docs/backend §25).

import { PORTALS, portalOf, memberCodeOf, digitsOf, doctorType, accountOfKey } from '../../lib/account';

const today = () => new Date().toISOString().slice(0, 10);

// Demo people already in the seeds get an account each, so every community identity has one behind it.
// Phones are sample numbers (নমুনা); the shop owner's matches the pharmacy login.
const SEED = [
    ['ACC-1', '01711-000001', 'Hasan Ali', 'Mirpur 10', [['pharmacy', 'ph:shifa', 'pro']]],
    ['ACC-2', '01811-000003', null, 'Mirpur 10', [['patient', 'pt:pt3', 'free']]],
    ['ACC-3', '01811-000001', null, 'Mirpur 10', [['patient', 'pt:pt1', 'free']]],
    ['ACC-4', '01911-000005', null, 'Kazipara', [['patient', 'u:u5', 'free']]],
    ['ACC-5', '01712-000001', null, 'Mirpur 10', [['doctor', 'doc:d1', 'pro']]],
    ['ACC-6', '01712-000002', null, 'Mirpur 2', [['doctor', 'doc:d2', 'free']]],
    ['ACC-7', '01712-000003', null, 'Dhaka', [['doctor', 'doc:d3', 'free']]],
    ['ACC-8', '01712-000004', null, 'Mithapukur, Rangpur', [['rural', 'doc:p1', 'free']]],
    ['ACC-9', '01711-000020', null, 'Mirpur 2', [['pharmacy', 'ph:lazz', 'starter']]],
    ['ACC-10', '01713-000001', null, 'Mirpur', [['supplier', 'sup:rahman', 'free']]],
    ['ACC-11', '01714-000001', null, 'Rangpur', [['partner', 'par:mizan', 'free']]],
];

const seedAccounts = () =>
    SEED.map(([id, phone, name, area, roles]) => ({
        id, phone, name, area, memberCode: memberCodeOf(phone), since: '2025-01-10',
        // the person's own profile (patient / member / partner use it; businesses get pages)
        personKey: roles.find(([p]) => !portalOf(p)?.page)?.[1] || null,
        roles: roles.map(([portal, comKey, plan]) => ({ portal, comKey, plan, status: 'active', at: '2025-01-10' })),
    }));

const docName = (name) => (/^(ডা\.|Dr\.?)\s/i.test(name) ? name : `ডা. ${name}`);

/**
 * Add one portal role to an account inside a state update (pure). ids = { uid, pgid } made outside setState.
 * Business portals get a community page; everyone else uses the person's own profile (made once).
 */
function withRole(s, acc, portalKey, info = {}, ids) {
    const portal = portalOf(portalKey);
    let com_users = s.com_users || [];
    let com_pages = s.com_pages || [];
    let personKey = acc.personKey;
    let comKey;
    // a doctor's type (MBBS / dental / rural) sets the page kind + label + default specialty
    const dt = info.dtype ? doctorType(info.dtype) : null;
    if (portal.page) {
        const name = info.org?.trim() || (portal.key === 'doctor' ? docName(acc.name) : acc.name);
        const page = {
            id: ids.pgid, kind: dt?.page || portal.page, name, area: acc.area, owner: acc.id, at: new Date().toISOString(), verified: false,
            sub: info.specialty?.trim() || dt?.specialty || '', bmdc: info.bmdc?.trim() || '', ...(dt ? { dtype: dt.k } : {}),
        };
        com_pages = [page, ...com_pages];
        comKey = `pg:${ids.pgid}`;
    } else {
        if (!personKey) {
            com_users = [{ id: ids.uid, name: acc.name, area: acc.area, visits: [], since: today() }, ...com_users];
            personKey = `u:${ids.uid}`;
        }
        comKey = personKey;
    }
    const role = { portal: portal.key, comKey, plan: portal.key === 'pharmacy' ? 'trial' : 'free', status: portal.check || dt?.check ? 'checking' : 'active', at: today(), ...(dt ? { dtype: dt.k } : {}) };
    const next = { ...acc, personKey, roles: [...acc.roles, role] };
    return {
        s: { ...s, com_users, com_pages, acc_accounts: (s.acc_accounts || []).some((a) => a.id === acc.id) ? s.acc_accounts.map((a) => (a.id === acc.id ? next : a)) : [next, ...(s.acc_accounts || [])] },
        comKey,
    };
}

export default {
    seed: () => ({
        acc_accounts: seedAccounts(),
        com_pages: [], // pages made by joining a portal (seeded businesses resolve from their own records)
        // "অ্যাকাউন্ট মুছে ফেলার অনুরোধ": { id, accountId, phone, at, status: pending | cancelled } — support deletes within 30 days
        acc_deleteRequests: [],
    }),
    actions: ({ setState, getState, notify, nextId }) => {
        const newIds = () => ({ uid: nextId('u').toLowerCase(), pgid: nextId('PG') });

        /**
         * A pharmacy joined with a partner's code → the shop is in that partner's name (adm_pharmacies.partner) and the
         * partner sees it as a trial lead. First partner wins: a shop already with another partner is not moved, and a
         * shop already running without one is not claimed later. Returns { status: linked | taken | old, name, code }.
         */
        const claimShop = ({ phone, name, area, info, partnerId }) => {
            const s0 = getState();
            const prof = s0.ptn_profile;
            const ptn = (s0.adm_partners || []).find((x) => x.id === partnerId) || (prof?.id === partnerId ? prof : null);
            if (!ptn) return null;
            const same = (x) => digitsOf(x.phone) === digitsOf(phone);
            const ph = (s0.adm_pharmacies || []).find(same);
            if (ph?.partner && ph.partner !== partnerId) return { status: 'taken' };
            if (ph && !ph.partner && ph.status !== 'trial') return { status: 'old' };
            const phId = ph?.id || nextId('PH');
            const leadId = nextId('LD');
            const at = new Date().toISOString();
            const shop = info?.org?.trim() || name;
            const note = { at, text: 'দোকান নিজে সাইনআপ করেছে (আপনার কোড দিয়ে) — ট্রায়াল চালু' };
            setState((s) => {
                const list = s.adm_pharmacies || [];
                const adm_pharmacies = list.some((x) => x.id === phId)
                    ? list.map((x) => (x.id === phId ? { ...x, partner: partnerId } : x))
                    : [{ id: phId, name: shop, owner: name, phone, division: '—', district: '—', area, plan: 'starter', status: 'trial', renewal: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10), joined: today(), outlets: 1, staff: 1, usage: { invoices: 0, skus: 0, aiScans: 0 }, licence: '—', partner: partnerId, via: 'join' }, ...list];
                // ptn_leads = the logged-in demo partner's list; other partners keep only adm_pharmacies.partner
                let ptn_leads = s.ptn_leads || [];
                if (s.ptn_profile?.id === partnerId) {
                    const lead = ptn_leads.find((l) => l.kind === 'pharmacy' && same(l));
                    ptn_leads = lead
                        ? ptn_leads.map((l) => (l.id === lead.id ? { ...l, status: l.status === 'paid' ? 'paid' : 'trial', notes: [...(l.notes || []), note] } : l))
                        : [{ id: leadId, kind: 'pharmacy', name: shop, owner: name, phone, area, status: 'trial', at, via: 'signup', notes: [note], onboarding: { catalog: false, stock: false, staff: false, firstSale: false } }, ...ptn_leads];
                }
                return { ...s, adm_pharmacies, ptn_leads };
            });
            return { status: 'linked', name: ptn.name, code: ptn.code || (prof?.id === ptn.id ? prof.code : '') };
        };

        const acts = {
            /**
             * One signup door for every portal. Same phone again → the existing account just gets the new portal.
             * Returns { accountId, comKey, existed, partner? }. `partnerId` (pharmacy only) = joined with a partner's code.
             */
            acc_join: ({ phone, name, area, portal, info, partnerId }) => {
                // a supplier joining → on the market list at once (pharmacy "সাপ্লায়ার খুঁজুন"), by its companies + areas
                if (portal === 'supplier' && info?.org) {
                    const digits = String(phone).replace(/\D/g, '');
                    const s0 = getState();
                    if (!(s0.stk_platformSuppliers || []).some((x) => String(x.phone).replace(/\D/g, '') === digits))
                        setState((s) => ({
                            ...s,
                            stk_platformSuppliers: [
                                ...(s.stk_platformSuppliers || []),
                                { id: nextId('PS'), name: info.org.trim(), area, phone, companies: info.companies || [], deliversTo: info.deliversTo?.length ? info.deliversTo : [area], rating: 0, sameDay: false, isNew: true },
                            ],
                        }));
                }
                if (portal === 'pharmacy' && partnerId) {
                    const r = acts.acc_join({ phone, name, area, portal, info });
                    return { ...r, partner: claimShop({ phone, name: name.trim(), area, info, partnerId }) };
                }
                const s0 = getState();
                const found = (s0.acc_accounts || []).find((a) => digitsOf(a.phone) === digitsOf(phone));
                if (found) {
                    const had = found.roles.find((r) => r.portal === portal);
                    if (had) {
                        acts.acc_use(found.id, portal, true);
                        return { accountId: found.id, comKey: had.comKey, existed: true };
                    }
                    const comKey = acts.acc_addPortal(found.id, portal, info, true);
                    return { accountId: found.id, comKey, existed: true };
                }
                const acc = { id: nextId('ACC'), phone, name: name.trim(), area, memberCode: memberCodeOf(phone), since: today(), createdAt: new Date().toISOString(), personKey: null, roles: [] };
                const ids = newIds();
                let comKey;
                setState((s) => {
                    const r = withRole(s, acc, portal, info, ids);
                    comKey = r.comKey;
                    return { ...r.s, com_me: r.comKey };
                });
                notify(portalOf(portal).page ? 'অ্যাকাউন্ট তৈরি — কমিউনিটিতে আপনার পেজও তৈরি হয়ে গেছে' : 'অ্যাকাউন্ট তৈরি — কমিউনিটি প্রোফাইলও তৈরি হয়ে গেছে');
                return { accountId: acc.id, comKey, existed: false };
            },

            /** Turn on one more portal on the same account (free start). Returns the role's community key. */
            acc_addPortal: (accountId, portal, info, silent) => {
                const acc = (getState().acc_accounts || []).find((a) => a.id === accountId);
                if (!acc) return null;
                const had = acc.roles.find((r) => r.portal === portal);
                if (had) return had.comKey;
                const ids = newIds();
                let comKey;
                setState((s) => {
                    const r = withRole(s, (s.acc_accounts || []).find((a) => a.id === accountId), portal, info, ids);
                    comKey = r.comKey;
                    return { ...r.s, com_me: r.comKey };
                });
                const p = portalOf(portal);
                notify(`${p.bn} চালু — ${p.check ? `${p.check}, ততদিন ` : ''}${p.page ? 'কমিউনিটি পেজ তৈরি' : 'একই প্রোফাইলে চলবে'}`);
                return comKey;
            },

            /** Act as this role (community identity follows). Returns where to go. */
            acc_use: (accountId, portal, silent) => {
                const acc = (getState().acc_accounts || []).find((a) => a.id === accountId);
                const role = acc?.roles.find((r) => r.portal === portal);
                if (!role) return null;
                setState((s) => ({ ...s, com_me: role.comKey }));
                if (!silent) notify(`এখন: ${portalOf(portal).bn}`);
                return portalOf(portal).to;
            },

            /**
             * Ask to delete the whole NK account (privacy page promise). Support deletes it within 30 days, except records
             * the law says we must keep (sales / tax). One open request per account. Returns the request or null.
             */
            acc_requestDelete: (accountId) => {
                const s0 = getState();
                const acc = (s0.acc_accounts || []).find((a) => a.id === accountId) || accountOfKey(s0, s0.com_me);
                if (!acc) return null;
                const open = (s0.acc_deleteRequests || []).find((r) => r.accountId === acc.id && r.status === 'pending');
                if (open) return open;
                const req = { id: nextId('DEL'), accountId: acc.id, phone: acc.phone, at: new Date().toISOString(), status: 'pending' };
                setState((s) => ({ ...s, acc_deleteRequests: [req, ...(s.acc_deleteRequests || [])] }));
                notify('মোছার অনুরোধ পাঠানো হয়েছে — ৩০ দিনের মধ্যে মোছা হবে', 'success');
                return req;
            },

            /** Changed my mind: cancel the open delete request (the account stays as it is). */
            acc_cancelDelete: (requestId) => {
                setState((s) => ({ ...s, acc_deleteRequests: (s.acc_deleteRequests || []).map((r) => (r.id === requestId && r.status === 'pending' ? { ...r, status: 'cancelled', cancelledAt: new Date().toISOString() } : r)) }));
                notify('মোছার অনুরোধ বাতিল — অ্যাকাউন্ট যেমন ছিল থাকবে');
            },
        };
        return acts;
    },
};

export { PORTALS };
