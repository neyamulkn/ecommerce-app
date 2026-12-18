// Staff profile — one page per person. Route /pharmacy/staff/:id (staff list, performance tab, Reports → কর্মী).
// Tabs: সারসংক্ষেপ (target, KPIs vs the period before, vs the team, alerts, 7 days) · বিক্রি ও কাজ (every number opens
// the matching list, breakdowns: payment, busy hours, top medicines, customers, outlets, recent bills) ·
// হাজিরা ও বেতন · কাজের লগ ও অনুমতি. Numbers: staffStats.js (same as Staff → পারফরম্যান্স and Reports → কর্মী).
// Cost / profit only with view_cost; a manager sees only staff of their outlets; targets are set by owner / managers.

import { useMemo, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Phone, Store, Pencil, CalendarDays, Wallet, AlertTriangle, Check, X, Trophy, Target, ChevronRight, ShoppingCart, Undo2, Percent, Boxes, FileText, LogIn, History, Clock, Eye } from 'lucide-react';
import { useStore } from '../../mock/store';
import { PERMS, DEFAULT_PERMS } from '../../mock/slices/pharmacyStock';
import { accessOf, permToRole, ROLE_BN, ROLE_DUTY, ROLE_SCOPE, SCOPE_LABEL, staffRole } from '../../mock/slices/session';
import { attendanceSummary, salaryCalc, monthKey } from '../../mock/slices/workforce';
import { leakAlerts } from './auto/leakWatch';
import LeakProof from './auto/LeakProof';
import { staffStats, staffDetail, rangeOf, inRangeOf, RANGE_OPTS, staffActivity, ACT_CATS } from './staffStats';
import { EditSheet, PERM_BN, STAFF_STATUS } from './Staff';
import { Badge, Button, Card, ChipTabs, EmptyState, Input, Stat, StatusBadge, LinkButton, DetailDrawer, SubTabs } from '../../ui/kit';
import { taka, fmtNum, fmtDate, fmtTime, digits, cx } from '../../lib/format';
import { pharmacyTotalOf } from '../../lib/saleParts';

const METHOD_BN = { Cash: 'ক্যাশ', bKash: 'বিকাশ', Nagad: 'নগদ', Rocket: 'রকেট', Card: 'কার্ড', Due: 'বাকি', Split: 'ভাগ করে' };
const pct = (n) => `${digits(n.toFixed(n < 10 ? 1 : 0))}%`;
/** "▲ 12% আগের চেয়ে" (or ▼); nothing when there is nothing to compare. */
const delta = (now, before, L) => {
    if (!before) return now ? L('আগের সময়ে কিছু ছিল না', 'nothing before') : '';
    const d = ((now - before) / before) * 100;
    if (Math.abs(d) < 0.5) return L('আগের মতোই', 'same as before');
    return `${d > 0 ? '▲' : '▼'} ${pct(Math.abs(d))} ${L('আগের চেয়ে', 'vs before')}`;
};

