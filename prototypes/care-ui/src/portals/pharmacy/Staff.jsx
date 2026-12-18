// Staff & Outlets — one user, many outlets. Roles are simple presets in plain Bangla (what the role can do in one line);
// the full permission grid is only under "Advanced". Permission = Role + Outlet + Action + Data scope.
// Tabs: Staff · Roles · Performance (from real sales rows: cashier) · Activity / Audit.

import { useEffect, useMemo, useState } from 'react';
import { UserPlus, Shield, History, Store, Lock, Phone, UserX, UserCheck, ChevronDown, Trophy, CalendarDays, Check, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../mock/store';
import RolesManager from '../../ui/RolesManager';
import { permMap } from '../../lib/permCatalog';
import { ROLES, PERMS, DEFAULT_PERMS } from '../../mock/slices/pharmacyStock';
import { accessOf, permToRole, ROLE_BN, ROLE_LABEL, ROLE_DUTY, ROLE_SCOPE, SCOPE_LABEL } from '../../mock/slices/session';
import { attendanceSummary, monthKey } from '../../mock/slices/workforce';
import { Badge, Button, Card, CheckRow, ChipTabs, ChoiceMenu, Field, Input, LinkButton, PageHeader, Select, Stat, StatusBadge, Segmented, EmptyState, DetailDrawer, FormDrawer } from '../../ui/kit';
import { fmtDate, fmtTime, fmtNum, digits, taka, cx } from '../../lib/format';
import { askConfirm } from './Attendance';
import { seatsOf } from '../../lib/seats';
import { staffStats, inPeriodFn, PERIOD_OPTS } from './staffStats';

export const STAFF_STATUS = { invited: { bn: 'আমন্ত্রণ পাঠানো', en: 'Invited', tone: 'blue' }, inactive: { bn: 'বন্ধ', en: 'Suspended', tone: 'red' }, paused: { bn: 'প্ল্যানের কারণে বন্ধ', en: 'Paused by plan', tone: 'amber' } };
const ACTION_BN = {
    Sale: 'বিক্রি',
    Adjustment: 'স্টক ঠিক করা',
    Purchase: 'কেনা',
    'Goods Receive': 'মাল বুঝে নেওয়া',
    'Purchase Return': 'কেনা ফেরত',
    'Expiry Claim': 'মেয়াদ ক্লেইম',
    Void: 'বিল বাতিল',
    'Discount above cap': 'সীমার বেশি ছাড়',
    'Stock adjustment': 'স্টক ঠিক করা',
    'Permission changed': 'অনুমতি বদল',
    'Price override': 'দাম বদল',
};
const METHOD_BN = { Cash: 'ক্যাশ', Card: 'কার্ড', Due: 'বাকি', Credit: 'বাকি', Mixed: 'মিশ্র' };

const ROLE_TONE = { Owner: 'brand', Co_owner: 'brand', General_manager: 'violet', Branch_manager: 'violet', Manager: 'violet', Pharmacist: 'green', Accountant: 'amber', Inventory_manager: 'blue', Purchase_manager: 'blue', Store: 'amber', Cashier: 'blue', Sales_staff: 'slate' };
export const PERM_BN = {
    price_override: 'দাম বদলাতে পারবে',
    discount_cap: 'সীমার বেশি ছাড় দিতে পারবে',
    below_cost: 'কেনা দামের নিচে বিক্রি',
    void: 'বিল বাতিল',
    return: 'বিক্রি ফেরত নিতে পারবে',
    stock_adjust: 'স্টক অ্যাডজাস্ট',
    view_cost: 'কেনা দাম ও লাভ দেখতে পারবে',
    approve_purchase: 'পারচেজ অনুমোদন',
    approve_transfer: 'ট্রান্সফার অনুমোদন',
    approve_expense: 'খরচ অনুমোদন',
    close_register: 'ক্যাশ / দিনশেষ বন্ধ',
    credit_limit: 'সীমার বেশি বাকিতে বিক্রি',
    batch_change: 'POS-এ ব্যাচ বদলাতে পারবে (আগে-মেয়াদ-আগে-বিক্রির বাইরে)',
};
/** POS add mode per staff (Staff → edit). Missing = owner fast, others easy (same as posModeOf). */
const posModeOfStaff = (u) => u.posMode || (u.role === 'Owner' ? 'fast' : 'easy');
let CUSTOM_NAMES = {}; // c_… → name, refreshed from rl_custom.pharmacy when Staff / RolePick render
const roleName = (key, lang) => (String(key).startsWith('c_') ? CUSTOM_NAMES[key] || key : (lang === 'en' ? ROLE_LABEL : ROLE_BN)[permToRole(key)] || key);
const syncCustomNames = (st) => (CUSTOM_NAMES = Object.fromEntries((st.rl_custom?.pharmacy || []).map((c) => [c.key, c.bn])));

export default function Staff() {
    const st = useStore();
    syncCustomNames(st);
    const navigate = useNavigate();
    const { stk_staff = [], stk_outlets = [], sales, L, lang, wf_ensure } = st;
    const acc = accessOf(st);
    const [tab, setTab] = useState('staff');
    const [edit, setEdit] = useState(null);
    const [inviting, setInviting] = useState(false);
    const outlet = (id) => stk_outlets.find((o) => o.id === id);
    const seats = seatsOf(st); // plan seat limit (lib/seats.js)
    const addStaff = () => (seats.full ? st.notify(L(`${seats.planName} প্ল্যানে ${fmtNum(seats.limit)} জন (মালিকসহ) — আর কাউকে যোগ করতে ${seats.next ? `${seats.next.name} নিন` : 'বড় প্ল্যান নিন'} বা কাউকে বন্ধ করুন`, 'Seat limit reached'), 'info') : setInviting(true));

    useEffect(() => {
        wf_ensure?.();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Data scope: owner/co-owner all; others only staff of their outlets.
    const visible = acc.scope === 'all' ? stk_staff : stk_staff.filter((u) => u.outlets.some((o) => acc.outlets.includes(o)));
    // a big shop (20+ people, branches) finds one person fast; a small shop (≤ 6) sees no filter row at all
    const [q, setQ] = useState('');
    const [fo, setFo] = useState('all');
    const [fr, setFr] = useState('all');
    const many = visible.length > 6;
    const qq = q.trim().toLowerCase();
    const shown = visible.filter((u) => (fo === 'all' || u.outlets.includes(fo)) && (fr === 'all' || u.role === fr) && (!qq || `${u.name} ${u.phone}`.toLowerCase().includes(qq)));
    const rolesHere = [...new Set(visible.map((u) => u.role))];
    const outletsHere = stk_outlets.filter((o) => visible.some((u) => u.outlets.includes(o.id)));

    return (
        <div>
            <PageHeader
                title="স্টাফ ও আউটলেট"
                en="Staff & Outlets"
                subtitle={L('প্রত্যেকে নিজের মোবাইল নম্বরে OTP দিয়ে ঢুকবে। একজন একাধিক আউটলেটে কাজ করতে পারে।', 'Each person signs in with their own mobile + OTP.')}
                primary={{ label: L('স্টাফ যোগ', 'Add staff'), icon: UserPlus, onClick: addStaff }}
            />
            {seats.limit && acc.scope === 'all' && (
                <p className={cx('mb-3 rounded-xl px-3 py-2 text-sm', seats.full ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-slate-50 text-slate-700')}>
                    {L(`${seats.planName} প্ল্যানে ${fmtNum(seats.limit)} জন (মালিকসহ) — এখন ${fmtNum(seats.used)} জন`, `${seats.used}/${seats.limit} seats`)}
                    {seats.full && seats.next ? L(` · আরও লাগলে ${seats.next.name}`, '') : ''}
                </p>
            )}
            <div className="mb-4 grid grid-cols-3 gap-3">
                <Stat label={L('চালু', 'Active')} value={fmtNum(visible.filter((u) => u.status === 'active').length)} tone="green" />
                <Stat label={L('আমন্ত্রণ পাঠানো', 'Invited')} value={fmtNum(visible.filter((u) => u.status === 'invited').length)} tone="brand" />
                <Stat label={L('আউটলেট', 'Outlets')} value={fmtNum(acc.scope === 'all' ? stk_outlets.length : acc.outlets.length)} />
            </div>
            <ChipTabs
                className="mb-4"
                aria-label={L('স্টাফ বিভাগ', 'Staff sections')}
                items={[
                    { value: 'staff', label: L('স্টাফ', 'Staff'), count: visible.length },
                    { value: 'roles', label: L('রোল ও অনুমতি', 'Roles') },
                    { value: 'perf', label: L('পারফরম্যান্স', 'Performance') },
                    { value: 'activity', label: L('কাজের লগ', 'Activity log') },
                ]}
                value={tab}
                onChange={setTab}
            />

            {tab === 'staff' && many && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                    <div className="relative min-w-0 flex-1 basis-56">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('নাম বা মোবাইল লিখুন', 'Name or mobile')} aria-label={L('স্টাফ খুঁজুন', 'Search staff')} />
                    </div>
                    {outletsHere.length > 1 && <ChoiceMenu label={L('শাখা', 'Branch')} value={fo} onChange={setFo} options={[{ value: 'all', label: L('সব', 'All') }, ...outletsHere.map((o) => ({ value: o.id, label: o.name.split(' —')[0], count: visible.filter((u) => u.outlets.includes(o.id)).length }))]} />}
                    {rolesHere.length > 1 && <ChoiceMenu label={L('কাজ', 'Role')} value={fr} onChange={setFr} options={[{ value: 'all', label: L('সব', 'All') }, ...rolesHere.map((r) => ({ value: r, label: roleName(r, lang), count: visible.filter((u) => u.role === r).length }))]} />}
                </div>
            )}
            {tab === 'staff' && many && !shown.length && <EmptyState compact icon={Search} tone="slate" title={L('কাউকে পাওয়া যায়নি', 'Nobody found')} text={L('নাম, শাখা বা কাজ বদলে দেখুন।', 'Change the search or filters.')} />}
            {tab === 'staff' &&
                (visible.length ? (
                    <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                        {shown.map((u) => {
                            const m = staffStats(st, [u], inPeriodFn('month'))[0];
                            return (
                                <button key={u.id} className="text-left" onClick={() => navigate(`/pharmacy/staff/${u.id}`)}>
                                    <Card className={cx('h-full p-4 transition hover:border-brand-500', u.status === 'inactive' && 'opacity-60')}>
                                        <div className="flex items-start gap-3">
                                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100 font-semibold">{u.name[0]}</div>
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate font-semibold">{u.name}</div>
                                                <div className="text-xs text-muted">{u.phone}</div>
                                            </div>
                                            <Badge tone={ROLE_TONE[u.role]}>{roleName(u.role, lang)}</Badge>
                                        </div>
                                        <div className="mt-2 flex flex-wrap gap-1">
                                            {u.outlets.map((o) => (
                                                <Badge key={o}>
                                                    <Store className="h-3 w-3" /> {outlet(o)?.name.split(' —')[0]}
                                                </Badge>
                                            ))}
                                            {u.status !== 'active' && <StatusBadge status={u.status} map={STAFF_STATUS} />}
                                            <Badge tone={posModeOfStaff(u) === 'fast' ? 'violet' : 'slate'}>{L('বিক্রি', 'POS')}: {posModeOfStaff(u) === 'fast' ? L('দ্রুত', 'Fast') : L('সহজ', 'Easy')}</Badge>
                                        </div>
                                        <div className="mt-2 text-xs text-muted">
                                            {L('এই মাসে', 'This month')} {fmtNum(m.bills)} {L('বিল', 'bills')} · {L('বিক্রি', 'Sales')} {taka(m.total)} · <span className="text-brand-700">{L('প্রোফাইল দেখুন →', 'Open profile →')}</span>
                                        </div>
                                    </Card>
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState
                        icon={UserPlus}
                        title={L('এখনো কোনো স্টাফ নেই', 'No staff yet')}
                        text={L('নাম, মোবাইল আর রোল দিলেই হবে — সে OTP দিয়ে ঢুকবে।', 'Name, mobile and role is enough.')}
                        actionLabel={L('স্টাফ যোগ', 'Add staff')}
                        onAction={() => setInviting(true)}
                    />
                ))}

            {tab === 'roles' && <RolesTab />}
            {tab === 'perf' && <Performance staff={visible} />}
            {tab === 'activity' && <Activity />}

            {edit && <EditSheet u={edit} onClose={() => setEdit(null)} />}
            {inviting && <InviteSheet onClose={() => setInviting(false)} />}
        </div>
    );
}

/* ---------- roles: simple presets, grid under Advanced ---------- */

function RolesTab() {
    const st = useStore();
    const { stk_staff = [], stk_perms = {}, stk_setRolePerms, rl_custom = {}, rl_saveRole, rl_deleteRole, L, lang } = st;
    const owner = ['owner', 'co_owner'].includes(st.session?.role || 'owner');
    const builtIn = ROLES.map((r) => ({
        key: r,
        bn: roleName(r, lang),
        duty: ROLE_DUTY[permToRole(r)],
        builtIn: true,
        editable: r !== 'Owner',
        perms: r === 'Owner' ? permMap('pharmacy', '*') : permMap('pharmacy', { ...(DEFAULT_PERMS[r] || {}), ...(stk_perms[r] || {}) }),
    }));
    const custom = (rl_custom.pharmacy || []).map((c) => ({ key: c.key, bn: c.bn, duty: L(`${roleName(c.base, lang)}-এর মতো শুরু`, `Started like ${roleName(c.base, lang)}`), builtIn: false, editable: true, base: c.base, perms: permMap('pharmacy', c.perms) }));
    return (
        <div>
            <RolesManager
                portal="pharmacy"
                roles={[...builtIn, ...custom]}
                people={(k) => stk_staff.filter((u) => u.role === k).length}
                canEdit={owner}
                onSaveBuiltIn={(k, perms) => stk_setRolePerms(k, perms)}
                onSaveCustom={(row) => rl_saveRole('pharmacy', row)}
                onDeleteCustom={(k) => rl_deleteRole('pharmacy', k)}
            />
            <p className="mt-3 flex items-start gap-1.5 text-xs text-muted">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {L('অনুমতি না থাকলে কাউন্টারে মালিক/ম্যানেজারের PIN লাগবে এবং কাজের লগে লেখা থাকবে। মালিকের সব অনুমতি স্থায়ী।', 'Without permission the counter asks for an owner/manager PIN, and it is logged. Owner always has all permissions.')}
            </p>
        </div>
    );
}

function Performance({ staff }) {
    const st = useStore();
    const navigate = useNavigate();
    const { sales = [], sales_returns = [], sales_voids = [], sales_overrides = [], L } = st;
    const acc = accessOf(st);
    const [period, setPeriod] = useState('today');
    const [open, setOpen] = useState(null);
    // One calculation shared with Reports → কর্মী (staffStats.js): real rows, doctor fees excluded, matched by staff id.
    const rows = useMemo(() => {
        const mk = monthKey();
        return staffStats(st, staff, inPeriodFn(period))
            .map((r) => ({ ...r, att: st.wf_roster?.[r.u.id] ? attendanceSummary(st, r.u.id, mk) : null }))
            .filter((r) => r.bills || r.voids || r.returns || r.att || r.closings);
    }, [staff, sales, sales_returns, sales_voids, sales_overrides, period, st]); // eslint-disable-line react-hooks/exhaustive-deps
    const best = rows[0]?.total > 0 ? rows[0].u.id : null;
    const outletName = (id) => (st.stk_outlets || []).find((o) => o.id === id)?.name?.split(' — ')[0] || id;

    return (
        <div>
            <Segmented className="mb-3 sm:max-w-md" value={period} onChange={setPeriod} options={PERIOD_OPTS.map((p) => ({ value: p.value, label: L(p.bn, p.en) }))} />
            {!rows.length ? (
                <EmptyState
                    icon={Trophy}
                    tone="slate"
                    title={L('এই সময়ে কোনো বিক্রি নেই', 'No sales in this period')}
                    text={L('বিক্রির পাতা থেকে বিক্রি হলে কে কত বিক্রি করল এখানে দেখবেন।', 'Sales made at POS show here per staff.')}
                    actionLabel={L('নতুন বিক্রি', 'New sale')}
                    to="/pharmacy/pos"
                />
            ) : (
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {rows.map((r) => (
                        <button key={r.u.id} className="text-left" onClick={() => navigate(`/pharmacy/staff/${r.u.id}`)}>
                            <Card className="h-full p-3.5 transition hover:border-brand-500">
                                <div className="flex items-center gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 truncate font-medium">
                                            {r.u.name} {best === r.u.id && <Trophy className="h-4 w-4 text-amber-500" />}
                                        </div>
                                        <div className="text-xs text-muted">{roleName(r.u.role)}</div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-lg font-semibold tabular-nums">{taka(r.total)}</div>
                                        <div className="text-[11px] text-muted">{fmtNum(r.bills)} {L('বিল', 'bills')}</div>
                                    </div>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1">
                                    {r.discount > 0 && <Badge tone="amber">{L('ছাড়', 'Disc')} {taka(r.discount)}</Badge>}
                                    {r.voids > 0 && <Badge tone="red">{L('বাতিল', 'Void')} {fmtNum(r.voids)}</Badge>}
                                    {r.returns > 0 && <Badge tone="blue">{L('ফেরত', 'Ret')} {fmtNum(r.returns)}</Badge>}
                                    {r.overrides > 0 && <Badge tone="violet">{L('দাম বদল', 'Override')} {fmtNum(r.overrides)}</Badge>}
                                    {Math.abs(r.cashDiff) >= 1 && <Badge tone={r.cashDiff < 0 ? 'red' : 'amber'}>{r.cashDiff < 0 ? L('ক্যাশ কম', 'Cash short') : L('ক্যাশ বেশি', 'Cash over')} {taka(Math.abs(Math.round(r.cashDiff)))}</Badge>}
                                    {r.noRx > 0 && <Badge tone="amber">{L('প্রেসক্রিপশন ছাড়া', 'No Rx')} {fmtNum(r.noRx)}</Badge>}
                                    {r.att && <Badge tone={r.att.absent ? 'red' : 'green'}><CalendarDays className="h-3 w-3" /> {digits(`${r.att.present}/${r.att.scheduled}`)}{r.att.late ? ` · ${L('দেরি', 'late')} ${fmtNum(r.att.late)}` : ''}</Badge>}
                                </div>
                            </Card>
                        </button>
                    ))}
                </div>
            )}
            <p className="mt-3 text-xs text-muted">{L('হিসাব আসছে আসল বিক্রির রেকর্ড (ক্যাশিয়ারের নাম) থেকে; হাজিরা এই মাসের।', 'Computed from actual sales rows (cashier); attendance is this month.')}</p>

            {open && (
                <DetailDrawer open onClose={() => setOpen(null)} title={open.u.name} subtitle={roleName(open.u.role)}>
                    <div className="grid grid-cols-2 gap-2 text-sm">
                        <Mini k={L('বিক্রি', 'Sales')} v={taka(open.total)} />
                        <Mini k={L('বিল', 'Bills')} v={fmtNum(open.bills)} />
                        <Mini k={L('গড় বিল', 'Avg bill')} v={taka(Math.round(open.avg))} />
                        {acc.can('view_cost') && <Mini k={L('লাভ', 'Profit')} v={taka(open.profit)} />}
                        <Mini k={L('ছাড় দিয়েছেন', 'Discounts')} v={taka(open.discount)} />
                        <Mini k={L('বাকিতে বিক্রি', 'Credit sales')} v={taka(open.due)} />
                        <Mini k={L('বিল বাতিল', 'Void')} v={fmtNum(open.voids)} />
                        <Mini k={L('ফেরত', 'Returns')} v={`${fmtNum(open.returns)} · ${taka(open.returnAmt)}`} />
                        <Mini k={L('বিল প্রতি আইটেম', 'Items / bill')} v={open.bills ? digits((open.items / open.bills).toFixed(1)) : '—'} />
                        <Mini k={L('দিনশেষে ক্যাশ', 'Day-close cash')} v={open.closings ? `${fmtNum(open.closings)} ${L('বার', 'times')} · ${open.cashDiff < 0 ? L('কম', 'short') : open.cashDiff > 0 ? L('বেশি', 'over') : L('মিলেছে', 'matched')} ${open.cashDiff ? taka(Math.abs(Math.round(open.cashDiff))) : ''}` : '—'} />
                        <Mini k={L('প্রেসক্রিপশন ছাড়া', 'No-Rx sales')} v={fmtNum(open.noRx)} />
                        {open.att && <Mini k={L('এ মাসে হাজিরা', 'Attendance (month)')} v={`${digits(`${open.att.present}/${open.att.scheduled}`)} · ${L('অনুপস্থিত', 'abs')} ${fmtNum(open.att.absent)}`} />}
                    </div>
                    {Object.keys(open.byOutlet).length > 1 && (
                        <div className="mt-3 rounded-xl border border-line p-3 text-sm">
                            <div className="mb-1 text-xs text-muted">{L('কোন আউটলেটে কত বিক্রি', 'Sales by outlet')}</div>
                            {Object.entries(open.byOutlet).map(([id, v]) => (
                                <div key={id} className="flex justify-between">
                                    <span>{outletName(id)}</span>
                                    <b className="tabular-nums">{taka(v)}</b>
                                </div>
                            ))}
                        </div>
                    )}
                    {open.list.length > 0 && (
                        <ul className="mt-4 divide-y divide-line rounded-2xl border border-line text-sm">
                            {open.list.slice(0, 12).map((x) => (
                                <li key={x.id} className="flex justify-between gap-2 px-3 py-2">
                                    <span>{x.id} · {fmtTime(x.at)} · {L(METHOD_BN[x.method] || x.method, x.method)}</span>
                                    <span className="tabular-nums">{taka(x.total)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                    <LinkButton to="/pharmacy/attendance" arrow className="mt-3">{L('হাজিরা ও বেতন দেখুন', 'Attendance & salary')}</LinkButton>
                </DetailDrawer>
            )}
        </div>
    );
}

const Mini = ({ k, v }) => (
    <div className="rounded-xl bg-slate-50 p-3">
        <div className="text-xs text-muted">{k}</div>
        <div className="font-semibold tabular-nums">{v}</div>
    </div>
);

/* ---------- activity ---------- */

function Activity() {
    const { stk_audit = [], sales, movements, medicines, stk_staff = [], L } = useStore();
    const [who, setWho] = useState('all');
    const rows = useMemo(() => {
        const fromSales = sales.slice(0, 15).map((x) => ({ id: `s-${x.id}`, at: x.at, who: x.cashier, action: 'Sale', detail: `${x.id} · ${taka(x.total)} · ${x.method}` }));
        const fromMoves = movements
            .filter((m) => ['Adjustment', 'Purchase', 'Goods Receive', 'Purchase Return', 'Expiry Claim'].includes(m.type))
            .slice(0, 20)
            .map((m, i) => ({ id: `m-${m.id}-${i}`, at: m.at, who: 'System', action: m.type, detail: `${medicines.find((x) => x.id === m.medicineId)?.brand} ${m.qty > 0 ? '+' : ''}${m.qty} · ${m.ref}` }));
        return [...stk_audit, ...fromSales, ...fromMoves].sort((a, b) => b.at.localeCompare(a.at));
    }, [stk_audit, sales, movements, medicines]);
    const people = [...new Set([...stk_staff.map((u) => u.name), 'System'])];
    const whoName = (w) => (w === 'System' ? L('সিস্টেম', 'System') : w);
    const list = rows.filter((r) => who === 'all' || r.who === who);
    const sensitive = ['Void', 'Discount above cap', 'Stock adjustment', 'Permission changed', 'Price override'];

    return (
        <div>
            <Select className="mb-3 sm:max-w-xs" value={who} onChange={(e) => setWho(e.target.value)}>
                <option value="all">{L('সবাই', 'Everyone')}</option>
                {people.map((p) => (
                    <option key={p} value={p}>{whoName(p)}</option>
                ))}
            </Select>
            {!list.length && <EmptyState compact tone="slate" icon={History} title={L('কোনো কাজের লগ নেই', 'No activity yet')} text={L('বিক্রি, কেনা বা স্টক বদল হলে এখানে লেখা থাকবে।', 'Sales, purchases and stock changes show here.')} />}
            <ul className={cx('divide-y divide-line rounded-2xl border border-line bg-white', !list.length && 'hidden')}>
                {list.map((r) => (
                    <li key={r.id} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                        <History className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <b>{whoName(r.who)}</b> · {L(ACTION_BN[r.action] || r.action, r.action)}
                                {sensitive.includes(r.action) && <Badge tone="red">{L('সংবেদনশীল', 'Sensitive')}</Badge>}
                            </div>
                            <div className="truncate text-xs text-muted">{r.detail}</div>
                        </div>
                        <span className="shrink-0 text-xs text-muted">
                            {fmtDate(r.at)} {fmtTime(r.at)}
                        </span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/* ---------- pickers & sheets ---------- */

function OutletPick({ value, onChange }) {
    const { stk_outlets = [], L } = useStore();
    if (stk_outlets.length < 2) return null; // one shop: everyone works there
    return (
        <div className="space-y-1.5">
            <div className="text-[13px] font-medium text-slate-700">{L('কোন আউটলেটে কাজ করবে (একাধিক বাছাই করা যায়)', 'Outlets (pick one or more)')}</div>
            {stk_outlets.map((o) => (
                <CheckRow
                    key={o.id}
                    className="rounded-xl border border-line"
                    checked={value.includes(o.id)}
                    onChange={(on) => onChange(on ? [...value.filter((x) => x !== o.id), o.id] : value.filter((x) => x !== o.id))}
                    label={o.name}
                />
            ))}
        </div>
    );
}

/** Role presets as big tappable cards with a one-line description. */
function RolePick({ value, onChange, disabled }) {
    const { L, lang } = useStore();
    const [all, setAll] = useState(false);
    const common = ['Cashier', 'Pharmacist', 'Sales_staff', 'Manager', 'Branch_manager', 'Store'];
    const st = useStore();
    syncCustomNames(st);
    const customRoles = (st.rl_custom?.pharmacy || []).map((c) => c.key);
    const list = [...ROLES.filter((r) => r !== 'Owner' && (all || common.includes(r) || r === value)), ...customRoles];
    return (
        <div>
            <div className="mb-1 text-[13px] font-medium text-slate-700">{L('রোল — কী কাজ করবে', 'Role — what they do')}</div>
            <div className="space-y-1.5">
                {list.map((r) => (
                    <button key={r} type="button" disabled={disabled} onClick={() => onChange(r)} className={cx('flex min-h-14 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left', value === r ? 'border-brand-500 bg-brand-50' : 'border-line')}>
                        <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium">{roleName(r, lang)}</div>
                            <div className="text-xs text-muted">{String(r).startsWith('c_') ? L('নিজের বানানো রোল', 'Custom role') : ROLE_DUTY[permToRole(r)]}</div>
                        </div>
                        {value === r && <Check className="h-5 w-5 shrink-0 text-brand-700" />}
                    </button>
                ))}
            </div>
            {!all && (
                <LinkButton onClick={() => setAll(true)} className="mt-1.5 text-left">
                    {L('আরও রোল দেখুন (হিসাবরক্ষক, ইনভেন্টরি, পারচেজ, জেনারেল ম্যানেজার…)', 'More roles')}
                </LinkButton>
            )}
        </div>
    );
}

export function EditSheet({ u, onClose }) {
    const store = useStore();
    const { stk_updateStaff, notify, L } = store;
    const [role, setRole] = useState(u.role);
    const [outlets, setOutlets] = useState(u.outlets);
    const [posMode, setPosMode] = useState(posModeOfStaff(u));
    const owner = u.role === 'Owner';
    const suspended = u.status === 'inactive' || u.status === 'paused';
    const reactivate = () => {
        const seats = seatsOf(store);
        if (seats.full) return notify(L(`${seats.planName} প্ল্যানে ${fmtNum(seats.limit)} জন — আগে কাউকে বন্ধ করুন বা ${seats.next ? seats.next.name : 'বড় প্ল্যান'} নিন`, 'No free seat'), 'info');
        stk_updateStaff(u.id, { status: 'active', pausedByPlan: undefined, wasStatus: undefined });
        onClose();
    };
    const dirty = role !== u.role || posMode !== posModeOfStaff(u) || outlets.join() !== u.outlets.join();
    const suspend = async () => {
        const ok = await askConfirm({
            title: L(`${u.name}-কে বন্ধ করবেন?`, `Suspend ${u.name}?`),
            text: L('সে আর লগইন করতে পারবে না। পরে "আবার চালু" করা যাবে।', 'They cannot sign in until reactivated.'),
            confirmLabel: L('হ্যাঁ, বন্ধ করুন', 'Yes, suspend'),
            tone: 'danger',
        });
        if (!ok) return;
        stk_updateStaff(u.id, { status: 'inactive' });
        onClose();
    };
    return (
        // FormDrawer: short edit (role, outlets, POS mode) beside the staff list.
        <FormDrawer
            open
            onClose={onClose}
            title={u.name}
            subtitle={u.phone}
            dirty={dirty}
            saveDisabled={!outlets.length}
            saveText={L('সেভ করুন', 'Save')}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => stk_updateStaff(u.id, { role, outlets, posMode })}
        >
            <div className="space-y-4">
                <a href={`tel:${u.phone}`} className="flex h-11 items-center gap-1 text-sm text-brand-700">
                    <Phone className="h-4 w-4" /> {u.phone}
                </a>
                {owner ? <div className="rounded-xl bg-slate-50 p-3 text-sm">{L('মালিক — সব অনুমতি স্থায়ী', 'Owner — all permissions')}</div> : <RolePick value={role} onChange={setRole} />}
                <OutletPick value={outlets} onChange={setOutlets} />
                <div>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('POS-এ ওষুধ যোগ করার ধরন', 'POS add mode')}</div>
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={L('POS-এ ওষুধ যোগ করার ধরন', 'POS add mode')}>
                        {[
                            { v: 'easy', t: L('সহজ মোড', 'Easy mode'), d: L('প্রতিবার নিশ্চিত করার বক্স', 'Confirm box every time') },
                            { v: 'fast', t: L('দ্রুত মোড', 'Fast mode'), d: L('চাপলেই কার্টে', 'Tap adds straight away') },
                        ].map((x) => (
                            <button
                                key={x.v}
                                type="button"
                                role="radio"
                                aria-checked={posMode === x.v}
                                onClick={() => setPosMode(x.v)}
                                className={cx('min-h-14 rounded-xl px-3 py-2 text-left ring-1', posMode === x.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-line hover:bg-slate-50')}
                            >
                                <span className="block text-sm font-semibold">{x.t}</span>
                                <span className="block text-xs text-muted">{x.d}</span>
                            </button>
                        ))}
                    </div>
                    <p className="mt-1 text-xs text-muted">{L('নিয়ন্ত্রিত ওষুধ, নামের মিল, স্টকের বেশি চাইলে বা ৭ দিনে মেয়াদ শেষ হলে দুই মোডেই বক্স খুলবে। নিজে POS-এর ⋯ মেনু থেকেও বদলানো যায়।', 'Controlled, look-alike name, more than stock or expiry within 7 days always open the box. Can also be switched from the POS ⋯ menu.')}</p>
                </div>
                {!owner && (
                    <div className="grid grid-cols-2 gap-2">
                        {u.status === 'invited' && (
                            <Button type="button" variant="outline" onClick={() => notify(L(`${u.phone}-এ আবার আমন্ত্রণ SMS গেছে`, `Invite re-sent to ${u.phone}`))}>
                                {L('আবার আমন্ত্রণ', 'Re-invite')}
                            </Button>
                        )}
                        <Button type="button" variant={suspended ? 'soft' : 'danger'} onClick={() => (suspended ? reactivate() : suspend())}>
                            {suspended ? (
                                <>
                                    <UserCheck className="h-4 w-4" /> {L('আবার চালু', 'Reactivate')}
                                </>
                            ) : (
                                <>
                                    <UserX className="h-4 w-4" /> {L('বন্ধ করুন', 'Suspend')}
                                </>
                            )}
                        </Button>
                    </div>
                )}
                <p className="flex items-start gap-1.5 text-xs text-muted">
                    <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {L('বন্ধ করলে সাথে সাথে সব ডিভাইস থেকে লগআউট হবে; পুরোনো বিক্রি ও লগ থেকে যাবে।', 'Suspending logs them out everywhere; history stays.')}
                </p>
            </div>
        </FormDrawer>
    );
}

function InviteSheet({ onClose }) {
    const { stk_inviteStaff, L } = useStore();
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [role, setRole] = useState('Cashier');
    const [outlets, setOutlets] = useState(['main']);
    const ok = name.trim() && phone.replace(/\D/g, '').length >= 11 && outlets.length;
    return (
        // FormDrawer: name + mobile + role + outlets.
        <FormDrawer
            open
            onClose={onClose}
            title={L('নতুন স্টাফ', 'New staff')}
            dirty={!!name.trim() || !!phone.trim()}
            saveDisabled={!ok}
            saveText={L('আমন্ত্রণ SMS পাঠান', 'Send invite SMS')}
            cancelText={L('বাতিল', 'Cancel')}
            onSave={() => stk_inviteStaff({ name: name.trim(), phone, role, outlets })}
        >
            <div className="space-y-4">
                <Field label={L('নাম', 'Name')}>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="যেমন: মিতু আক্তার" />
                </Field>
                <Field label={L('মোবাইল', 'Mobile')} hint={L('এই নম্বরে OTP দিয়ে যোগ দেবে — পাসওয়ার্ড শেয়ার করতে হবে না', 'They join with OTP on this number')}>
                    <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" />
                </Field>
                <RolePick value={role} onChange={setRole} />
                <OutletPick value={outlets} onChange={setOutlets} />
            </div>
        </FormDrawer>
    );
}
