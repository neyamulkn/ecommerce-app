// ডেলিভারি রুট — the van man's list for today instead of a paper challan bundle: which shops, in area order,
// what to hand over, how much the shop owes, one tap "পৌঁছে দিয়েছি" and "টাকা নিন" at the door.
// Cash taken here is written in his name → it shows up in tonight's "টাকা জমা" automatically.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Truck, Phone, MapPin, CheckCircle2, Wallet, Smartphone, MessagesSquare, ClipboardList, Printer } from 'lucide-react';
import { printRouteSheet, printChallan, pickRows } from './papers';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, EmptyState, PageHeader, Segmented } from '../../ui/kit';
import { taka, fmtNum, fmtTime, fmtQty, isToday, cx } from '../../lib/format';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { myPOs, poTotal, linesText } from './util';
import CollectForm from './CollectForm';
import { orgAccess } from '../../mock/slices/orgStaff';
import PharmacyLink from './PharmacyLink';

/** Stops for the route sheet: dispatched / memo orders that have a carrier and are not handed over yet (+ today's done). */
export function routeStops(s) {
    return myPOs(s)
        .filter((p) => p.deliveryBy && ['dispatched', 'received'].includes(p.status) && (!p.deliveredAt || isToday(p.deliveredAt)))
        .filter((p) => p.status === 'dispatched' || p.memo)
        .map((p) => {
            const outletId = p.outletId || (p.pharmacyId === 'shifa' ? OUR_OUTLET : null);
            const o = s.supplierOutletBook.find((x) => x.id === outletId);
            return { p, o, onApp: outletId === OUR_OUTLET, done: !!p.deliveredAt };
        })
        .sort((a, b) => Number(a.done) - Number(b.done) || (a.o?.area || '').localeCompare(b.o?.area || ''));
}