export default function StaffProfile() {
    const { id } = useParams();
    const st = useStore();
    const { L, stk_staff = [], stk_outlets = [], stk_updateStaff } = st;
    const acc = accessOf(st);
    const [tab, setTab] = useState('overview');
    const [rk, setRk] = useState('month');
    const [custom, setCustom] = useState({ from: '', to: '' });
    const [editing, setEditing] = useState(false);
    const u = stk_staff.find((x) => x.id === id);
    const team = useMemo(() => stk_staff.filter((x) => x.status !== 'inactive' && (acc.scope === 'all' || (x.outlets || []).some((o) => acc.outlets.includes(o)))), [stk_staff, acc.scope, acc.outlets.join()]); // eslint-disable-line react-hooks/exhaustive-deps
    const canSee = u && team.concat(u.status === 'inactive' ? [u] : []).some((x) => x.id === u.id);
    const range = rangeOf(rk, custom);
    const D = useMemo(() => (u ? staffDetail(st, u, team, range) : null), [u, st, team, rk, custom.from, custom.to]); // eslint-disable-line react-hooks/exhaustive-deps
    const month = useMemo(() => (u ? staffStats(st, [u], inRangeOf(rangeOf('month')))[0] : null), [u, st]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!u || !canSee)
        return <EmptyState icon={X} tone="slate" title={L('এই কর্মীকে পাওয়া যায়নি', 'Staff not found')} text={L('লিস্ট থেকে আবার খুলুন।', 'Open again from the staff list.')} actionLabel={L('কর্মীর লিস্ট', 'Staff list')} to="/pharmacy/staff" />;

    const ri = staffRole(st, u.role); // custom roles too (name, base role, own switches)
    const role = ri.role;
    const outletName = (oid) => stk_outlets.find((o) => o.id === oid)?.name || oid;
    const canTarget = ['owner', 'co_owner', 'general_manager', 'manager', 'branch_manager'].includes(acc.role);
    const target = Number(u.target) || 0;
    const daysIn = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    const onPace = target ? (target * new Date().getDate()) / daysIn : 0;

    return (
        <div className="space-y-4">
            <Link to="/pharmacy/staff" className="inline-flex min-h-11 items-center gap-1 text-sm text-brand-700 hover:underline">
                <ArrowLeft className="h-4 w-4" /> {L('কর্মীর লিস্ট', 'Staff list')}
            </Link>

            {/* who */}
            <Card className="p-4">
                <div className="flex flex-wrap items-start gap-3">
                    <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-50 text-xl font-semibold text-brand-800">{u.name[0]}</div>
                    <div className="min-w-0 flex-1 basis-48">
                        <h1 className="text-xl font-semibold">{u.name}</h1>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm">
                            <Badge tone="brand">{ri.bn}</Badge>
                            {u.status !== 'active' && <StatusBadge status={u.status} map={STAFF_STATUS} />}
                            {D.rank > 0 && D.peers > 1 && (
                                <Badge tone={D.rank === 1 ? 'amber' : 'slate'}>
                                    {D.rank === 1 && <Trophy className="h-3 w-3" />} {L(`বিক্রিতে ${fmtNum(D.peers)} জনে ${fmtNum(D.rank)} নম্বর`, `#${D.rank} of ${D.peers} in sales`)}
                                </Badge>
                            )}
                        </div>
                        <p className="mt-1 text-sm text-muted">{ROLE_DUTY[role]}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                            {u.phone && (
                                <a href={`tel:${u.phone}`} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-slate-100 px-2 hover:bg-slate-200">
                                    <Phone className="h-3.5 w-3.5" /> {u.phone}
                                </a>
                            )}
                            {(u.outlets || []).map((o) => (
                                <span key={o} className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-slate-100 px-2">
                                    <Store className="h-3.5 w-3.5" /> {outletName(o).split(' — ')[0]}
                                </span>
                            ))}
                            <span className="inline-flex min-h-9 items-center rounded-lg bg-slate-100 px-2">{L('ডেটা দেখবেন', 'Sees')}: {L(SCOPE_LABEL[ROLE_SCOPE[role]]?.bn, SCOPE_LABEL[ROLE_SCOPE[role]]?.en)}</span>
                            {u.joinedAt && <span className="inline-flex min-h-9 items-center rounded-lg bg-slate-100 px-2">{L('যোগ দিয়েছেন', 'Joined')} {fmtDate(u.joinedAt)}</span>}
                        </div>
                    </div>
                    {u.role !== 'Owner' && (
                        <Button variant="soft" className="w-full sm:w-auto" onClick={() => setEditing(true)}>
                            <Pencil className="h-4 w-4" /> {L('পদ, আউটলেট বদলান', 'Edit role / outlets')}
                        </Button>
                    )}
                </div>
                <TargetBar target={target} done={month.total} onPace={onPace} canSet={canTarget} onSet={(v) => stk_updateStaff(u.id, { target: v })} L={L} />
            </Card>

            <ChipTabs
                aria-label={L('প্রোফাইলের অংশ', 'Profile sections')}
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'overview', label: L('সারসংক্ষেপ', 'Overview') },
                    { value: 'work', label: L('বিক্রি ও কাজ', 'Sales & work') },
                    { value: 'attendance', label: L('হাজিরা ও বেতন', 'Attendance & pay') },
                    { value: 'activity', label: L('কাজের লগ', 'Activity') },
                    { value: 'access', label: L('অনুমতি', 'Access') },
                ]}
            />

            {(tab === 'overview' || tab === 'work') && <RangePicker rk={rk} setRk={setRk} custom={custom} setCustom={setCustom} L={L} />}
            {tab === 'overview' && <Overview u={u} D={D} st={st} L={L} />}
            {tab === 'work' && <Work u={u} D={D} outletName={outletName} L={L} />}
            {tab === 'attendance' && <Attendance u={u} st={st} acc={acc} L={L} />}
            {tab === 'activity' && <ActivityLog u={u} st={st} outletName={outletName} L={L} />}
            {tab === 'access' && <Access u={u} st={st} role={role} L={L} />}

            {editing && <EditSheet u={u} onClose={() => setEditing(false)} />}
        </div>
    );
}

/* ---------- pieces ---------- */

