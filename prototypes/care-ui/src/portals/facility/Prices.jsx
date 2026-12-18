// সেবা ও দাম — pick from the master test list and type a price; nothing else. Empty = "we don't do this test".
// Patients compare these prices in the app; pharmacies book from them. Saved on blur / Enter.
import { useState } from 'react';
import { Check } from 'lucide-react';
import { useStore } from '../../mock/store';
import { LAB_TESTS } from '../../mock/slices/patient';
import { Badge, Card, PageHeader } from '../../ui/kit';
import { cx, digits, taka } from '../../lib/format';
import LocationPick from '../../ui/LocationPick';
import { facilityById, fromPrice, priceAt } from '../../lib/facilities';

function PriceRow({ t, fac }) {
    const st = useStore();
    const cur = priceAt(fac, t.code);
    const [v, setV] = useState(cur == null ? '' : String(cur));
    const low = fromPrice(st, t.code);
    const save = () => {
        const n = v.replace(/\D/g, '');
        if ((n === '' && cur == null) || Number(n) === cur) return;
        st.fc_setPrice(t.code, n === '' ? null : Number(n));
        st.notify(n === '' ? `${t.code} লিস্ট থেকে সরানো হলো` : `${t.code} — ${taka(Number(n))} সেভ হয়েছে`);
    };
    return (
        <li className="flex flex-wrap items-center gap-3 py-2.5">
            <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full', cur != null ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-transparent')}><Check className="h-3.5 w-3.5" /></span>
            <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-medium">{t.name}</span>
                <span className="flex flex-wrap gap-1.5 text-[11px] text-muted">
                    রিপোর্ট {t.tat}
                    {!t.home && <Badge>শুধু সেন্টারে</Badge>}
                    {low != null && <span>· এলাকায় সবচেয়ে কম {taka(low)}</span>}
                </span>
            </span>
            <label className="flex items-center gap-1">
                <span className="text-sm text-muted">৳</span>
                <input
                    inputMode="numeric"
                    aria-label={`${t.code} দাম`}
                    value={v}
                    onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    onBlur={save}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    placeholder="করি না"
                    className="h-11 w-28 rounded-xl border border-line px-3 text-right tabular-nums outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                />
            </label>
        </li>
    );
}

export default function Prices() {
    const st = useStore();
    const fac = facilityById(st, st.fc_current);
    if (!fac) return null;
    const n = Object.keys(fac.prices || {}).length;
    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader title="সেবা ও দাম" en="Services & prices" subtitle={`${digits(n)}টি টেস্ট লিস্টে · দাম লিখলেই সেভ হয়, খালি রাখলে "করি না"`} />
            <Card className="p-4">
                <ul className="divide-y divide-line">
                    {LAB_TESTS.map((t) => <PriceRow key={`${fac.id}-${t.code}`} t={t} fac={fac} />)}
                </ul>
            </Card>
            <Card key={`home-${fac.id}`} className="p-4">
                <div className="flex flex-wrap items-center gap-3">
                    <span className="flex-1 text-sm"><b>বাসা থেকে নমুনা নেন?</b><span className="block text-xs text-muted">চালু থাকলে বয়স্ক রোগীরা বেশি বেছে নেন</span></span>
                    <button type="button" onClick={() => st.fc_update({ homeCollection: !fac.homeCollection })} aria-pressed={!!fac.homeCollection} className={cx('h-11 rounded-xl px-4 text-sm font-medium ring-1', fac.homeCollection ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white ring-line')}>{fac.homeCollection ? 'চালু' : 'বন্ধ'}</button>
                </div>
                {fac.homeCollection && (
                    <label className="mt-3 flex items-center gap-2 text-sm">
                        <span className="flex-1">বাসা থেকে নেওয়ার ফি</span>
                        <span className="text-muted">৳</span>
                        <input inputMode="numeric" defaultValue={fac.homeFee} onBlur={(e) => st.fc_update({ homeFee: Number(e.target.value.replace(/\D/g, '')) || 0 })} className="h-11 w-28 rounded-xl border border-line px-3 text-right tabular-nums" aria-label="বাসা থেকে নেওয়ার ফি" />
                    </label>
                )}
                {/* where the collector actually goes — a whole upazila covers every village inside */}
                {fac.homeCollection && (
                    <div className="mt-3">
                        <span className="mb-1 block text-[13px] font-medium text-slate-700">কোন এলাকায় নমুনা নিতে যান</span>
                        <LocationPick multiple aria-label="কোন এলাকায় নমুনা নিতে যান" value={fac.homeAreas || []} onChange={(ids) => st.fc_update({ homeAreas: ids }, true)} />
                        <span className="mt-1 block text-xs text-muted">ল্যাবের পাতায় রোগী দেখবেন কোথায় কোথায় যান — উপজেলা বাছলে ভেতরের সব গ্রাম</span>
                    </div>
                )}
            </Card>
            <p className="text-center text-xs text-muted">দাম সবার কাছে খোলা থাকে — রোগী আগে থেকেই জানেন কত লাগবে।</p>
        </div>
    );
}
