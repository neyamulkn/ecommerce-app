// ⚡ দ্রুত কাজ — the counter's daily jobs in the fewest taps (docs/pharmacy/quick-actions.md).
//   বাকি আদায়   : today's people + who owes most are already listed; full payment = ONE button beside the name
//                  ("পুরো ৳১,২৪০ জমা"); less → tap the name → ready amounts (অর্ধেক / ৳৫০০ / ৳২০০ / ৳১০০) or type
//   খরচ          : big head buttons (বিদ্যুৎ, ভাড়া, বেতন, যাতায়াত, চা-নাস্তা, অন্যান্য) → tap an amount = written
//   নেই — লিখে রাখি: type the name → tap it = written (+ buy list); not in the list → "যেমন লিখেছেন তেমন"
//   Rare choices (bKash / Nagad, note, qty, customer phone, buy list on/off) sit under "আরও"; default = ক্যাশ, ১.
//   No "নিশ্চিত?" — every save shows "ফেরত নিন" for 5 s (useLater) and is written after that.
//   বিক্রি opens POS (already fast). ✍ / 🎤 (small, top right) for those who prefer to type or say it:
//   "করিম ৫০০ দিলেন", "বিদ্যুৎ বিল ১২০০", "আজিথ্রো চেয়েছিল নেই" → the job filled in, one tap to save. Not sure → it asks.
// Opened from the ⚡ in the top bar or any `openQuick(mode)` call (dashboard buttons).

import { inProgress, progressTextShop } from '../../mock/slices/orderDeal';
import { shopAppByPhone } from '../../lib/contact';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HandCoins, Mic, MicOff, PackageX, PiggyBank, Receipt, ShoppingCart, Zap, ArrowLeft, Check, Keyboard, ChevronDown } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Input, Modal } from '../../ui/kit';
import { cx, digits, fmtNum, fmtQty, taka } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { categoryOf, INCOME_CATEGORIES } from '../../mock/slices/finance';
import { useSpeech } from './auto/voice';

const EVT = 'pharmacy-quick-open';
/** Open the ⚡ sheet from anywhere: mode = 'collect' | 'expense' | 'missing' | null (menu); prefill optional. */
export const openQuick = (mode = null, prefill = {}) => window.dispatchEvent(new CustomEvent(EVT, { detail: { mode, prefill } }));

const BN_NUM = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
const toEn = (t) => String(t || '').replace(/[০-৯]/g, (d) => BN_NUM[d]);
// consonant skeleton so a spoken Bangla name finds an English one: করিম → krm = Karim, সেলিম → slm = Selim
const BN_LAT = { ক: 'k', খ: 'k', গ: 'g', ঘ: 'g', চ: 'c', ছ: 'c', জ: 'j', ঝ: 'j', ট: 't', ঠ: 't', ড: 'd', ঢ: 'd', ণ: 'n', ত: 't', থ: 't', দ: 'd', ধ: 'd', ন: 'n', প: 'p', ফ: 'f', ব: 'b', ভ: 'b', ম: 'm', য: 'j', র: 'r', ল: 'l', শ: 's', ষ: 's', স: 's', হ: 'h', ড়: 'r', ঢ়: 'r', য়: 'y' };
const skel = (w) =>
    [...String(w || '').toLowerCase()]
        .map((c) => BN_LAT[c] ?? c)
        .join('')
        .replace(/sh/g, 's').replace(/ch/g, 'c').replace(/kh/g, 'k').replace(/ph/g, 'f').replace(/bh/g, 'b').replace(/th/g, 't').replace(/dh/g, 'd').replace(/gh/g, 'g')
        .replace(/[^a-z]/g, '')
        .replace(/[aeiouy]/g, '');

export function customerMatch(customers, text) {
    const words = toEn(text).split(/[\s,।]+/).filter((w) => w && !/^\d+$/.test(w));
    const digits = toEn(text).replace(/\D/g, '');
    return customers.filter((c) => {
        if (!c.id) return false;
        if (digits.length >= 4 && String(c.phone || '').replace(/\D/g, '').includes(digits)) return true;
        const names = String(c.name).split(/\s+/).map(skel).filter((x) => x.length >= 2);
        return words.some((w) => {
            const k = skel(w);
            return k.length >= 2 && names.some((n) => n === k || (k.length >= 3 && n.startsWith(k)));
        });
    });
}

