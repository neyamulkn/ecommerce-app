import { planIdsOf, planOf, planRankOf } from '../../lib/planList';
// One staff + role model for every business portal that is not the pharmacy (pharmacy keeps its own richer engine,
// session.js / accessOf — same idea): ORGANISATION → MEMBER (own phone + OTP) → ROLE → permissions + data scope.
//   · roles are ready-made (no big matrix to fill); the owner may switch a few sensitive permissions per role
//   · menus hide what a role does not use; pages hide money a role must not see
//   · some actions never move to staff: only a doctor writes a prescription, only a pathologist signs a report
// Prototype: `org_active[org]` = who is "logged in" (demo switcher in the profile sheet).

export const ORG_ROLES = {
    supplier: {
        owner: { bn: 'মালিক', en: 'Owner', duty: 'সব কিছু', perms: '*', scope: 'all' },
        office: { bn: 'অফিস / হিসাব', en: 'Office / accounts', duty: 'অর্ডার, স্টক, হিসাব, কোম্পানি', perms: ['finance', 'view_cost', 'demand', 'take_order', 'collect', 'dispatch', 'stock', 'messages', 'all_shops'], scope: 'all' },
        manager: { bn: 'এলাকা ম্যানেজার', en: 'Area manager', duty: 'টিম, টার্গেট, এলাকার দোকান', perms: ['demand', 'take_order', 'collect', 'dispatch', 'messages', 'team', 'all_shops'], scope: 'all' },
        mr: { bn: 'MR / সেলস', en: 'MR / sales', duty: 'নিজের এলাকার দোকান — অর্ডার, টাকা তোলা, নিজের টার্গেট', perms: ['demand', 'take_order', 'collect', 'messages'], scope: 'territory' },
        delivery: { bn: 'ডেলিভারি', en: 'Delivery', duty: 'নিজের রুট — মাল দেওয়া আর টাকা নেওয়া', perms: ['collect', 'route'], scope: 'route' },
        godown: { bn: 'গুদাম', en: 'Godown', duty: 'মাল তোলা, প্যাক, পাঠানো', perms: ['stock', 'dispatch'], scope: 'all' },
    },
    doctor: {
        owner: { bn: 'ডাক্তার', en: 'Doctor', duty: 'সব — প্রেসক্রিপশন শুধু ডাক্তার', perms: '*', scope: 'all' },
        reception: { bn: 'রিসেপশন / সহকারী', en: 'Reception / assistant', duty: 'সিরিয়াল, অ্যাপয়েন্টমেন্ট, ফি নেওয়া, ফলো-আপ', perms: ['queue', 'schedule', 'fees', 'followups'], scope: 'all' },
        nurse: { bn: 'নার্স / সহকারী', en: 'Nurse / assistant', duty: 'রোগীর মাপ (প্রেশার, সুগার…), সিরিয়াল আর চলমান চিকিৎসার মেসেজ (দরকারে ডাক্তারকে পাঠান)', perms: ['queue', 'vitals', 'followups', 'journey'], scope: 'all' },
    },
    facility: {
        owner: { bn: 'মালিক / ম্যানেজার', en: 'Owner / manager', duty: 'সব কিছু', perms: '*', scope: 'all' },
        reception: { bn: 'রিসেপশন', en: 'Reception', duty: 'বুকিং গ্রহণ, টাকা নেওয়া, রোগীকে জানানো', perms: ['accept', 'money'], scope: 'all' },
        technologist: { bn: 'টেকনোলজিস্ট', en: 'Technologist', duty: 'নমুনা নেওয়া, ল্যাবে পাঠানো, রেজাল্ট লেখা', perms: ['sample'], scope: 'all' },
        pathologist: { bn: 'প্যাথলজিস্ট / ডাক্তার', en: 'Pathologist / doctor', duty: 'রিপোর্ট যাচাই ও সই — শুধু তিনি', perms: ['sample', 'sign_report'], scope: 'all' },
        driver: { bn: 'ড্রাইভার', en: 'Driver', duty: 'অ্যাম্বুলেন্স কল', perms: ['calls'], scope: 'all' },
    },
};

