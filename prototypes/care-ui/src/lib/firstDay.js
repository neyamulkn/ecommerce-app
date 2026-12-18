// "প্রথম দিনের কাজ" — a new patient's first home (owner 2026-11-26). Before the first prescription there is nothing to
// remind, so the home is three jobs instead of empty cards: ① the prescription (photo, or the doctor's code) ② family
// (optional) ③ meal / sleep times. The first prescription ends it — the normal home (today's medicines) takes over.
//
// REAL RULE (server too — GET /patient/home → first_day): show while the account's own patient has no prescription,
// no paper upload and no own medicine. Steps: family = a member added or "দরকার নেই"; routine = pat routine answered.
//
// DEMO ONLY (drop with the API): every account reads the demo patient's data (Nasrin, pt3), so a NEW account is found by
// its join time (acc.createdAt — seeded accounts have none) and "has a prescription" = an upload made after joining.

import { accountOfKey } from './account';

const SEED_KEY = 'pt:pt3'; // the demo patient's own community key (demo only)

/** { show, accountId, name, steps: [{ key, done }] } for the logged-in patient account. */
export function firstDayOf(st) {
    const acc = accountOfKey(st, st.com_me);
    // demo: only an account opened on this device (createdAt) that is a patient and not the demo patient
    if (!acc || !acc.createdAt || st.com_me === SEED_KEY || !acc.roles.some((r) => r.portal === 'patient')) return { show: false };
    const since = acc.createdAt;
    const hasRx =
        (st.pat_uploads || []).some((u) => String(u.at) >= since) || // demo: a photo after joining = "has a prescription"
        (st.pat_myMeds || []).some((m) => String(m.createdAt || '') >= since);
    const marks = st.pat_firstDay?.[acc.id] || {};
    return {
        show: !hasRx,
        accountId: acc.id,
        name: acc.name,
        steps: [
            { key: 'rx', done: hasRx },
            { key: 'family', done: !!marks.family || (st.patients || []).some((p) => String(p.addedAt || '') >= since) },
            { key: 'routine', done: !!st.pat_timePrefs?.__routine },
        ],
    };
}