// ONE list of expense chips — ⚡ খরচ and দিনশেষ → খরচ যোগ use the same names (owner saw "বিদ্যুৎ" vs "বিদ্যুৎ বিল", 2026-11-27)
export const EXP = [
    { key: 'Electricity', label: 'বিদ্যুৎ বিল', en: 'Electricity bill' },
    { key: 'Rent', label: 'ভাড়া', en: 'Rent' },
    { key: 'Salary', label: 'বেতন', en: 'Salary' },
    { key: 'Transport', label: 'যাতায়াত / ভ্যান', en: 'Transport / van' },
    { key: 'Other', label: 'চা-নাস্তা', head: 'চা-নাস্তা', en: 'Tea & snacks' },
    { key: 'Other', label: 'অন্যান্য', en: 'Other' },
    // the owner takes cash home — NOT an expense (profit stays true), but it left the drawer (the night count knows)
    { key: 'owner', label: 'মালিক নিলেন (খরচ নয়)', en: 'Owner took (not expense)', owner: true },
];
// "নগদ" is also the Nagad wallet — cash is "ক্যাশ" everywhere at the counter (same as POS PayPanel).
const PAY = [
    { id: 'cash', label: 'ক্যাশ', en: 'Cash', method: 'Cash' },
    { id: 'bkash', label: 'বিকাশ', en: 'bKash', method: 'bKash' },
    { id: 'nagad', label: 'নগদ', en: 'Nagad', method: 'Nagad' },
    { id: 'bank', label: 'ব্যাংক', en: 'Bank', method: 'Bank' },
];

/**
 * "করিম ৫০০ দিলেন" → { mode:'collect', customerId, amount } · "বিদ্যুৎ বিল ১২০০" → { mode:'expense', exp, amount }
 * · "আজিথ্রো চেয়েছিল নেই" → { mode:'missing', text } · anything else → { mode:null, note }.
 */
export function parseQuick(text, st) {
    const t = String(text || '').trim();
    if (!t) return null;
    const amount = Number((toEn(t).match(/\d+(?:\.\d+)?/) || [])[0]) || null;
    if (/নেই|পাইনি|পাওয়া যায়নি|চেয়েছিল|চাইছে|চেয়েছে|not available|out of stock/i.test(t)) {
        const name = t.replace(/নেই|পাইনি|পাওয়া যায়নি|চেয়েছিল|চাইছে|চেয়েছে|কাস্টমার|একজন|ভাই|আপা/g, ' ').replace(/\s+/g, ' ').trim();
        return { mode: 'missing', text: name };
    }
    if (/বিল|ভাড়া|বেতন|চা|নাস্তা|যাতায়াত|ভ্যান|রিকশা|মেরামত|ইন্টারনেট|খরচ|bill|rent|salary/i.test(t) && !/দিলেন|দিল|জমা|দিয়েছে/.test(t)) {
        const cat = /চা|নাস্তা/.test(t) ? EXP[4] : EXP.find((e) => e.key === categoryOf(t)) || EXP[5];
        return { mode: 'expense', exp: EXP.indexOf(cat), amount };
    }
    const hits = customerMatch(st.customers || [], t);
    if (hits.length === 1 || (hits.length && amount)) return { mode: 'collect', customerId: hits[0].id, amount, q: hits.length > 1 ? t : '' };
    if (amount && /দিলেন|দিল|জমা|দিয়েছে|দিছে|পেলাম/.test(t)) return { mode: 'collect', q: t.replace(/[০-৯\d]+|টাকা|দিলেন|দিল|জমা|দিয়েছে|দিছে|পেলাম/g, '').trim(), amount };
    return { mode: null, note: 'ঠিক বুঝিনি — নিচে থেকে কাজটা বাছুন', noteEn: "Didn't get that — pick a job below" };
}

/** ⚡ in the top bar + the sheet itself (mounted once per shell). */
export function QuickButton() {
    const { L } = useStore();
    const [state, setState] = useState(null); // { mode, prefill }
    useEffect(() => {
        const on = (e) => setState({ mode: e.detail?.mode ?? null, prefill: e.detail?.prefill || {} });
        window.addEventListener(EVT, on);
        return () => window.removeEventListener(EVT, on);
    }, []);
    return (
        <>
            <button type="button" onClick={() => setState({ mode: null, prefill: {} })} aria-label={L('দ্রুত কাজ', 'Quick jobs')} title={L('দ্রুত কাজ — বাকি আদায়, খরচ, নেই লিখে রাখা', 'Quick jobs — collect due, expense, note missing')} className="hidden h-10 w-10 place-items-center rounded-xl text-amber-600 hover:bg-slate-100 sm:grid">{/* phone: the home page has the same buttons + the big বিক্রি tab — the shop name needs the room */}
                <Zap className="h-5 w-5" />
            </button>
            <Modal open={!!state} onClose={() => setState(null)} title={state?.mode === 'collect' && state?.prefill?.customerId ? L('টাকা নিন', 'Take money') : L('দ্রুত কাজ', 'Quick jobs')}>
                {state && <QuickBody key={`${state.mode}-${JSON.stringify(state.prefill)}`} mode0={state.mode} prefill={state.prefill} onDone={() => setState(null)} />}
            </Modal>
        </>
    );
}