/** Never given to another role, whatever the owner toggles. */
export const LOCKED_PERMS = { doctor: ['rx'], facility: ['sign_report'] };
const LOCKED_TO = { rx: ['owner'], sign_report: ['owner', 'pathologist'] };

/** Sensitive permissions the owner can switch per role (everything else follows the role). */
export const TOGGLABLE = {
    supplier: [['view_cost', 'কেনা দাম ও লাভ দেখা'], ['finance', 'হিসাব ও টাকার পাতা'], ['all_shops', 'সব দোকান (নিজের এলাকার বাইরে)'], ['dispatch', 'মাল পাঠানো']],
    doctor: [['fees', 'ফি নেওয়া / আয় দেখা'], ['schedule', 'সময়সূচি বদলানো'], ['history', 'রোগীর পুরো ইতিহাস দেখা'], ['journey', 'চলমান চিকিৎসার মেসেজ দেখা ও উত্তর দেওয়া']],
    facility: [['money', 'টাকা নেওয়া ও হিসাব'], ['accept', 'বুকিং গ্রহণ']],
};

const seedMembers = () => ({
    supplier: [
        { id: 'sm1', name: 'Mokhlesur Rahman', phone: '01712-345678', role: 'owner', active: true },
        { id: 'sm2', name: 'Shirin Akter', phone: '01712-345679', role: 'office', active: true },
        { id: 'sm3', name: 'Sohel Rana', phone: '01713-111222', role: 'mr', active: true, outlets: ['o1', 'o2', 'o5'] },
        { id: 'sm4', name: 'Kamrul Islam', phone: '01713-333444', role: 'mr', active: true, outlets: ['o3', 'o4', 'o6'] },
        { id: 'sm5', name: 'Arif Hossain', phone: '01713-555666', role: 'manager', active: true },
        { id: 'sm6', name: 'Jamal Uddin', phone: '01714-777888', role: 'delivery', active: true },
        { id: 'sm7', name: 'Babul Mia', phone: '01714-999000', role: 'godown', active: true },
    ],
    doctor: [
        { id: 'dm1', name: 'Dr. Mahmudul Hasan', phone: '01711-000001', role: 'owner', active: true },
        { id: 'dm2', name: 'Rina Begum', phone: '01711-000002', role: 'reception', active: true },
        { id: 'dm3', name: 'Salma Khatun', phone: '01711-000003', role: 'nurse', active: true },
    ],
    facility: [
        { id: 'fm1', name: 'Kamal Hossain', phone: '01811-500001', role: 'owner', active: true },
        { id: 'fm2', name: 'Nasrin Sultana', phone: '01811-500002', role: 'reception', active: true },
        { id: 'fm3', name: 'Rafiq (Lab Tech)', phone: '01811-500003', role: 'technologist', active: true },
        { id: 'fm4', name: 'Dr. Farhana Haque', phone: '01811-500004', role: 'pathologist', active: true },
        { id: 'fm5', name: 'Hanif (ড্রাইভার)', phone: '01811-500005', role: 'driver', active: true },
    ],
});

/**
 * Access for the signed-in member of an organisation portal → shape AppShell understands
 * ({ role, can, plan, addons, perms }) plus member, roleBn, roleEn, scope, isOwner.
 * roleBn stays Bangla; roleEn = English (a custom role keeps the name its owner typed).
 */
