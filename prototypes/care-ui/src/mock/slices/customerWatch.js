// আসা কমেছে — regular customers who stopped or slowed down. Today the shop only notices when someone says "অনেকদিন
// দেখিনি"; by then the customer buys at the next shop. Here the app reads visits and lists them with one tap to call.
//
// Own keys (prefix cw_):
//   cw_visits [{ customerId, at, amount, meds: [medicineId], lines: [{ medicineId, qty, unit }], demo }] — older visits
//            (bills) before the app (sample "নমুনা"); lines = what was bought, read by the customer page's ওষুধ tab;
//            new visits are the bills themselves (sales.customerId), never copied here.
//   cw_marks  { [customerId]: { status: 'called' | 'later' | 'other_shop' | 'moved' | 'no_need', at, note? } }
//            called / later hide the person for 14 / 30 days; the other three take them off until they buy again.
// Calculation: portals/pharmacy/auto/comingLess.js. Real build: customer_visit_stats nightly + `customer_watch_marks`.

const ago = (d, h = 18) => {
    const x = new Date();
    x.setDate(x.getDate() - d);
    x.setHours(h, 15, 0, 0);
    return x.toISOString();
};
/**
 * A visit every `gap` days from `first` days ago until `last` days ago. plan = what they buy: [medicineId, qty, unit,
 * nth] — nth 2 = every 2nd visit (a regular BP strip every visit, Napa now and then). meds = the ids bought that day.
 */
const every = (customerId, gap, first, last, amount, plan) => {
    const out = [];
    for (let d = first, i = 0; d >= last; d -= gap, i++) {
        const lines = plan.filter(([, , , nth = 1]) => i % nth === 0).map(([medicineId, qty, unit]) => ({ medicineId, qty, unit }));
        out.push({ customerId, at: ago(Math.round(d), 17 + (i % 4)), amount: Math.round(amount * (0.85 + ((i * 37) % 30) / 100)), meds: lines.map((l) => l.medicineId), lines, demo: true });
    }
    return out;
};

export default {
    seed: () => ({
        cw_visits: [
            ...every(1, 7, 175, 3, 640, [[3, 2, 'Strip'], [9, 4, 'Strip'], [1, 1, 'Strip', 3], [10, 2, 'Strip', 4]]), // Abdul Karim — every week, still coming
            ...every(2, 30, 170, 6, 1450, [[11, 2, 'Strip'], [6, 1, 'Strip'], [12, 1, 'Bottle', 2]]), // Rokeya Begum — monthly, on time
            ...every(3, 10, 178, 38, 980, [[3, 2, 'Strip'], [4, 1, 'Strip', 2], [16, 1, 'Strip']]), // Md. Selim — every ~10 days, last 38 days ago → stopped (and has বাকি)
            ...every(4, 14, 176, 33, 760, [[6, 1, 'Strip'], [7, 1, 'Strip']]), // Nasrin Akter — every 2 weeks, last 33 days ago → slowed
            ...every(5, 6, 170, 60, 520, [[1, 2, 'Strip'], [9, 3, 'Strip']]), // Jamal Uddin — every 6 days …
            ...every(5, 20, 41, 19, 300, [[1, 1, 'Strip']]), // … then every ~3 weeks: coming less
        ],
        cw_marks: {},
    }),
    actions: ({ setState, notify }) => ({
        cw_mark: (customerId, status, note) => {
            setState((s) => ({ ...s, cw_marks: { ...(s.cw_marks || {}), [customerId]: { status, at: new Date().toISOString(), ...(note ? { note } : {}) } } }));
            const msg = { called: 'লেখা হলো — ১৪ দিন পরে আবার দেখাবে, না এলে', later: '৩০ দিন পরে আবার দেখাবে', other_shop: 'লিস্ট থেকে সরানো হলো — আবার কিনলে নিজে ফিরবে', moved: 'লিস্ট থেকে সরানো হলো', no_need: 'লিস্ট থেকে সরানো হলো' };
            notify(msg[status] || 'লেখা হলো');
        },
        cw_unmark: (customerId) =>
            setState((s) => {
                const m = { ...(s.cw_marks || {}) };
                delete m[customerId];
                return { ...s, cw_marks: m };
            }),
    }),
};