/**
 * Save after 5 s with "ফিরিয়ে নিন" instead of asking "নিশ্চিত?" — one tap does the job, a wrong tap is one tap to undo.
 * (Real build: the server saves at once and "ফিরিয়ে নিন" voids the entry within the window.)
 * Not "ফেরত নিন" — that now means taking back a medicine (return drawer) — 2026-11-27.
 */
function useLater() {
    const { notify, L } = useStore();
    return (message, commit) => {
        const t = setTimeout(commit, 5000);
        notify(message, 'success', { action: { label: L('ফিরিয়ে নিন', 'Undo'), onClick: () => (clearTimeout(t), notify(L('ফিরিয়ে নেওয়া হলো — কিছু লেখা হয়নি', 'Undone — nothing saved'), 'info')) }, duration: 5000 });
    };
}

function QuickBody({ mode0, prefill, onDone }) {
    const st = useStore();
    const { L } = st;
    const [mode, setMode] = useState(mode0);
    const direct = mode0 === 'collect' && !!prefill?.customerId && mode === 'collect';
    const [pre, setPre] = useState(prefill);
    const [typing, setTyping] = useState(false);
    const [say, setSay] = useState('');
    const [note, setNote] = useState('');
    const sp = useSpeech();
    const run = (text) => {
        const r = parseQuick(text, st);
        if (!r) return;
        setSay('');
        setTyping(false);
        setNote(r.note ? L(r.note, r.noteEn) : '');
        setPre(r);
        setMode(r.mode);
    };
    useEffect(() => {
        if (!sp.listening && sp.text) {
            run(sp.text);
            sp.setText('');
        }
    }, [sp.listening]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div className="space-y-3">
            {/* top row: back (inside a job) · small ✍ / 🎤 for those who prefer to type or say it — not when a customer's
                "টাকা নিন" opened this sheet straight (the job and the person are already known) */}
            <div className={cx('flex items-center gap-1', direct && 'hidden')}>
                {mode ? (
                    <button type="button" onClick={() => (setMode(null), setNote(''))} className="mr-auto flex min-h-10 items-center gap-1 text-sm text-slate-600">
                        <ArrowLeft className="h-4 w-4" /> {L('সব কাজ', 'All jobs')}
                    </button>
                ) : (
                    <span className="mr-auto text-sm text-muted">{L('কী করবেন?', 'What to do?')}</span>
                )}
                <button type="button" aria-label={L('লিখে বলুন', 'Type it')} title={L('লিখে বলুন — যেমন: করিম ৫০০ দিলেন', 'Type it — e.g. Karim paid 500')} onClick={() => setTyping(!typing)} className={cx('grid h-10 w-10 place-items-center rounded-lg', typing ? 'bg-slate-100 text-ink' : 'text-slate-500 hover:bg-slate-100')}>
                    <Keyboard className="h-5 w-5" />
                </button>
                <button type="button" aria-label={sp.listening ? L('থামুন', 'Stop') : L('মুখে বলুন', 'Say it')} title={L('মুখে বলুন — যেমন: বিদ্যুৎ বিল বারোশো', 'Say it — e.g. electricity bill 1200')} onClick={() => (sp.listening ? sp.stop() : sp.supported ? sp.start() : st.notify(L('এই ব্রাউজারে মাইক চলে না — লিখে দিন', 'Mic does not work in this browser — type instead'), 'info'))} className={cx('grid h-10 w-10 place-items-center rounded-lg', sp.listening ? 'bg-rose-600 text-white' : 'text-slate-500 hover:bg-slate-100')}>
                    {sp.listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>
            </div>
            {typing && <Input autoFocus value={say} onChange={(e) => setSay(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), run(say))} placeholder={L('করিম ৫০০ দিলেন / বিদ্যুৎ বিল ১২০০ / আজিথ্রো নেই', 'Karim paid 500 / electricity bill 1200 / Azithro out')} aria-label={L('লিখুন বা বলুন', 'Type or say')} />}
            {sp.listening && <p className="rounded-lg bg-rose-50 px-3 py-1.5 text-sm text-rose-800">{L('শুনছি…', 'Listening…')} “{sp.text || L('করিম পাঁচশো টাকা দিলেন', 'Karim paid five hundred')}”</p>}
            {note && <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-sm text-amber-900">{note}</p>}

            {!mode && (
                <div className="grid grid-cols-2 gap-2">
                    <Tile icon={HandCoins} label={L('বাকি আদায়', 'Collect due')} sub={L('কেউ টাকা দিলেন', 'Someone paid')} onClick={() => setMode('collect')} />
                    <Tile icon={Receipt} label={L('খরচ', 'Expense')} sub={L('বিল, ভাড়া, নাস্তা…', 'Bills, rent, snacks…')} onClick={() => setMode('expense')} />
                    <Tile icon={PackageX} label={L('শর্ট লিস্টে লিখুন', 'Add to short list')} sub={L('কাস্টমার চাইলেন, নেই', 'Customer asked, not in stock')} onClick={() => setMode('missing')} />
                    <Tile icon={PiggyBank} label={L('অন্য আয়', 'Other income')} sub={L('ইনসেনটিভ, ভাড়া, কার্টন…', 'Incentive, rent, cartons…')} onClick={() => setMode('income')} />
                    <Link to="/pharmacy/pos" onClick={onDone} className="flex min-h-20 flex-col justify-center rounded-2xl bg-brand-50 p-3 ring-1 ring-brand-200">
                        <ShoppingCart className="mb-1 h-5 w-5 text-brand-700" />
                        <span className="font-semibold">{L('বিক্রি', 'Sell')}</span>
                        <span className="text-xs text-muted">{L('বাকিতে বিক্রিও এখানে', 'Due sales here too')}</span>
                    </Link>
                </div>
            )}
            {mode === 'collect' && <Collect pre={pre} onDone={onDone} />}
            {mode === 'expense' && <Expense pre={pre} onDone={onDone} />}
            {mode === 'income' && <Income onDone={onDone} />}
            {mode === 'missing' && <Missing pre={pre} onDone={onDone} />}
        </div>
    );
}

const Tile = ({ icon: Icon, label, sub, onClick }) => (
    <button type="button" onClick={onClick} className="flex min-h-20 flex-col items-start justify-center rounded-2xl bg-white p-3 text-left ring-1 ring-line hover:bg-slate-50">
        <Icon className="mb-1 h-5 w-5 text-brand-700" />
        <span className="font-semibold">{label}</span>
        <span className="text-xs text-muted">{sub}</span>
    </button>
);
const Chips = ({ items, value, onPick, big }) => (
    <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
            <button key={it.key ?? it.value} type="button" onClick={() => onPick(it.value)} className={cx('rounded-full px-3 ring-1', big ? 'min-h-12 text-base font-semibold' : 'min-h-10 text-sm', value === it.value ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                {it.label}
            </button>
        ))}
    </div>
);
/** "আরও" — the rarely needed choices, folded away. */
const More = ({ children }) => {
    const { L } = useStore();
    const [open, setOpen] = useState(false);
    return (
        <div>
            <button type="button" onClick={() => setOpen(!open)} className="flex min-h-9 items-center gap-1 text-xs font-medium text-slate-500">
                <ChevronDown className={cx('h-3.5 w-3.5 transition', open && 'rotate-180')} /> {L('আরও (দরকার হলে)', 'More (if needed)')}
            </button>
            {open && <div className="mt-1 space-y-2 rounded-xl bg-slate-50 p-2.5">{children}</div>}
        </div>
    );
};

