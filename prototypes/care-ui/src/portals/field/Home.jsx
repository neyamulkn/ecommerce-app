// মাঠের খাতা — home (the supplier app's "/supplier" for a one-person workspace whose employer is not on the app):
// today's numbers, where to go, cash in hand, tonight's SMS to the owner, and the employer card
// (invite → owner joins → owner sees EVERY workbook kept under his phone (other districts too) → asks them to join →
// each says yes → owner ticks what moves into the company book → everyone becomes the company's MR / delivery).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, ReceiptText, Wallet, CheckCircle2, Building2, Truck, MessageSquareText } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Input, PageHeader, Segmented, Stat } from '../../ui/kit';
import { taka, fmtDate, fmtNum, cx } from '../../lib/format';
import { fieldDay, summarySms } from '../../mock/slices/field';
import { planOf } from '../../lib/planList';
import MemoSheet from './MemoSheet';
import { CollectInline } from './Shops';

const roleBn = (r) => (r === 'delivery' ? 'ডেলিভারি' : 'MR');

function EmployerCard() {
    const st = useStore();
    const ws = st.field_ws;
    const e = ws.employer;
    const books = st.field_books || [];
    const [pick, setPick] = useState(() => st.field_shops.map((s) => s.id));
    const [ask, setAsk] = useState(() => books.map((b) => b.id));
    const [take, setTake] = useState(() => books.map((b) => b.id));
    const toggle = (set) => (id) => set((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
    const co = st.field_company;

    if (ws.status === 'linked' && co) {
        return (
            <Card className="border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-5 w-5" /> {e.name} এখন অ্যাপে — আপনি তাদের {roleBn(ws.role)}
                </div>
                <p className="mt-1 text-sm">আপনার খাতার হিসাব মালিকের খাতায় গেছে। এখন থেকে কোম্পানির অ্যাপে কাজ করুন — একই পাতা, একই বাটন।</p>
                <ul className="mt-2 space-y-1 rounded-xl bg-white/70 p-2.5 text-sm">
                    {co.people.map((p) => (
                        <li key={p.name} className="flex justify-between gap-2">
                            <span>
                                {p.name} <span className="text-xs text-muted">· {roleBn(p.role)} · {p.zone}</span>
                            </span>
                            <span className="shrink-0 text-xs tabular-nums">
                                {fmtNum(p.shops)} দোকান · {taka(p.due)}
                            </span>
                        </li>
                    ))}
                </ul>
                <p className="mt-2 text-xs">
                    মোট {fmtNum(co.shops)}টা দোকান, বাজারে বাকি {taka(co.due)}, {fmtNum(co.zones.length)}টা এলাকা। কোম্পানি "{planOf(st, 'supplier', 'business')?.name || 'বিজনেস'}" প্ল্যানে — {fmtDate(co.trialUntil)} পর্যন্ত ফ্রি ট্রায়াল।
                </p>
                <Link to="/supplier?ws=team" className="mt-3 inline-flex h-11 items-center rounded-xl bg-emerald-700 px-4 text-sm font-medium text-white">
                    কোম্পানির অ্যাপ খুলুন
                </Link>
            </Card>
        );
    }

    if (ws.status === 'joined') {
        const fresh = books.filter((b) => b.status === 'solo');
        const ready = books.filter((b) => b.status === 'accepted');
        const waiting = books.filter((b) => b.status === 'asked');
        const askIds = fresh.filter((b) => ask.includes(b.id)).map((b) => b.id);
        const takeIds = ready.filter((b) => take.includes(b.id)).map((b) => b.id);
        return (
            <Card className="space-y-3 border-brand-200 bg-brand-50/50 p-4">
                <div>
                    <Badge tone="slate">ডেমো: মালিকের ফোনে যা দেখায়</Badge>
                    <div className="mt-1 font-semibold">
                        {e.owner}, আপনার নামে {fmtNum(books.length + 1)} জন খাতা রাখছেন
                    </div>
                    <p className="text-xs text-muted">যা টিক দেবেন শুধু সেটুকু আপনার খাতায় আসবে; বাকি তাঁদের নিজের খাতায় থাকবে।</p>
                </div>

                {fresh.length > 0 && (
                    <div className="space-y-1.5">
                        <div className="text-sm font-medium">আরও যাঁরা আপনার নম্বর দিয়ে খাতা রাখছেন</div>
                        {fresh.map((b) => (
                            <label key={b.id} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-line">
                                <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={ask.includes(b.id)} onChange={() => toggle(setAsk)(b.id)} />
                                <span className="min-w-0 flex-1 text-sm">
                                    {b.name}{' '}
                                    <span className="text-xs text-muted">
                                        · {roleBn(b.role)} · {b.zone} · {fmtNum(b.shops)} দোকান
                                    </span>
                                </span>
                                <span className="shrink-0 text-sm tabular-nums">{taka(b.due)}</span>
                            </label>
                        ))}
                        <Button variant="outline" className="w-full" disabled={!askIds.length} onClick={() => st.field_ownerInvite(askIds)}>
                            <Send className="h-4 w-4" /> এঁদের যোগ দিতে বলুন ({fmtNum(askIds.length)})
                        </Button>
                    </div>
                )}
                {waiting.map((b) => (
                    <p key={b.id} className="text-xs text-muted">
                        {b.name} — উত্তরের অপেক্ষায়…
                    </p>
                ))}

                <div className="space-y-1.5">
                    <div className="text-sm font-medium">
                        {ws.name} ({ws.zone}) — কোন দোকান নেবেন
                    </div>
                    {st.field_shops.map((s) => (
                        <label key={s.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-line">
                            <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={pick.includes(s.id)} onChange={() => toggle(setPick)(s.id)} />
                            <span className="flex-1 text-sm">{s.name}</span>
                            <span className="text-sm tabular-nums">বাকি {taka(s.due)}</span>
                        </label>
                    ))}
                    {ready.map((b) => (
                        <label key={b.id} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-line">
                            <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={take.includes(b.id)} onChange={() => toggle(setTake)(b.id)} />
                            <span className="min-w-0 flex-1 text-sm">
                                {b.name} ({b.zone}) — সব {fmtNum(b.shops)}টা দোকান <Badge tone="green">হ্যাঁ বলেছেন</Badge>
                                {b.disputed > 0 && <span className="block text-xs text-amber-800">{fmtNum(b.disputed)}টা দোকান টাকায় "মেলেনি" বলেছে — নেওয়ার পর মিলিয়ে নিন</span>}
                            </span>
                            <span className="shrink-0 text-sm tabular-nums">{taka(b.due)}</span>
                        </label>
                    ))}
                </div>
                <Button className="w-full" disabled={!pick.length} onClick={() => st.field_merge({ shopIds: pick, bookIds: takeIds })}>
                    আমার খাতায় তুলুন ({fmtNum(1 + takeIds.length)} জনের)
                </Button>
                {(waiting.length > 0 || fresh.length > 0) && <p className="text-xs text-muted">যাঁরা এখনো "হ্যাঁ" বলেননি, পরে বললে আলাদা করে নেওয়া যাবে।</p>}
            </Card>
        );
    }

    return (
        <Card className="p-4">
            <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" />
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">
                        {e.name} <Badge tone="slate">অ্যাপে নেই</Badge>
                    </div>
                    <p className="text-sm text-muted">আপনার খাতা আপনার ফোনে। মালিক অ্যাপ ছাড়াই রাতে SMS-এ পুরো দিনের হিসাব পান।</p>
                </div>
            </div>
            {ws.status === 'invited' ? (
                <div className="mt-3 space-y-2">
                    <p className="text-xs text-muted">আমন্ত্রণ গেছে {fmtDate(ws.invitedAt)} — মালিক যুক্ত হলে আপনার হিসাব তাঁর খাতায় যাবে (তিনি যেটুকু মেনে নেবেন)।</p>
                    <Button variant="outline" className="w-full" onClick={st.field_simJoin}>
                        ডেমো: মালিক যুক্ত হলেন
                    </Button>
                </div>
            ) : (
                <Button variant="outline" className="mt-3 w-full" onClick={st.field_invite}>
                    <Send className="h-4 w-4" /> মালিককে অ্যাপে আমন্ত্রণ পাঠান
                </Button>
            )}
        </Card>
    );
}

export default function FieldHome() {
    const st = useStore();
    const ws = st.field_ws;
    const d = fieldDay(st);
    const [memo, setMemo] = useState(false);
    const [collect, setCollect] = useState(null);
    const [give, setGive] = useState('');
    const delivery = ws.role === 'delivery';
    if (ws.status === 'linked') {
        return (
            <div className="mx-auto max-w-3xl space-y-4">
                <PageHeader title={`আসসালামু আলাইকুম, ${ws.name.split(' ')[0]}`} en="My field book" subtitle="আগের খাতা — এখন শুধু দেখা যায়" />
                <EmployerCard />
            </div>
        );
    }
    // Where to go today: delivery → the route ticked on "দোকান"; MR → shops with dues, longest unvisited first.
    const toGo = delivery
        ? st.field_shops.filter((s) => st.field_route.includes(s.id))
        : [...st.field_shops].filter((s) => s.due > 0).sort((a, b) => (a.lastVisit || '').localeCompare(b.lastVisit || '')).slice(0, 4);
    const sentToday = st.field_sms.some((m) => m.kind === 'summary' && new Date(m.at).toDateString() === new Date().toDateString());
    return (
        <div className="mx-auto max-w-3xl space-y-4">
            <PageHeader title={`আসসালামু আলাইকুম, ${ws.name.split(' ')[0]}`} en="My field book" subtitle={`${roleBn(ws.role)} · ${ws.employer.name}`} primary={{ label: 'মেমো দিন', icon: ReceiptText, onClick: () => setMemo(true) }} />
            <Segmented value={ws.role} onChange={st.field_setRole} options={[{ value: 'mr', label: 'আমি MR' }, { value: 'delivery', label: 'আমি ডেলিভারি' }]} />

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="আজ মেমো" value={taka(d.sold)} hint={`${fmtNum(d.memos)}টা`} tone="brand" icon={ReceiptText} />
                <Stat label="আজ তুলেছি" value={taka(d.collected)} tone="green" icon={Wallet} />
                <Stat label="হাতে আছে" value={taka(d.inHand)} hint="মালিককে দিতে হবে" tone="amber" />
                <Stat label="বাজারে বাকি" value={taka(d.due)} tone="red" />
            </div>

            <Card className="p-4">
                <div className="mb-2 flex items-center gap-2 font-semibold">
                    {delivery ? (
                        <>
                            <Truck className="h-4 w-4" /> আজকের রুট
                        </>
                    ) : (
                        'আজ কোথায় যাবেন'
                    )}
                </div>
                {!toGo.length && <p className="text-sm text-muted">{delivery ? '"দোকান ও বাকি"-তে "আজ দিতে হবে" চাপুন।' : 'কারো কাছে বাকি নেই।'}</p>}
                <ul className="space-y-2">
                    {toGo.map((s) => (
                        <li key={s.id} className="rounded-xl border border-line p-3">
                            <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="font-medium">
                                    {s.name} <span className="text-xs text-muted">· {s.area}</span>
                                </span>
                                <b className="tabular-nums text-rose-700">{taka(s.due)}</b>
                            </div>
                            {collect === s.id ? (
                                <CollectInline shop={s} onDone={() => setCollect(null)} />
                            ) : (
                                <div className="mt-2 grid grid-cols-2 gap-2">
                                    <a href={`tel:${s.phone}`} className="flex h-11 items-center justify-center rounded-xl border border-line text-sm">
                                        কল
                                    </a>
                                    <Button variant="outline" onClick={() => setCollect(s.id)}>
                                        <Wallet className="h-4 w-4" /> টাকা নিন
                                    </Button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            </Card>

            <Card className="p-4">
                <div className="font-semibold">দিনশেষ</div>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                    <Input inputMode="decimal" value={give} onChange={(e) => setGive(e.target.value)} placeholder={`মালিককে কত দিলেন (হাতে ${taka(d.inHand)})`} />
                    <Button
                        variant="outline"
                        disabled={!(parseFloat(give) > 0)}
                        onClick={() => {
                            st.field_handover(parseFloat(give));
                            setGive('');
                        }}
                    >
                        দিলাম
                    </Button>
                </div>
                <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    <div className="mb-1 flex items-center gap-1 font-medium">
                        <MessageSquareText className="h-3.5 w-3.5" /> মালিক রাত ৯টায় SMS পাবেন:
                    </div>
                    {summarySms(st)}
                </div>
                <Button className={cx('mt-2 w-full')} variant={sentToday ? 'outline' : 'primary'} onClick={st.field_sendSummary}>
                    <Send className="h-4 w-4" /> {sentToday ? 'আবার পাঠান' : 'এখনই মালিককে পাঠান'}
                </Button>
            </Card>

            <EmployerCard />
            <MemoSheet open={memo} onClose={() => setMemo(false)} />
        </div>
    );
}