export function orgAccess(st, org) {
    const members = st.org_members?.[org] || [];
    const me = members.find((m) => m.id === st.org_active?.[org] && m.active) || members.find((m) => m.role === 'owner') || members[0] || { role: 'owner' };
    // custom role (slices/roles.js): menus & scope follow its base role, permissions its own switches; locked jobs never
    const custom = String(me.role || '').startsWith('c_') ? (st.rl_custom?.[org] || []).find((r) => r.key === me.role) : null;
    const def = ORG_ROLES[org]?.[custom ? custom.base : me.role] || ORG_ROLES[org]?.owner;
    const over = custom ? custom.perms || {} : st.org_perms?.[org]?.[me.role] || {};
    const can = (perm) => {
        if (LOCKED_TO[perm] && (LOCKED_PERMS[org] || []).includes(perm)) return LOCKED_TO[perm].includes(me.role);
        if (def?.perms === '*') return true;
        if (perm in over) return !!over[perm];
        return (def?.perms || []).includes(perm);
    };
    return {
        org, member: me, role: me.role, roleBn: custom?.bn || def?.bn, roleEn: custom?.bn || def?.en || def?.bn, scope: def?.scope, isOwner: me.role === 'owner', can,
        // AppShell plan gating does not apply here (portal plans are labels) — always "enterprise", no add-on locks.
        plan: 'enterprise', addons: [], perms: over,
    };
}

/** Supplier data scope: which shops this member works with (owner/office/manager: all). */
export function shopsInScope(st, acc) {
    const all = st.supplierOutletBook || [];
    if (!acc || acc.scope !== 'territory' || acc.can('all_shops')) return all;
    const mine = acc.member.outlets || [];
    return all.filter((o) => mine.includes(o.id));
}

export default {
    seed: () => ({ org_members: seedMembers(), org_active: { supplier: 'sm1', doctor: 'dm1', facility: 'fm1' }, org_perms: {} }),

    actions: ({ setState, getState, notify }) => ({
        /** Demo: who is signed in on this portal (the real app: each person's own phone + OTP). */
        org_switch: (org, memberId) => {
            setState((s) => ({ ...s, org_active: { ...s.org_active, [org]: memberId } }));
            const m = getState().org_members[org].find((x) => x.id === memberId);
            notify(`${m?.name} (${ORG_ROLES[org][m?.role]?.bn}) হিসেবে দেখছেন`);
        },
        org_addMember: (org, { name, phone, role, outlets }) => {
            const id = `${org[0]}m${Date.now() % 100000}`;
            // A one-person supplier that adds staff is a team now → full menu (roles keep each person's menu short).
            // a one-person plan that adds staff → the next plan up (Admin's list)
            const s0 = getState();
            const ids = planIdsOf(s0, 'supplier');
            const toTeam = org === 'supplier' && planOf(s0, 'supplier', s0.sup_package || 'business')?.users === 1 && ids[planRankOf(s0, 'supplier', s0.sup_package) + 1];
            setState((s) => ({ ...s, ...(org === 'supplier' ? { sup_solo: false, ...(toTeam ? { sup_package: toTeam } : {}) } : {}), org_members: { ...s.org_members, [org]: [...(s.org_members[org] || []), { id, name, phone, role, active: true, ...(outlets ? { outlets } : {}) }] } }));
            notify(toTeam ? `${name}-কে আমন্ত্রণ গেছে · স্টাফ যোগ হলো, তাই প্ল্যান এখন “${planOf(s0, 'supplier', toTeam)?.name}” (৩০ দিন ফ্রি ট্রায়াল)` : `${name}-কে আমন্ত্রণ SMS গেছে — নিজের ফোনে OTP দিয়ে ঢুকবেন`);
            return id;
        },
        org_updateMember: (org, id, patch) => setState((s) => ({ ...s, org_members: { ...s.org_members, [org]: s.org_members[org].map((m) => (m.id === id ? { ...m, ...patch } : m)) } })),
        /** Save every switch of a built-in role at once (RolesManager editor). */
        org_setRolePerms: (org, role, perms) =>
            setState((s) => ({ ...s, org_perms: { ...s.org_perms, [org]: { ...(s.org_perms?.[org] || {}), [role]: { ...perms } } } })),
        org_togglePerm: (org, role, perm, on) =>
            setState((s) => ({ ...s, org_perms: { ...s.org_perms, [org]: { ...(s.org_perms?.[org] || {}), [role]: { ...(s.org_perms?.[org]?.[role] || {}), [perm]: on } } } })),
    }),
};
