// Stock → "বিক্রির গতি": what sells fast / slow, what runs out soon, and what next month will ask for.
// Top to bottom = what to do first: (1) next month's season — tick, one tap early order (one PO per supplier);
// (2) fast sellers running out; (3) the full list by speed with days left. Numbers: demandPlan.js.

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, AlertTriangle, ShoppingCart, Snowflake } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Card, ChipTabs, SubTabs } from '../../../ui/kit';
import { fmtQty, fmtNum, digits, taka, cx } from '../../../lib/format';
import { salesSpeed, seasonOutlook, fastRunningOut, SPEED_BN, monthBn } from './demandPlan';
import FestivalCard from './FestivalCard';
import CourseDemand, { useCourseDemand } from './CourseDemand';
import { festivalOutlook } from './festivals';

/** One line on the Stock page when there is something to act on (it lives on a tab behind "আরও" on phones). */
export function SpeedNudge({ onOpen }) {
    const st = useStore();
    const { L } = st;
    const run = useMemo(() => fastRunningOut(st), [st.batches, st.medicines, st.sales]); // eslint-disable-line react-hooks/exhaustive-deps
    const season = useMemo(() => seasonOutlook(st), [st.medicines, st.sales, st.purchaseOrders]); // eslint-disable-line react-hooks/exhaustive-deps
    const fest = useMemo(() => festivalOutlook(st).find((f) => f.show), [st.medicines, st.sales, st.purchaseOrders, st.aw_festivalEdits, st.aw_ownFestivals]); // eslint-disable-line react-hooks/exhaustive-deps
    const bits = [
        run.length && L(`বেশি বিক্রির ${digits(run.length)}টা ওষুধ শেষ হতে চলেছে`, `${run.length} fast sellers running out`),
        season.show && L(`${monthBn(season.month)}-এ ${digits(season.todo.length)}টার চাহিদা বাড়বে`, `${season.todo.length} rise in ${monthBn(season.month)}`),
        fest && L(`${fest.name} ${digits(fest.daysTo)} দিন পরে`, `${fest.name} in ${fest.daysTo} days`),
    ].filter(Boolean);
    if (!bits.length) return null;
    return (
        <button type="button" onClick={onOpen} className={cx('mb-3 flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 text-left text-sm', run.length ? 'border-rose-200 bg-rose-50/60' : 'border-violet-200 bg-violet-50/60')}>
            <TrendingUp className={cx('h-4 w-4 shrink-0', run.length ? 'text-rose-600' : 'text-violet-600')} />
            <span className="min-w-0 flex-1">{bits.join(' · ')}</span>
            <span className="shrink-0 font-medium text-brand-700">{L('বিক্রির গতি →', 'Sales speed →')}</span>
        </button>
    );
}

const daysText = (d, L = (bn) => bn) => (d === Infinity ? '—' : d < 1 ? L('আজই শেষ হবে', 'runs out today') : L(`~${digits(Math.round(d))} দিন চলবে`, `~${Math.round(d)} days left`));

