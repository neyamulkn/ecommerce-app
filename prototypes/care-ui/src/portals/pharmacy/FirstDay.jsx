// প্রথম দিনের কাজ — a new shop's setup without a setup form (owner 2026-11-24: "account kore pore setup … akbare boro
// form dekle keo korte chabe na … system a koraite hobe"). Signing up asks only the shop name; this card on the home
// lists the real first steps, ticks them from the shop's own records, and each opens a SMALL popup (1–3 fields) or the
// one page that does it. The same small popups are used by the pages that need a missing thing ("ask when needed"):
//   LocationSheet (online orders / nearby search) · LicenceSheet (receipts, registers) · PrinterSheet (first print)
//   StockStartSheet (POS with nothing on the shelf) · StarterMedsSheet (the master's common medicines, stock 0)
// PracticeBanner: the অনুশীলন দোকান (sample data, never mixed into a real shop) with "আসল দোকান শুরু করুন".
// Real build: GET /pharmacy/first-day (see backend notes §18, §20).

import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronRight, FlaskConical, Boxes, ShoppingBag, FileSpreadsheet, ListPlus, Printer, MapPin, BadgeCheck, Wallet, Users, Store } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, Field, Input, Modal } from '../../ui/kit';
import { cx, digits, fmtDate, fmtNum } from '../../lib/format';
import { StepLocation } from '../../Onboarding';
import { OpeningSheet } from './finance/OpeningMoney';

const FALLBACK_TREE = [];

/** the shop can sell: something is on the shelf */
export const hasStock = (st) => (st.batches || []).some((b) => b.qty > 0);
/** the first-day card is done once the shop has stock and has sold once — then "আজকের কাজ" takes over */
export const firstDayDone = (st) => (st.sales || []).length > 0 && (hasStock(st) || (st.purchases || []).length > 0 || (st.stk_pastPurchases || []).length > 0);