/* ---------- বাকি আদায়: নাম → "পুরো ৳… জমা" (২ চাপ) ---------- */
function Collect({ pre, onDone }) {
    const st = useStore();
    const { customers = [], receiveCustomerPayment, L } = st;
    const later = useLater();
    const [q, setQ] = useState(pre.q || '');
    const [cid, setCid] = useState(pre.customerId && !pre.amount ? pre.customerId : null);
    const [amount, setAmount] = useState(null);
    const [pay, setPay] = useState('cash');
    const [trx, setTrx] = useState('');
    const [noteOpen, setNoteOpen] = useState(false);
    const [noteText, setNoteText] = useState('');
    // today's people first (bought or paid today), then who owes most
    const todayIds = useMemo(() => {
        const d = new Date().toDateString();
        const ids = new Set();
        for (const x of st.sales || []) if (x.customerId && new Date(x.at).toDateString() === d) ids.add(x.customerId);
        for (const x of st.dueCollections || []) if (new Date(x.at).toDateString() === d) ids.add(x.customerId);
        return ids;
    }, [st.sales, st.dueCollections]);
    const owing = useMemo(() => customers.filter((c) => c.id && c.due > 0).sort((a, b) => todayIds.has(b.id) - todayIds.has(a.id) || b.due - a.due), [customers, todayIds]);
    const list = q.trim()
        ? customerMatch(customers, q)
              .concat(customers.filter((c) => c.id && c.name.toLowerCase().includes(q.trim().toLowerCase())))
              .filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i)
              .slice(0, 6)
        : owing.slice(0, 6);
    const take = (c, amt, method = 'Cash', memo = '') => {
        // the customer's next question is "এখন কত বাকি?" — the toast answers it (more than the due = advance)
        const left = (c.due || 0) - amt;
        const after = left > 0.009 ? L(` · এখন বাকি ${taka(left)}`, ` · due now ${taka(left)}`) : left < -0.009 ? L(` · ${taka(-left)} অগ্রিম রইল`, ` · ${taka(-left)} kept as advance`) : L(' · বাকি শোধ', ' · due cleared');
        later(L(`${c.name} — ${taka(amt)} জমা`, `${c.name} — ${taka(amt)} received`) + after, () => receiveCustomerPayment(c.id, amt, method, memo || 'দ্রুত কাজ থেকে'));
        onDone();
    };
    // spoken "করিম ৫০০ দিলেন" → that customer + amount, one tap to confirm
    const spoken = pre.customerId && pre.amount ? customers.find((c) => c.id === pre.customerId) : null;
    const c = customers.find((x) => x.id === cid);
    if (spoken)
        return (
            <div className="space-y-3">
                <CustomerHead c={spoken} L={L} />
                <Button className="h-14 w-full text-base" onClick={() => take(spoken, pre.amount)}>
                    <Check className="h-5 w-5" /> {L(`${taka(pre.amount)} জমা নিন`, `Take ${taka(pre.amount)}`)}
                </Button>
            </div>
        );
    if (c) {
        // owner 2026-11-27 ("taka nin modal … best ui"): core's clear form, the counter's speed —
        // the full due is already in the box and ক্যাশ already picked → the usual case is ONE tap ("৳… জমা নিন").
        // How it came (ক্যাশ / বিকাশ / নগদ / ব্যাংক) is always in sight: hidden under "আরও" a bKash payment was saved as
        // cash and the drawer did not match at night. The button says the amount; "এর পরে বাকি" moves as you type.
        // No date box on purpose: money taken now is today's money (a back date would move a closed day's cash).
        const due = c.due || 0;
        const amt = amount ?? (due > 0 ? Math.round(due) : null);
        const todayBill = (st.sales || []).filter((x) => x.customerId === c.id && new Date(x.at).toDateString() === new Date().toDateString()).reduce((a, x) => a + Math.max(0, (x.total || 0) - (x.paid || 0)), 0);
        // পুরো · today's unpaid bill · the round notes people really hand over (not "half" — ৳৬৮৭ — nobody pays that)
        const chips = [
            due > 0 && { value: Math.round(due), label: L(`পুরো ${taka(due)}`, `Full ${taka(due)}`) },
            todayBill > 0 && todayBill < due - 0.5 && { value: Math.round(todayBill), label: L(`আজকের বিল ${taka(todayBill)}`, `Today's bill ${taka(todayBill)}`) },
            ...[500, 200, 100].filter((v) => v < due && v !== Math.round(todayBill)).map((v) => ({ value: v, label: taka(v) })),
        ].filter(Boolean);
        const left = due - (amt || 0);
        const method = PAY.find((p) => p.id === pay).method;
        const memo = [trx.trim() && `TrxID ${trx.trim()}`, noteText.trim()].filter(Boolean).join(' · ');
        return (
            <div className="space-y-3">
                <CustomerHead c={c} L={L} />
                <div>
                    <Input
                        inputMode="numeric"
                        className="h-14 text-2xl font-semibold tabular-nums"
                        value={amt ?? ''}
                        onFocus={(e) => e.target.select()} // typing replaces the prefilled due
                        onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)}
                        placeholder={L('কত টাকা', 'How much')}
                        aria-label={L('কত টাকা', 'How much')}
                    />
                    <div className="mt-2">
                        <Chips items={chips} value={amt} onPick={setAmount} />
                    </div>
                </div>
                <div>
                    <div className="mb-1.5 text-xs font-medium text-muted">{L('কীভাবে দিলেন', 'How they paid')}</div>
                    <div className="grid grid-cols-4 gap-1.5">
                        {PAY.map((p) => (
                            <button key={p.id} type="button" aria-pressed={pay === p.id} onClick={() => setPay(p.id)} className={cx('min-h-11 rounded-xl text-sm font-medium ring-1', pay === p.id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line hover:bg-slate-50')}>
                                {L(p.label, p.en)}
                            </button>
                        ))}
                    </div>
                    {pay !== 'cash' && <Input className="mt-2" value={trx} onChange={(e) => setTrx(e.target.value)} placeholder={L('TrxID / রেফ (ঐচ্ছিক)', 'TrxID / ref (optional)')} aria-label="TrxID" />}
                </div>
                <p className={cx('rounded-xl px-3 py-2 text-sm', left < -0.5 ? 'bg-emerald-50 text-emerald-900' : left > 0.5 ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900')}>
                    {!amt ? L('কত টাকা দিলেন লিখুন', 'Type how much they paid') : left > 0.5 ? L(`এর পরে বাকি ${taka(left)}`, `Due after this ${taka(left)}`) : left < -0.5 ? L(`${taka(-left)} বেশি — অগ্রিম থাকবে, পরের বিলে নিজে কাটবে`, `${taka(-left)} extra — kept as advance`) : L('এর পরে বাকি ৳০ — সব শোধ', 'Due after this ৳0 — all paid')}
                </p>
                {noteOpen ? (
                    <Input autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder={L('নোট (ঐচ্ছিক)', 'Note (optional)')} aria-label={L('নোট', 'Note')} />
                ) : (
                    <button type="button" onClick={() => setNoteOpen(true)} className="min-h-9 text-xs font-medium text-slate-500">
                        + {L('নোট লিখুন', 'Add a note')}
                    </button>
                )}
                <Button className="h-14 w-full text-base" disabled={!amt} onClick={() => take(c, amt, method, memo)}>
                    <Check className="h-5 w-5" /> {amt ? L(`${taka(amt)} জমা নিন`, `Take ${taka(amt)}`) : L('জমা নিন', 'Take')}
                </Button>
                <p className="text-center text-xs text-muted">{shopAppByPhone(st, c.phone) ? L('রসিদ: কাস্টমারের অ্যাপে যাবে (ফ্রি)', 'Receipt: in the customer’s app (free)') : String(c.phone || '').replace(/\D/g, '').length >= 11 ? L('রসিদ: রাতে দিনের হিসাবের এক SMS-এ যাবে', 'Receipt: in tonight’s one SMS') : L('ফোন নম্বর নেই — রসিদ SMS যাবে না', 'No phone — no receipt SMS')}</p>
            </div>
        );
    }
    return (
        <div className="space-y-2">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('নাম বা ফোনের কয়েকটা অক্ষর', 'A few letters of name or phone')} aria-label={L('কাস্টমার খুঁজুন', 'Find customer')} />
            <p className="text-xs text-muted">{q.trim() ? L('মিলেছে:', 'Matches:') : L('আজকের মানুষ আর সবচেয়ে বেশি বাকি — পুরো টাকা দিলে ডানের বাটন, কম দিলে নামে চাপুন', "Today's people and biggest dues — full payment: right button; less: tap the name")}</p>
            <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                {list.map((x) => (
                    <li key={x.id} className="flex items-center gap-2 px-2 py-1.5">
                        {/* two "Jamal Uddin" side by side → which one? the phone's last digits tell them apart */}
                        <button type="button" onClick={() => setCid(x.id)} className="min-h-12 min-w-0 flex-1 rounded-lg px-1 text-left hover:bg-slate-50">
                            <span className="block truncate font-medium">
                                {x.name}
                                {list.filter((y) => y.name === x.name).length > 1 && <span className="text-xs font-normal text-muted"> · {x.phone ? `…${digits(String(x.phone).replace(/\D/g, '').slice(-4))}` : L('ফোন নেই', 'no phone')}</span>}
                                {todayIds.has(x.id) && <span className="text-[11px] font-normal text-brand-700"> · {L('আজ', 'Today')}</span>}
                            </span>
                            <span className="block text-xs text-muted">{x.due > 0 ? L(`বাকি ${taka(x.due)} · কম দিলে চাপুন`, `Due ${taka(x.due)} · tap if paying less`) : L('বাকি নেই', 'No due')}</span>
                        </button>
                        {x.due > 0 && (
                            <Button size="sm" className="min-h-11 shrink-0" onClick={() => take(x, x.due)}>
                                {L(`পুরো ${taka(x.due)} জমা`, `Full ${taka(x.due)}`)}
                            </Button>
                        )}
                    </li>
                ))}
                {!list.length && <li className="p-3 text-sm text-muted">{L('কাউকে পাওয়া যায়নি — ফোন নম্বর দিয়ে খুঁজুন', 'No one found — search by phone number')}</li>}
            </ul>
        </div>
    );
}
const CustomerHead = ({ c, L }) => (
    <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
        <div>
            <div className="font-semibold">{c.name}</div>
            <div className="text-xs text-muted">{c.phone}</div>
        </div>
        <div className="text-right">
            <div className="text-xs text-muted">{L('বাকি', 'Due')}</div>
            <div className="font-semibold text-rose-700 tabular-nums">{taka(c.due || 0)}</div>
        </div>
    </div>
);

