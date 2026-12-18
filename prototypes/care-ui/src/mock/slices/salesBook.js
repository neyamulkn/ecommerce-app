// বিক্রির হিসাব — company monthly targets ("Square বলেছে মাসে ৫০ হাজার
// বেচলে ২% দেবে"). The numbers themselves are never stored — they are always read from the sales (portals/pharmacy/salesBookCalc.js).
//
// Own keys (prefix sb_):
//   (sb_views — saved looks — removed 2026-11-24: the filter buttons already say what is picked; a company is one tap away)
//   sb_targets [{ id, company, amount, reward, at }] — the SR / company purchase slab, every month; progress = this month's PURCHASES of that company (memos), not sales (owner 2026-11-24)
//   sb_seen    { [targetId|'night']: 'YYYY-MM-DD' } — which reminder was already shown (no repeat on every page open)
// Real build: GET/POST /api/v1/pharmacy/company-targets; night summary = scheduled job after closing time.

const at = (d) => {
    const x = new Date();
    x.setDate(x.getDate() + d);
    return x.toISOString();
};

export default {
    seed: () => ({
        sb_targets: [
            { id: 'ST-1', company: 'Square', amount: 24000, reward: 'মাস শেষে ২% ছাড় / ফ্রি মাল', at: at(-20), demo: true },
            { id: 'ST-2', company: 'Beximco', amount: 120000, reward: 'বছর শেষে ট্রিপ পয়েন্ট', at: at(-20), demo: true },
        ],
        sb_seen: {},
    }),
    actions: ({ setState, notify, nextId }) => ({
        sb_setTarget: (t) => {
            setState((s) => {
                const list = s.sb_targets || [];
                const old = list.find((x) => x.company === t.company);
                const row = { ...(old || { id: nextId('ST'), at: new Date().toISOString() }), ...t, demo: false };
                return { ...s, sb_targets: old ? list.map((x) => (x.id === old.id ? row : x)) : [row, ...list] };
            });
            notify(`${t.company}-এর মাসিক টার্গেট রাখা হলো — কতদূর হলো নিজে থেকে দেখাবে`);
        },
        sb_dropTarget: (id) => setState((s) => ({ ...s, sb_targets: (s.sb_targets || []).filter((x) => x.id !== id) })),
        sb_markSeen: (key) => setState((s) => ({ ...s, sb_seen: { ...(s.sb_seen || {}), [key]: new Date().toISOString().slice(0, 10) } })),
    }),
};
