// Roles shared by every portal: custom roles ("নিজের বানানো রোল") + the admin portal's own staff.
//
// State
//   rl_custom   { pharmacy|doctor|supplier|facility|admin: [{ key: 'c_…', bn, base, perms: { key: bool }, at, by }] }
//               base = the built-in role it started from — menus / data scope follow the base role,
//               permissions follow `perms` (lib/permCatalog.js keys).
//   adm_team    admin portal staff [{ id, name, phone, email, role, active }]
//   adm_rolePerms  { [admin built-in role]: { key: bool } } — owner's changes to admin built-in roles
// Real build: roles + role_has_permissions per organisation (Spatie, team = organization_id); see backend/changes-2026-11-15.md §12.

const now = () => new Date().toISOString();

export default {
    seed: () => ({
        rl_custom: { pharmacy: [], doctor: [], supplier: [], facility: [], admin: [] },
        adm_team: [
            { id: 'ad1', name: 'NK Admin', phone: '01700-000001', email: 'admin@nkpharmix.com', role: 'super', active: true },
            { id: 'ad2', name: 'Tania Rahman', phone: '01700-000002', email: 'tania@nkpharmix.com', role: 'verifier', active: true },
            { id: 'ad3', name: 'Rasel Ahmed', phone: '01700-000003', email: 'rasel@nkpharmix.com', role: 'support', active: true },
        ],
        adm_rolePerms: {},
    }),
    actions: ({ setState, notify, nextId }) => ({
        /** Create (no key) or update a custom role. Returns its key. */
        rl_saveRole: (portal, { key, bn, base, perms }) => {
            const k = key || `c_${nextId('R').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
            setState((s) => {
                const list = s.rl_custom?.[portal] || [];
                const row = { key: k, bn: bn.trim(), base, perms, at: now(), by: s.session?.userName || 'মালিক' };
                const next = list.some((r) => r.key === k) ? list.map((r) => (r.key === k ? { ...r, ...row } : r)) : [...list, row];
                return { ...s, rl_custom: { ...(s.rl_custom || {}), [portal]: next } };
            });
            notify(key ? `“${bn}” রোল সেভ হলো` : `নতুন রোল “${bn}” তৈরি হলো`);
            return k;
        },
        rl_deleteRole: (portal, key) => {
            setState((s) => ({ ...s, rl_custom: { ...(s.rl_custom || {}), [portal]: (s.rl_custom?.[portal] || []).filter((r) => r.key !== key) } }));
            notify('রোল মুছে ফেলা হলো');
        },
        adm_setRolePerms: (role, perms) => setState((s) => ({ ...s, adm_rolePerms: { ...(s.adm_rolePerms || {}), [role]: perms } })),
        adm_addMember: ({ name, phone, email, role }) => {
            const id = nextId('AD');
            setState((s) => ({ ...s, adm_team: [...(s.adm_team || []), { id, name, phone, email, role, active: true }] }));
            notify(`${name} যোগ হলো — লগইনের লিংক SMS-এ গেছে`);
            return id;
        },
        adm_updateMember: (id, patch) => setState((s) => ({ ...s, adm_team: (s.adm_team || []).map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
    }),
};
