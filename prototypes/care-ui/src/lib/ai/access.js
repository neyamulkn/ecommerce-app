// Who the AI may read for a patient = what the asking person may see (docs/backend/ai-agent.md §১০.৫).
// Patient app: the patient's own record. Pharmacy / doctor: only their own AI talks + cases they opened, booked,
// treat or were shown (care_case_shares) — never the patient's private app chats. Real build: the same check runs
// on the server before the context is built (ContextBuilder), and every read goes to the audit log.

import { caseVisibleTo } from '../../mock/slices/pharmacyCare';

/** viewer = the portal's AI settings (lib/ai/portals.js): { key, by, caseBy }. */
export function canSeeTalk(s, viewer) {
    if (!viewer || viewer.key === 'patient') return true;
    return s.by === viewer.by;
}

export function canSeeCase(st, c, viewer) {
    if (!viewer || viewer.key === 'patient') return true;
    const me = viewer.caseBy;
    if (viewer.key === 'pharmacy') return caseVisibleTo(c, me);
    if (viewer.key === 'doctor') {
        if (c.openedBy === me || c.doctorId === me || (c.sharedWith || []).includes(me)) return true;
        return (st.appointments || []).some((a) => a.doctorId === me && a.caseId === c.id);
    }
    return false;
}
