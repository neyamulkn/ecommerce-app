// Profile answers (lib/profile.js): which choice sections an owner hides from whom, and the services they picked.
//   prof_vis:      { [ownerKey]: { [section]: { [audience]: true|false } } } — the owner's choice; missing = the
//                  section's default (lib/profile.js `off`). (prof_hide = an older saved shape, still read.)
//   prof_services: { [ownerKey]: [service, …] }                    — from Admin's list (+ the owner's own words)
// Real build: profile_visibility / profile_services (lib/profile.js header).

export default {
    seed: () => ({
        prof_vis: {},
        prof_hide: {},
        // demo: the own shop and one market supplier already offer a few things
        prof_services: {
            'pharmacy:shifa': ['প্রেশার মাপা', 'সুগার মাপা', 'বিকাশ / নগদে টাকা নেয়'],
            'doctor:d1': ['ডায়াবেটিস ফলো-আপ', 'প্রেশারের নিয়মিত চেক-আপ', 'দ্বিতীয় মতামত'],
            'supplier:01713202020': ['মেয়াদ শেষের মাল ফেরত নেয়', 'স্কিম / অফার দেয়'], // Tasnim Pharma Distribution
        },
    }),
    actions: ({ setState, notify }) => ({
        /** Show / hide one choice section for one audience. */
        prof_toggle: (ownerKey, section, audience, show) =>
            setState((s) => {
                const mine = s.prof_vis?.[ownerKey] || {};
                const hide = s.prof_hide?.[ownerKey]?.[section];
                return {
                    ...s,
                    prof_vis: { ...(s.prof_vis || {}), [ownerKey]: { ...mine, [section]: { ...(mine[section] || {}), [audience]: !!show } } },
                    // drop the older shape for this section so it can't contradict the new answer
                    ...(hide ? { prof_hide: { ...s.prof_hide, [ownerKey]: { ...s.prof_hide[ownerKey], [section]: hide.filter((a) => a !== audience) } } } : {}),
                };
            }),
        // saved on every change (the studio says so) — no toast per chip
        prof_setServices: (ownerKey, list) => setState((s) => ({ ...s, prof_services: { ...(s.prof_services || {}), [ownerKey]: [...new Set(list)] } })),
    }),
};
