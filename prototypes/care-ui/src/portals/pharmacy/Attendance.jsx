// Attendance, shifts & salary (Agent S).
// Phone-first and simple: one-tap clock in/out, today's board, weekly roster (tap a day to change shift), swap requests,
// monthly sheet (tap a day to correct), salary with "বেতন দিন" → confirm (2 taps) → expense + account debit + payslip.
// Data scope: owner/co-owner see all outlets, managers their outlets, cashier / sales staff only themselves.

import { useEffect, useMemo, useState } from 'react';
import { LogIn, LogOut, Camera, KeyRound, CalendarDays, Repeat, Wallet, CheckCircle2, XCircle, Printer, HandCoins, Settings2, UserRound, Users, Sun, Moon, Coffee, Check } from 'lucide-react';
import { useStore } from '../../mock/store';
import { accessOf, staffOfSession, permToRole, ROLE_BN, staffRole } from '../../mock/slices/session';
import { accountFor } from '../../mock/slices/pharmacyStock';
import { AccountPick } from './F_ui';
import { SHIFTS, WEEKDAYS_BN, ymd, monthKey, prevMonthKey, monthLabel, daysOfMonth, shiftOf, attendanceRow, dayStatus, attendanceSummary, salaryCalc } from '../../mock/slices/workforce';
import { Badge, Button, Card, ChipTabs, Field, Input, PageHeader, Select, Stat, StatusBadge, EmptyState, SectionTitle, Segmented, Modal, Drawer, DetailDrawer, FormDrawer, confirmAsk, SubTabs } from '../../ui/kit';
import { taka, fmtTime, fmtDate, fmtNum, getFormatLang, cx, minsBn } from '../../lib/format';

const MANAGERS = ['owner', 'co_owner', 'general_manager', 'branch_manager', 'manager'];
const PAYERS = [...MANAGERS, 'accountant'];
const METHOD_BN = { Cash: 'ক্যাশ', Bank: 'ব্যাংক' };
/** Pay-method label: Cash/Bank in Bangla, bKash/Nagad stay brand names. */
const mName = (m) => (getFormatLang() === 'en' ? m : METHOD_BN[m] || m);
/** Account id or old method word → the shop's own account name (Settings → টাকার অ্যাকাউন্ট). */
function useMethodName() {
    const { stk_accounts = [] } = useStore();
    return (m) => stk_accounts.find((a) => a.id === m)?.name || stk_accounts.find((a) => a.id === accountFor(m, stk_accounts))?.name || mName(m);
}

export const STATUS = {
    present: { bn: 'উপস্থিত', tone: 'green', cell: 'bg-emerald-500 text-white' },
    late: { bn: 'দেরি', tone: 'amber', cell: 'bg-amber-400 text-white' },
    absent: { bn: 'অনুপস্থিত', tone: 'red', cell: 'bg-rose-500 text-white' },
    leave: { bn: 'ছুটি', tone: 'blue', cell: 'bg-sky-400 text-white' },
    off: { bn: 'সাপ্তাহিক ছুটি', tone: 'slate', cell: 'bg-slate-100 text-slate-400' },
    pending: { bn: 'আসেননি', tone: 'amber', cell: 'bg-white text-amber-700 ring-2 ring-amber-300' },
    future: { bn: '—', tone: 'slate', cell: 'bg-white text-slate-300 ring-1 ring-line' },
};
const SHIFT_ICON = { morning: Sun, evening: Moon, off: Coffee };
const SHIFT_CHIP = { morning: 'bg-amber-50 text-amber-800 ring-amber-200', evening: 'bg-indigo-50 text-indigo-700 ring-indigo-200', off: 'bg-slate-50 text-slate-400 ring-line' };
let ST_REF = null; // set on each Attendance render so roleBn can read custom roles
const roleBn = (u) => (ST_REF ? staffRole(ST_REF, u?.role).bn : ROLE_BN[permToRole(u?.role)] || u?.role);
const dow = (d) => {
    const [y, m, dd] = d.split('-').map(Number);
    return new Date(y, m - 1, dd).getDay();
};

/** Yes/no before anything that cannot be undone easily → confirmAsk (UI_PATTERNS: ConfirmDialog). */
// (was ConfirmSheet — every call site now awaits this; Staff / Customers import it too)
export const askConfirm = ({ title, text, confirmLabel, tone = 'primary' }) => confirmAsk({ title, body: text, confirmText: confirmLabel, cancelText: 'না, থাক', tone: tone === 'danger' ? 'danger' : 'default' });

function useVisibleStaff() {
    const st = useStore();
    const acc = accessOf(st);
    const me = staffOfSession(st);
    const all = (st.stk_staff || []).filter((u) => u.status !== 'inactive');
    if (acc.scope === 'own_shift') return { acc, me, list: me ? [me] : [] };
    if (acc.scope === 'all') return { acc, me, list: all };
    const outletOf = (u) => st.wf_roster?.[u.id]?.outletId || u.outlets?.[0];
    return { acc, me, list: all.filter((u) => acc.outlets.includes(outletOf(u)) || u.id === me?.id) };
}

