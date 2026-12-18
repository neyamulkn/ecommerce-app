// After a sale: "রিফিল রিমাইন্ডার চালু করবেন?" — days supply → reminder date, stored in sales_refills
// (Customers → রিফিল আসন্ন shows them next to prescription refills).

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Check, Package, Printer } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Input } from '../../ui/kit';
import { PrintSheet, PrintHeader } from './P2_shared';
import { daysFromNow, fmtDate, cx } from '../../lib/format';
import { digits } from './P1_counter';
import { courseRows, isRegularMed } from '../../lib/medCourse';
import { shopIdOf, shopOf } from '../../lib/shop';


/**
 * "কীভাবে খাবেন" slip — replaces the pen marks staff write on strips (১+০+১). One big Bangla card per medicine:
 * সকাল / দুপুর / রাত with counts, খাবারের আগে / পরে, কত দিন. From the Rx when the sale has one (doctor's dose), else
 * staff tap it (3 taps). Print it, and/or send the same as one SMS to the patient's phone. Never printed from an
 * unchecked AI guess — the pharmacist sees every line before printing.
 */
const PATS = ['1+0+0', '0+0+1', '1+0+1', '1+1+1', '0+1+0', '1+1+1+1'];
const SLOT_ICON = { 3: ['☀️ সকাল', '🌤️ দুপুর', '🌙 রাত'], 4: ['☀️ সকাল', '🌤️ দুপুর', '🌆 বিকাল', '🌙 রাত'] };
const bnD = (v) => String(v).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const patOf = (it) => it?.pattern || { 1: /রাত/.test(it?.timing || '') ? '0+0+1' : '1+0+0', 2: '1+0+1', 3: '1+1+1', 4: '1+1+1+1' }[it?.perDay] || null;
export function DoseSlip({ sale }) {
    const { medicineById, prescriptions = [], sales_sendSms, stk_settings, L } = useStore();
    const rx = sale.rxId ? prescriptions.find((r) => r.id === sale.rxId) : null;
    const [open, setOpen] = useState(false);
    const [print, setPrint] = useState(false);
    const [phone, setPhone] = useState(sale.phone || '');
    const [sent, setSent] = useState(false);
    const [rows, setRows] = useState(() =>
        Object.values(sale.lines.reduce((a, l) => ((a[l.medicineId] = a[l.medicineId] || l), a), {}))
            .map((l) => {
                const med = medicineById(l.medicineId);
                if (!med || med.nonMedicine) return null;
                const it = rx?.items.find((i) => i.medicineId === l.medicineId);
                return { medicineId: l.medicineId, brand: med.brand, pattern: patOf(it), timing: it?.timing || 'খাবারের পরে', days: it?.days ? String(it.days) : '', fromRx: !!it, on: true };
            })
            .filter(Boolean),
    );
    if (!rows.length) return null;
    const upd = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    const ready = rows.filter((r) => r.on && r.pattern);
    const shop = stk_settings?.profile?.name || 'Shifa Pharmacy';
    const words = (p) => {
        const parts = p.split('+');
        const names = (SLOT_ICON[parts.length] || SLOT_ICON[3]).map((x) => x.split(' ')[1]);
        return parts.map((x, i) => (Number(x) > 0 ? `${names[i]}${Number(x) > 1 ? ` ${bnD(x)}টা` : ''}` : null)).filter(Boolean).join('-');
    };
    const smsText = `${shop}: ${ready.map((r) => `${r.brand} — ${words(r.pattern)}, ${r.timing}${r.days ? `, ${bnD(r.days)} দিন` : ''}`).join('; ')}। প্রশ্ন থাকলে দোকানে ফোন করুন।`;

    if (!open)
        return (
            <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 w-full items-center gap-2 rounded-2xl border border-brand-200 bg-brand-50/60 px-3 text-left text-sm font-medium text-brand-900">
                <Printer className="h-4 w-4" /> {L('কীভাবে খাবেন — বাংলা স্লিপ / SMS', 'How to take — Bangla slip / SMS')}
                {rx && <span className="ml-auto text-xs font-normal text-muted">{L('প্রেসক্রিপশন থেকে', 'from Rx')}</span>}
            </button>
        );
    return (
        <div className="space-y-3 rounded-2xl border border-brand-200 bg-brand-50/40 p-3">
            <div className="text-sm font-semibold text-brand-900">{L('কীভাবে খাবেন', 'How to take')}</div>
            {rows.map((r, i) => (
                <div key={r.medicineId} className={cx('rounded-xl bg-white p-2.5 ring-1 ring-line', !r.on && 'opacity-50')}>
                    <label className="flex items-center gap-2 text-sm font-medium">
                        <input type="checkbox" className="h-5 w-5" checked={r.on} onChange={(e) => upd(i, { on: e.target.checked })} /> {r.brand}
                        {r.fromRx && <span className="text-xs font-normal text-emerald-700">· ডাক্তারের লেখা</span>}
                    </label>
                    {r.on && (
                        <>
                            <div className="mt-1.5 flex flex-wrap gap-1">
                                {PATS.map((p) => (
                                    <button key={p} type="button" aria-pressed={r.pattern === p} onClick={() => upd(i, { pattern: p })} className={cx('min-h-10 rounded-full px-2.5 text-sm ring-1', r.pattern === p ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                        {bnD(p)}
                                    </button>
                                ))}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                {['খাবারের আগে', 'খাবারের পরে'].map((t) => (
                                    <button key={t} type="button" aria-pressed={r.timing === t} onClick={() => upd(i, { timing: t })} className={cx('min-h-10 rounded-full px-2.5 text-sm ring-1', r.timing === t ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                        {t.replace('খাবারের ', '')}
                                    </button>
                                ))}
                                <Input inputMode="numeric" aria-label={`${r.brand} কত দিন`} className="h-10 w-16 text-center" value={r.days} onChange={(e) => upd(i, { days: e.target.value.replace(/\D/g, '') })} placeholder="দিন" />
                                <span className="text-xs text-muted">দিন</span>
                            </div>
                        </>
                    )}
                </div>
            ))}
            <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="flex-1" disabled={!ready.length} onClick={() => setPrint(true)}>
                    <Printer className="h-4 w-4" /> {L('স্লিপ প্রিন্ট', 'Print slip')}
                </Button>
            </div>
            <div className="flex gap-2">
                <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="রোগীর মোবাইল 01XXXXXXXXX" className="flex-1" />
                <Button
                    variant="soft"
                    disabled={!ready.length || digits(phone).length !== 11 || sent}
                    onClick={() => {
                        sales_sendSms({ to: sale.customer || 'রোগী', phone, kind: 'dose', text: smsText, ref: sale.id });
                        setSent(true);
                    }}
                >
                    {sent ? '✓ পাঠানো' : L('SMS পাঠান', 'Send SMS')}
                </Button>
            </div>
            <PrintSheet open={print} onClose={() => setPrint(false)} title={L('কীভাবে খাবেন — স্লিপ', 'Dose slip')}>
                <PrintHeader title="কীভাবে খাবেন" sub={`${sale.customer && sale.customer !== 'Walk-in' ? sale.customer + ' · ' : ''}${sale.id}`} />
                <div className="space-y-3">
                    {ready.map((r) => {
                        const parts = r.pattern.split('+');
                        const names = SLOT_ICON[parts.length] || SLOT_ICON[3];
                        return (
                            <div key={r.medicineId} className="rounded-lg border-2 border-slate-800 p-3">
                                <div className="text-lg font-bold">{r.brand}</div>
                                <div className="mt-1 flex flex-wrap gap-2 text-base">
                                    {parts.map((x, i) => (
                                        <span key={i} className={cx('rounded-md border px-2 py-1', Number(x) > 0 ? 'border-slate-800 font-bold' : 'border-dashed border-slate-300 text-slate-400')}>
                                            {names[i]} {Number(x) > 0 ? `${bnD(x)}টা` : '—'}
                                        </span>
                                    ))}
                                </div>
                                <div className="mt-1 text-base">
                                    {r.timing}
                                    {r.days ? ` · ${bnD(r.days)} দিন` : ''}
                                </div>
                            </div>
                        );
                    })}
                    <p className="text-center text-xs">ডোজ বদলাবেন না — প্রশ্ন থাকলে দোকানে ফোন করুন। {stk_settings?.profile?.phone || ''}</p>
                </div>
            </PrintSheet>
        </div>
    );
}

/**
 * "শেষ হওয়ার আগে জানাব?" — ONE refill question after a sale, the same for app and no-app patients (owner 2026-11-18).
 * WHEN (Settings → POS → refillAsk): 'regular' (default) — an app-Rx line with something left, or a "নিয়মিত খাওয়ার"
 * medicine (its own tick, else its category's — Admin; however little was bought: 5 days of a 30-day BP medicine too);
 * 'all' — every sale; 'never' — not by itself. Otherwise a small "🔔 শেষ হওয়ার আগে জানাব" link on the receipt.
 * HOW LONG: not "কত দিনের" (often unknown — pregnancy iron, vitamins) but "দিনে কয়টা?" → this purchase lasts qty ÷ per day.
 * REMEMBER: the same phone + medicine said হ্যাঁ before → no question; "✓ আগের মতো জানানো হবে" (old reminder replaced).
 */
export function RefillPrompt({ sale }) {
    const st = useStore();
    const { medicineById, prescriptions = [], patients = [], sales_addRefills, sales_setRefillStatus, stk_settings } = st;
    const when = stk_settings?.pos?.refillAsk || 'regular';
    const rx = sale.rxId ? prescriptions.find((r) => r.id === sale.rxId) : null;
    const rxPatient = rx && patients.find((p) => p.id === rx.patientId);
    const [phone, setPhone] = useState(sale.phone || rxPatient?.phone || '');
    const [per, setPer] = useState({}); // medicineId → per day (countable) or days (liquid)
    const [off, setOff] = useState({}); // medicineId → unticked
    const [manual, setManual] = useState(false);
    const [answer, setAnswer] = useState(null);
    const [renewed, setRenewed] = useState(null); // medicineIds renewed silently (said হ্যাঁ before)

    // app prescription lines with something left / a long treatment (lib/medCourse.js)
    const rxRows = rx ? courseRows(st, { all: true }).filter((r) => r.rx.id === rx.id && !r.superseded && r.needsMore && r.buys.length && !r.refillWith) : [];
    const rxIds = new Set(rxRows.map((r) => r.item.medicineId));
    const all = Object.values(
        (sale.lines || []).reduce((acc, l) => {
            acc[l.medicineId] = { ...l, baseQty: (acc[l.medicineId]?.baseQty || 0) + (l.baseQty || 0) };
            return acc;
        }, {}),
    )
        .map((l) => {
            const med = medicineById(l.medicineId);
            if (!med || med.nonMedicine || rxIds.has(l.medicineId)) return null;
            const item = rx?.items.find((i) => i.medicineId === l.medicineId);
            const countable = /tablet|capsule|tab|cap/i.test(med.form || '') || /Tablet|Capsule/.test(l.unit || '');
            const perDay = item ? (Number(item.perDay) || 1) * (Number(item.doseQty) || 1) : 1;
            return { medicineId: l.medicineId, brand: med.brand, base: l.baseQty || 0, countable, perDay, regular: isRegularMed(st, med), defDays: item?.days || 30 };
        })
        .filter(Boolean);
    const dg = (x) => String(x || '').replace(/\D/g, '');
    // said হ্যাঁ before for this phone + medicine → no question this time
    const prev = (m) => (st.sales_refills || []).find((r) => r.status !== 'off' && dg(r.phone) && dg(r.phone) === dg(phone) && r.medicineId === m.medicineId && r.invoiceId !== sale.id);
    const auto = when === 'never' ? [] : when === 'all' ? all : all.filter((m) => m.regular);
    const again = renewed ? all.filter((m) => renewed.includes(m.medicineId)) : all.filter((m) => prev(m));
    const lines = (manual ? all : auto).filter((m) => !again.includes(m));
    const shop = shopIdOf(st);
    const daysOf = (m) => (m.countable ? Math.max(1, Math.floor(m.base / Number(per[m.medicineId] ?? prev(m)?.perDay ?? m.perDay))) : Number(per[m.medicineId] ?? m.defDays) || 30);
    const rowOf = (m) => {
        const d = daysOf(m);
        return { invoiceId: sale.id, customerId: sale.customerId, name: (sale.customer && sale.customer !== 'Walk-in' ? sale.customer : rxPatient?.name) || 'কাস্টমার', phone, medicineId: m.medicineId, daysSupply: d, remindOn: daysFromNow(Math.max(0, d - 2)), qty: m.base, perDay: m.countable ? Number(per[m.medicineId] ?? prev(m)?.perDay ?? m.perDay) : undefined };
    };

    // remembered: renew silently once (the old reminder is replaced by this purchase's run-out)
    useEffect(() => {
        if (renewed || !again.length) return;
        const rows = again.map(rowOf); // before the old rows are closed (rowOf reads their per-day)
        again.forEach((m) => sales_setRefillStatus(prev(m).id, 'off'));
        sales_addRefills(rows);
        setRenewed(again.map((m) => m.medicineId));
    }, [dg(phone)]); // runs again when a walk-in's phone is typed in // eslint-disable-line react-hooks/exhaustive-deps

    const againNote = again.length > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-emerald-800">
            <Check className="h-3.5 w-3.5" /> আগের মতো জানানো হবে — {again.map((m) => `${m.brand} (${bnN((st.sales_refills || []).find((r) => r.invoiceId === sale.id && r.medicineId === m.medicineId && r.status !== 'off')?.daysSupply ?? daysOf(m))} দিনে শেষ)`).join(', ')}
        </p>
    );

    if (answer)
        return (
            <div className="space-y-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
                <div className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0" /> {answer}
                </div>
                {againNote}
                <PacketLink sale={sale} />
            </div>
        );
    if (!rxRows.length && !lines.length) {
        if (!all.length && !again.length) return null;
        return (
            <div className="space-y-1">
                {againNote}
                {all.some((m) => !again.includes(m)) && (
                    <button type="button" onClick={() => setManual(true)} className="flex min-h-10 items-center gap-1.5 text-sm font-medium text-violet-800">
                        <BellRing className="h-4 w-4" /> শেষ হওয়ার আগে জানাব
                    </button>
                )}
            </div>
        );
    }
    const chosen = lines.filter((m) => !off[m.medicineId]);
    const needPhone = chosen.length > 0;
    const okPhone = dg(phone).length === 11;
    const yes = () => {
        // one record for both kinds — an app-prescription line keeps rxId + idx (its run-out comes from the prescription)
        sales_addRefills([
            ...rxRows.map((r) => ({ to: shop, by: 'counter', rxId: r.rx.id, idx: r.idx, patientId: r.patientId, medicineId: r.item.medicineId, name: rxPatient?.name || 'রোগী', phone, invoiceId: sale.id, customerId: sale.customerId })),
            ...chosen.map((m) => ({ ...rowOf(m), to: shop, by: 'counter' })),
        ]);
        setAnswer(`ঠিক আছে — শেষ হওয়ার আগে ${shopOf(st).name} জানাবে`);
    };

    return (
        <div className="space-y-2 rounded-2xl border border-violet-200 bg-violet-50/50 p-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-violet-900">
                <BellRing className="h-4 w-4" /> শেষ হওয়ার আগে জানাব?
            </div>
            {againNote}
            <ul className="space-y-1.5 text-sm">
                {rxRows.map((r) => (
                    <li key={r.key} className="flex min-h-9 flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0 truncate">{r.name}</span>
                        <span className="shrink-0 text-xs text-muted">{bnN(r.boughtDays)} দিনের নিলেন{r.leftToBuyDays ? ` · বাকি ${bnN(r.leftToBuyDays)}` : ''}</span>
                    </li>
                ))}
                {lines.map((m) => (
                    <li key={m.medicineId} className={cx('flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1', off[m.medicineId] && 'opacity-50')}>
                        <label className="flex min-w-0 flex-1 items-center gap-2">
                            {lines.length > 1 && <input type="checkbox" className="h-5 w-5" checked={!off[m.medicineId]} onChange={(e) => setOff({ ...off, [m.medicineId]: !e.target.checked })} />}
                            <span className="min-w-0 truncate">{m.brand}</span>
                        </label>
                        {m.countable ? (
                            <span className="flex items-center gap-1 text-xs text-muted">
                                {bnN(m.base)}টা · দিনে
                                {[1, 2, 3].map((n) => (
                                    <button key={n} type="button" aria-pressed={Number(per[m.medicineId] ?? m.perDay) === n} onClick={() => setPer({ ...per, [m.medicineId]: n })} className={cx('h-8 min-w-8 rounded-lg px-2 text-sm ring-1', Number(per[m.medicineId] ?? m.perDay) === n ? 'bg-violet-700 text-white ring-violet-700' : 'bg-white ring-line')}>
                                        {bnN(n)}
                                    </button>
                                ))}
                                টা → <b className="text-slate-800">{bnN(daysOf(m))} দিনে শেষ</b>
                            </span>
                        ) : (
                            <span className="flex items-center gap-1 text-xs text-muted">
                                চলবে
                                <input inputMode="numeric" aria-label={`${m.brand} কত দিন চলবে`} className="h-8 w-12 rounded-lg border border-line bg-white text-center text-sm outline-none focus:border-brand-500" value={per[m.medicineId] ?? String(m.defDays)} onChange={(e) => setPer({ ...per, [m.medicineId]: e.target.value.replace(/\D/g, '') })} />
                                দিন
                            </span>
                        )}
                    </li>
                ))}
            </ul>
            {needPhone && (!okPhone || !sale.phone) && <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="রোগীর ফোন 01XXXXXXXXX" aria-label="রোগীর ফোন" />}
            <div className="grid grid-cols-2 gap-2">
                <Button size="sm" disabled={needPhone && !okPhone} onClick={yes}>
                    হ্যাঁ, জানাবেন
                </Button>
                <Button size="sm" variant="outline" onClick={() => setAnswer('ঠিক আছে — দোকান জানাবে না')}>
                    না
                </Button>
            </div>
            {needPhone && !okPhone && <p className="text-xs text-muted">ফোন না থাকলে "না" দিন — দোকানে এলে মনে করিয়ে দিন।</p>}
        </div>
    );
}
const bnN = (n) => String(n ?? '').replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);

// Same medicines every month (BP / sugar)? One tap → মাসিক প্যাকেট prefilled from this bill — no re-typing.
function PacketLink({ sale }) {
    const { pk_packets = [] } = useStore();
    const has = sale.customerId && pk_packets.some((p) => p.customerId === sale.customerId);
    if (has) return <div className="text-xs text-violet-900/80">✓ এই কাস্টমারের মাসিক প্যাকেট চালু আছে</div>;
    return (
        <Link to={`/pharmacy/packets?from=${sale.id}`} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white text-sm font-medium text-violet-900 ring-1 ring-violet-200 hover:bg-violet-50">
            <Package className="h-4 w-4" /> প্রতি মাসে লাগে? মাসিক প্যাকেট বানান
        </Link>
    );
}
