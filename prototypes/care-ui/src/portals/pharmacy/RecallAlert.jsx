// Pharmacy side of a batch recall: shown on top of the Dashboard and the Stock page for every role.
// The batch already stopped selling (POS / stock skip it); one tap "ফেরত দিন" = normal purchase return to the
// supplier (credit note on both books) and the supplier sees "ফেরত এসেছে".
import { ShieldAlert } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card } from '../../ui/kit';
import { fmtQty } from '../../lib/format';
import { openRecallsForPharmacy } from '../../mock/slices/supplierOps';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { supplierUser } from '../../mock/trade';

export default function RecallAlert() {
    const s = useStore();
    const list = openRecallsForPharmacy(s);
    if (!list.length) return null;
    const giveBack = (r) => {
        for (const b of s.batches.filter((x) => x.hold === r.id && x.qty > 0)) {
            s.stk_purchaseReturn({ batchId: b.id, baseQty: b.qty, reason: `রিকল ${r.id} — ${r.reason}`, supplierId: supplierUser });
        }
        s.sup_recallReturned(r.id, OUR_OUTLET);
    };
    return (
        <div className="space-y-2">
            {list.map((r) => {
                const m = s.medicineById(r.medicineId);
                const held = s.batches.filter((b) => b.hold === r.id).reduce((a, b) => a + b.qty, 0);
                // Who already took this batch home: sale movements of this batch → their bills → the customer's phone
                // (or the patient phone written in the dispensing register). Paper can never answer this.
                const invoices = new Set((s.movements || []).filter((mv) => mv.type === 'Sale' && mv.medicineId === r.medicineId && mv.batch === r.batch).map((mv) => mv.ref));
                const buyers = [];
                (s.sales || []).filter((x) => invoices.has(x.id) && !x.voided).forEach((x) => {
                    const c = (s.customers || []).find((y) => y.id === x.customerId && y.id !== 0);
                    const reg = (s.reg_dispensing || []).find((d) => d.invoiceId === x.id && d.patientPhone);
                    const phone = c?.phone || reg?.patientPhone;
                    if (phone && !buyers.some((b) => b.phone === phone)) buyers.push({ name: c?.name || reg?.patientName || 'কাস্টমার', phone, at: x.at });
                });
                const told = (s.sales_smsLog || []).some((x) => x.kind === 'recall' && x.ref === r.id);
                return (
                    <Card key={r.id} className="border-rose-300 bg-rose-50 p-4 text-rose-950">
                        <div className="flex items-start gap-3">
                            <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-700" />
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold">রিকল: {m?.brand} — ব্যাচ {r.batch}</div>
                                <div className="text-sm">
                                    {r.reason} · {s.sup_profile?.name}। {held ? <>আপনার কাছে <b>{fmtQty(held, m.pack)}</b> — বিক্রি নিজে থেকে বন্ধ করা হয়েছে।</> : 'আপনার স্টকে এই ব্যাচ নেই।'}
                                </div>
                            </div>
                        </div>
                        {buyers.length > 0 && (
                            <div className="mt-3 rounded-xl bg-white/70 p-3 text-sm ring-1 ring-rose-200">
                                <div className="font-medium">এই ব্যাচ যাঁরা কিনেছেন — {buyers.length} জন</div>
                                <div className="text-xs text-rose-900/80">{buyers.slice(0, 4).map((b) => `${b.name} (${b.phone})`).join(', ')}{buyers.length > 4 ? ` +${buyers.length - 4}` : ''}</div>
                                <Button
                                    variant={told ? 'outline' : 'danger'}
                                    className="mt-2 w-full"
                                    disabled={told}
                                    onClick={() => {
                                        const text = `${s.stk_settings?.profile?.name || 'Shifa Pharmacy'}: আপনার কেনা ${m?.brand} (ব্যাচ ${r.batch}) কোম্পানি ফেরত নিচ্ছে — আর খাবেন না। দোকানে আনুন, বদলে দেব / টাকা ফেরত।`;
                                        buyers.forEach((b) => s.sales_sendSms({ to: b.name, phone: b.phone, kind: 'recall', text, ref: r.id }, { silent: true }));
                                        s.notify(`${buyers.length} জন কাস্টমারকে SMS গেছে — খাওয়া বন্ধ করে দোকানে আনতে বলা হয়েছে`);
                                    }}
                                >
                                    {told ? '✓ সবাইকে SMS গেছে' : `সবাইকে SMS: "খাবেন না, দোকানে আনুন"`}
                                </Button>
                            </div>
                        )}
                        <Button className="mt-3 w-full" onClick={() => giveBack(r)}>
                            {held ? 'সাপ্লায়ারকে ফেরত দিন (দেনা থেকে কাটবে)' : 'বুঝেছি — আমার কাছে নেই'}
                        </Button>
                    </Card>
                );
            })}
        </div>
    );
}