function TargetBar({ target, done, onPace, canSet, onSet, L }) {
    const [edit, setEdit] = useState(false);
    const [v, setV] = useState(target || '');
    if (!target && !canSet) return null;
    const p = target ? Math.min(100, (done / target) * 100) : 0;
    const ahead = done >= onPace;
    return (
        <div className="mt-3 rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <Target className="h-4 w-4 text-brand-700" />
                <span className="font-medium">{L('এই মাসের বিক্রির টার্গেট', 'Sales target this month')}</span>
                {target > 0 && !edit && (
                    <span className="ml-auto tabular-nums">
                        {taka(done)} / {taka(target)} · <b>{pct(p)}</b>
                    </span>
                )}
                {canSet && !edit && (
                    <button onClick={() => setEdit(true)} className="min-h-9 rounded-lg px-2 text-brand-700 hover:bg-brand-50">
                        {target ? L('বদলান', 'Change') : L('টার্গেট দিন', 'Set target')}
                    </button>
                )}
            </div>
            {edit && (
                <div className="mt-2 flex gap-2">
                    <Input autoFocus type="number" inputMode="numeric" min={0} className="max-w-48" placeholder="৳" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (onSet(Math.max(0, Number(v) || 0)), setEdit(false))} />
                    <Button onClick={() => (onSet(Math.max(0, Number(v) || 0)), setEdit(false))}>{L('সেভ', 'Save')}</Button>
                    <Button variant="ghost" onClick={() => setEdit(false)}>{L('থাক', 'Cancel')}</Button>
                </div>
            )}
            {target > 0 && !edit && (
                <>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div className={cx('h-full rounded-full', p >= 100 ? 'bg-emerald-500' : ahead ? 'bg-brand-500' : 'bg-amber-500')} style={{ width: `${p}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted">
                        {p >= 100 ? L('টার্গেট পূরণ হয়েছে 🎉', 'Target reached') : ahead ? L('সময়ের হিসাবে ঠিক পথে আছেন', 'On pace for the month') : L(`সময়ের হিসাবে আজ পর্যন্ত ${taka(Math.round(onPace))} হওয়ার কথা — একটু পিছিয়ে`, `Should be ${taka(Math.round(onPace))} by today — a little behind`)}
                    </p>
                </>
            )}
        </div>
    );
}

function RangePicker({ rk, setRk, custom, setCustom, L }) {
    return (
        <div className="flex flex-wrap items-center gap-2">
            <SubTabs className="mb-0 min-w-0 flex-1" aria-label={L('সময়', 'Period')} value={rk} onChange={setRk} max={5} items={RANGE_OPTS.map((o) => ({ value: o.value, label: L(o.bn, o.en) }))} />
            {rk === 'custom' && (
                <div className="flex items-center gap-2">
                    <Input type="date" className="w-auto" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
                    <span className="text-muted">—</span>
                    <Input type="date" className="w-auto" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
                </div>
            )}
        </div>
    );
}

function Overview({ u, D, st, L }) {
    const { cur, prev, rates, teamAvg } = D;
    const seeCost = accessOf(st).can('view_cost');
    const flags = leakAlerts(st).filter((a) => a.who === u.name);
    const [proof, setProof] = useState(null);
    // last 7 days, one bar a day
    const days = [...Array(7)].map((_, i) => {
        const from = new Date();
        from.setHours(0, 0, 0, 0);
        from.setDate(from.getDate() - (6 - i));
        return { d: from, v: staffStats(st, [u], inRangeOf({ from, to: new Date(from.getTime() + 864e5) }))[0].total };
    });
    const max = Math.max(1, ...days.map((x) => x.v));
    // vs team: higher is better for avg bill / items; lower is better for discount / voids
    const cmp = [
        { k: L('গড় বিল', 'Avg bill'), me: taka(Math.round(cur.avg)), team: taka(Math.round(teamAvg.avg)), good: cur.avg >= teamAvg.avg * 0.9 },
        { k: L('বিলে আইটেম', 'Items / bill'), me: digits(rates.itemsPer.toFixed(1)), team: digits(teamAvg.itemsPer.toFixed(1)), good: rates.itemsPer >= teamAvg.itemsPer * 0.9 },
        { k: L('ছাড়ের হার', 'Discount rate'), me: pct(rates.discountPct), team: pct(teamAvg.discountPct), good: rates.discountPct <= Math.max(1, teamAvg.discountPct * 1.5) },
        { k: L('বিল বাতিলের হার', 'Void rate'), me: pct(rates.voidPct), team: pct(teamAvg.voidPct), good: rates.voidPct <= Math.max(2, teamAvg.voidPct * 1.5) },
    ];
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Stat label={L('বিক্রি', 'Sales')} value={taka(cur.total)} hint={delta(cur.total, prev.total, L)} />
                <Stat label={L('বিল', 'Bills')} value={fmtNum(cur.bills)} hint={delta(cur.bills, prev.bills, L)} />
                <Stat label={L('গড় বিল', 'Avg bill')} value={taka(Math.round(cur.avg))} hint={delta(cur.avg, prev.avg, L)} />
                {seeCost ? <Stat label={L('লাভ', 'Profit')} value={taka(Math.round(cur.profit))} tone="brand" hint={delta(cur.profit, prev.profit, L)} /> : <Stat label={L('বাকিতে বিক্রি', 'Credit sales')} value={taka(cur.due)} />}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <h2 className="mb-1 font-semibold">{L('দলের সাথে তুলনা', 'Compared with the team')}</h2>
                    <p className="mb-2 text-xs text-muted">{L(`একই সময়ে বিক্রি করেছেন এমন ${fmtNum(D.peers)} জনের গড়`, `Average of ${D.peers} people who sold in this period`)}</p>
                    <table className="w-full text-sm">
                        <thead className="text-left text-xs text-muted">
                            <tr>
                                <th className="py-1" />
                                <th className="py-1 text-right">{L('ইনি', 'This person')}</th>
                                <th className="py-1 text-right">{L('দলের গড়', 'Team avg')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {cmp.map((c) => (
                                <tr key={c.k}>
                                    <td className="py-2">{c.k}</td>
                                    <td className={cx('py-2 text-right font-semibold tabular-nums', c.good ? 'text-emerald-700' : 'text-amber-700')}>{c.me}</td>
                                    <td className="py-2 text-right tabular-nums text-muted">{c.team}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Card>

                <Card className="p-4">
                    <h2 className="mb-3 font-semibold">{L('গত ৭ দিনের বিক্রি', 'Last 7 days')}</h2>
                    <div className="flex h-32 items-end gap-2">
                        {days.map((x) => (
                            <div key={x.d.toISOString()} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                                <div className="w-full rounded-t-md bg-brand-500" style={{ height: `${Math.max(2, (x.v / max) * 100)}%` }} title={taka(x.v)} />
                                <span className="text-[11px] text-muted">{x.d.toLocaleDateString(st.lang === 'en' ? 'en-US' : 'bn-BD', { weekday: 'short' })}</span>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            {flags.length > 0 && (
                <Card className="border-amber-200 p-4">
                    <h2 className="mb-2 flex items-center gap-2 font-semibold text-amber-900">
                        <AlertTriangle className="h-4 w-4" /> {L('নজর রাখার মতো (গত ৩০ দিন)', 'Worth a look (30 days)')}
                    </h2>
                    <ul className="space-y-2 text-sm">
                        {flags.map((f) => (
                            <li key={f.key}>
                                <b>{f.title}</b>
                                <div className="text-muted">{digits(f.text)}</div>
                                {f.rows?.length > 0 && (
                                    <LinkButton onClick={() => setProof(f)} className="-ml-2 text-xs">
                                        {L(`প্রমাণ দেখুন (${digits(f.rows.length)})`, `See proof (${f.rows.length})`)}
                                    </LinkButton>
                                )}
                            </li>
                        ))}
                    </ul>
                    <p className="mt-2 text-xs text-muted">{L('এগুলো তথ্য, অভিযোগ নয় — কথা বলে কারণ জেনে নিন।', 'Facts, not accusations — talk and find the reason.')}</p>
                    {proof && <LeakProof alert={proof} onClose={() => setProof(null)} />}
                </Card>
            )}
        </div>
    );
}

/** A number that opens the list behind it (drill-down). */
function Metric({ label, value, hint, to, tone }) {
    const body = (
        <div className={cx('h-full rounded-2xl border border-line bg-white p-3 transition', to && 'hover:border-brand-500')}>
            <div className="flex items-center justify-between text-xs text-muted">
                {label} {to && <ChevronRight className="h-3.5 w-3.5" />}
            </div>
            <div className={cx('mt-1 text-lg font-semibold tabular-nums', tone === 'red' && 'text-rose-700', tone === 'amber' && 'text-amber-700')}>{value}</div>
            {hint && <div className="text-xs text-muted">{hint}</div>}
        </div>
    );
    return to ? (
        <Link to={to} className="block">
            {body}
        </Link>
    ) : (
        body
    );
}

function Bars({ rows, L }) {
    const max = Math.max(1, ...rows.map((r) => r.v));
    if (!rows.length) return <p className="text-sm text-muted">{L('এই সময়ে কিছু নেই', 'Nothing in this period')}</p>;
    return (
        <ul className="space-y-1.5 text-sm">
            {rows.map((r) => (
                <li key={r.k}>
                    <div className="flex justify-between gap-2">
                        <span className="truncate">{r.k}</span>
                        <span className="shrink-0 tabular-nums text-muted">{r.label}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-brand-500" style={{ width: `${(r.v / max) * 100}%` }} />
                    </div>
                </li>
            ))}
        </ul>
    );
}

function Work({ u, D, outletName, L }) {
    const navigate = useNavigate();
    const { cur, rates } = D;
    const q = `staff=${u.id}`;
    const hours = D.byHour.map((v, h) => ({ h, v })).filter((x) => x.v > 0);
    const busy = [...hours].sort((a, b) => b.v - a.v)[0];
    const part = (h) => (h < 5 ? 'রাত' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত');
    const hourLabel = (h) => L(`${part(h)} ${digits(((h + 11) % 12) + 1)}টা`, `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`);
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <Metric label={L('বিল', 'Bills')} value={fmtNum(cur.bills)} hint={taka(cur.total)} to={`/pharmacy/sales?${q}`} />
                <Metric label={L('বাকিতে বিক্রি', 'Credit sales')} value={taka(cur.due)} to={`/pharmacy/sales?${q}&period=due`} />
                <Metric label={L('ছাড় দিয়েছেন', 'Discounts')} value={taka(cur.discount)} hint={L(`বিক্রির ${pct(rates.discountPct)}`, `${pct(rates.discountPct)} of sales`)} tone={cur.discount ? 'amber' : undefined} />
                <Metric label={L('বিল বাতিল', 'Voids')} value={fmtNum(cur.voids)} hint={pct(rates.voidPct)} to={`/pharmacy/sales?${q}&period=void`} tone={cur.voids ? 'red' : undefined} />
                <Metric label={L('ফেরত', 'Returns')} value={fmtNum(cur.returns)} hint={cur.returnAmt ? taka(cur.returnAmt) : ''} to="/pharmacy/returns" />
                <Metric label={L('দিনশেষে ক্যাশ', 'Day-close cash')} value={cur.closings ? (cur.cashDiff ? `${cur.cashDiff < 0 ? '−' : '+'}${taka(Math.abs(Math.round(cur.cashDiff)))}` : L('মিলেছে', 'Matched')) : '—'} hint={cur.closings ? L(`${fmtNum(cur.closings)} বার`, `${cur.closings} times`) : ''} to="/pharmacy/day-close" tone={cur.cashDiff < -1 ? 'red' : undefined} />
                <Metric label={L('প্রেসক্রিপশনের বিল', 'Rx bills')} value={fmtNum(D.rxBills)} hint={cur.noRx ? L(`প্রেসক্রিপশন ছাড়া ${fmtNum(cur.noRx)}`, `${cur.noRx} without Rx`) : ''} to="/pharmacy/registers" tone={cur.noRx ? 'amber' : undefined} />
                <Metric label={L('নাম সহ কাস্টমার', 'Named customers')} value={pct(D.customerPct)} hint={L('বিলে কাস্টমার যোগ করেছেন', 'bills with a customer')} />
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
                <Card className="p-4">
                    <h2 className="mb-2 font-semibold">{L('কীভাবে টাকা নিয়েছেন', 'How they were paid')}</h2>
                    <Bars L={L} rows={Object.entries(D.byMethod).map(([k, v]) => ({ k: L(METHOD_BN[k] || k, k), v, label: taka(v) })).sort((a, b) => b.v - a.v)} />
                </Card>
                <Card className="p-4">
                    <h2 className="mb-1 font-semibold">{L('কখন বেশি বিক্রি', 'Busy hours')}</h2>
                    {busy && <p className="mb-2 text-xs text-muted">{L(`সবচেয়ে বেশি ${hourLabel(busy.h)}`, `Busiest around ${hourLabel(busy.h)}`)}</p>}
                    <Bars L={L} rows={hours.map((x) => ({ k: hourLabel(x.h), v: x.v, label: taka(x.v) }))} />
                </Card>
                <Card className="p-4">
                    <h2 className="mb-2 font-semibold">{L('বেশি বিক্রি করা ওষুধ', 'Top medicines')}</h2>
                    <Bars L={L} rows={D.topMeds.map((x) => ({ k: x.med.brand, v: x.n, label: L(`${fmtNum(x.n)} বিলে`, `${x.n} bills`) }))} />
                </Card>
            </div>

            {Object.keys(cur.byOutlet).length > 1 && (
                <Card className="p-4">
                    <h2 className="mb-2 font-semibold">{L('কোন আউটলেটে কত', 'By outlet')}</h2>
                    <Bars L={L} rows={Object.entries(cur.byOutlet).map(([k, v]) => ({ k: outletName(k), v, label: taka(v) }))} />
                </Card>
            )}

            <Card className="p-4">
                <div className="mb-2 flex items-center justify-between">
                    <h2 className="font-semibold">{L('বিলগুলো', 'Bills')}</h2>
                    {cur.list.length > 8 && (
                        <button onClick={() => navigate(`/pharmacy/sales?${q}`)} className="min-h-9 text-sm text-brand-700 hover:underline">
                            {L(`সব ${fmtNum(cur.list.length)}টি দেখুন →`, `All ${cur.list.length} →`)}
                        </button>
                    )}
                </div>
                {cur.list.length ? (
                    <ul className="divide-y divide-line text-sm">
                        {[...cur.list].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 8).map((x) => (
                            <li key={x.id} className="flex justify-between gap-2 py-2">
                                <span className="truncate">
                                    {x.id} · {fmtDate(x.at)} {fmtTime(x.at)} · {L(METHOD_BN[x.method] || x.method, x.method)}
                                    {Object.keys(cur.byOutlet).length > 1 ? ` · ${outletName(x.outletId || 'main').split(' — ')[0]}` : ''}
                                </span>
                                <span className="tabular-nums">{taka(pharmacyTotalOf(x))}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-sm text-muted">{L('এই সময়ে কোনো বিল নেই।', 'No bills in this period.')}</p>
                )}
            </Card>
        </div>
    );
}

function Attendance({ u, st, acc, L }) {
    const mk = monthKey();
    const att = attendanceSummary(st, u.id, mk);
    const pay = acc.can('view_cost') || ['owner', 'co_owner', 'accountant'].includes(acc.role) ? salaryCalc(st, u.id, mk) : null;
    return (
        <Card className="p-4">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
                <CalendarDays className="h-4 w-4" /> {L('এই মাসের হাজিরা', 'Attendance this month')}
            </h2>
            {att.scheduled ? (
                <div className="grid grid-cols-2 gap-2 text-center text-sm sm:grid-cols-4">
                    <div className="rounded-xl bg-slate-50 p-2"><div className="text-lg font-semibold">{fmtNum(att.scheduled)}</div><div className="text-xs text-muted">{L('কাজের দিন', 'Shifts')}</div></div>
                    <div className="rounded-xl bg-emerald-50 p-2"><div className="text-lg font-semibold">{fmtNum(att.present)}</div><div className="text-xs text-muted">{L('উপস্থিত', 'Present')}</div></div>
                    <div className="rounded-xl bg-amber-50 p-2"><div className="text-lg font-semibold">{fmtNum(att.late)}</div><div className="text-xs text-muted">{L(`দেরি (${fmtNum(att.lateMin)} মিনিট)`, `Late (${att.lateMin} min)`)}</div></div>
                    <div className="rounded-xl bg-rose-50 p-2"><div className="text-lg font-semibold">{fmtNum(att.absent)}</div><div className="text-xs text-muted">{L('অনুপস্থিত', 'Absent')}</div></div>
                </div>
            ) : (
                <p className="text-sm text-muted">{L('শিফট দেওয়া নেই — হাজিরা পাতা থেকে শিফট ঠিক করুন।', 'No shifts set — set them on the attendance page.')}</p>
            )}
            {pay && pay.basic > 0 && (
                <div className="mt-3 space-y-1 rounded-xl border border-line p-3 text-sm">
                    <div className="flex justify-between"><span>{L('মূল বেতন + ভাতা', 'Basic + allowance')}</span><span className="tabular-nums">{taka(Math.round((pay.basic || 0) + (pay.allowance || 0)))}</span></div>
                    {(pay.absentDeduct || pay.lateDeduct) > 0 && <div className="flex justify-between text-rose-700"><span>{L('অনুপস্থিত / দেরির কাটা', 'Absent / late deduction')}</span><span className="tabular-nums">− {taka(Math.round((pay.absentDeduct || 0) + (pay.lateDeduct || 0)))}</span></div>}
                    {pay.advance > 0 && <div className="flex justify-between"><span>{L('অগ্রিম নেওয়া', 'Advance taken')}</span><span className="tabular-nums">− {taka(Math.round(pay.advance))}</span></div>}
                    <div className="flex justify-between border-t border-line pt-1 font-semibold">
                        <span className="flex items-center gap-1.5"><Wallet className="h-4 w-4" /> {L('এ মাসে পাবেন (এখন পর্যন্ত)', 'Due this month (so far)')}</span>
                        <span className="tabular-nums">{taka(Math.round(pay.net))}</span>
                    </div>
                </div>
            )}
            <LinkButton to="/pharmacy/attendance" arrow className="mt-3">{L('হাজিরা ও বেতনের পাতা', 'Attendance & salary page')}</LinkButton>
        </Card>
    );
}

const CAT_ICON = { sale: ShoppingCart, undo: Undo2, price: Percent, cash: Wallet, stock: Boxes, rx: FileText, system: LogIn };
const SEV = { warn: { bn: 'নজর দিন', en: 'Check', tone: 'amber' }, critical: { bn: 'জরুরি', en: 'Urgent', tone: 'red' } };
const dayLabel = (iso, L) => {
    const d = new Date(iso);
    const t = new Date();
    t.setHours(0, 0, 0, 0);
    const diff = Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return diff === 0 ? L('আজ', 'Today') : diff === 1 ? L('গতকাল', 'Yesterday') : fmtDate(iso);
};

/**
 * কাজের লগ — like the admin profile's activity feed, split by kind of work: a tab per category (with counts),
 * date range + search + reset, grouped by day (pill + count), each row: icon, what happened, category / severity /
 * outlet badges, time; tap → details with a link to the record. 25 at a time.
 */
function ActivityLog({ u, st, outletName, L }) {
    const all = useMemo(() => staffActivity(st, u), [st, u]);
    const [cat, setCat] = useState('all');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [q, setQ] = useState('');
    const [onlyFlag, setOnlyFlag] = useState(false);
    const [shown, setShown] = useState(25);
    const [open, setOpen] = useState(null);
    const multi = (st.stk_outlets || []).length > 1;
    const inDates = (e) => (!from || e.at >= from) && (!to || e.at.slice(0, 10) <= to);
    const s = q.trim().toLowerCase();
    const base = all.filter((e) => inDates(e) && (!s || `${e.title} ${e.detail}`.toLowerCase().includes(s)) && (!onlyFlag || e.severity !== 'info'));
    const count = (k) => base.filter((e) => e.cat === k).length;
    const list = cat === 'all' ? base : base.filter((e) => e.cat === cat);
    const page = list.slice(0, shown);
    const groups = page.reduce((acc, e) => {
        const k = dayLabel(e.at, L);
        (acc[k] ||= []).push(e);
        return acc;
    }, {});
    const dirty = from || to || q || onlyFlag || cat !== 'all';
    const catOf = (k) => ACT_CATS.find((c) => c.key === k);

    return (
        <div className="space-y-3">
            <Card className="p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                        <h2 className="font-semibold">{L('কাজের লগ', 'Activity')}</h2>
                        <p className="text-sm text-muted">{L('এই কর্মী যা যা করেছেন — বিক্রি, বাতিল, ক্যাশ, স্টক, প্রেসক্রিপশন, লগইন — সব রেকর্ড থেকে এক জায়গায়।', 'Everything this person did, from every record, in one place.')}</p>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:w-[640px] lg:grid-cols-[1fr_1fr_1.3fr_auto]">
                        <label className="text-xs text-muted">
                            {L('থেকে', 'From')}
                            <Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
                        </label>
                        <label className="text-xs text-muted">
                            {L('পর্যন্ত', 'To')}
                            <Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
                        </label>
                        <label className="text-xs text-muted">
                            {L('খুঁজুন', 'Search')}
                            <Input placeholder={L('বিল নং, ওষুধ, কারণ…', 'Bill no, medicine, reason…')} value={q} onChange={(e) => setQ(e.target.value)} />
                        </label>
                        <div className="flex items-end">
                            <Button variant="ghost" disabled={!dirty} onClick={() => (setFrom(''), setTo(''), setQ(''), setOnlyFlag(false), setCat('all'), setShown(25))}>
                                {L('রিসেট', 'Reset')}
                            </Button>
                        </div>
                    </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ChipTabs
                        aria-label={L('কাজের ধরন', 'Kind of work')}
                        value={cat}
                        onChange={(v) => (setCat(v), setShown(25))}
                        max={8}
                        items={[{ value: 'all', label: L('সব', 'All'), count: fmtNum(base.length) }, ...ACT_CATS.map((c) => ({ value: c.key, label: L(c.bn, c.en), count: fmtNum(count(c.key)) }))]}
                    />
                    <label className="ml-auto flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                        <input type="checkbox" checked={onlyFlag} onChange={(e) => setOnlyFlag(e.target.checked)} className="h-4 w-4" />
                        {L('শুধু নজর দেওয়ার মতো', 'Only items to check')}
                    </label>
                </div>
            </Card>

            {page.length ? (
                Object.entries(groups).map(([day, rows]) => (
                    <section key={day}>
                        <div className="mb-2 flex items-center gap-3">
                            <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-bold text-slate-600">{day}</span>
                            <div className="flex-1 border-t border-line" />
                            <span className="text-xs text-muted">{L(`${fmtNum(rows.length)}টি কাজ`, `${rows.length} events`)}</span>
                        </div>
                        <Card className="divide-y divide-line overflow-hidden">
                            {rows.map((e) => {
                                const c = catOf(e.cat);
                                const Icon = CAT_ICON[e.cat] || History;
                                return (
                                    <button key={e.id} onClick={() => setOpen(e)} className={cx('flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50', e.severity === 'critical' && 'bg-rose-50/40')}>
                                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
                                            <Icon className="h-4 w-4" />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-medium">{e.title}</span>
                                                <Badge tone={c?.tone}>{L(c?.bn, c?.en)}</Badge>
                                                {SEV[e.severity] && <Badge tone={SEV[e.severity].tone}>{L(SEV[e.severity].bn, SEV[e.severity].en)}</Badge>}
                                                {multi && e.outletId && <Badge>{outletName(e.outletId).split(' — ')[0]}</Badge>}
                                            </span>
                                            {e.detail && <span className="mt-0.5 block truncate text-sm text-muted">{e.detail}</span>}
                                            <span className="mt-1 flex items-center gap-1 text-xs text-muted">
                                                <Clock className="h-3 w-3" /> {fmtTime(e.at)}
                                            </span>
                                        </span>
                                        <Eye className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                                    </button>
                                );
                            })}
                        </Card>
                    </section>
                ))
            ) : (
                <Card>
                    <EmptyState compact tone="slate" icon={History} title={L('এই বাছাইয়ে কোনো কাজ নেই', 'No activity for this filter')} text={dirty ? L('ফিল্টার বদলান বা রিসেট করুন।', 'Change or reset the filters.') : L('কাজ করলে এখানে নিজে থেকেই লেখা হবে।', 'Work shows up here by itself.')} />
                </Card>
            )}
            {list.length > shown && (
                <Button variant="soft" className="w-full" onClick={() => setShown(shown + 25)}>
                    {L(`আরও দেখুন (${fmtNum(list.length - shown)}টি বাকি)`, `Show more (${list.length - shown} left)`)}
                </Button>
            )}

            {open && (
                <DetailDrawer open onClose={() => setOpen(null)} title={open.title} subtitle={`${fmtDate(open.at)} ${fmtTime(open.at)}`}>
                    <dl className="space-y-2 text-sm">
                        <div className="flex justify-between gap-3"><dt className="text-muted">{L('কে', 'Who')}</dt><dd>{u.name}</dd></div>
                        <div className="flex justify-between gap-3"><dt className="text-muted">{L('ধরন', 'Kind')}</dt><dd>{L(catOf(open.cat)?.bn, catOf(open.cat)?.en)}</dd></div>
                        {open.detail && <div className="flex justify-between gap-3"><dt className="text-muted">{L('বিস্তারিত', 'Details')}</dt><dd className="text-right">{open.detail}</dd></div>}
                        {open.outletId && <div className="flex justify-between gap-3"><dt className="text-muted">{L('আউটলেট', 'Outlet')}</dt><dd>{outletName(open.outletId)}</dd></div>}
                        <div className="flex justify-between gap-3"><dt className="text-muted">{L('গুরুত্ব', 'Severity')}</dt><dd>{SEV[open.severity] ? L(SEV[open.severity].bn, SEV[open.severity].en) : L('সাধারণ', 'Normal')}</dd></div>
                    </dl>
                    {open.link && (
                        <LinkButton to={open.link} arrow className="mt-4">
                            {L('রেকর্ডটা খুলুন', 'Open the record')}
                        </LinkButton>
                    )}
                </DetailDrawer>
            )}
        </div>
    );
}

/** অনুমতি — what this role may do (same switches as Staff → রোল ও অনুমতি). */
function Access({ u, st, role, L }) {
    const ri = staffRole(st, u.role);
    const perms = ri.perms;
    return (
        <Card className="p-4">
            <h2 className="mb-1 font-semibold">{L('কী কী করতে পারেন', 'What they may do')}</h2>
            <p className="mb-3 text-sm text-muted">{L(`${ri.bn} পদের অনুমতি — একই পদের সবার জন্য একই।`, 'Permissions of this role — same for everyone in it.')}</p>
            <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
                {PERMS.map((p) => {
                    const on = perms[p.key] || role === 'owner';
                    return (
                        <li key={p.key} className={cx('flex min-h-9 items-center gap-2 rounded-lg px-2', on ? 'bg-emerald-50' : 'text-slate-400')}>
                            {on ? <Check className="h-4 w-4 text-emerald-600" /> : <X className="h-4 w-4" />} {PERM_BN[p.key] || p.label}
                            {p.sensitive && on && <Badge tone="amber" className="ml-auto">{L('সংবেদনশীল', 'Sensitive')}</Badge>}
                        </li>
                    );
                })}
            </ul>
            <LinkButton to="/pharmacy/staff" arrow className="mt-3">{L('অনুমতি বদলাতে: কর্মী → রোল ও অনুমতি', 'Change in Staff → Roles')}</LinkButton>
        </Card>
    );
}