export default function Route() {
    const s = useStore();
    const acc = orgAccess(s, 'supplier');
    const { L } = s;
    const own = acc.role === 'delivery'; // the van man sees only his own route
    const stops = routeStops(s).filter((x) => !own || x.p.deliveryBy === acc.member.name);
    const people = own ? [acc.member.name] : [...new Set(stops.map((x) => x.p.deliveryBy))];
    const [who, setWho] = useState(people[0] || '');
    const mine = stops.filter((x) => x.p.deliveryBy === (who || people[0]));
    const left = mine.filter((x) => !x.done);
    return (
        <div className="mx-auto max-w-3xl">
            <PageHeader title="ডেলিভারি রুট" en="Delivery route" subtitle={L('আজ কোন দোকানে কী দিতে হবে — এলাকা অনুযায়ী সাজানো', 'What to deliver to which shop today — sorted by area')} />
            <HowItWorks
                id="supplier-route"
                steps={[
                    { icon: ClipboardList, t: L('আজকের দোকান', 'Today\'s shops') },
                    { icon: Truck, t: L('মাল পৌঁছে দিন', 'Deliver goods') },
                    { icon: Wallet, t: L('দরজায় টাকা নিন', 'Collect at the door') },
                ]}
                note={L('এখানে নেওয়া টাকা আপনার নামে লেখা হয় — রাতের “টাকা জমা”-য় নিজে থেকেই আসে', 'Money taken here is written in your name — it shows in tonight\'s “Hand-in” by itself')}
            />
            {people.length > 1 && <Segmented className="mb-3" value={who || people[0]} onChange={setWho} options={people.map((p) => ({ value: p, label: p }))} />}
            {!stops.length && <EmptyState icon={Truck} title={L('আজ রুটে কিছু নেই', 'Nothing on the route today')} text={L('"অর্ডার → পাঠান"-এ কে নিয়ে যাবে বাছলে তার রুটে উঠবে।', 'Pick who delivers in "Orders → Send" and it goes on their route.')} />}
            {mine.length > 0 && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 text-sm text-muted">
                        {L(`${fmtNum(left.length)}টা দোকান বাকি · মাল ${taka(left.reduce((a, x) => a + poTotal(x.p), 0))}`, `${fmtNum(left.length)} shops left · goods ${taka(left.reduce((a, x) => a + poTotal(x.p), 0))}`)}
                    </p>
                    {/* the van man's paper: shops in order, what to hand, bill, old due, blank "নিলাম ৳" + সই */}
                    {left.length > 0 && (
                        <Button variant="outline" onClick={() => printRouteSheet(s, left, who || people[0])}>
                            <Printer className="h-4 w-4" /> {L('রুটের কাগজ', 'Route sheet')}
                        </Button>
                    )}
                </div>
            )}
            {/* what goes in the van — counted once for all stops, so nothing is left in the godown */}
            {left.length > 1 && (
                <details className="mb-3 rounded-xl bg-slate-50 p-3 text-sm">
                    <summary className="cursor-pointer font-medium">{L(`গাড়িতে তুলুন — ${fmtNum(pickRows(s, left.map((x) => x.p)).length)}টা ওষুধ, সব দোকানের মোট`, `Load the van — ${fmtNum(pickRows(s, left.map((x) => x.p)).length)} medicines, total for all shops`)}</summary>
                    <ul className="mt-2 space-y-1">
                        {pickRows(s, left.map((x) => x.p)).map((r) => (
                            <li key={r.m.id} className="flex justify-between gap-2">
                                <span className="min-w-0 truncate">{r.m.brand}</span>
                                <b className="shrink-0 tabular-nums">{fmtQty(r.base, r.m.pack)}</b>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            <div className="space-y-3">
                {mine.map((x) => <Stop key={x.p.id} {...x} by={who || people[0]} />)}
            </div>
        </div>
    );
}

function Stop({ p, o, onApp, done, by }) {
    const s = useStore();
    const { L } = s;
    const [cash, setCash] = useState(false);
    const name = o?.name || p.pharmacyName || L('দোকান', 'Shop');
    return (
        <Card className={cx('p-4', done && 'opacity-60')}>
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <PharmacyLink id={o?.id}>{name}</PharmacyLink> {onApp && <Badge tone="green"><Smartphone className="h-3 w-3" /> {L('অ্যাপে', 'On app')}</Badge>} {done && <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> {L('দেওয়া হয়েছে', 'Delivered')} {fmtTime(p.deliveredAt)}</Badge>}
                    </div>
                    <div className="text-xs text-muted">
                        {o?.area} · {p.id}
                        {p.memo ? L(' · মেমো দেওয়া', ' · memo given') : ''}
                        {/* a challan lost on the way → print again at the shop (or the office) */}
                        <button type="button" onClick={() => printChallan(s, p)} className="ml-1 inline-flex min-h-8 items-center gap-1 rounded-lg px-1.5 text-brand-700 hover:bg-brand-50">
                            <Printer className="h-3 w-3" /> {L('চালান', 'Challan')}
                        </button>
                    </div>
                </div>
                <div className="text-right">
                    <div className="font-semibold tabular-nums">{taka(poTotal(p))}</div>
                    {o && <div className="text-xs text-rose-700">{L('মোট বাকি', 'Total due')} {taka(o.outstanding)}</div>}
                </div>
            </div>
            <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">{linesText(s, p.lines)}</div>
            {onApp && !done && <p className="mt-2 text-xs text-muted">{L('দোকান অ্যাপে "মাল বুঝে নিন" চাপলে ইনভয়েস দুই খাতায় উঠবে — কম/ভাঙা থাকলে তারা সেখানেই লিখবে।', 'When the shop taps "Receive goods" in the app, the invoice goes in both books — short/broken items they note there.')}</p>}
            {cash && o && (
                <div className="mt-2">
                    {/* the one collection form (CollectForm.jsx) — written in the van man's name for tonight's "টাকা জমা" */}
                    {/* starts at THIS delivery's amount — cash on delivery is the usual case (walkthrough 2026-11-25); full / half stay as chips */}
                    <CollectForm outletId={o.id} by={by} prefill={done ? undefined : poTotal(p)} onDone={() => setCash(false)} onCancel={() => setCash(false)} />
                </div>
            )}
            {!cash && (
                <div className="mt-3 grid grid-cols-4 gap-2">
                    <a href={o?.phone ? `tel:${o.phone}` : undefined} className="flex h-11 items-center justify-center gap-1 rounded-xl border border-line text-sm"><Phone className="h-4 w-4" /> {L('কল', 'Call')}</a>
                    <Link to={`/supplier/messages?o=${o?.id || 'o1'}`} className="flex h-11 items-center justify-center gap-1 rounded-xl border border-line text-sm"><MessagesSquare className="h-4 w-4" /> {L('কথা', 'Chat')}</Link>
                    <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(`${name} ${o?.area || ''}`)}`} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-1 rounded-xl border border-line text-sm"><MapPin className="h-4 w-4" /> {L('ম্যাপ', 'Map')}</a>
                    <Button variant="outline" disabled={!o} onClick={() => setCash(true)}><Wallet className="h-4 w-4" /> {L('টাকা নিন', 'Take money')}</Button>
                </div>
            )}
            {!done && !cash && (
                <Button className="mt-2 w-full" onClick={() => s.sup_markDelivered(p.id)}><CheckCircle2 className="h-4 w-4" /> {L('পৌঁছে দিয়েছি', 'Delivered')}</Button>
            )}
        </Card>
    );
}
