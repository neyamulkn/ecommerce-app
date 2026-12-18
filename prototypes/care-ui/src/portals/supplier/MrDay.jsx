// ভিজিটের লিস্ট — the MR's day, ready before leaving: today's / tomorrow's shops from the route plan, and for each
// shop what it will need (স্টক কম · চেয়েছে · নিয়মিত নেয়) and its due. Kept bare on purpose (non-tech MRs):
//   one big button per shop ("অর্ডার নিন", lines already filled → saving it also logs the visit),
//   one small "অর্ডার নেই" (visit only), the phone as an icon, and ONE button on top that tells every shop at once.
//   Done shops fold to one line at the bottom. Owner / manager: any MR + the route plan (weekday → areas).
// Rules + demo data: mock/slices/mrRoute.js.

import { useEffect, useMemo, useState } from 'react';
import { Phone, MessageCircle, Send, ClipboardList, CheckCircle2, MapPinned, Settings2, Clock, Eye, EyeOff, Wallet } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, CheckRow, ChoiceMenu, EmptyState, FormDrawer, PageHeader } from '../../ui/kit';
import { attnClass } from '../../ui/Motion';
import { cx, digits, fmtNum, fmtQty, taka } from '../../lib/format';
import { orgAccess } from '../../mock/slices/orgStaff';
import { OUR_OUTLET } from '../../mock/supplierSync';
import { WEEKDAY_BN, areasOn, basisOf, routeDay, shopShares, whyText } from '../../mock/slices/mrRoute';
import { useTakeOrder } from './NewOrder';
import CollectForm from './CollectForm';
import { dueBuckets, waTo } from './util';
import useCan from '../../lib/useCan';
import PharmacyLink from './PharmacyLink';

const WHY_TONE = { stock: 'text-red-700', runout: 'text-amber-700', asked: 'text-violet-700', habit: 'text-blue-700' };
const AUTO_HOUR = 19; // tomorrow's shops are told by themselves at 7 pm (real build: job MrEveningNotice)
// what the shop on the app lets me see — one small mark on its card, no extra screen
const SHARE = { always: { icon: Eye, text: 'স্টক দেখা যায়', en: 'Stock visible' }, below: { icon: Eye, text: 'কমলে জানায়', en: 'Tells when low' }, none: { icon: EyeOff, text: 'স্টক দেখায় না — গতবারের হিসাবে', en: 'Stock hidden — from last time' } };
const WEEKDAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Tell shops "আসছি — এগুলো লাগবে?": shop on the app → an order card it only accepts (built from its stock or from its
 * past orders), others → SMS. One toast for the lot.
 */
function useTellShops() {
    const { mr_notify, rs_offer, notify, L } = useStore();
    return (shops, date, { auto = false } = {}) => {
        shops.forEach((x) => {
            if (x.outlet.id === OUR_OUTLET) rs_offer(x.lines.map((l) => ({ medicineId: l.medicineId, qty: l.qty, unit: l.unit })), 'MR-এর ভিজিটের আগে', { basis: basisOf(x.lines), silent: true });
            mr_notify(x.outlet, x.lines, date, { silent: true, auto });
        });
        if (shops.length && !auto) notify(L(`${digits(shops.length)}টা দোকান খবর পেয়েছে — অ্যাপের দোকানে প্রস্তাব, বাকিদের SMS`, `${digits(shops.length)} shops told — app shops got an offer, others an SMS`));
    };
}
// wa.me link (country code added by util waTo)
const waLink = (phone, lines, medicineById) => waTo(phone, `আসসালামু আলাইকুম, Rahman Medicine থেকে বলছি — আসছি। লাগবে? ${lines.map((l) => `${medicineById(l.medicineId)?.brand} ${fmtQty(l.qty, l.unit)}`).join(', ')}`);

