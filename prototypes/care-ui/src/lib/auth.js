// Prototype stand-in for the core project's AuthContext (resources/js/backend/contexts/AuthContext.jsx).
// Core: `useAuth().user` comes from GET /user — { …, is_super_admin, permission_keys: [...] } (User::getPermissionKeys:
// user_roles → role_permissions → permissions.permission_key, only active roles / permissions).
// Here: the same `user` shape, built from whoever is signed in on the current portal (demo session / org member).
// REAL BUILD: delete this file and import useAuth from '@backend/contexts/AuthContext' — lib/useCan.js and every
// screen stay exactly the same. Rules: docs/cross/ui-by-permission.md.

import { useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore } from '../mock/store';
import { accessOf, staffOfSession } from '../mock/slices/session';
import { orgAccess, ORG_ROLES } from '../mock/slices/orgStaff';
import { permissionKeysFor } from './permissions';
import { planOf } from './planList';

/** Which portal the screen belongs to (the real app: one login per portal / workspace). */
const portalOf = (path) => (path.startsWith('/supplier') ? 'supplier' : path.startsWith('/pharmacy') ? 'pharmacy' : null);

export function userFor(st, portal) {
    if (portal === 'pharmacy') {
        const acc = accessOf(st);
        // a smaller plan paused this person (lib/seats.js) — their data stays, the owner can bring them back
        if (staffOfSession(st)?.status === 'paused') return { name: st.session?.userName, role: acc.role, is_super_admin: false, permission_keys: [], paused: true };
        return { name: st.session?.userName, role: acc.role, is_super_admin: false, permission_keys: permissionKeysFor('pharmacy', { role: acc.role, perms: acc.perms }) };
    }
    if (portal === 'supplier' && st.sup_ws === 'field') {
        // মাঠের খাতা: one person, no roles — the kind decides the keys
        return { name: st.field_ws?.name, role: 'field', is_super_admin: false, permission_keys: permissionKeysFor('supplier', { role: 'field' }) };
    }
    if (portal === 'supplier') {
        const acc = orgAccess(st, 'supplier');
        const custom = String(acc.role || '').startsWith('c_') ? (st.rl_custom?.supplier || []).find((r) => r.key === acc.role) : null;
        const base = custom ? custom.base : acc.role;
        const def = ORG_ROLES.supplier?.[base];
        // the org role's perms after the shop's own switches (orgAccess.can already applies them)
        const orgPerms = def?.perms === '*' ? '*' : ['finance', 'view_cost', 'demand', 'take_order', 'collect', 'dispatch', 'stock', 'messages', 'all_shops', 'team', 'route'].filter((p) => acc.can(p));
        // স্টার্টার plan = one person: staff logins pause (their data stays) — only the owner works
        if (planOf(st, 'supplier', st.sup_package || 'business')?.users === 1 && acc.role !== 'owner') return { name: acc.member?.name, role: acc.role, is_super_admin: false, permission_keys: [], paused: true };
        return { name: acc.member?.name, role: acc.role, is_super_admin: false, permission_keys: permissionKeysFor('supplier', { role: acc.role, orgPerms, base }) };
    }
    return { is_super_admin: false, permission_keys: ['*'] };
}

export function useAuth() {
    const st = useStore();
    const { pathname } = useLocation();
    const portal = portalOf(pathname);
    const user = useMemo(() => userFor(st, portal), [st, portal]);
    return { user, loading: false };
}