export default function Attendance() {
    const st = useStore();
    ST_REF = st;
    const { L, wf_ensure, wf_swaps = [] } = st;
    const { acc, me: meRow, list } = useVisibleStaff();
    const me = meRow && st.wf_roster?.[meRow.id] ? meRow : null;
    const isMgr = MANAGERS.includes(acc.role);
    const canPay = PAYERS.includes(acc.role);
    const pendingSwaps = wf_swaps.filter((w) => w.status === 'pending' && list.some((u) => u.id === w.staffId));
    const [tab, setTab] = useState(isMgr ? 'today' : canPay ? 'salary' : 'me');
    const [kiosk, setKiosk] = useState(false);

    useEffect(() => {
        wf_ensure?.();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const tabs = [
        ...(isMgr ? [{ value: 'today', label: L('আজ', 'Today') }] : []),
        ...(me ? [{ value: 'me', label: L('আমার হাজিরা', 'My attendance') }] : []),
        ...(isMgr ? [{ value: 'roster', label: L('শিফট', 'Shifts'), count: pendingSwaps.length || undefined }] : []),
        ...(isMgr || canPay ? [{ value: 'sheet', label: L('মাসিক শিট', 'Monthly sheet') }] : []),
        ...(canPay ? [{ value: 'salary', label: L('বেতন', 'Salary') }] : []),
    ];

    return (
        <div>
            <PageHeader
                title="হাজিরা, শিফট ও বেতন"
                en="Attendance & salary"
                subtitle={L('এক চাপে হাজিরা · সকাল/বিকাল শিফট · মাস শেষে বেতন', 'One-tap clock in · morning/evening shifts · monthly salary')}
                actions={
                    isMgr && (
                        <Button variant="outline" onClick={() => setKiosk(true)}>
                            <KeyRound className="h-4 w-4" /> {L('কাউন্টারে PIN হাজিরা', 'Counter PIN')}
                        </Button>
                    )
                }
            />
            {me && <MyClockCard me={me} />}
            <ChipTabs className="mb-4" items={tabs} value={tab} onChange={setTab} max={5} aria-label={L('হাজিরার বিভাগ', 'Attendance sections')} />
            {tab === 'today' && <TodayBoard list={list} />}
            {tab === 'me' && me && <MyMonth me={me} />}
            {tab === 'roster' && <Roster list={list} pending={pendingSwaps} />}
            {tab === 'sheet' && <MonthSheet list={list} canEdit={isMgr} />}
            {tab === 'salary' && <Salary list={list} />}
            {!me && !isMgr && !canPay && <EmptyState icon={UserRound} tone="slate" title={L('আপনার স্টাফ প্রোফাইল পাওয়া যায়নি', 'No staff profile')} text={L('মালিক/ম্যানেজারকে "স্টাফ" পাতা থেকে আপনাকে যোগ করতে বলুন।', 'Ask the owner to add you on the Staff page.')} />}
            <KioskSheet open={kiosk} onClose={() => setKiosk(false)} list={list} />
        </div>
    );
}

/* ---------- one-tap clock card ---------- */

function MyClockCard({ me }) {
    const st = useStore();
    const { L, wf_clockIn, wf_clockOut } = st;
    const [selfie, setSelfie] = useState(false);
    const today = ymd();
    const row = attendanceRow(st, me.id, today);
    const sh = shiftOf(st, me.id, today);
    const S = SHIFTS[sh];
    const ShIcon = SHIFT_ICON[sh];
    const done = row?.in && row?.out;
    return (
        <Card className="mb-4 p-4">
            <div className="flex items-center gap-3">
                <div className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-2xl ring-1', SHIFT_CHIP[sh])}>
                    <ShIcon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="font-semibold">{L(`আজ আপনার শিফট: ${S.bn}`, `Today: ${S.en} shift`)}</div>
                    <div className="text-sm text-muted">
                        {S.time}
                        {row?.in && ` · ${L('এসেছেন', 'In')} ${fmtTime(row.in)}`}
                        {row?.out && ` · ${L('গেছেন', 'Out')} ${fmtTime(row.out)}`}
                    </div>
                </div>
                {row && <Badge tone={STATUS[row.status]?.tone}>{row.status === 'late' ? `${minsBn(row.late)} দেরি` : STATUS[row.status]?.bn}</Badge>}
            </div>
            {row?.status === 'leave' ? (
                <div className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-800">{L('আজ আপনার ছুটি মঞ্জুর আছে।', 'You are on approved leave today.')}</div>
            ) : done ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                    <CheckCircle2 className="h-5 w-5" /> {L('আজকের হাজিরা সম্পূর্ণ। ধন্যবাদ!', "Today's attendance is complete.")}
                </div>
            ) : (
                <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
                    {row?.in ? (
                        <Button size="lg" variant="amber" className="h-14 text-lg" onClick={() => wf_clockOut(me.id)}>
                            <LogOut className="h-5 w-5" /> {L('ছুটি নিচ্ছি', 'Clock out')}
                        </Button>
                    ) : (
                        <Button size="lg" className="h-14 text-lg" onClick={() => wf_clockIn(me.id, 'pin')}>
                            <LogIn className="h-5 w-5" /> {L('হাজিরা দিন', 'Clock in')}
                        </Button>
                    )}
                    {!row?.in && (
                        <Button size="lg" variant="outline" className="h-14" aria-label={L('সেলফি দিয়ে হাজিরা', 'Selfie clock in')} onClick={() => setSelfie(true)}>
                            <Camera className="h-5 w-5" />
                        </Button>
                    )}
                </div>
            )}
            {sh === 'off' && !row && <p className="mt-2 text-xs text-muted">{L('আজ আপনার সাপ্তাহিক ছুটি। কাজ করলে হাজিরা দিন — "ছুটির দিনে কাজ" হিসেবে যাবে।', 'Weekly off today. Clock in only if you work.')}</p>}
            <SelfieSheet
                open={selfie}
                onClose={() => setSelfie(false)}
                name={me.name}
                onShot={() => {
                    wf_clockIn(me.id, 'selfie');
                    setSelfie(false);
                }}
            />
        </Card>
    );
}

function SelfieSheet({ open, onClose, name, onShot }) {
    const { L } = useStore();
    return (
        // Modal (UI_PATTERNS): camera capture must be finished first; phone = bottom sheet like before.
        <Modal
            mobile="sheet"
            open={open}
            onClose={onClose}
            title={L('সেলফি দিয়ে হাজিরা', 'Selfie clock in')}
            footer={
                <Button size="lg" className="w-full" onClick={onShot}>
                    <Camera className="h-5 w-5" /> {L('ছবি তুলুন ও হাজিরা দিন', 'Take photo & clock in')}
                </Button>
            }
        >
            <div className="relative mx-auto grid aspect-[3/4] max-w-xs place-items-center overflow-hidden rounded-3xl bg-slate-900 text-white">
                <div className="absolute inset-8 rounded-full border-2 border-dashed border-white/50" />
                <div className="relative text-center">
                    <UserRound className="mx-auto h-20 w-20 opacity-60" />
                    <div className="mt-2 text-sm opacity-80">{name}</div>
                </div>
            </div>
            <p className="mt-3 text-center text-xs text-muted">{L('ডেমো ক্যামেরা — আসল অ্যাপে মুখের ছবি + লোকেশন সহ হাজিরা সেভ হবে।', 'Demo camera — the real app stores face photo + location.')}</p>
        </Modal>
    );
}

/** Shared counter device: staff taps own name, types PIN → clock in or out. */
function KioskSheet({ open, onClose, list }) {
    const st = useStore();
    const { L, wf_clockIn, wf_clockOut, notify } = st;
    const [who, setWho] = useState(null);
    const [pin, setPin] = useState('');
    useEffect(() => {
        if (!open) {
            setWho(null);
            setPin('');
        }
    }, [open]);
    const today = ymd();
    const people = list.filter((u) => shiftOf(st, u.id, today) !== 'off' || attendanceRow(st, u.id, today));
    const submit = () => {
        const expected = String(who.phone || '').replace(/\D/g, '').slice(-4);
        if (pin !== expected) {
            notify(L('PIN ভুল — আবার চেষ্টা করুন', 'Wrong PIN'), 'error');
            setPin('');
            return;
        }
        const row = attendanceRow(st, who.id, today);
        if (row?.in && !row.out) wf_clockOut(who.id);
        else wf_clockIn(who.id, 'pin');
        setWho(null);
        setPin('');
    };
    return (
        // Modal: shared counter device, PIN step must be finished (or cancelled) first.
        <Modal open={open} onClose={onClose} title={who ? who.name : L('কে হাজিরা দেবেন?', 'Who is clocking?')}>
            {!who ? (
                people.length ? (
                    <div className="grid grid-cols-2 gap-2">
                        {people.map((u) => {
                            const row = attendanceRow(st, u.id, today);
                            return (
                                <button key={u.id} onClick={() => setWho(u)} className="flex min-h-16 items-center gap-2 rounded-2xl border border-line p-3 text-left hover:bg-slate-50">
                                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-50 font-semibold text-brand-800">{u.name[0]}</div>
                                    <div className="min-w-0">
                                        <div className="truncate text-sm font-medium">{u.name}</div>
                                        <div className="text-[11px] text-muted">{row?.in ? (row.out ? L('আজ শেষ', 'Done') : L('ভেতরে আছেন', 'In')) : L('আসেননি', 'Not in')}</div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <EmptyState compact tone="slate" icon={Users} title={L('আজ কারও শিফট নেই', 'No one is on shift today')} text={L('"শিফট" ট্যাব থেকে কার কবে কাজ তা ঠিক করুন।', 'Set shifts in the Shifts tab.')} />
                )
            ) : (
                <div className="space-y-3">
                    <Field label={L('৪ সংখ্যার PIN', '4-digit PIN')} hint={L('ডেমো: PIN = মোবাইল নম্বরের শেষ ৪ সংখ্যা', 'Demo: PIN = last 4 digits of mobile')}>
                        <Input autoFocus inputMode="numeric" maxLength={4} className="h-14 text-center text-2xl tracking-[0.5em]" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))} onKeyDown={(e) => e.key === 'Enter' && pin.length === 4 && submit()} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Button size="lg" variant="outline" onClick={() => setWho(null)}>
                            {L('ফিরে যান', 'Back')}
                        </Button>
                        <Button size="lg" disabled={pin.length !== 4} onClick={submit}>
                            {attendanceRow(st, who.id, today)?.in && !attendanceRow(st, who.id, today)?.out ? L('ছুটি নিচ্ছি', 'Clock out') : L('হাজিরা দিন', 'Clock in')}
                        </Button>
                    </div>
                </div>
            )}
        </Modal>
    );
}

/* ---------- today ---------- */

/**
 * সবাই এসেছেন — at shift start most people are in: everyone whose shift has started (and is not marked yet) is
 * pre-selected; tap a name to leave out who has not come, then one tap marks the rest "এসেছেন" (by manager).
 * Absent / leave stay one-by-one on each card (they cost pay, so each is a decision).
 */
function ArrivedAll({ rows, onDone, L }) {
    const [out, setOut] = useState({});
    if (rows.length < 2) return null;
    const ids = rows.filter((r) => !out[r.u.id]).map((r) => r.u.id);
    return (
        <Card className="mb-3 border-brand-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">{L(`শিফট শুরু হয়েছে, এখনো চিহ্ন দেওয়া হয়নি — ${fmtNum(rows.length)} জন`, `Shift started, not marked — ${rows.length}`)}</span>
                <Button className="ml-auto" disabled={!ids.length} onClick={() => (onDone(ids), setOut({}))}>
                    <Check className="h-4 w-4" /> {L(`${fmtNum(ids.length)} জন এসেছেন`, `${ids.length} arrived`)}
                </Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
                {rows.map((r) => {
                    const on = !out[r.u.id];
                    return (
                        <button key={r.u.id} type="button" onClick={() => setOut((p) => ({ ...p, [r.u.id]: !p[r.u.id] }))} className={cx('inline-flex min-h-10 items-center gap-1 rounded-full border px-3 text-sm', on ? 'border-brand-500 bg-brand-50 text-brand-800' : 'border-line text-slate-400 line-through')}>
                            {on && <Check className="h-3.5 w-3.5" />} {r.u.name.split(' (')[0]}
                        </button>
                    );
                })}
            </div>
            <p className="mt-1 text-xs text-muted">{L('যে আসেননি তার নামে চাপ দিয়ে বাদ দিন। অনুপস্থিত / ছুটি নিচের কার্ড থেকে আলাদা দিন।', 'Tap a name to leave out who has not come. Mark absent / leave on the cards below.')}</p>
        </Card>
    );
}

function TodayBoard({ list }) {
    const st = useStore();
    const { L, wf_clockIn, wf_clockOut, wf_markDay } = st;
    const today = ymd();
    const markAbsent = async (u) => {
        const ok = await askConfirm({
            title: L('অনুপস্থিত চিহ্নিত করবেন?', 'Mark absent?'),
            text: L(`${u.name} আজ অনুপস্থিত হিসেবে যাবে এবং বেতন থেকে ১ দিনের টাকা কাটা হবে। পরে মাসিক শিট থেকে বদলানো যাবে।`, `${u.name} will be absent today; one day's pay is deducted.`),
            confirmLabel: L('হ্যাঁ, অনুপস্থিত', 'Yes, absent'),
            tone: 'danger',
        });
        if (ok) wf_markDay(u.id, today, 'absent');
    };
    const rows = list.map((u) => ({ u, sh: shiftOf(st, u.id, today), row: attendanceRow(st, u.id, today), status: dayStatus(st, u.id, today) }));
    const working = rows.filter((r) => r.sh !== 'off' || r.row);
    const off = rows.filter((r) => r.sh === 'off' && !r.row);
    const count = (k) => working.filter((r) => r.status === k).length;
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();

    if (!list.length) return <EmptyState icon={Users} title={L('এখনো কোনো স্টাফ নেই', 'No staff yet')} text={L('"স্টাফ" পাতা থেকে স্টাফ যোগ করুন, তারপর শিফট ঠিক করুন।', 'Invite staff on the Staff page, then set shifts.')} actionLabel={L('স্টাফ যোগ করুন', 'Add staff')} to="/pharmacy/staff" />;

    return (
        <div>
            <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('উপস্থিত', 'Present')} value={fmtNum(count('present') + count('late'))} tone="green" />
                <Stat label={L('দেরিতে', 'Late')} value={fmtNum(count('late'))} tone="amber" />
                <Stat label={L('এখনো আসেননি', 'Not in yet')} value={fmtNum(count('pending'))} tone={count('pending') ? 'red' : 'default'} />
                <Stat label={L('ছুটিতে', 'On leave / off')} value={fmtNum(count('leave') + off.length)} />
            </div>
            <ArrivedAll rows={working.filter((r) => r.status === 'pending' && (SHIFTS[r.sh]?.start == null || nowMin >= SHIFTS[r.sh].start - 30))} onDone={(ids) => ids.forEach((id) => wf_clockIn(id, 'manager'))} L={L} />
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {working.map(({ u, sh, row, status }) => {
                    const S = SHIFTS[sh];
                    const overdue = status === 'pending' && S.start != null && nowMin > S.start + 10;
                    return (
                        <Card key={u.id} className={cx('p-3.5', overdue && 'border-rose-200')}>
                            <div className="flex items-center gap-3">
                                <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100 font-semibold">{u.name[0]}</div>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">{u.name}</div>
                                    <div className="text-xs text-muted">
                                        {roleBn(u)} · {S.bn} {S.time}
                                    </div>
                                </div>
                                <Badge tone={overdue ? 'red' : STATUS[status]?.tone}>{status === 'late' ? `${minsBn(row.late)} দেরি` : STATUS[status]?.bn}</Badge>
                            </div>
                            <div className="mt-2 text-xs text-muted">
                                {row?.in ? `${L('এসেছেন', 'In')} ${fmtTime(row.in)}${row.method === 'selfie' ? ' · সেলফি' : row.method === 'manager' ? ' · ম্যানেজার' : ' · PIN'}` : overdue ? L(`শিফট শুরু হয়েছে ${minsBn(nowMin - S.start)} আগে`, `Shift started ${nowMin - S.start} min ago`) : ''}
                                {row?.out && ` · ${L('গেছেন', 'Out')} ${fmtTime(row.out)}`}
                            </div>
                            {status === 'pending' && (
                                <div className="mt-3 grid grid-cols-3 gap-2">
                                    <Button size="sm" className="min-h-11" onClick={() => wf_clockIn(u.id, 'manager')}>
                                        {L('এসেছেন', 'Arrived')}
                                    </Button>
                                    <Button size="sm" variant="outline" className="min-h-11" onClick={() => wf_markDay(u.id, today, 'leave', 'আজকের ছুটি মঞ্জুর')}>
                                        {L('ছুটি দিন', 'Leave')}
                                    </Button>
                                    <Button size="sm" variant="outline" className="min-h-11 text-rose-600" onClick={() => markAbsent(u)}>
                                        {L('অনুপস্থিত', 'Absent')}
                                    </Button>
                                </div>
                            )}
                            {row?.in && !row.out && (
                                <Button size="sm" variant="outline" className="mt-3 min-h-11 w-full" onClick={() => wf_clockOut(u.id)}>
                                    <LogOut className="h-4 w-4" /> {L('চলে গেছেন', 'Clock out')}
                                </Button>
                            )}
                        </Card>
                    );
                })}
            </div>
            {off.length > 0 && <p className="mt-3 text-sm text-muted">{L('আজ সাপ্তাহিক ছুটি', 'Weekly off today')}: {off.map((r) => r.u.name).join(', ')}</p>}
        </div>
    );
}

/* ---------- my month (staff view) ---------- */

function MyMonth({ me }) {
    const st = useStore();
    const { L, wf_swaps = [], wf_payslips = [] } = st;
    const [swap, setSwap] = useState(false);
    const [slip, setSlip] = useState(null);
    const mk = monthKey();
    const sum = attendanceSummary(st, me.id, mk);
    const next7 = Array.from({ length: 7 }, (_, i) => ymd(new Date(Date.now() + i * 864e5)));
    const mine = wf_swaps.filter((w) => w.staffId === me.id).slice(0, 5);
    const slips = wf_payslips.filter((p) => p.staffId === me.id);
    return (
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L(`${monthLabel(mk)} — উপস্থিত`, 'Present')} value={`${fmtNum(sum.present)} ${L('দিন', 'd')}`} tone="green" />
                <Stat label={L('দেরি', 'Late')} value={fmtNum(sum.late)} tone="amber" hint={sum.lateMin ? `${fmtNum(sum.lateMin)} ${L('মিনিট', 'min')}` : ''} />
                <Stat label={L('অনুপস্থিত', 'Absent')} value={fmtNum(sum.absent)} tone={sum.absent ? 'red' : 'default'} />
                <Stat label={L('ছুটি', 'Leave')} value={fmtNum(sum.leave)} />
            </div>
            <Card className="p-3.5">
                <SectionTitle action={<Button size="sm" variant="soft" className="min-h-11" onClick={() => setSwap(true)}><Repeat className="h-4 w-4" /> {L('শিফট বদল চাই', 'Request swap')}</Button>}>{L('আগামী ৭ দিনের শিফট', 'Next 7 days')}</SectionTitle>
                <div className="grid grid-cols-7 gap-1.5">
                    {next7.map((d) => {
                        const sh = shiftOf(st, me.id, d);
                        const Icon = SHIFT_ICON[sh];
                        return (
                            <div key={d} className={cx('rounded-xl p-1.5 text-center ring-1', SHIFT_CHIP[sh])}>
                                <div className="text-[11px]">{WEEKDAYS_BN[dow(d)]}</div>
                                <Icon className="mx-auto my-1 h-4 w-4" />
                                <div className="text-[10px]">{SHIFTS[sh].bn}</div>
                            </div>
                        );
                    })}
                </div>
            </Card>
            {mine.length > 0 && (
                <div>
                    <SectionTitle>{L('আমার অনুরোধ', 'My requests')}</SectionTitle>
                    <div className="space-y-2">{mine.map((w) => <SwapRow key={w.id} w={w} />)}</div>
                </div>
            )}
            <div>
                <SectionTitle>{L('আমার পে-স্লিপ', 'My payslips')}</SectionTitle>
                {slips.length ? (
                    <div className="space-y-2">
                        {slips.map((p) => (
                            <button key={p.id} onClick={() => setSlip(p)} className="flex min-h-14 w-full items-center justify-between rounded-2xl border border-line bg-white p-3 text-left">
                                <span className="font-medium">{monthLabel(p.month)}</span>
                                <span className="font-semibold tabular-nums">{taka(p.net)}</span>
                            </button>
                        ))}
                    </div>
                ) : (
                    <EmptyState compact tone="slate" icon={Wallet} title={L('এখনো কোনো পে-স্লিপ নেই', 'No payslips yet')} text={L('মাস শেষে বেতন দেওয়া হলে এখানে পে-স্লিপ দেখবেন।', 'Payslips appear here after salary is paid.')} />
                )}
            </div>
            <SwapSheet open={swap} onClose={() => setSwap(false)} me={me} />
            <PayslipSheet slip={slip} onClose={() => setSlip(null)} />
        </div>
    );
}

