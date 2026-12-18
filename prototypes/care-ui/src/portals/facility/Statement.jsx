// Pharmacy statement — fixed booking fee owed to each partner pharmacy this month (count × fee). Never a % of the tests.
import { Store, CheckCircle2, Receipt } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Card, EmptyState, PageHeader } from '../../ui/kit';
import { HowItWorks, MoneySplit } from '../../ui/Motion';
import { digits, taka } from '../../lib/format';
import { facilityById } from '../../lib/facilities';
import { labBookings } from './Bookings';

const SPLIT_TONES = ['brand', 'emerald', 'amber', 'sky', 'violet'];

export default function Statement() {
    const st = useStore();
    const fac = facilityById(st, st.fc_current);
    const m0 = new Date();
    m0.setDate(1);
    m0.setHours(0, 0, 0, 0);
    const rows = labBookings(st, fac?.id).filter((b) => b.bookedBy && b.status !== 'cancelled' && b.at >= m0.toISOString());
    const byPh = Object.values(
        rows.reduce((acc, b) => {
            acc[b.bookedBy] ||= { id: b.bookedBy, n: 0, ready: 0 };
            acc[b.bookedBy].n++;
            if (b.status === 'ready') acc[b.bookedBy].ready++;
            return acc;
        }, {}),
    );
    const name = (id) => (id === 'shifa' ? 'Shifa Pharmacy' : st.networkPharmacies.find((p) => p.id === id)?.name || id);
    const fee = fac?.pharmacyFee || 0;
    const total = byPh.reduce((a, x) => a + x.ready * fee, 0);
    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader title="ফার্মেসির হিসাব" en="Pharmacy statement" subtitle={`প্রতি শেষ হওয়া বুকিংয়ে নির্দিষ্ট ${taka(fee)} — রোগীর দামের সাথে যোগ হয় না`} />
            <HowItWorks
                id="facility-statement"
                steps={[
                    { icon: Store, t: 'ফার্মেসি বুক করে' },
                    { icon: CheckCircle2, t: 'বুকিং শেষ' },
                    { icon: Receipt, t: 'মাস শেষে ফি' },
                ]}
                note={`প্রতি শেষ হওয়া বুকিংয়ে ${taka(fee)} — পরীক্ষার দামের % নয়; বাতিল বুকিংয়ে ফি নেই`}
            />
            {!byPh.length ? (
                <EmptyState title="এ মাসে ফার্মেসি থেকে বুকিং নেই" text="পার্টনার ফার্মেসির কাউন্টার থেকে বুকিং এলে এখানে হিসাব হবে।" />
            ) : (
                <Card className="p-4">
                    {total > 0 && (
                        <MoneySplit
                            className="mb-3"
                            caption={`এ মাসে কোন ফার্মেসি কত পাবে · মোট ${taka(total)}`}
                            format={taka}
                            parts={byPh.filter((x) => x.ready > 0).map((x, i) => ({ label: name(x.id), amount: x.ready * fee, tone: SPLIT_TONES[i % SPLIT_TONES.length] }))}
                        />
                    )}
                    <ul className="divide-y divide-line">
                        {byPh.map((x) => (
                            <li key={x.id} className="flex min-h-14 items-center gap-3">
                                <span className="flex-1"><span className="block font-medium">{name(x.id)}</span><span className="text-xs text-muted">{digits(x.n)}টি বুকিং · {digits(x.ready)}টি শেষ</span></span>
                                <span className="font-semibold tabular-nums">{taka(x.ready * fee)}</span>
                            </li>
                        ))}
                    </ul>
                    <div className="mt-2 flex justify-between border-t border-line pt-2 font-semibold"><span>এ মাসে দিতে হবে</span><span className="tabular-nums">{taka(total)}</span></div>
                    <p className="mt-2 text-xs text-muted">মাস শেষে একবার — বিকাশ বা ব্যাংকে। চলমান বুকিং শেষ হলে যোগ হবে।</p>
                </Card>
            )}
        </div>
    );
}
