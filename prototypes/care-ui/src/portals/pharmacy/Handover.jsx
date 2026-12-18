// শিফট বদল — see slices/shiftHandover.js. Outgoing: summary + open work + blind cash count → "বুঝিয়ে দিন".
// Incoming: sees the list, counts again → "বুঝে নিলাম". History with gaps per shift.
import { useState } from 'react';
import { nonCashKeys } from '../../mock/slices/pharmacyStock';
import { ArrowRightLeft, Check, Banknote, Users, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, Field, Input, PageHeader, Select } from '../../ui/kit';
import { taka, digits, fmtTime, fmtDate } from '../../lib/format';
import { paidBy } from '../../mock/slices/pharmacySales';
import { DEMO_USERS } from '../../mock/slices/session';
import { drawerExpected } from './money';
import { NoteCounter, NOTES, SEE_EXPECTED_KEY } from './DayClose';
import useCan from '../../lib/useCan';
import { lastHandover, waitingHandover } from '../../mock/slices/shiftHandover';
import { cycleOf } from '../../mock/slices/pharmacyPacket';

const COUNTER_ROLES = ['owner', 'co_owner', 'branch_manager', 'manager', 'pharmacist', 'cashier', 'sales_staff'];
const QUICK = ['চাবি ড্রয়ারে', 'ফ্রিজের তাপমাত্রা দেখা হয়েছে', 'সাপ্লায়ার বিকেলে আসবে', 'খুচরা কম আছে'];

const named = (r) => r.customer && !['—', 'Walk-in', 'ওয়াক-ইন'].includes(r.customer);

function openTasks(s) {
    const t = [];
    (s.sales_held || []).forEach((h) => t.push({ key: `h-${h.id}`, kind: 'held', text: `হোল্ডে রাখা বিল #${h.token || h.id} — ${h.customerName || 'কাস্টমার'} ফিরে আসবেন (${taka(h.total || 0)})` }));
    (s.requests || []).filter((r) => r.status === 'requested' && named(r)).forEach((r) => t.push({ key: `r-${r.id}`, kind: 'request', text: `${r.customer} — ${r.name} আনা বাকি${r.urgent ? ' (জরুরি)' : ''}` }));
    (s.requests || []).filter((r) => r.status === 'received' && named(r)).forEach((r) => t.push({ key: `g-${r.id}`, kind: 'arrived', text: `${r.name} এসেছে — ${r.customer}-কে দিতে হবে` }));
    (s.orders || []).filter((o) => o.pharmacyId === 'shifa' && ['new', 'accepted', 'preparing', 'ready'].includes(o.status)).forEach((o) => t.push({ key: `o-${o.id}`, kind: 'order', text: `অনলাইন অর্ডার ${o.id} চলছে` }));
    (s.pk_packets || []).filter((p) => p.status === 'active').forEach((p) => {
        const c = cycleOf(p);
        if (c.left <= 0 && !c.rec.status) t.push({ key: `p-${p.id}`, kind: 'packet', text: `মাসিক প্যাকেট — ${p.forName || p.name} ${c.rec.ready ? 'রেডি, বিল বাকি' : 'আজ দেওয়ার কথা'}` });
    });
    return t;
}

