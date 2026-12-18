// Site-wide pick-lists (lib/pickLists.js): Admin's lists + each person's own additions (by their id) + Admin's decision
// to put an addition on everyone's list. One set of actions for every portal's dropdowns.

import { PICK_LISTS, adminListOf, normalizePick, ownListOf } from '../../lib/pickLists';

// number lists (days, ml…) stay in order
const sortIfNum = (key, xs) => (PICK_LISTS[key]?.type === 'number' ? [...xs].sort((a, b) => a - b) : xs);

export default {
    seed: () => ({
        pick_lists: {}, // { [listKey]: [values] } — empty = the defaults in lib/pickLists.js
        pick_custom: {
            // নমুনা: two doctors wrote the same complaint; one has her own "কখন"
            d2: { 'rx.cc': ['পায়ে পানি আসা'] },
            d3: { 'rx.cc': ['পায়ে পানি আসা'], 'rx.when': ['দুধের সাথে'] },
        },
        pick_decisions: {}, // { [listKey]: { [value]: 'rejected' } } — added ones simply join Admin's list
    }),
    actions: ({ setState, notify }) => {
        /** Someone added a value → theirs at once (kept by their id); Admin sees it in "ব্যবহারকারীদের যোগ করা". */
        const pick_addCustom = (userId, key, raw) => {
            const v = normalizePick(key, raw);
            if (v == null || !userId) return null;
            setState((s) => {
                if (adminListOf(s, key).includes(v)) return s;
                const mine = ownListOf(s, key, userId);
                if (mine.includes(v)) return s;
                return { ...s, pick_custom: { ...(s.pick_custom || {}), [userId]: { ...(s.pick_custom?.[userId] || {}), [key]: [...mine, v] } } };
            });
            return v;
        };
        return {
            pick_addCustom,
            /** old name (the Rx pad before the site-wide lists): doc_addRxCustom(doctorId, 'cc', text) */
            doc_addRxCustom: (doctorId, key, text) => pick_addCustom(doctorId, `rx.${key}`, text),

            /** Admin: replace one list (add / remove / reorder). Values the code needs (required) always stay. */
            adm_setPickList: (key, items, opts = {}) => {
                const def = PICK_LISTS[key];
                if (!def) return;
                const clean = sortIfNum(key, [...new Set([...(def.required || []), ...items.map((x) => normalizePick(key, x)).filter((x) => x != null)])]);
                setState((s) => ({ ...s, pick_lists: { ...(s.pick_lists || {}), [key]: clean } }));
                if (!opts.silent) notify(`${def.bn} — লিস্ট সেভ হয়েছে, সবাই পাবেন`);
            },

            /** Admin: someone's addition → everyone's list ('added'), or not ('rejected' — they keep their own copy). */
            adm_decidePick: (key, value, decision) => {
                setState((s) => {
                    const decisions = { ...(s.pick_decisions || {}), [key]: { ...(s.pick_decisions?.[key] || {}), [value]: decision } };
                    if (decision !== 'added') return { ...s, pick_decisions: decisions };
                    return { ...s, pick_decisions: decisions, pick_lists: { ...(s.pick_lists || {}), [key]: sortIfNum(key, [...new Set([...adminListOf(s, key), value])]) } };
                });
                notify(decision === 'added' ? 'সবার লিস্টে চালু হয়েছে' : 'সবার জন্য নয় — যিনি যোগ করেছেন শুধু তিনি দেখবেন');
            },
        };
    },
};