/* ---------- খরচ: ধরন → টাকা (২ চাপ) ---------- */
function Expense({ pre, onDone }) {
    const { fin_addExpense, fin_ownerEntry, L } = useStore();
    const later = useLater();
    const [ei, setEi] = useState(pre.exp ?? null);
    const [amount, setAmount] = useState(null);
    const [pay, setPay] = useState('cash');
    const [head, setHead] = useState('');
    const e = ei != null ? EXP[ei] : null;
    const write = (amt) => {
        if (e.owner) later(L(`মালিক নিলেন ${taka(amt)} — লেখা হলো (খরচ নয়)`, `Owner took ${taka(amt)} — saved (not expense)`), () => fin_ownerEntry({ type: 'drawing', account: pay, amount: amt, category: 'home', note: `দ্রুত কাজ থেকে${head.trim() ? ` — ${head.trim()}` : ''}`, silent: true }));
        else later(L(`${e.label} ${taka(amt)} — খরচ লেখা`, `${e.en} ${taka(amt)} — expense saved`), () => fin_addExpense({ category: e.key, amount: amt, account: pay, head: head.trim() || e.head || e.label, note: 'দ্রুত কাজ থেকে' }));
        onDone();
    };
    if (e && pre.amount && ei === pre.exp)
        return (
            <Button className="h-14 w-full text-base" onClick={() => write(pre.amount)}>
                <Check className="h-5 w-5" /> {L(e.label, e.en)} {taka(pre.amount)} — {L('লিখুন', 'Save')}
            </Button>
        );
    if (!e)
        return (
            <div className="grid grid-cols-2 gap-2">
                {EXP.map((x, i) => (
                    <button key={i} type="button" onClick={() => setEi(i)} className="min-h-14 rounded-2xl bg-white px-3 text-left font-semibold ring-1 ring-line hover:bg-slate-50">
                        {L(x.label, x.en)}
                    </button>
                ))}
            </div>
        );
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <span className="font-semibold">{L(e.label, e.en)}</span>
                <button type="button" onClick={() => setEi(null)} className="text-xs font-medium text-brand-700">
                    {L('বদলান', 'Change')}
                </button>
            </div>
            <p className="text-xs text-muted">{L('কত টাকা? চাপলেই লেখা হবে', 'How much? Tap to save')}</p>
            <Chips big items={[50, 100, 200, 500, 1000].map((v) => ({ value: v, label: taka(v) }))} value={null} onPick={write} />
            <div className="flex gap-2">
                <Input inputMode="numeric" value={amount ?? ''} onChange={(ev) => setAmount(Number(ev.target.value.replace(/\D/g, '')) || null)} onKeyDown={(ev) => ev.key === 'Enter' && amount && write(amount)} placeholder={L('অন্য পরিমাণ', 'Other amount')} aria-label={L('কত টাকা', 'How much')} />
                <Button disabled={!amount} onClick={() => write(amount)}>
                    {L('লিখুন', 'Save')}
                </Button>
            </div>
            <More>
                <Chips items={PAY.map((p) => ({ value: p.id, label: L(p.label, p.en) }))} value={pay} onPick={setPay} />
                <Input value={head} onChange={(ev) => setHead(ev.target.value)} placeholder={L('কিসের জন্য', 'What for')} aria-label={L('কিসের জন্য', 'What for')} />
            </More>
        </div>
    );
}