export default function Handover() {
    const s = useStore();
    const { session = {}, register = {}, sh_give, sh_accept, sh_cancel, sessionLogin, sh_handovers = [] } = s;
    const me = session.userName || 'Hasan Ali';
    const waiting = waitingHandover(s);
    const last = lastHandover(s);
    // Only a handover inside today's open drawer starts this shift; yesterday's one belongs to a closed drawer.
    const lastInDrawer = last && register.openedAt && new Date(last.acceptedAt) >= new Date(register.openedAt) ? last : null;
    const since = new Date(lastInDrawer?.acceptedAt || register.openedAt || Date.now());
    const inShift = (iso) => new Date(iso) >= since;
    const shiftSales = (s.sales || []).filter((x) => !x.voided && inShift(x.at));
    const sum = {
        count: shiftSales.length,
        total: shiftSales.reduce((a, x) => a + x.total, 0),
        cash: shiftSales.reduce((a, x) => a + paidBy(x, 'Cash'), 0),
        digital: shiftSales.reduce((a, x) => a + nonCashKeys(s.stk_accounts || []).reduce((b, m) => b + paidBy(x, m), 0), 0),
        due: shiftSales.reduce((a, x) => a + Math.max(0, x.total - x.paid), 0),
    };
    const expected = Math.round(drawerExpected(s, (iso) => !register.openedAt || new Date(iso) >= new Date(register.openedAt)).expected);
    const prevGap = lastInDrawer ? (lastInDrawer.toCounted ?? lastInDrawer.counted) - lastInDrawer.expected : 0; // gap carried in from before this shift
    // One total box (like day close); note-by-note is optional and fills the box.
    const [notes, setNotes] = useState({});
    const [noteOpen, setNoteOpen] = useState(false);
    const [totalBox, setTotalBox] = useState('');
    const noteSum = NOTES.reduce((a, n) => a + n * (parseInt(notes[n], 10) || 0), 0);
    const counted = totalBox !== '' ? parseInt(totalBox, 10) || 0 : noteSum;
    const setNotesAndTotal = (v) => {
        setNotes(v);
        const t = NOTES.reduce((a, n) => a + n * (parseInt(v[n], 10) || 0), 0);
        setTotalBox(t ? String(t) : '');
    };
    const auto = openTasks(s);
    const [off, setOff] = useState({});
    const [note, setNote] = useState('');
    const people = DEMO_USERS.filter((u) => COUNTER_ROLES.includes(u.role) && u.userName !== me && u.outlets.includes('main'));
    const [to, setTo] = useState(people.find((u) => u.role === 'sales_staff')?.userName || people[0]?.userName);
    const [inCount, setInCount] = useState('');
    const seeExpected = useCan()(SEE_EXPECTED_KEY);
    const regOpen = register.status !== 'closed' && !!register.openedAt; // same rule as POS / Dashboard

    const give = () => {
        const toUser = people.find((u) => u.userName === to);
        const diff = counted - expected;
        sh_give({ from: me, fromId: session.staffId, to, toId: toUser?.staffId, expected, counted, diff, shiftDiff: Math.round(diff - prevGap), sales: sum, tasks: auto.filter((x) => !off[x.key]), note: note.trim() });
        setNotes({});
        setTotalBox('');
    };

    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader title="শিফট বদল" en="Shift handover" subtitle={`${regOpen ? `ড্রয়ার এখন ${(lastInDrawer && register.holder) || register.openedBy || me}-এর কাছে` : 'ড্রয়ার বন্ধ'}${last ? ` · শেষ বদল ${fmtDate(last.acceptedAt)} ${fmtTime(last.acceptedAt)}` : ''}`} />
            {/* where today's handover stands: counting (outgoing) → waiting for the next person to count again */}
            <HowItWorks
                id="ph-handover"
                steps={[
                    { icon: Banknote, t: 'হিসাব না দেখে গুনুন' },
                    { icon: Users, t: 'পরের জনকে দিন' },
                    { icon: CheckCircle2, t: 'তিনি গুনে বুঝে নেন' },
                ]}
                active={waiting ? 2 : regOpen ? 0 : -1}
                note="দুজনে আলাদা গোনেন — টাকা কম-বেশি হলে কার শিফটে হলো, তা নিচের ইতিহাসে লেখা থাকে।"
            />
            {!regOpen &&<Card className="p-4 text-sm">ক্যাশ ড্রয়ার বন্ধ — আগে দিনশেষ পাতায় ড্রয়ার খুলুন।</Card>}

            {waiting ? (
                <Card className="border-brand-300 p-4">
                    <div className="flex items-center gap-2 font-semibold"><ArrowRightLeft className="h-5 w-5 text-brand-700" /> {waiting.from} বুঝিয়ে দিয়েছেন → {waiting.to}</div>
                    <div className="mt-1 text-sm">{waiting.from} ড্রয়ারে গুনেছেন <b>{taka(waiting.counted)}</b> · তাঁর শিফটে {digits(waiting.sales.count)}টা বিল, {taka(waiting.sales.total)}</div>
                    {waiting.tasks.length > 0 && (
                        <ul className="mt-2 space-y-1 rounded-xl bg-slate-50 p-3 text-sm">
                            {waiting.tasks.map((x) => <li key={x.key}>• {x.text}</li>)}
                        </ul>
                    )}
                    {waiting.note && <p className="mt-2 text-sm">📝 {waiting.note}</p>}
                    {me !== waiting.to ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                            <Button onClick={() => { const u = DEMO_USERS.find((x) => x.userName === waiting.to); if (u) sessionLogin(u); }}>{waiting.to} হিসেবে ঢুকুন (ডেমো)</Button>
                            {me === waiting.from && <Button variant="ghost" onClick={() => sh_cancel(waiting.id)}>বাতিল</Button>}
                        </div>
                    ) : (
                        <>
                            <Field label="আপনি নিজে গুনে কত পেলেন?" className="mt-3">
                                <Input inputMode="numeric" className="h-12 text-right text-xl" value={inCount} onChange={(e) => setInCount(e.target.value.replace(/\D/g, ''))} />
                            </Field>
                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <Button variant="outline" onClick={() => setInCount(String(waiting.counted))}>একই পেয়েছি</Button>
                                <Button disabled={inCount === ''} onClick={() => (sh_accept(waiting.id, { toCounted: inCount }), setInCount(''))}><Check className="h-4 w-4" /> বুঝে নিলাম</Button>
                            </div>
                        </>
                    )}
                </Card>
            ) : regOpen && (
                <Card className="space-y-4 p-4">
                    <div className="font-semibold">আমার শিফট শেষ — বুঝিয়ে দিন</div>
                    <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
                        <div className="rounded-xl bg-slate-50 p-2">বিল <b>{digits(sum.count)}</b></div>
                        <div className="rounded-xl bg-slate-50 p-2">বিক্রি <b>{taka(sum.total)}</b></div>
                        <div className="rounded-xl bg-slate-50 p-2">ক্যাশে <b>{taka(sum.cash)}</b></div>
                        <div className="rounded-xl bg-slate-50 p-2">বাকিতে <b>{taka(sum.due)}</b></div>
                    </div>
                    <div>
                        <div className="mb-1 text-[13px] font-medium">যা খোলা রইল (নিজে থেকে তোলা — দরকার না হলে টিক তুলুন)</div>
                        {!auto.length && <p className="text-sm text-muted">কিছু খোলা নেই</p>}
                        {auto.map((x) => (
                            <label key={x.key} className="flex min-h-10 items-center gap-2 text-sm">
                                <input type="checkbox" className="h-5 w-5" checked={!off[x.key]} onChange={(e) => setOff({ ...off, [x.key]: !e.target.checked })} /> {x.text}
                            </label>
                        ))}
                    </div>
                    <Field label="নোট">
                        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="যা মুখে বলতেন" />
                        <div className="mt-1 flex flex-wrap gap-1">
                            {QUICK.map((q) => <button key={q} type="button" className="min-h-9 rounded-full px-2.5 text-xs ring-1 ring-line" onClick={() => setNote(note ? `${note}, ${q}` : q)}>{q}</button>)}
                        </div>
                    </Field>
                    <div>
                        <div className="text-[13px] font-medium">ড্রয়ারের টাকা গুনুন {seeExpected ? `(হিসাবে থাকার কথা ${taka(expected)})` : '(হিসাব না দেখে)'}</div>
                        <Input inputMode="numeric" className="mt-1 h-14 text-right text-2xl font-semibold" value={totalBox} onChange={(e) => (setTotalBox(e.target.value.replace(/\D/g, '')), setNotes({}))} placeholder={digits(0)} aria-label="গুনে পাওয়া মোট টাকা" />
                        <button type="button" onClick={() => setNoteOpen(!noteOpen)} aria-expanded={noteOpen} className="mt-1 min-h-11 rounded-lg px-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                            {noteOpen ? 'নোট গোনা বন্ধ করুন' : 'নোট ধরে গুনুন (১০০০, ৫০০, ১০০ …)'}
                        </button>
                        {noteOpen && <NoteCounter value={notes} onChange={setNotesAndTotal} L={s.L} />}
                    </div>
                    <Field label="কাকে বুঝিয়ে দিচ্ছেন">
                        <Select value={to} onChange={(e) => setTo(e.target.value)} className="h-12">
                            {people.map((u) => <option key={u.userName} value={u.userName}>{u.userName}</option>)}
                        </Select>
                    </Field>
                    <Button size="lg" className="w-full" disabled={!counted || !to} onClick={give}>
                        <ArrowRightLeft className="h-4 w-4" /> বুঝিয়ে দিন · {taka(counted)}
                    </Button>
                </Card>
            )}

            <Card className="p-4">
                <div className="mb-2 font-semibold">আগের শিফট বদল</div>
                {sh_handovers.filter((h) => h.status === 'accepted').slice(0, 8).map((h) => (
                    <div key={h.id} className="flex items-center gap-2 border-t border-line py-2 text-sm first:border-0">
                        <span className="min-w-0 flex-1">{fmtDate(h.acceptedAt)} {fmtTime(h.acceptedAt)} · {h.from} → {h.to} · {taka(h.counted)}</span>
                        <Badge tone={Math.abs(h.shiftDiff) >= 1 || Math.abs(h.toDiff || 0) >= 1 ? 'red' : 'green'}>
                            {Math.abs(h.shiftDiff) >= 1 ? `${h.shiftDiff > 0 ? '+' : '−'}${taka(Math.abs(h.shiftDiff))}` : 'মিলেছে'}{h.toDiff ? ` · দুই গোনায় ফারাক ${taka(Math.abs(h.toDiff))}` : ''}
                        </Badge>
                    </div>
                ))}
            </Card>
        </div>
    );
}