export default function MrDay() {
    const st = useStore();
    const { supplierTeam = [], supplierOutletBook = [], medicineById, sup_addVisit, sup_setRoute, sup_routeAuto, sup_setRouteAuto, L } = st;
    const tellShops = useTellShops();
    const acc = orgAccess(st, 'supplier');
    const isMr = acc.role === 'mr';
    const mrs = supplierTeam.filter((m) => /MR/.test(m.role));
    const me = isMr ? mrs.find((m) => m.name === acc.member?.name) : null;
    const [mrId, setMrId] = useState(me?.id || mrs[0]?.id);
    const [plus, setPlus] = useState(0); // 0 = today, 1 = tomorrow
    const takeOrder = useTakeOrder(); // অর্ডার নিন is a page; after sending, the visit is logged "with order" (NewOrder after.visit)
    const [editPlan, setEditPlan] = useState(false);
    const date = useMemo(() => new Date(Date.now() + plus * 864e5), [plus]);
    const wd = date.getDay();
    const today = plus === 0;
    const day = routeDay(st, mrId, date);
    const areas = areasOn(st, mrId, wd);
    const open = day.filter((x) => !x.visited);
    const done = day.filter((x) => x.visited);
    const nLines = open.reduce((a, x) => a + x.lines.length, 0);
    const toCollect = open.reduce((a, x) => a + x.due, 0);
    const toTell = open.filter((x) => x.lines.length && !x.notified);

    const tellAll = () => tellShops(toTell, date);
    // the evening job, run when the page is open after 7 pm (real build: scheduler) — every MR's shops of tomorrow
    const autoDue = sup_routeAuto && new Date().getHours() >= AUTO_HOUR;
    useEffect(() => {
        if (!autoDue) return;
        const tmr = new Date(Date.now() + 864e5);
        const shops = mrs.flatMap((m) => routeDay(st, m.id, tmr)).filter((x) => x.lines.length && !x.notified);
        if (shops.length) tellShops(shops, tmr, { auto: true });
    }, [autoDue]); // eslint-disable-line react-hooks/exhaustive-deps
    const logVisit = (x, withOrder) => sup_addVisit({ mrId, outlet: x.outlet.name, note: withOrder ? 'ভিজিটের লিস্ট থেকে অর্ডার' : 'ভিজিট — অর্ডার নেই', order: withOrder });

    return (
        <div className="mx-auto max-w-2xl pb-24">
            <PageHeader
                title="ভিজিটের লিস্ট"
                en="Visit list"
                subtitle={L('কোন দোকানে কী লাগবে — আগে থেকেই তৈরি', 'What each shop needs — ready in advance')}
                actions={
                    !isMr && (
                        <Button variant="ghost" onClick={() => setEditPlan(true)}>
                            <Settings2 className="h-4 w-4" /> {L('রুট', 'Route')}
                        </Button>
                    )
                }
            />
            <div className="mb-3 flex flex-wrap items-center gap-2">
                {[0, 1].map((p) => (
                    <button key={p} type="button" aria-pressed={plus === p} onClick={() => setPlus(p)} className={cx('min-h-10 rounded-full px-4 text-sm ring-1', plus === p ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                        {p ? L('কাল', 'Tomorrow') : L('আজ', 'Today')}
                    </button>
                ))}
                {!isMr && mrs.length > 1 && <ChoiceMenu label="MR" value={mrId} onChange={setMrId} options={mrs.map((m) => ({ value: m.id, label: m.name }))} />}
            </div>

            {!day.length ? (
                <EmptyState icon={MapPinned} title={L(`${WEEKDAY_BN[wd]}বার কোনো দোকান নেই`, `No shops on ${WEEKDAY_EN[wd]}`)} text={isMr ? L('রুট বসানো হলে এখানে দোকান আসবে।', 'Shops show here once the route is set.') : L('“রুট” থেকে কোন দিন কোন এলাকা, বসিয়ে দিন।', 'Set which area on which day from “Route”.')} compact />
            ) : (
                <>
                    <p className="mb-3 text-sm text-muted">
                        {areas.join(', ') || L('আলাদা করে রাখা দোকান', 'Shops kept separately')} · <b className="text-ink">{L(`${fmtNum(open.length)}টা দোকান`, `${fmtNum(open.length)} shops`)}</b>
                        {nLines ? L(` · ${fmtNum(nLines)}টা ওষুধ`, ` · ${fmtNum(nLines)} medicines`) : ''}
                        {toCollect ? L(` · তুলবেন ${taka(toCollect)}`, ` · collect ${taka(toCollect)}`) : ''}
                    </p>
                    {today && done.length > 0 && (
                        // the day so far — fills a little after each shop (progress-fill, index.css)
                        <div className="mb-3 flex items-center gap-2 text-xs text-muted">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                                <div className="progress-fill h-full rounded-full bg-emerald-500" style={{ width: `${Math.round((done.length / day.length) * 100)}%` }} />
                            </div>
                            <span className="shrink-0 tabular-nums">
                                {fmtNum(done.length)}/{fmtNum(day.length)} {L('হয়ে গেছে', 'done')}
                            </span>
                        </div>
                    )}
                    {toTell.length > 0 &&
                        (!today && sup_routeAuto ? (
                            // tomorrow + auto on: nothing to tap — it goes by itself this evening
                            <p className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                                <Clock className="h-4 w-4" /> {L(`আজ সন্ধ্যা ৭টায় ${fmtNum(toTell.length)}টা দোকান নিজে খবর পাবে`, `${fmtNum(toTell.length)} shops get told by themselves at 7 pm today`)}
                                <button type="button" onClick={tellAll} className="ml-auto text-sm font-medium text-emerald-800 underline">
                                    {L('এখনই', 'Now')}
                                </button>
                            </p>
                        ) : (
                            <Button className="mb-3 w-full" variant="outline" onClick={tellAll}>
                                <Send className="h-4 w-4" /> {L(`${fmtNum(toTell.length)}টা দোকানকে আগে জানান — “${today ? 'আজ' : 'কাল'} আসছি”`, `Tell ${fmtNum(toTell.length)} shops first — “coming ${today ? 'today' : 'tomorrow'}”`)}
                            </Button>
                        ))}
                    <div className="space-y-3">
                        {open.map((x, i) => (
                            <ShopVisit key={x.outlet.id} x={x} first={i === 0} by={mrs.find((m) => m.id === mrId)?.name || 'MR'} share={x.outlet.id === OUR_OUTLET ? SHARE[shopShares(st)] : null} medicineById={medicineById} canAct={today} onOrder={() => takeOrder({ shop: x.outlet.id, lines: x.lines, by: mrs.find((m) => m.id === mrId)?.name, note: x.lines?.length ? L('লিস্ট থেকে ভরা — দোকানে মিলিয়ে নিন।', 'Filled from the list — check at the shop.') : undefined, after: { kind: 'visit', mrId, outlet: x.outlet.name } })} onNoOrder={() => logVisit(x, false)} />
                        ))}
                    </div>
                    {done.length > 0 && (
                        <div className="mt-4 space-y-1.5">
                            {done.map((x) => (
                                <div key={x.outlet.id} className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                                    <CheckCircle2 className="h-4 w-4 shrink-0" /> {x.outlet.name} — {L('হয়ে গেছে', 'done')}
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}

            {editPlan && <RoutePlan mrs={mrs} areasAll={[...new Set(supplierOutletBook.map((o) => o.area))].sort()} plan={st.sup_routePlan || {}} onSet={sup_setRoute} auto={sup_routeAuto} onAuto={sup_setRouteAuto} onClose={() => setEditPlan(false)} />}
        </div>
    );
}

/** One shop: name, due, what to bring (with a short coloured reason) — and one big button. */
function ShopVisit({ x, first, by, share, medicineById, canAct, onOrder, onNoOrder }) {
    const st = useStore();
    const { L } = st;
    const o = x.outlet;
    const ShareIcon = share?.icon;
    const [collect, setCollect] = useState(false);
    const canCollect = useCan()('supplier-collections'); // permission key, not the role name
    const due = x.due > 0 ? dueBuckets(st, o) : null; // oldest unpaid bill + the part past credit days (util)
    return (
        <Card className="space-y-2.5 p-3.5">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <PharmacyLink id={o.id} className="block font-semibold">{o.name}</PharmacyLink>
                    <div className="text-xs text-muted">
                        {o.area}
                        {x.due > 0 && <b className="text-amber-700"> · {L('বাকি', 'due')} {taka(x.due)}</b>}
                        {due?.late && <span className="text-rose-700"> · {L(`${fmtNum(due.oldestDays)} দিনের পুরোনো`, `${fmtNum(due.oldestDays)} days old`)}</span>}
                        {x.notified && L(' · জানানো হয়েছে', ' · told')}
                    </div>
                    {share && (
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <ShareIcon className="h-3 w-3" /> {L(share.text, share.en)}
                        </div>
                    )}
                </div>
                <div className="flex shrink-0 gap-1.5">
                    {/* shop not on the app: the same list goes by WhatsApp too (or a call to confirm) */}
                    {o.id !== OUR_OUTLET && x.lines.length > 0 && (
                        <a href={waLink(o.phone, x.lines, medicineById)} target="_blank" rel="noreferrer" aria-label={L(`${o.name}-কে WhatsApp`, `WhatsApp ${o.name}`)} className="grid h-10 w-10 place-items-center rounded-xl text-emerald-700 ring-1 ring-line hover:bg-emerald-50">
                            <MessageCircle className="h-4 w-4" />
                        </a>
                    )}
                    <a href={`tel:${o.phone}`} aria-label={L(`${o.name}-কে ফোন`, `Call ${o.name}`)} className="grid h-10 w-10 place-items-center rounded-xl ring-1 ring-line hover:bg-slate-50">
                        <Phone className="h-4 w-4" />
                    </a>
                </div>
            </div>
            {x.lines.length ? (
                <ul className="space-y-1 text-sm">
                    {x.lines.map((l) => (
                        <li key={l.medicineId} className="flex items-baseline justify-between gap-2">
                            <span className="min-w-0">
                                {medicineById(l.medicineId)?.brand} <b className="tabular-nums">{fmtQty(l.qty, l.unit)}</b>
                            </span>
                            <span className={cx('shrink-0 text-xs', WHY_TONE[l.why])}>{whyText(l)}</span>
                        </li>
                    ))}
                </ul>
            ) : (
                !x.already.length && <p className="text-sm text-muted">{L('আগাম কিছু নেই — গিয়ে জিজ্ঞেস করুন।', 'Nothing in advance — ask when you visit.')}</p>
            )}
            {/* started already (by the shop or by me) — shown, never offered twice */}
            {x.already.length > 0 && (
                <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                    <b className="font-medium">{L('আগেই চলছে:', 'Already going:')}</b> {x.already.map((a) => `${medicineById(a.medicineId)?.brand} — ${a.text}`).join(' · ')}
                </p>
            )}
            {canAct && collect && (
                // the one collection form (CollectForm.jsx), started at the part past credit days — in this MR's name
                <CollectForm outletId={o.id} by={by} prefill={due?.overdue || ''} onDone={() => setCollect(false)} onCancel={() => setCollect(false)} />
            )}
            {canAct && !collect && (
                <div className="flex items-center gap-2">
                    {/* the day's ONE next action: only the first shop still to visit glows (twice, then stops) */}
                    <Button className={cx('flex-1', attnClass(first))} onClick={onOrder}>
                        <ClipboardList className="h-4 w-4" /> {L('অর্ডার নিন', 'Take order')}
                    </Button>
                    {x.due > 0 && canCollect && (
                        <button type="button" onClick={() => setCollect(true)} className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-50">
                            <Wallet className="h-4 w-4" /> {L('টাকা নিন', 'Take money')}
                        </button>
                    )}
                    <button type="button" onClick={onNoOrder} className="min-h-10 rounded-xl px-3 text-sm text-muted hover:bg-slate-50">
                        {L('অর্ডার নেই', 'No order')}
                    </button>
                </div>
            )}
        </Card>
    );
}

/** Owner / manager: for each MR, which areas on which weekday (tap to add / remove). */
function RoutePlan({ mrs, areasAll, plan, onSet, auto, onAuto, onClose }) {
    const { L } = useStore();
    const [mrId, setMrId] = useState(mrs[0]?.id);
    const row = plan[mrId] || {};
    return (
        <FormDrawer open onClose={onClose} title={L('রুট', 'Route')} subtitle={L('কোন দিন কোন এলাকা — একবার বসালেই প্রতিদিনের লিস্ট নিজে তৈরি হয়', 'Which area on which day — set once and the daily list makes itself')} saveText={L('ঠিক আছে', 'OK')} onSave={() => true}>
            <div className="space-y-3">
                <CheckRow checked={!!auto} onChange={onAuto} label={L('আগের দিন সন্ধ্যা ৭টায় দোকানগুলোকে নিজে জানাবে', 'Tell the shops by itself at 7 pm the day before')} hint={L('অ্যাপের দোকানে প্রস্তাব যাবে, বাকিদের SMS — কাউকে চাপতে হবে না', 'App shops get an offer, others an SMS — no one has to tap')} />
                {mrs.length > 1 && <ChoiceMenu label="MR" value={mrId} onChange={setMrId} options={mrs.map((m) => ({ value: m.id, label: m.name }))} />}
                {[6, 0, 1, 2, 3, 4, 5].map((wd) => {
                    const on = row[wd] || [];
                    return (
                        <div key={wd}>
                            <div className="mb-1.5 text-sm font-medium">
                                {L(`${WEEKDAY_BN[wd]}বার`, WEEKDAY_EN[wd])} {!on.length && <span className="text-xs font-normal text-muted">— {L('ছুটি', 'off')}</span>}
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                                {areasAll.map((a) => {
                                    const sel = on.includes(a);
                                    return (
                                        <button key={a} type="button" aria-pressed={sel} onClick={() => onSet(mrId, wd, sel ? on.filter((v) => v !== a) : [...on, a])} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', sel ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line hover:bg-slate-50')}>
                                            {a}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
        </FormDrawer>
    );
}