/* ---------- the card ---------- */
export function FirstDayCard() {
    const st = useStore();
    const { L, sales = [], register, stk_settings, stk_staff = [], fin_books, medicines = [] } = st;
    const [sheet, setSheet] = useState(null);
    if (firstDayDone(st)) return null;
    const p = stk_settings?.profile || {};
    const stockDone = hasStock(st);
    const steps = [
        { k: 'open', done: true, t: L('দোকান খোলা হয়েছে', 'Shop opened'), icon: Store },
        { k: 'stock', done: stockDone, t: L('ওষুধ আর স্টক তুলুন', 'Add medicines and stock'), sub: medicines.length ? L(`লিস্টে ${fmtNum(medicines.length)}টা ওষুধ — মাল কেনার মেমো বা গুনে স্টক দিন`, 'Purchase memo or count the shelf') : L('মাল কেনার মেমো, দোকানের মাল গুনে, বা চালু ওষুধের লিস্ট', 'Purchase memo, count the shelf, or the common list'), icon: Boxes, open: () => setSheet('stock') },
        { k: 'drawer', done: !!register?.openedAt || sales.length > 0, t: L('ক্যাশ ড্রয়ার খুলুন', 'Open the cash drawer'), sub: L('ড্রয়ারে কত টাকা আছে লিখুন — বিক্রির পাতায়', 'Enter the cash in the drawer — on the sale screen'), icon: Wallet, to: '/pharmacy/pos' },
        { k: 'sale', done: sales.length > 0, t: L('প্রথম বিক্রি করুন', 'Make the first sale'), sub: L('ওষুধে চাপুন → "টাকা নিন"', 'Tap a medicine → Pay'), icon: ShoppingBag, to: '/pharmacy/pos' },
        { k: 'licence', done: !!p.license, t: L('ড্রাগ লাইসেন্স নম্বর', 'Drug licence number'), sub: L('রসিদে আর সরকারি খাতায় লাগে — ১ মিনিট', 'On receipts and registers — 1 minute'), icon: BadgeCheck, open: () => setSheet('licence') },
    ];
    const later = [
        { k: 'area', done: !!p.location?.area, t: L('দোকানের এলাকা', 'Shop area'), sub: L('অনলাইনে কাছের রোগী আপনাকে খুঁজে পাবে', 'Nearby patients find you online'), icon: MapPin, open: () => setSheet('area') },
        { k: 'money', done: !!(fin_books?.openingDone || fin_books?.demo), t: L('শুরুর টাকা আর পুরনো বাকি', 'Opening money and old dues'), sub: L('ড্রয়ার / বিকাশ / ব্যাংকে কত, কে কত পাবে — হিসাব ঠিক রাখতে', 'Cash, mobile, bank, dues — for correct books'), icon: Wallet, open: () => setSheet('money') },
        { k: 'printer', done: !!stk_settings?.invoice?.printerAsked, t: L('রসিদের প্রিন্টার', 'Receipt printer'), sub: L(`এখন ${stk_settings?.invoice?.printer || '80mm'} ধরা আছে`, `Set to ${stk_settings?.invoice?.printer || '80mm'}`), icon: Printer, open: () => setSheet('printer') },
        { k: 'staff', done: stk_staff.length > 1, t: L('স্টাফ যোগ করুন', 'Add staff'), sub: L('প্রত্যেকে নিজের ফোনে ঢুকবে', 'Each signs in on their own phone'), icon: Users, to: '/pharmacy/staff' },
    ];
    const doneN = steps.filter((x) => x.done).length;
    const next = steps.find((x) => !x.done);
    const row = (x, small) => {
        const body = (
            <>
                <span className={cx('grid shrink-0 place-items-center rounded-full border', small ? 'h-5 w-5' : 'h-6 w-6', x.done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300')}>{x.done && <Check className="h-3.5 w-3.5" />}</span>
                <span className="min-w-0 flex-1">
                    <span className={cx('block text-sm', x.done ? 'text-muted line-through' : 'font-medium')}>{x.t}</span>
                    {!x.done && x.sub && <span className="block text-xs text-muted">{x.sub}</span>}
                </span>
                {!x.done && <ChevronRight className="h-4 w-4 shrink-0 text-muted" />}
            </>
        );
        const cls = cx('flex w-full items-center gap-3 py-2 text-left', small ? 'min-h-11' : 'min-h-12', x === next && '-mx-2 w-[calc(100%+1rem)] rounded-xl bg-brand-50 px-2');
        return (
            <li key={x.k}>
                {x.done && x.k === 'open' ? <div className={cls}>{body}</div> : x.to ? <Link to={x.to} className={cls}>{body}</Link> : <button type="button" onClick={x.open} className={cls}>{body}</button>}
            </li>
        );
    };
    return (
        <Card className="p-4">
            <div className="font-semibold">{L('প্রথম দিনের কাজ', 'First-day steps')}</div>
            <div className="text-xs text-muted">{L(`${digits(steps.length)}টার মধ্যে ${digits(doneN)}টা হয়েছে — একটা একটা করে, যখন সময় পান`, `${doneN} of ${steps.length} done`)}</div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-500" style={{ width: `${(doneN / steps.length) * 100}%` }} />
            </div>
            <ul className="mt-2 divide-y divide-line">{steps.map((x) => row(x))}</ul>
            <div className="mt-3 text-xs font-semibold text-muted">{L('পরে করলেও চলে', 'Can wait')}</div>
            <ul className="divide-y divide-line">{later.map((x) => row(x, true))}</ul>

            {sheet === 'stock' && <StockStartSheet onClose={() => setSheet(null)} />}
            {sheet === 'licence' && <LicenceSheet onClose={() => setSheet(null)} />}
            {sheet === 'area' && <LocationSheet onClose={() => setSheet(null)} />}
            {sheet === 'printer' && <PrinterSheet onClose={() => setSheet(null)} />}
            {sheet === 'money' && <OpeningSheet onClose={() => setSheet(null)} />}
        </Card>
    );
}

/* ---------- ওষুধ আর স্টক: three ways, one popup ---------- */
export function StockStartSheet({ onClose }) {
    const { L } = useStore();
    const navigate = useNavigate();
    const [starter, setStarter] = useState(false);
    const go = (to) => (onClose(), navigate(to));
    const opt = (icon, t, sub, onClick, main) => (
        <button type="button" onClick={onClick} className={cx('flex min-h-16 w-full items-center gap-3 rounded-2xl p-3 text-left ring-1', main ? 'bg-brand-50 ring-brand-200' : 'ring-line hover:bg-slate-50')}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-brand-700 ring-1 ring-line">{icon}</span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{t}</span>
                <span className="block text-xs text-muted">{sub}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
        </button>
    );
    if (starter) return <StarterMedsSheet onClose={onClose} />;
    return (
        <Modal open onClose={onClose} mobile="sheet" title={L('ওষুধ আর স্টক তুলুন', 'Add medicines and stock')} subtitle={L('যেটা সহজ, সেটা দিয়ে শুরু করুন — পরে বাকিগুলোও করা যায়।', 'Start with whatever is easiest.')}>
            <div className="space-y-2">
                {opt(<ListPlus className="h-5 w-5" />, L('চালু ওষুধের লিস্ট নিন', 'Take the common medicines list'), L('সবচেয়ে সহজ — এক চাপে চালু ওষুধ; আজই বিক্রি শুরু, বিক্রির সময় একটা একটা গুনে দিলেই স্টক ভরবে', 'Easiest — start selling today; count each one as you sell it'), () => setStarter(true), true)}
                {opt(<ShoppingBag className="h-5 w-5" />, L('মাল কেনার মেমো তুলুন', 'Add a purchase memo'), L('মেমোর ছবি বা নাম লিখে — ওষুধ লিস্টে উঠবে, স্টক বাড়বে', 'Photo or type — medicines and stock come in'), () => go('/pharmacy/purchase'))}
                {opt(<FileSpreadsheet className="h-5 w-5" />, L('দোকানে যা আছে, গুনে তুলুন', 'Count what is on the shelf'), L('হাতে লিখে বা এক্সেল ফাইল থেকে — মেয়াদ আর কেনা দামসহ', 'By hand or from Excel — with expiry and cost'), () => go('/pharmacy/import'))}
            </div>
        </Modal>
    );
}

/* ---------- চালু ওষুধের লিস্ট: the master's medicines, one tap, stock 0 ---------- */
export function StarterMedsSheet({ onClose }) {
    const st = useStore();
    const { L, adm_globalMedicines = [], medicines = [], sessionAddStarterMeds } = st;
    const fresh = useMemo(() => adm_globalMedicines.filter((g) => !medicines.some((m) => m.globalId === g.id || (m.brand === g.brand && m.strength === g.strength))), [adm_globalMedicines, medicines]);
    const byCo = useMemo(() => Object.entries(fresh.reduce((a, g) => ({ ...a, [g.company]: (a[g.company] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]), [fresh]);
    const [off, setOff] = useState([]); // companies the owner does not keep
    const pick = fresh.filter((g) => !off.includes(g.company));
    return (
        <Modal
            open
            onClose={onClose}
            mobile="sheet"
            title={L('চালু ওষুধের লিস্ট', 'Common medicines')}
            subtitle={L('নাম, কোম্পানি, প্যাকেট আর দাম আগে থেকেই তৈরি। আলাদা করে গুনতে বসতে হবে না — বিক্রির সময় যেটা চাপবেন, সেটার পরিমাণ আর মেয়াদ দিলেই স্টকে উঠে কার্টে যাবে; মেমো এলে নিজে বাড়বে।', 'Names, packs and prices ready. No counting session — count each medicine when you first sell it; memos add the rest.')}
            footer={
                <>
                    <Button variant="outline" onClick={onClose}>{L('বাতিল', 'Cancel')}</Button>
                    <Button disabled={!pick.length} onClick={() => (sessionAddStarterMeds(pick.map((g) => g.id)), onClose())}>{L(`${fmtNum(pick.length)}টা যোগ করুন`, `Add ${pick.length}`)}</Button>
                </>
            }
        >
            {!fresh.length ? (
                <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm text-muted">{L('সবার লিস্টের সব ওষুধ আপনার লিস্টে আগেই আছে।', 'All are already in your list.')}</p>
            ) : (
                <>
                    <div className="mb-2 text-sm font-medium">{L('কোন কোম্পানির ওষুধ রাখেন? না রাখলে চাপ দিয়ে বাদ দিন।', 'Tap to leave out a company you do not keep.')}</div>
                    <div className="flex flex-wrap gap-1.5">
                        {byCo.map(([c, n]) => {
                            const on = !off.includes(c);
                            return (
                                <button key={c} type="button" aria-pressed={on} onClick={() => setOff(on ? [...off, c] : off.filter((x) => x !== c))} className={cx('inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm ring-1', on ? 'bg-brand-50 font-medium text-brand-800 ring-brand-200' : 'text-muted line-through ring-line')}>
                                    {on && <Check className="h-3.5 w-3.5" />} {c} <span className="text-xs">{fmtNum(n)}</span>
                                </button>
                            );
                        })}
                    </div>
                </>
            )}
        </Modal>
    );
}

/* ---------- লাইসেন্স ---------- */
export function LicenceSheet({ onClose, why }) {
    const { L, stk_settings, stk_setSetting, notify } = useStore();
    const p = stk_settings?.profile || {};
    const [no, setNo] = useState(p.license || '');
    const [exp, setExp] = useState(p.licenseExpiry || '');
    const save = () => {
        stk_setSetting('profile', 'license', no.trim());
        stk_setSetting('profile', 'licenseExpiry', exp);
        notify(L('লাইসেন্স রাখা হলো — রসিদে আর সরকারি খাতায় দেখাবে', 'Licence saved'));
        onClose();
    };
    return (
        <Modal open onClose={onClose} mobile="sheet" title={L('ড্রাগ লাইসেন্স', 'Drug licence')} subtitle={why || L('রসিদে আর সরকারি খাতায় (DGDA) লাগে। মেয়াদ শেষের ৬০ দিন আগে মনে করিয়ে দেব।', 'Needed on receipts and DGDA registers.')} footer={<><Button variant="outline" onClick={onClose}>{L('পরে', 'Later')}</Button><Button disabled={!no.trim()} onClick={save}>{L('রাখুন', 'Save')}</Button></>}>
            <div className="space-y-3">
                <Field label={L('লাইসেন্স নম্বর', 'Licence number')}><Input value={no} onChange={(e) => setNo(e.target.value)} placeholder="DL-DHK-2024-00000" autoFocus /></Field>
                <Field label={L('মেয়াদ শেষ', 'Expiry')} hint={exp ? fmtDate(exp) : L('না জানলে খালি রাখুন', 'Leave blank if unsure')}><Input type="date" value={exp} onChange={(e) => setExp(e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

/* ---------- এলাকা ---------- */
export function LocationSheet({ onClose, why }) {
    const { L, stk_settings, stk_setSetting, adm_locations, notify } = useStore();
    const p = stk_settings?.profile || {};
    const [loc, setLoc] = useState(p.location || { division: '', district: '', upazila: '', area: '', street: '', pin: null });
    const tree = adm_locations?.length ? adm_locations : FALLBACK_TREE;
    const ok = loc.division && loc.district && loc.upazila && loc.area;
    const save = () => {
        const text = [loc.street, loc.area, loc.upazila, loc.district].filter(Boolean).join(', ');
        stk_setSetting('profile', 'location', { ...loc, text });
        stk_setSetting('profile', 'address', text);
        notify(L('এলাকা রাখা হলো — কাছের রোগী অনলাইনে খুঁজে পাবে', 'Area saved'));
        onClose();
    };
    return (
        <Modal open onClose={onClose} mobile="sheet" title={L('দোকানের এলাকা', 'Shop area')} footer={<><Button variant="outline" onClick={onClose}>{L('পরে', 'Later')}</Button><Button disabled={!ok} onClick={save}>{L('রাখুন', 'Save')}</Button></>}>
            {why && <p className="mb-3 text-sm text-muted">{why}</p>}
            <StepLocation tree={tree} loc={loc} setLoc={setLoc} L={L} notify={notify} bare />
        </Modal>
    );
}

/* ---------- প্রিন্টার ---------- */
export function PrinterSheet({ onClose }) {
    const { L, stk_settings, stk_setSetting } = useStore();
    const cur = stk_settings?.invoice?.printer || '80mm';
    const pick = (v) => (stk_setSetting('invoice', 'printer', v), stk_setSetting('invoice', 'printerAsked', true), onClose());
    const opts = [
        { v: '80mm', t: L('৮০ মিমি রসিদ প্রিন্টার', '80 mm receipt printer'), sub: L('বেশিরভাগ ফার্মেসিতে এটাই', 'Most pharmacies') },
        { v: '58mm', t: L('৫৮ মিমি ছোট প্রিন্টার', '58 mm small printer'), sub: L('ছোট মেশিন / ব্লুটুথ', 'Small / bluetooth') },
        { v: 'A4', t: L('A4 সাধারণ প্রিন্টার', 'A4 office printer'), sub: L('বড় কাগজে বিল', 'Bill on A4') },
        { v: 'none', t: L('প্রিন্টার নেই', 'No printer'), sub: L('রসিদ SMS / WhatsApp-এ যাবে', 'Receipt by SMS / WhatsApp') },
    ];
    return (
        <Modal open onClose={onClose} mobile="sheet" title={L('রসিদের প্রিন্টার কোনটা?', 'Which receipt printer?')}>
            <div className="space-y-2">
                {opts.map((o) => (
                    <button key={o.v} type="button" onClick={() => pick(o.v)} className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl p-3 text-left ring-1', cur === o.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-line hover:bg-slate-50')}>
                        <Printer className="h-5 w-5 shrink-0 text-brand-700" />
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold">{o.t}</span>
                            <span className="block text-xs text-muted">{o.sub}</span>
                        </span>
                        {cur === o.v && <Check className="h-4 w-4 text-brand-700" />}
                    </button>
                ))}
            </div>
        </Modal>
    );
}

/* ---------- অনুশীলন দোকান ---------- */
export function PracticeBanner() {
    const st = useStore();
    const { L, ses_practice, sessionStartEmptyShop, notify } = st;
    const navigate = useNavigate();
    const [ask, setAsk] = useState(false);
    if (!ses_practice) return null;
    const start = () => {
        sessionStartEmptyShop(ses_practice);
        notify(L(`${ses_practice.name} চালু — একদম নতুন, কোনো নমুনা নেই`, 'Your real shop is ready'));
        setAsk(false);
        navigate('/pharmacy', { replace: true });
    };
    return (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-violet-50 px-3 py-2.5 text-sm text-violet-900 ring-1 ring-violet-200">
            <FlaskConical className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">
                <b>{L('অনুশীলন দোকান', 'Practice shop')}</b>
                <span className="hidden sm:inline"> — {L('সব নমুনা, যা খুশি চাপুন। আসল দোকানে কিছুই যাবে না।', 'Sample data — nothing goes into your real shop.')}</span>
                <span className="block text-xs sm:hidden">{L('সব নমুনা — যা খুশি চাপুন', 'Sample data')}</span>
            </span>
            <Button size="sm" onClick={() => setAsk(true)}>{L('আসল দোকান শুরু করুন', 'Start my real shop')}</Button>
            {ask && (
                <Modal open onClose={() => setAsk(false)} mobile="sheet" title={L(`${ses_practice.name} শুরু করবেন?`, `Start ${ses_practice.name}?`)} footer={<><Button variant="outline" onClick={() => setAsk(false)}>{L('আরও দেখি', 'Keep practising')}</Button><Button onClick={start}>{L('হ্যাঁ, শুরু করুন', 'Yes, start')}</Button></>}>
                    <p className="text-sm text-muted">{L('অনুশীলনের সব নমুনা (বিক্রি, বাকি, স্টক, হিসাব) মুছে আপনার দোকান একদম খালি থেকে শুরু হবে। তারপর "প্রথম দিনের কাজ" একটা একটা করে দেখিয়ে দেবে।', 'All sample data goes; your shop starts empty with the first-day steps.')}</p>
                </Modal>
            )}
        </div>
    );
}