/* ---------- অন্য আয়: ধরন → টাকা (২ চাপ), same shape as খরচ ---------- */
function Income({ onDone }) {
    const { fin_addIncome, L } = useStore();
    const later = useLater();
    const [cat, setCat] = useState(null);
    const [amount, setAmount] = useState(null);
    const [pay, setPay] = useState('cash');
    const [head, setHead] = useState('');
    const c = INCOME_CATEGORIES.find((x) => x.value === cat);
    const write = (amt) => {
        later(L(`${c.bn} ${taka(amt)} — আয়ে লেখা`, `${c.value} ${taka(amt)} — income saved`), () => fin_addIncome({ category: c.value, amount: amt, account: pay, head: head.trim() }));
        onDone();
    };
    if (!c)
        return (
            <div className="grid grid-cols-2 gap-2">
                {INCOME_CATEGORIES.map((x) => (
                    <button key={x.value} type="button" onClick={() => setCat(x.value)} className="min-h-14 rounded-2xl bg-white px-3 text-left font-semibold ring-1 ring-line hover:bg-slate-50">
                        {L(x.bn, x.value)}
                    </button>
                ))}
            </div>
        );
    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <span className="font-semibold">{L(c.bn, c.value)}</span>
                <button type="button" onClick={() => setCat(null)} className="text-xs font-medium text-brand-700">
                    {L('বদলান', 'Change')}
                </button>
            </div>
            <p className="text-xs text-muted">{L('কত টাকা? চাপলেই লেখা হবে', 'How much? Tap to save')}</p>
            <Chips big items={[100, 200, 500, 1000, 2000].map((v) => ({ value: v, label: taka(v) }))} value={null} onPick={write} />
            <div className="flex gap-2">
                <Input inputMode="numeric" value={amount ?? ''} onChange={(ev) => setAmount(Number(ev.target.value.replace(/\D/g, '')) || null)} onKeyDown={(ev) => ev.key === 'Enter' && amount && write(amount)} placeholder={L('অন্য পরিমাণ', 'Other amount')} aria-label={L('কত টাকা', 'How much')} />
                <Button disabled={!amount} onClick={() => write(amount)}>
                    {L('লিখুন', 'Save')}
                </Button>
            </div>
            <More>
                <Chips items={PAY.map((p) => ({ value: p.id, label: L(p.label, p.en) }))} value={pay} onPick={setPay} />
                <Input value={head} onChange={(ev) => setHead(ev.target.value)} placeholder={L('কার কাছ থেকে / কিসের', 'From whom / what for')} aria-label={L('বিবরণ', 'Details')} />
            </More>
        </div>
    );
}