function SwapSheet({ open, onClose, me }) {
    const st = useStore();
    const { L, wf_requestSwap, stk_staff = [] } = st;
    const [date, setDate] = useState(ymd(new Date(Date.now() + 864e5)));
    const [withId, setWithId] = useState('');
    const [reason, setReason] = useState('');
    const mine = shiftOf(st, me.id, date);
    const others = stk_staff.filter((u) => u.id !== me.id && u.status !== 'inactive' && st.wf_roster?.[u.id] && shiftOf(st, u.id, date) !== mine);
    return (
        <FormDrawer
            open={open}
            onClose={onClose}
            title={L('শিফট বদলের অনুরোধ', 'Shift swap request')}
            dirty={!!withId || !!reason.trim()}
            saveDisabled={!withId}
            saveText={L('অনুরোধ পাঠান', 'Send request')}
            onSave={() => {
                wf_requestSwap({ staffId: me.id, date, withStaffId: withId, reason: reason.trim() });
                setWithId('');
                setReason('');
            }}
        >
            <div className="space-y-3">
                <Field label={L('কোন দিন?', 'Which day?')}>
                    <Input type="date" min={ymd()} value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <div className="rounded-xl bg-slate-50 p-3 text-sm">{L('ঐ দিন আপনার শিফট', 'Your shift that day')}: <b>{SHIFTS[mine].bn}</b></div>
                <div>
                    <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কার সাথে বদলাবেন?', 'Swap with')}</div>
                    {others.length ? (
                        <div className="space-y-1.5">
                            {others.map((u) => (
                                <button key={u.id} type="button" onClick={() => setWithId(u.id)} className={cx('flex min-h-12 w-full items-center justify-between rounded-xl border px-3 text-left text-sm', withId === u.id ? 'border-brand-500 bg-brand-50' : 'border-line')}>
                                    <span>{u.name}</span>
                                    <Badge>{SHIFTS[shiftOf(st, u.id, date)].bn}</Badge>
                                </button>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-muted">{L('ঐ দিন অন্য শিফটে কেউ নেই।', 'No one on another shift that day.')}</p>
                    )}
                </div>
                <Field label={L('কারণ (ঐচ্ছিক)', 'Reason (optional)')}>
                    <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={L('যেমন: ডাক্তার দেখাতে যাব', 'e.g. doctor visit')} />
                </Field>
            </div>
        </FormDrawer>
    );
}

function SwapRow({ w, onDecide }) {
    const st = useStore();
    const { L } = st;
    const name = (id) => (st.stk_staff || []).find((u) => u.id === id)?.name || id;
    return (
        <Card className="p-3.5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <Repeat className="h-4 w-4 text-slate-400" />
                <b>{name(w.staffId)}</b> ↔ <b>{name(w.withStaffId)}</b>
                <span className="text-muted">· {fmtDate(w.date)}</span>
                <StatusBadge status={w.status === 'pending' || w.status === 'approved' ? w.status : 'rejected'} className="ml-auto" />
            </div>
            {w.reason && <p className="mt-1 text-xs text-muted">{w.reason}</p>}
            {onDecide && w.status === 'pending' && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                    <Button size="sm" variant="outline" className="min-h-11" onClick={() => onDecide(w, false)}>
                        <XCircle className="h-4 w-4" /> {L('না', 'Reject')}
                    </Button>
                    <Button size="sm" className="min-h-11" onClick={() => onDecide(w, true)}>
                        <CheckCircle2 className="h-4 w-4" /> {L('অনুমোদন', 'Approve')}
                    </Button>
                </div>
            )}
        </Card>
    );
}

/* ---------- roster ---------- */

function Roster({ list, pending }) {
    const st = useStore();
    const { L, stk_outlets = [], wf_setWeekShift, wf_setRosterOutlet, wf_decideSwap } = st;
    const [outlet, setOutlet] = useState('all');
    const reject = async (sw) => {
        const ok = await askConfirm({
            title: L('অনুরোধ বাতিল করবেন?', 'Reject request?'),
            text: L('স্টাফকে জানানো হবে যে শিফট বদল হয়নি।', 'The staff member will be told the swap was rejected.'),
            confirmLabel: L('হ্যাঁ, বাতিল', 'Yes, reject'),
            tone: 'danger',
        });
        if (ok) wf_decideSwap(sw.id, false);
    };
    const cycle = { morning: 'evening', evening: 'off', off: 'morning' };
    const shown = list.filter((u) => outlet === 'all' || (st.wf_roster?.[u.id]?.outletId || u.outlets?.[0]) === outlet);
    const outletsHere = stk_outlets.filter((o) => list.some((u) => (st.wf_roster?.[u.id]?.outletId || u.outlets?.[0]) === o.id));
    const todayIdx = new Date().getDay();

    return (
        <div className="space-y-4">
            {pending.length > 0 && (
                <div>
                    <SectionTitle>{L('শিফট বদলের অনুরোধ', 'Swap requests')}</SectionTitle>
                    <div className="grid gap-2 md:grid-cols-2">
                        {pending.map((w) => (
                            <SwapRow key={w.id} w={w} onDecide={(sw, ok) => (ok ? wf_decideSwap(sw.id, true) : reject(sw))} />
                        ))}
                    </div>
                </div>
            )}
            <SubTabs
                value={outlet}
                onChange={setOutlet}
                aria-label={L('আউটলেট', 'Outlet')}
                items={[{ id: 'all', name: L('সব', 'All') }, ...outletsHere].map((o) => ({ value: o.id, label: o.name.split(' —')[0] }))}
            />
            <p className="text-xs text-muted">{L('দিনে চাপ দিন: সকাল → বিকাল → ছুটি। প্রতি সপ্তাহে একই নিয়মে চলবে।', 'Tap a day: Morning → Evening → Off. Repeats weekly.')}</p>
            <div className="grid gap-2 lg:grid-cols-2">
                {shown.map((u) => {
                    const r = st.wf_roster?.[u.id];
                    return (
                        <Card key={u.id} className="p-3.5">
                            <div className="flex items-center gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">{u.name}</div>
                                    <div className="text-xs text-muted">{roleBn(u)}</div>
                                </div>
                                {stk_outlets.length > 1 && (
                                    <Select className="h-11 w-40 text-sm" aria-label={L('আউটলেট', 'Outlet')} value={r?.outletId || u.outlets?.[0] || 'main'} onChange={(e) => wf_setRosterOutlet(u.id, e.target.value)}>
                                        {stk_outlets.map((o) => (
                                            <option key={o.id} value={o.id}>{o.name.split(' —')[0]}</option>
                                        ))}
                                    </Select>
                                )}
                            </div>
                            {r ? (
                                <div className="mt-3 grid grid-cols-7 gap-1.5">
                                    {r.week.map((sh, i) => {
                                        const Icon = SHIFT_ICON[sh];
                                        return (
                                            <button key={i} onClick={() => wf_setWeekShift(u.id, i, cycle[sh])} className={cx('min-h-14 rounded-xl p-1 text-center ring-1', SHIFT_CHIP[sh], i === todayIdx && 'outline-2 outline-offset-1 outline-brand-500')}>
                                                <div className="text-[11px] font-medium">{WEEKDAYS_BN[i]}</div>
                                                <Icon className="mx-auto my-0.5 h-4 w-4" />
                                                <div className="text-[10px]">{SHIFTS[sh].bn}</div>
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : (
                                <Button variant="soft" className="mt-3 w-full" onClick={() => wf_setRosterOutlet(u.id, u.outlets?.[0] || 'main')}>
                                    <CalendarDays className="h-4 w-4" /> {L('শিফট চালু করুন (সকাল, শুক্রবার ছুটি)', 'Start shifts (morning, Fri off)')}
                                </Button>
                            )}
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}

/* ---------- monthly sheet ---------- */

function MonthSheet({ list, canEdit }) {
    const st = useStore();
    const { L } = st;
    const [mk, setMk] = useState(monthKey());
    const [open, setOpen] = useState(null);
    const days = daysOfMonth(mk);
    return (
        <div>
            <Segmented className="mb-3 sm:max-w-sm" value={mk} onChange={setMk} options={[{ value: prevMonthKey(), label: monthLabel(prevMonthKey()) }, { value: monthKey(), label: monthLabel(monthKey()) }]} />
            <div className="mb-3 flex flex-wrap gap-2 text-xs">
                {['present', 'late', 'absent', 'leave', 'off'].map((k) => (
                    <span key={k} className="flex items-center gap-1">
                        <span className={cx('h-3 w-3 rounded', STATUS[k].cell)} /> {STATUS[k].bn}
                    </span>
                ))}
            </div>
            <div className="grid gap-2 md:grid-cols-2">
                {list.filter((u) => st.wf_roster?.[u.id]).map((u) => {
                    const sum = attendanceSummary(st, u.id, mk);
                    return (
                        <button key={u.id} className="text-left" onClick={() => setOpen(u)}>
                            <Card className="p-3.5 transition hover:border-brand-500">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="truncate font-medium">{u.name}</div>
                                        <div className="text-xs text-muted">{roleBn(u)}</div>
                                    </div>
                                    <div className="flex gap-1 text-xs">
                                        <Badge tone="green">{L('উপস্থিত', 'P')} {fmtNum(sum.present)}</Badge>
                                        {sum.late > 0 && <Badge tone="amber">{L('দেরি', 'L')} {fmtNum(sum.late)}</Badge>}
                                        {sum.absent > 0 && <Badge tone="red">{L('অনুপস্থিত', 'A')} {fmtNum(sum.absent)}</Badge>}
                                        {sum.leave > 0 && <Badge tone="blue">{L('ছুটি', 'Lv')} {fmtNum(sum.leave)}</Badge>}
                                    </div>
                                </div>
                                <div className="mt-2.5 flex flex-wrap gap-[3px]">
                                    {days.map((d) => (
                                        <span key={d} className={cx('h-2.5 w-2.5 rounded-sm', STATUS[dayStatus(st, u.id, d)].cell)} />
                                    ))}
                                </div>
                            </Card>
                        </button>
                    );
                })}
            </div>
            {!list.some((u) => st.wf_roster?.[u.id]) && <EmptyState icon={CalendarDays} tone="slate" title={L('কারও শিফট সেট করা নেই', 'No shifts set')} text={L('"শিফট" ট্যাব থেকে আগে শিফট চালু করুন।', 'Start shifts in the Shifts tab first.')} />}
            {open && <StaffMonth u={open} mk={mk} canEdit={canEdit} onClose={() => setOpen(null)} />}
        </div>
    );
}

function StaffMonth({ u, mk, canEdit, onClose }) {
    const st = useStore();
    const { L, wf_markDay } = st;
    const [pick, setPick] = useState(null);
    const days = daysOfMonth(mk);
    const lead = dow(days[0]);
    const sum = attendanceSummary(st, u.id, mk);
    const row = pick && attendanceRow(st, u.id, pick);
    return (
        // DetailDrawer: one staff's month beside the sheet; tap a day to correct it.
        <DetailDrawer open onClose={onClose} title={`${u.name} · ${monthLabel(mk)}`} subtitle={roleBn(u)}>
            <div className="mb-3 grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-xl bg-emerald-50 p-2"><b className="block text-base">{fmtNum(sum.present)}</b>{L('উপস্থিত', 'Present')}</div>
                <div className="rounded-xl bg-amber-50 p-2"><b className="block text-base">{fmtNum(sum.late)}</b>{L('দেরি', 'Late')}</div>
                <div className="rounded-xl bg-rose-50 p-2"><b className="block text-base">{fmtNum(sum.absent)}</b>{L('অনুপস্থিত', 'Absent')}</div>
                <div className="rounded-xl bg-sky-50 p-2"><b className="block text-base">{fmtNum(sum.leave)}</b>{L('ছুটি', 'Leave')}</div>
            </div>
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-muted">
                {WEEKDAYS_BN.map((w) => <div key={w}>{w}</div>)}
                {Array.from({ length: lead }, (_, i) => <div key={`x${i}`} />)}
                {days.map((d) => {
                    const s = dayStatus(st, u.id, d);
                    return (
                        <button key={d} disabled={!canEdit || s === 'future'} onClick={() => setPick(d)} className={cx('grid h-11 place-items-center rounded-xl text-sm font-medium', STATUS[s].cell, pick === d && 'outline-2 outline-offset-1 outline-ink')}>
                            {fmtNum(Number(d.slice(8)))}
                        </button>
                    );
                })}
            </div>
            {pick && (
                <div className="mt-4 rounded-2xl border border-line p-3">
                    <div className="text-sm font-medium">
                        {fmtDate(pick)} · {SHIFTS[shiftOf(st, u.id, pick)].bn} · <span className="text-muted">{STATUS[dayStatus(st, u.id, pick)].bn}</span>
                    </div>
                    {row?.in && <div className="text-xs text-muted">{fmtTime(row.in)} – {row.out ? fmtTime(row.out) : '…'} {row.note && `· ${row.note}`}</div>}
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {['present', 'late', 'leave', 'absent'].map((k) => (
                            <Button key={k} size="sm" className="min-h-11" variant={dayStatus(st, u.id, pick) === k ? 'primary' : 'outline'} onClick={() => wf_markDay(u.id, pick, k)}>
                                {STATUS[k].bn}
                            </Button>
                        ))}
                    </div>
                </div>
            )}
            {canEdit && !pick && <p className="mt-3 text-xs text-muted">{L('ভুল থাকলে দিনে চাপ দিয়ে ঠিক করুন — ছুটি দিলে বেতন কাটবে না।', 'Tap a day to correct it. Approved leave is not deducted.')}</p>}
        </DetailDrawer>
    );
}

/* ---------- salary ---------- */

function Salary({ list }) {
    const methodName = useMethodName();
    const st = useStore();
    const { L, wf_paySalary, wf_payslips = [] } = st;
    const [mk, setMk] = useState(prevMonthKey());
    const [pay, setPay] = useState(null);
    const [edit, setEdit] = useState(null);
    const [slip, setSlip] = useState(null);
    const people = list.filter((u) => !['Owner', 'Co_owner'].includes(u.role));
    const rows = people.map((u) => ({ u, c: salaryCalc(st, u.id, mk) }));
    const unpaid = rows.filter((r) => !r.c.paid && r.c.basic > 0);
    const totalDue = unpaid.reduce((a, r) => a + r.c.net, 0);
    const paidSum = rows.filter((r) => r.c.paid).reduce((a, r) => a + r.c.paid.net, 0);
    // money → ConfirmDialog before paying everyone
    const payAll = async () => {
        const ok = await askConfirm({
            title: L('সবাইকে বেতন দেবেন?', 'Pay everyone?'),
            text: L(`${fmtNum(unpaid.length)} জনকে মোট ${taka(totalDue)} দেওয়া হবে — প্রত্যেকের নিজের পেমেন্ট মাধ্যমে (ব্যাংক/bKash/নগদ)। সব খরচে "বেতন" হিসেবে যোগ হবে।`, `${unpaid.length} staff, total ${taka(totalDue)}, each by their own method. Added to expenses as Salary.`),
            confirmLabel: L(`${taka(totalDue)} দিন`, `Pay ${taka(totalDue)}`),
        });
        if (ok) unpaid.forEach((r) => wf_paySalary({ staffId: r.u.id, month: mk, method: r.c.method }));
    };

    return (
        <div>
            <Segmented className="mb-3 sm:max-w-sm" value={mk} onChange={setMk} options={[{ value: prevMonthKey(), label: monthLabel(prevMonthKey()) }, { value: monthKey(), label: `${monthLabel(monthKey())} (${L('চলতি', 'running')})` }]} />
            <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                <Stat label={L('বাকি বেতন', 'Salary due')} value={taka(totalDue)} tone="amber" hint={`${fmtNum(unpaid.length)} ${L('জন', 'staff')}`} />
                <Stat label={L('দেওয়া হয়েছে', 'Paid')} value={taka(paidSum)} tone="green" />
                <div className="col-span-2 flex items-end md:col-span-1">
                    <Button size="lg" className="w-full" disabled={!unpaid.length} onClick={payAll}>
                        <Wallet className="h-5 w-5" /> {L('সবাইকে বেতন দিন', 'Pay everyone')}
                    </Button>
                </div>
            </div>
            {mk === monthKey() && <p className="mb-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{L('চলতি মাস এখনো শেষ হয়নি — আজ পর্যন্ত হাজিরা ধরে হিসাব দেখানো হচ্ছে।', 'Running month — calculated on attendance so far.')}</p>}
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {rows.map(({ u, c }) => (
                    <Card key={u.id} className="p-3.5">
                        <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{u.name}</div>
                                <div className="text-xs text-muted">{roleBn(u)} · {methodName(c.method)}</div>
                            </div>
                            <button onClick={() => setEdit(u)} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-slate-100" aria-label={L('বেতন বদলান', 'Edit salary')}>
                                <Settings2 className="h-5 w-5 text-slate-500" />
                            </button>
                        </div>
                        {c.basic ? (
                            <>
                                <div className="mt-2 text-2xl font-semibold tabular-nums">{taka(c.paid ? c.paid.net : c.net)}</div>
                                <div className="mt-1 text-xs leading-relaxed text-muted">
                                    {L('মূল', 'Basic')} {taka(c.basic)} + {L('ভাতা', 'allow.')} {taka(c.allowance)}
                                    {c.bonus > 0 && ` + ${L('বোনাস', 'bonus')} ${taka(c.bonus)}`}
                                    {c.absentDeduct > 0 && <span className="text-rose-600"> − {L(`অনুপস্থিত ${fmtNum(c.sum.absent)} দিন`, `absent ${c.sum.absent}d`)} {taka(c.absentDeduct)}</span>}
                                    {c.lateDeduct > 0 && <span className="text-rose-600"> − {L(`দেরি ${fmtNum(c.sum.late)} বার`, `late ${c.sum.late}`)} {taka(c.lateDeduct)}</span>}
                                    {c.otherDeduct > 0 && <span className="text-rose-600"> − {L('কর্তন', 'deduct')} {taka(c.otherDeduct)}</span>}
                                    {c.advance > 0 && <span className="text-amber-700"> − {L('অগ্রিম', 'advance')} {taka(c.advance)}</span>}
                                </div>
                                {c.paid ? (
                                    <div className="mt-3 grid grid-cols-2 gap-2">
                                        <div className="flex items-center justify-center gap-1 rounded-xl bg-emerald-50 text-sm font-medium text-emerald-700">
                                            <CheckCircle2 className="h-4 w-4" /> {L('দেওয়া হয়েছে', 'Paid')}
                                        </div>
                                        <Button variant="outline" onClick={() => setSlip(c.paid)}>
                                            <Printer className="h-4 w-4" /> {L('পে-স্লিপ', 'Payslip')}
                                        </Button>
                                    </div>
                                ) : (
                                    <Button size="lg" className="mt-3 w-full" onClick={() => setPay({ u, c })}>
                                        <HandCoins className="h-5 w-5" /> {L('বেতন দিন', 'Pay salary')}
                                    </Button>
                                )}
                            </>
                        ) : (
                            <Button variant="soft" className="mt-3 w-full" onClick={() => setEdit(u)}>
                                {L('বেতন সেট করুন', 'Set salary')}
                            </Button>
                        )}
                    </Card>
                ))}
            </div>
            {!rows.length && <EmptyState icon={Wallet} title={L('বেতনের লিস্টে কেউ নেই', 'No staff on payroll')} text={L('আগে স্টাফ যোগ করুন, তারপর বেতন সেট করুন।', 'Add staff on the Staff page.')} actionLabel={L('স্টাফ যোগ করুন', 'Add staff')} to="/pharmacy/staff" />}
            {wf_payslips.length > 0 && (
                <div className="mt-6">
                    <SectionTitle>{L('সাম্প্রতিক পে-স্লিপ', 'Recent payslips')}</SectionTitle>
                    <ul className="divide-y divide-line rounded-2xl border border-line bg-white">
                        {wf_payslips.slice(0, 8).map((p) => (
                            <li key={p.id}>
                                <button onClick={() => setSlip(p)} className="flex min-h-12 w-full items-center justify-between gap-2 px-3 text-left text-sm">
                                    <span className="truncate">{p.name} · {monthLabel(p.month)}</span>
                                    <span className="shrink-0 tabular-nums">{taka(p.net)} · {methodName(p.method)}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <PayConfirm data={pay} mk={mk} onClose={() => setPay(null)} />
            {edit && <SalaryEdit u={edit} mk={mk} onClose={() => setEdit(null)} />}
            <PayslipSheet slip={slip} onClose={() => setSlip(null)} />
        </div>
    );
}

/** Tap 2 of "Pay": method is pre-selected from the staff's default; one big button pays. */
function PayConfirm({ data, mk, onClose }) {
    const methodName = useMethodName();
    const { L, wf_paySalary, stk_accounts = [] } = useStore();
    const [method, setMethod] = useState('cash');
    useEffect(() => {
        if (data) setMethod(accountFor(data.c.method || 'Cash', stk_accounts));
    }, [data]);
    if (!data) return null;
    const { u, c } = data;
    const acct = stk_accounts.find((a) => a.id === accountFor(method, stk_accounts)); // one method → account map (incl. Rocket, Card)
    return (
        // Modal (money): salary payment is confirmed here, nothing else until paid or closed.
        <Modal
            open
            onClose={onClose}
            mobile="sheet"
            title={`${u.name} — ${monthLabel(mk)}`}
            footer={
                <Button
                    size="lg"
                    className="h-14 w-full text-lg"
                    onClick={() => {
                        wf_paySalary({ staffId: u.id, month: mk, method });
                        onClose();
                    }}
                >
                    <HandCoins className="h-5 w-5" /> {taka(c.net)} {L('দিন', 'pay')} ({methodName(method)})
                </Button>
            }
        >
            <div className="space-y-3 text-sm">
                <div className="rounded-2xl bg-slate-50 p-3">
                    <Line k={L('মূল বেতন', 'Basic')} v={taka(c.basic)} />
                    <Line k={L('ভাতা', 'Allowance')} v={taka(c.allowance)} />
                    {c.bonus > 0 && <Line k={L('বোনাস', 'Bonus')} v={`+ ${taka(c.bonus)}`} />}
                    {c.absentDeduct > 0 && <Line k={L(`অনুপস্থিত ${fmtNum(c.sum.absent)} দিন`, `Absent ${c.sum.absent} d`)} v={`− ${taka(c.absentDeduct)}`} red />}
                    {c.lateDeduct > 0 && <Line k={L(`দেরি ${fmtNum(c.sum.late)} বার (৩ বার = ½ দিন)`, `Late ${c.sum.late}`)} v={`− ${taka(c.lateDeduct)}`} red />}
                    {c.otherDeduct > 0 && <Line k={L('অন্যান্য কর্তন', 'Other deductions')} v={`− ${taka(c.otherDeduct)}`} red />}
                    <div className="my-1.5 border-t border-line" />
                    <Line k={L('এই মাসের বেতন (খরচ)', 'Earned (expense)')} v={taka(c.earned)} bold />
                    {c.advance > 0 && <Line k={L('অগ্রিম ফেরত', 'Advance recovered')} v={`− ${taka(c.advance)}`} red />}
                    <Line k={L('হাতে দেবেন', 'Pay now')} v={taka(c.net)} bold />
                </div>
                <div>
                    <div className="mb-1 text-[13px] font-medium">{L('কীভাবে দেবেন', 'Pay by')}</div>
                    <AccountPick value={method} onChange={setMethod} />
                    {acct && <div className="mt-1 text-xs text-muted">{acct.name} · {L('ব্যালান্স', 'balance')} {taka(acct.balance)}{acct.balance < c.net && <span className="text-rose-600"> · {L('ব্যালান্স কম!', 'Low balance!')}</span>}</div>}
                </div>
            </div>
        </Modal>
    );
}

const Line = ({ k, v, red, bold }) => (
    <div className={cx('flex justify-between gap-2 py-0.5', red && 'text-rose-600', bold && 'font-semibold')}>
        <span>{k}</span>
        <span className="tabular-nums">{v}</span>
    </div>
);

function SalaryEdit({ u, mk, onClose }) {
    const methodName = useMethodName();
    const st = useStore();
    const { L, wf_setSalary, wf_giveAdvance, wf_addSalaryAdj, wf_removeSalaryAdj } = st;
    const c = salaryCalc(st, u.id, mk);
    const [basic, setBasic] = useState(String(c.basic || ''));
    const [allowance, setAllowance] = useState(String(c.allowance || ''));
    const [method, setMethod] = useState(accountFor(c.method || 'Cash', st.stk_accounts));
    const [mode, setMode] = useState('salary'); // salary | advance | adj
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const [kind, setKind] = useState('bonus');
    const amt = parseFloat(amount) || 0;
    const advances = (st.wf_advances || []).filter((a) => a.staffId === u.id);

    const footer =
        mode === 'salary' ? (
            <Button size="lg" className="w-full" disabled={!(parseFloat(basic) > 0)} onClick={() => { wf_setSalary(u.id, { basic: parseFloat(basic) || 0, allowance: parseFloat(allowance) || 0, method }); onClose(); }}>
                {L('সেভ করুন', 'Save')}
            </Button>
        ) : mode === 'advance' ? (
            <Button size="lg" className="w-full" disabled={!amt} onClick={() => { wf_giveAdvance({ staffId: u.id, amount: amt, method, note }); setAmount(''); setNote(''); }}>
                <HandCoins className="h-4 w-4" /> {taka(amt)} {L('অগ্রিম দিন', 'give advance')}
            </Button>
        ) : (
            <Button size="lg" className="w-full" disabled={!amt} onClick={() => { wf_addSalaryAdj({ staffId: u.id, month: mk, kind, amount: amt, note }); setAmount(''); setNote(''); }}>
                {kind === 'bonus' ? L('বোনাস যোগ করুন', 'Add bonus') : L('কর্তন যোগ করুন', 'Add deduction')}
            </Button>
        );

    return (
        // Drawer (short form with 3 modes; advance / bonus keep it open so several can be added).
        <Drawer open onClose={onClose} title={u.name} subtitle={L('বেতন · অগ্রিম · বোনাস/কর্তন', 'Salary · advance · bonus/deduction')} footer={footer} dirty={!!amount || !!note.trim()}>
            <Segmented className="mb-4" value={mode} onChange={setMode} options={[{ value: 'salary', label: L('বেতন', 'Salary') }, { value: 'advance', label: L('অগ্রিম', 'Advance') }, { value: 'adj', label: L('বোনাস/কর্তন', 'Bonus/Deduct') }]} />
            {mode === 'salary' && (
                <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                        <Field label={L('মাসিক মূল বেতন ৳', 'Monthly basic ৳')}>
                            <Input inputMode="numeric" value={basic} onChange={(e) => setBasic(e.target.value)} placeholder="12000" />
                        </Field>
                        <Field label={L('ভাতা ৳ (খাবার/যাতায়াত)', 'Allowance ৳')}>
                            <Input inputMode="numeric" value={allowance} onChange={(e) => setAllowance(e.target.value)} placeholder="1500" />
                        </Field>
                    </div>
                    <div>
                        <div className="mb-1 text-[13px] font-medium">{L('সাধারণত কীভাবে দেন', 'Usually paid by')}</div>
                        <AccountPick value={method} onChange={setMethod} />
                    </div>
                    <p className="text-xs text-muted">{L('নিয়ম: অনুপস্থিত ১ দিন = বেতন ÷ ৩০ কাটা; ৩ বার দেরি = ½ দিন; মঞ্জুর ছুটিতে কাটা নেই।', 'Rule: 1 absent day = salary ÷ 30; 3 lates = ½ day; approved leave not deducted.')}</p>
                </div>
            )}
            {(mode === 'advance' || mode === 'adj') && (
                <div className="space-y-3">
                    {mode === 'adj' && <Segmented value={kind} onChange={setKind} options={[{ value: 'bonus', label: L('বোনাস', 'Bonus') }, { value: 'deduction', label: L('কর্তন', 'Deduction') }]} />}
                    <Field label={L('টাকা ৳', 'Amount ৳')}>
                        <Input inputMode="numeric" className="h-14 text-xl" value={amount} onChange={(e) => setAmount(e.target.value)} />
                    </Field>
                    {mode === 'advance' && <AccountPick value={method} onChange={setMethod} />}
                    <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                        <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === 'advance' ? L('যেমন: ঈদের আগে', 'e.g. before Eid') : L('যেমন: ঈদ বোনাস', 'e.g. Eid bonus')} />
                    </Field>
                    {mode === 'advance' && (
                        <>
                            <p className="text-xs text-muted">{L('অগ্রিম খরচ নয় — এখন অ্যাকাউন্ট থেকে টাকা যাবে, পরের বেতন থেকে নিজে কেটে যাবে।', 'An advance is not an expense — it is recovered from the next salary.')}</p>
                            {advances.length > 0 && (
                                <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                                    {advances.map((a) => (
                                        <li key={a.id} className="flex justify-between gap-2 px-3 py-2">
                                            <span>{fmtDate(a.at)} · {methodName(a.method)}</span>
                                            <span className="tabular-nums">{taka(a.amount)} {a.recovered >= a.amount ? <Badge tone="green">{L('কাটা হয়েছে', 'Recovered')}</Badge> : a.recovered > 0 ? <Badge tone="amber">{L('বাকি', 'Left')} {taka(a.amount - a.recovered)}</Badge> : <Badge tone="amber">{L('বাকি', 'Due')}</Badge>}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </>
                    )}
                    {mode === 'adj' && c.adj.length > 0 && (
                        <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                            {c.adj.map((a) => (
                                <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2">
                                    <span className="min-w-0 truncate">{a.kind === 'bonus' ? '+' : '−'} {taka(a.amount)} · {a.note || '—'}</span>
                                    {!c.paid && <button className="h-11 shrink-0 px-3 text-xs text-rose-600" onClick={() => wf_removeSalaryAdj(a.id)}>{L('মুছুন', 'Remove')}</button>}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </Drawer>
    );
}

function PayslipSheet({ slip, onClose }) {
    const methodName = useMethodName();
    const { L, stk_settings } = useStore();
    if (!slip) return null;
    return (
        // DetailDrawer: read-only payslip with print.
        <DetailDrawer
            open
            onClose={onClose}
            title={L('পে-স্লিপ', 'Payslip')}
            subtitle={`${slip.name} · ${monthLabel(slip.month)}`}
            actions={[{ label: L('প্রিন্ট / PDF', 'Print / PDF'), icon: Printer, variant: 'outline', onClick: () => window.print() }]}
        >
            <div className="rounded-2xl border border-line p-4 text-sm">
                <div className="text-center">
                    <div className="text-base font-semibold">{stk_settings?.profile?.name || 'Shifa Pharmacy'}</div>
                    <div className="text-xs text-muted">{stk_settings?.profile?.address}</div>
                    <div className="mt-2 font-medium">{L('বেতন স্লিপ', 'Salary slip')} — {monthLabel(slip.month)}</div>
                </div>
                <div className="my-3 border-t border-dashed border-line" />
                <Line k={L('নাম', 'Name')} v={slip.name} />
                <Line k={L('স্লিপ নং', 'Slip no')} v={slip.id} />
                <Line k={L('উপস্থিতি', 'Attendance')} v={L(`অনুপস্থিত ${fmtNum(slip.absentDays)} · দেরি ${fmtNum(slip.lateDays || 0)} · ছুটি ${fmtNum(slip.leaveDays || 0)}`, `Absent ${slip.absentDays} · Late ${slip.lateDays || 0}`)} />
                <div className="my-3 border-t border-dashed border-line" />
                <Line k={L('মূল বেতন', 'Basic')} v={taka(slip.basic)} />
                <Line k={L('ভাতা', 'Allowance')} v={taka(slip.allowance)} />
                {slip.bonus > 0 && <Line k={L('বোনাস', 'Bonus')} v={taka(slip.bonus)} />}
                {slip.absentDeduct > 0 && <Line k={L('অনুপস্থিতি কর্তন', 'Absence')} v={`− ${taka(slip.absentDeduct)}`} red />}
                {slip.lateDeduct > 0 && <Line k={L('দেরি কর্তন', 'Late')} v={`− ${taka(slip.lateDeduct)}`} red />}
                {slip.otherDeduct > 0 && <Line k={L('অন্যান্য কর্তন', 'Other')} v={`− ${taka(slip.otherDeduct)}`} red />}
                {slip.advance > 0 && <Line k={L('অগ্রিম কাটা', 'Advance')} v={`− ${taka(slip.advance)}`} red />}
                <div className="my-2 border-t border-line" />
                <Line k={L('হাতে দেওয়া', 'Net paid')} v={taka(slip.net)} bold />
                <div className="mt-3 text-xs text-muted">
                    {fmtDate(slip.at)} · {methodName(slip.method)} · {L('দিয়েছেন', 'by')} {slip.by}
                </div>
            </div>
        </DetailDrawer>
    );
}

