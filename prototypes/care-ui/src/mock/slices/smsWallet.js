// Slice: SMS wallets (lib/smsWallet.js has the rules; metering happens in store.jsx on every write).
//   sms_wallets { payer: { bought } }   bought SMS left — never expire (plan SMS are counted from the log each month)
//   sms_alerted { 'payer:YYYY-MM': iso } the 80% / empty alert was shown once this month

import { SMS_RATE, walletOf } from '../../lib/smsWallet';

const now = () => new Date().toISOString();

export default {
    seed: () => ({
        // নমুনা: Shifa has 412 bought SMS left; the doctor has none (only the plan's monthly SMS)
        sms_wallets: { 'ph:shifa': { bought: 412 }, 'doc:d1': { bought: 0 } },
        sms_alerted: {},
    }),

    actions: ({ setState, getState, notify, nextId }) => ({
        /**
         * Buy a pack — only from the owner's own tap, paid by bKash (real build: bKash checkout, credited on the callback).
         * Adds to the never-expiring bought balance + a paid invoice for Admin's books.
         */
        sms_buyPack: (payer, qty) => {
            const rate = (getState().adm_addons || []).find((a) => a.id === 'sms')?.price || SMS_RATE;
            const amount = Math.round(qty * rate);
            setState((s) => {
                const org = payer === 'ph:shifa' ? 'Shifa Pharmacy' : (s.doctors || []).find((d) => `doc:${d.id}` === payer)?.name || payer;
                return {
                    ...s,
                    sms_wallets: { ...(s.sms_wallets || {}), [payer]: { ...(s.sms_wallets?.[payer] || {}), bought: (s.sms_wallets?.[payer]?.bought || 0) + qty } },
                    adm_invoices: [{ id: nextId('SINV'), orgId: payer === 'ph:shifa' ? 'ph1' : payer, org, item: `SMS ${qty.toLocaleString('en-US').replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])}টা`, amount, status: 'paid', method: 'bKash', date: now().slice(0, 10), paidAt: now() }, ...(s.adm_invoices || [])],
                };
            });
            notify(`${qty.toLocaleString('en-US').replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])}টা SMS যোগ হয়েছে — ৳${amount} bKash। কেনা SMS-এর মেয়াদ শেষ হয় না।`, 'success');
        },
        /** The desk phoned someone an urgent SMS could not reach (SMS শেষ). */
        sms_markCalled: (rowId) => setState((s) => ({ ...s, sales_smsLog: (s.sales_smsLog || []).map((r) => (r.id === rowId ? { ...r, calledAt: now() } : r)) })),
        /** Blocked routine messages (বাকির রিমাইন্ডার …) go again after a pack is bought — one tap, still metered. */
        sms_retryBlocked: (payer) => {
            const s0 = getState();
            const w = walletOf(s0, payer);
            const rows = (s0.sales_smsLog || []).filter((r) => r.status === 'blocked' && !r.calledAt && !r.retried && new Date(r.at).toDateString() === new Date().toDateString()).slice(0, w.left);
            if (!rows.length) return notify('আজ আটকে থাকা কোনো SMS নেই', 'info');
            setState((s) => ({
                ...s,
                sales_smsLog: [...rows.map((r) => ({ id: nextId('SMS'), at: now(), to: r.to, phone: r.phone, kind: r.kind, text: r.text, ref: r.ref, payer })), ...s.sales_smsLog.map((r) => (rows.some((x) => x.id === r.id) ? { ...r, retried: true } : r))],
            }));
            notify(`আটকে থাকা ${String(rows.length).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])}টা SMS আবার পাঠানো হলো`, 'success');
        },
        sms_markAlerted: (key) => setState((s) => ({ ...s, sms_alerted: { ...(s.sms_alerted || {}), [key]: now() } })),
    }),
};