/* ---------- নেই — লিখে রাখি: নাম → চাপ (১ চাপ) ---------- */
function Missing({ pre, onDone }) {
    const st = useStore();
    const { medicines = [], addRequest, customers = [], L } = st;
    const later = useLater();
    const [q, setQ] = useState(pre.text || '');
    const [qty, setQty] = useState(1);
    const [phone, setPhone] = useState('');
    const hits = q.trim() ? searchMeds(medicines, q).slice(0, 5) : [];
    const save = (med) => {
        const unit = med ? med.pack[1]?.unit || med.pack[0].unit : 'Strip';
        const name = med ? med.brand : q.trim();
        // already being bought (order / offers / sent card) → say where it stands, not "added to the order list" (walkthrough 2026-11-25)
        const going = med ? inProgress(st).get(med.id) : null;
        const tail = going ? ` — আগেই চলছে: ${progressTextShop(st, going)}` : '';
        later(L(`${name} — লিখে রাখা হলো${tail}`, `${name} — noted${going ? ' — already being bought' : ''}`), () => {
            addRequest({ medicineId: med?.id ?? null, name, qty, unit, reason: med ? 'auto' : 'unknown', customer: 'Walk-in', phone, urgent: false, via: 'quick' });
        });
        onDone();
    };
    return (
        <div className="space-y-2">
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('ওষুধের নাম', 'Medicine name')} aria-label={L('ওষুধের নাম', 'Medicine name')} />
            {q.trim() && <p className="text-xs text-muted">{L('নামে চাপলেই লেখা হবে', 'Tap a name to save')}</p>}
            <ul className="divide-y divide-line rounded-xl ring-1 ring-line empty:hidden">
                {hits.map((m) => {
                    const have = st.stockOf(m.id);
                    return (
                        <li key={m.id}>
                            <button type="button" onClick={() => save(m)} className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left hover:bg-slate-50">
                                <span className="truncate font-medium">{m.brand}</span>
                                <span className={cx('shrink-0 text-xs', have > 0 ? 'text-emerald-700' : 'text-muted')}>{have > 0 ? L(`স্টকে আছে ${fmtQty(have, m.pack)}`, `In stock ${fmtQty(have, m.pack)}`) : L('স্টক নেই', 'Out of stock')}</span>
                            </button>
                        </li>
                    );
                })}
                {q.trim() && !hits.some((m) => m.brand.toLowerCase() === q.trim().toLowerCase()) && (
                    <li>
                        <button type="button" onClick={() => save(null)} className="flex min-h-12 w-full items-center px-3 text-left text-sm font-medium text-brand-700 hover:bg-slate-50">
                            “{q.trim()}” — {L('যেমন লিখেছেন তেমন লিখে রাখুন', 'save as typed')}
                        </button>
                    </li>
                )}
            </ul>
            <More>
                {/* the unit is the medicine's small one (পাতা / বোতল), set when the name is tapped */}
                <Chips items={[1, 2, 5, 10].map((v) => ({ value: v, label: L(`${fmtNum(v)} পাতা / বোতল`, `${v} strip / bottle`) }))} value={qty} onPick={setQty} />
                <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={L('কাস্টমারের ফোন — এলে খবর যাবে', 'Customer phone — told when it arrives')} aria-label={L('কাস্টমারের ফোন', 'Customer phone')} />
                {(() => {
                    const ph = phone.replace(/\D/g, '').slice(-11);
                    const k = ph.length === 11 ? customers.find((x) => String(x.phone || '').replace(/\D/g, '').slice(-11) === ph) : null;
                    return k ? <p className="text-xs text-emerald-700">{L(`আগের কাস্টমার: ${k.name}`, `Known customer: ${k.name}`)}</p> : null;
                })()}
            </More>
        </div>
    );
}