export default function SpeedTab() {
    const st = useStore();
    const { createPO, L } = st;
    const nav = useNavigate();
    const rows = useMemo(() => salesSpeed(st), [st.batches, st.medicines, st.sales]); // eslint-disable-line react-hooks/exhaustive-deps
    const season = useMemo(() => seasonOutlook(st), [st.medicines, st.sales]); // eslint-disable-line react-hooks/exhaustive-deps
    const running = useMemo(() => fastRunningOut(st), [rows]); // eslint-disable-line react-hooks/exhaustive-deps
    const [cls, setCls] = useState('fast');
    const rxNeed = useCourseDemand(); // ongoing prescriptions of this shop's customers (lib/medCourse.js)
    const fests = useMemo(() => festivalOutlook(st).filter((x) => x.show), [st.medicines, st.sales, st.purchaseOrders, st.aw_festivalEdits, st.aw_ownFestivals]); // eslint-disable-line react-hooks/exhaustive-deps
    // Three short sub-tabs instead of one long page; opens on the one that needs action.
    const [sub, setSub] = useState(() => (running.length ? 'now' : season.todo.length || fests.length ? 'plan' : 'all'));
    const [skip, setSkip] = useState({}); // season items start ticked (not yet ordered ones); untick to leave out
    const isOn = (it) => !it.ordered && !skip[it.m.id];

    const orderSeason = () => {
        const bySup = {};
        for (const it of season.items.filter((x) => isOn(x) && x.supplier)) (bySup[it.supplier.id] ||= []).push({ medicineId: it.m.id, unit: it.unit, qty: it.boxes, rate: Math.round(it.m.cost * it.m.pack[0].base) });
        Object.entries(bySup).forEach(([sid, lines]) => createPO({ supplierId: Number(sid), lines, fromRequest: null, note: season.seasonNote }));
        nav('/pharmacy/buy-list?tab=po');
    };
    const list = rows.filter((r) => r.cls === cls);
    const ticked = season.items.filter(isOn);

    return (
        <div className="space-y-4">
            <SubTabs
                aria-label={L('বিক্রির গতির ভাগ', 'Sections')}
                value={sub}
                onChange={setSub}
                items={[
                    { value: 'now', label: L('আজ করতে হবে', 'Do today'), count: running.length ? fmtNum(running.length) : undefined },
                    { value: 'rx', label: L('রোগীদের চলমান ওষুধ', 'Ongoing prescriptions'), count: rxNeed.length ? fmtNum(rxNeed.length) : undefined },
                    { value: 'plan', label: L('মৌসুম ও উৎসব', 'Season & festivals'), count: season.todo.length + fests.length ? fmtNum(season.todo.length + fests.length) : undefined },
                    { value: 'all', label: L('সব ওষুধের গতি', 'All medicines'), count: fmtNum(rows.length) },
                ]}
            />
            {sub === 'now' && !running.length && (
                <Card className="p-4 text-sm">
                    <p className="font-medium">{L('এখন জরুরি কিছু নেই 👍', 'Nothing urgent right now')}</p>
                    <p className="mt-1 text-muted">{L('বেশি বিক্রির কোনো ওষুধ শেষ হতে চলেনি।', 'No fast seller is running out.')}</p>
                    {(season.todo.length > 0 || fests.length > 0) && (
                        <button type="button" onClick={() => setSub('plan')} className="mt-2 min-h-11 font-medium text-brand-700">
                            {L('সামনের মৌসুম / উৎসবের জন্য আগে থেকে রাখুন →', 'Stock up for the coming season / festival →')}
                        </button>
                    )}
                </Card>
            )}
            {sub === 'now' && running.length > 0 && (
                <Card className="border-rose-200 p-4">
                    <div className="flex items-center gap-2 font-semibold text-rose-800">
                        <AlertTriangle className="h-4 w-4" /> {L('বেশি বিক্রির ওষুধ শেষ হতে চলেছে', 'Fast sellers running out')}
                    </div>
                    <p className="mt-1 text-xs text-muted">{L('এগুলো না থাকলে কাস্টমার অন্য দোকানে যায় — আজকের অর্ডারে নিজে থেকে আছে, পাঠিয়ে দিন।', 'Customers go elsewhere without these — they are on today’s order.')}</p>
                    <ul className="mt-2 space-y-1.5 text-sm">
                        {running.map((r) => (
                            <li key={r.m.id} className="flex items-center justify-between gap-2">
                                <span className="min-w-0 truncate">{r.m.brand}</span>
                                <span className="shrink-0 font-medium text-rose-700">
                                    {L('স্টক', 'Stock')} {r.qty ? fmtQty(r.qty, r.m.pack) : L('নেই', 'none')} · {daysText(r.daysLeft, L)}
                                </span>
                            </li>
                        ))}
                    </ul>
                    <Button variant="outline" className="mt-3" onClick={() => nav('/pharmacy')}>{L('আজকের অর্ডার দেখুন', 'See today’s order')}</Button>
                </Card>
            )}

            {sub === 'plan' && season.todo.length > 0 && (
                <Card className="border-violet-200 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <Snowflake className="h-4 w-4 text-violet-600" />
                        <h3 className="font-semibold">{L(`${monthBn(season.month)}-এ চাহিদা বাড়বে`, `Demand rises in ${monthBn(season.month)}`)}</h3>
                        <Badge tone="violet">{L(`${digits(season.daysToStart)} দিন বাকি`, `${season.daysToStart} days left`)}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted">{L('গত বছরগুলোর বিক্রি দেখে — মৌসুম শুরুর আগেই বাড়তি রাখুন, নইলে প্রথম সপ্তাহে শেষ হয়ে যায়।', 'From past years — stock up before the rush.')}</p>
                    <ul className="mt-3 space-y-2">
                        {season.items.map((it) => (
                            <li key={it.m.id}>
                                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-line p-2.5 hover:bg-slate-50">
                                    <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" disabled={it.ordered} checked={isOn(it)} onChange={() => setSkip((p) => ({ ...p, [it.m.id]: !p[it.m.id] }))} />
                                    <span className="min-w-0 flex-1">
                                        <span className="flex flex-wrap items-center gap-1.5 font-medium">
                                            {it.m.brand} <Badge tone="violet">+{digits(it.upPct)}%</Badge>{it.ordered && <Badge tone="green">✓ {L('আগাম অর্ডার দেওয়া', 'Ordered early')}</Badge>}
                                        </span>
                                        <span className="block text-xs text-muted">
                                            {it.why} · {L('দিনে', 'per day')} {fmtQty(Math.round(it.nowDaily), it.m.pack)} → {fmtQty(Math.round(it.nextDaily), it.m.pack)} · {it.supplier?.name}
                                        </span>
                                    </span>
                                    <span className="shrink-0 text-right text-sm">
                                        <span className="block text-[11px] text-muted">{L('বাড়তি রাখুন', 'Keep extra')}</span>
                                        <b>{fmtQty(it.boxes, it.unit)}</b>
                                    </span>
                                </label>
                            </li>
                        ))}
                    </ul>
                    <Button className="mt-3 w-full" disabled={!ticked.length} onClick={orderSeason}>
                        <ShoppingCart className="h-4 w-4" /> {L(`আগাম অর্ডার দিন (${digits(ticked.length)}টা) — সাপ্লায়ার অনুযায়ী আলাদা`, `Order early (${ticked.length})`)}
                    </Button>
                </Card>
            )}

            {sub === 'plan' && season.items.length > 0 && season.todo.length === 0 && (
                <div className="flex min-h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 text-sm text-emerald-900">
                    <Snowflake className="h-4 w-4 shrink-0" /> {L(`${monthBn(season.month)}-এর মৌসুমের আগাম অর্ডার দেওয়া হয়েছে (${digits(season.items.length)}টা ওষুধ)`, `Early order for ${monthBn(season.month)} placed (${season.items.length})`)}
                </div>
            )}

            {sub === 'plan' && <FestivalCard />}

            {sub === 'rx' && <CourseDemand />}
            {sub === 'all' && (
            <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-brand-700" />
                    <h3 className="font-semibold">{L('কোনটা কত বিক্রি হয়', 'How fast each sells')}</h3>
                </div>
                <p className="mt-1 text-xs text-muted">{L('টাকার হিসাবে ভাগ করা: "বেশি বিক্রি" = যেগুলো থেকে দোকানের বেশিরভাগ টাকা (~৭০%) আসে — দাম বেশি হলে দিনে অল্প বিক্রি হলেও এখানে থাকে। এগুলো কখনো শেষ হতে দেবেন না; "কম বিক্রি" / "বিক্রি নেই" কম করে কিনুন।', 'Grouped by money: "fast" = the medicines bringing most (~70%) of the money — an expensive one can be here even with few sales a day. Never let them run out; buy slow ones in small lots.')}</p>
                <ChipTabs className="mt-2" aria-label={L('গতি', 'Speed')} value={cls} onChange={setCls} items={Object.entries(SPEED_BN).map(([k, v]) => ({ value: k, label: v.bn, count: fmtNum(rows.filter((r) => r.cls === k).length) }))} />
                <ul className="mt-2 divide-y divide-line">
                    {list.map((r) => {
                        const soon = r.daysLeft <= r.lead + 6;
                        return (
                            <li key={r.m.id} className="flex items-center gap-2 py-2 text-sm">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">{r.m.brand}</div>
                                    <div className="text-xs text-muted">
                                        {r.daily > 0 ? L(`দিনে ~${fmtQty(Math.max(1, Math.round(r.daily)), r.m.pack)} (~${taka(Math.round(r.valuePerDay))})`, `~${Math.round(r.daily)}/day (~${taka(Math.round(r.valuePerDay))})`) : L('২৮ দিনে বিক্রি হয়নি', 'No sale in 28 days')} · {L('স্টক', 'Stock')} {r.qty ? fmtQty(r.qty, r.m.pack) : L('নেই', 'none')}
                                    </div>
                                </div>
                                {r.daily > 0 && <span className={cx('shrink-0 text-xs font-medium', soon ? 'text-rose-700' : r.daysLeft > 90 ? 'text-amber-700' : 'text-muted')}>{daysText(r.daysLeft, L)}{r.daysLeft > 90 && r.daysLeft !== Infinity ? L(' — বেশি কেনা', ' — overstocked') : ''}</span>}
                            </li>
                        );
                    })}
                    {!list.length && <li className="py-3 text-sm text-muted">{L('এই ভাগে কিছু নেই', 'Nothing here')}</li>}
                </ul>
            </Card>
            )}
        </div>
    );
}
