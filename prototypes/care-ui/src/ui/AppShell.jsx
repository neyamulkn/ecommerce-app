// Shared shell for every portal.
// Phone: top bar + bottom nav + "More" sheet. Tablet/desktop: collapsible sidebar + top bar.
//
// portal = {
//   home: '/pharmacy', title: 'Pharmacy Portal', brand: 'Shifa Pharmacy', subtitle: 'Main Outlet',
//   icon: LucideIcon, menu: [...], bottomNav: [...], primary?: { to, label, bn? }, user: { name },
//   searchPlaceholder?: string, topExtra?: ReactNode,
//   shell?: { session, outlets, search(q, store), notifications(store), actions: [...], primaryRoles }   // optional
// }
//
// Menu / bottom-nav items: { label, bn?, en?, icon, to, plan?, children: [{ label, bn?, to }] } plus OPT-IN gating
// fields read from the session slice: roles: [...], perm, tier: 'pro'|'enterprise', addon. Items without them
// always show (other portals unchanged). Role/perm → hidden; tier/addon → shown locked with an Upgrade sheet.
// Bottom nav: the first visible items are used (max 4 incl. one `primary`), then a "More" button.

import { useEffect, useMemo, useRef, useState, Suspense } from 'react';
import PageGuard from './PageGuard';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
    Bell, ChevronDown, Menu, Search, Plus, LayoutGrid, CheckCircle2, AlertCircle, Languages, Lock, Crown, Check,
    LogOut, Repeat, Store, Wand2, RotateCcw, X, CornerDownLeft, BellOff, Building2, HelpCircle, Download, Type, Sparkles, MessagesSquare,
} from 'lucide-react';
import { helpFor, SIMPLE_ROUTES } from './help';
import { useLessMotion } from '../lib/motion';
import ThemePicker from './ThemePicker';

/* ---------- per-device conveniences (non-tech friendly) ---------- */
const lsGet = (k, d) => {
    try {
        const v = localStorage.getItem(k);
        return v == null ? d : v === '1';
    } catch {
        return d;
    }
};
const lsSet = (k, v) => {
    try {
        localStorage.setItem(k, v ? '1' : '0');
    } catch {
        /* ignore */
    }
};
// Large text: Tailwind sizes are rem-based, so raising the root font size scales the whole UI.
// "বড় লেখা" = 12% on top of the screen-based size (index.css html.big-text), not a fixed 18px that would undo it.
const applyBigText = (on) => {
    document.documentElement.style.fontSize = '';
    document.documentElement.classList.toggle('big-text', !!on);
};
applyBigText(lsGet('care-ui-bigtext', false));

/** Simple mode keeps only daily-work items (by route) — groups keep only their daily children. */
function simplify(menu) {
    const keep = (to) => to && SIMPLE_ROUTES.includes(to.split('?')[0]);
    return menu
        .map((m) => (m.children ? { ...m, children: m.children.filter((c) => keep(c.to)) } : m))
        .filter((m) => (m.children ? m.children.length > 0 : keep(m.to)));
}

let deferredInstall = null;
if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstall = e;
        window.dispatchEvent(new Event('care-install-ready'));
    });
}

/** "নড়াচড়া কম" — per device, like "বড় লেখা" (lib/motion.js → html.no-motion). */
function LessMotionRow({ L }) {
    const [less, setLess] = useLessMotion();
    return (
        <button onClick={() => setLess(!less)} className="flex w-full items-center justify-between rounded-xl border border-line p-3 text-left">
            <span>
                <span className="block font-medium">{L('নড়াচড়া কম', 'Less motion')}</span>
                <span className="text-xs text-muted">{L('পাতা আর বাটনের নড়াচড়া বন্ধ — ফোন ধীর লাগলে বা মাথা ঘুরলে', 'Stop page and button motion — if the phone feels slow or motion bothers you')}</span>
            </span>
            <span className={cx('relative h-6 w-11 rounded-full transition', less ? 'bg-brand-600' : 'bg-slate-300')}>
                <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', less ? 'left-[22px]' : 'left-0.5')} />
            </span>
        </button>
    );
}

function HelpSheet({ open, onClose, pathname, L, simple, setSimple, big, setBig, canSimplify }) {
    const h = helpFor(pathname);
    return (
        <Drawer open={open} onClose={onClose} title={`${L('সাহায্য', 'Help')} — ${h.title}`}>
            <div className="space-y-4 text-[15px]">
                <p className="rounded-2xl bg-brand-50 p-3 text-brand-900">{h.what}</p>
                <ol className="space-y-2">
                    {h.steps.map((s, i) => (
                        <li key={s} className="flex gap-3">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-700 text-sm font-semibold text-white">{i + 1}</span>
                            <span className="pt-0.5">{s}</span>
                        </li>
                    ))}
                </ol>
                {h.tip && <p className="flex gap-2 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900"><Sparkles className="mt-0.5 h-4 w-4 shrink-0" /> {h.tip}</p>}
                {h.more && <p className="rounded-2xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">{h.more}</p>}
                <div className="space-y-2 border-t border-line pt-3">
                    {canSimplify && (
                        <button data-tour="simple-toggle" onClick={() => setSimple(!simple)} className="flex w-full items-center justify-between rounded-xl border border-line p-3 text-left">
                            <span>
                                <span className="block font-medium">{L('সহজ মোড', 'Simple mode')}</span>
                                <span className="text-xs text-muted">{L('শুধু প্রতিদিনের কাজের মেনু দেখাবে', 'Show only daily-work menus')}</span>
                            </span>
                            <span className={cx('relative h-6 w-11 rounded-full transition', simple ? 'bg-brand-600' : 'bg-slate-300')}>
                                <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', simple ? 'left-[22px]' : 'left-0.5')} />
                            </span>
                        </button>
                    )}
                    <button onClick={() => setBig(!big)} className="flex w-full items-center justify-between rounded-xl border border-line p-3 text-left">
                        <span>
                            <span className="block font-medium">{L('বড় লেখা', 'Large text')}</span>
                            <span className="text-xs text-muted">{L('চোখের আরামের জন্য সব লেখা বড় হবে', 'Make all text bigger')}</span>
                        </span>
                        <span className={cx('relative h-6 w-11 rounded-full transition', big ? 'bg-brand-600' : 'bg-slate-300')}>
                            <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', big ? 'left-[22px]' : 'left-0.5')} />
                        </span>
                    </button>
                    <LessMotionRow L={L} />
                    <ThemePicker lang={L('bn', 'en')} />
                    <a href="tel:+8801723826340" className="flex items-center justify-between rounded-xl border border-line p-3">
                        <span className="font-medium">{L('সাপোর্টে কল করুন', 'Call support')}</span>
                        <span className="text-sm text-brand-700">01723-826340</span>
                    </a>
                </div>
            </div>
        </Drawer>
    );
}
import { cx, timeOf, fmtNum, fmtTime, fmtDate, isToday, lx } from '../lib/format';
import { searchItems } from '../lib/search';
import { useStore } from '../mock/store';
import { accessOf, PLAN_RANK, DEMO_USERS, ROLE_LABEL, ROLE_BN } from '../mock/slices/session';
import { orgAccess, ORG_ROLES } from '../mock/slices/orgStaff';
import { PLANS, ADDONS } from '../mock/slices/pharmacyStock';
import { planPrice } from '../mock/slices/fees';
import { pharmacyShell } from '../portals/pharmacy/menu';
import { inboxUnread } from '../mock/slices/inbox';
import useCan from '../lib/useCan';
import { userFor } from '../lib/auth';
import { tasteAddons } from '../lib/allowance';
import { Drawer, Modal, Badge, Button } from './kit';
import AiHost, { AiTopButton } from './ai/AiHost';

// Portals that bring extra shell behaviour (session, outlets, search, notifications) without changing their portal prop.
const SHELL_EXT = { '/pharmacy': pharmacyShell };

const PLAN_NAME = { starter: 'Starter', pro: 'Pro', enterprise: 'Enterprise' };

function isActive(pathname, to, home) {
    if (!to) return false;
    const path = to.split('?')[0];
    return path === home ? pathname === home : pathname === path || pathname.startsWith(path + '/');
}

const txt = (item, lang) => (lang === 'en' ? item.en || item.label : item.bn || item.label);

// permission keys like core useCan: '*' = everything (owner)
const hasKey = (acc, key) => !acc.keys || acc.keys.includes('*') || acc.keys.includes(key);

/** 'ok' | 'locked' | 'hidden' for one item. */
function gate(item, acc) {
    if (item.permission && !hasKey(acc, item.permission)) return 'hidden'; // core: <Can permission>
    if (item.hideIf && acc.keys && hasKey(acc, item.hideIf)) return 'hidden'; // a shortcut people with the full menu don't need
    if (item.roles && !item.roles.includes(acc.role)) return 'hidden'; // bottom bar layout only (which 5 fit) — not access
    if (item.perm && !acc.can(item.perm)) return 'hidden';
    if (item.multi && acc.multi === false) return 'hidden'; // only with 2+ outlets (pharmacy)
    if (item.feature && acc.features && !acc.features[item.feature]) return 'hidden'; // shop switched it off (e.g. ডাক্তারের চেম্বার)
    // plan lock by position in the portal's plan list (lib/planList.js — Admin may have 2, 3, 4… plans)
    if (item.tierRank != null && (acc.planRank ?? 0) < item.tierRank) return 'locked';
    if (item.tier && (PLAN_RANK[acc.plan] ?? 0) < (PLAN_RANK[item.tier] ?? 0)) return 'locked';
    if (item.addon && !acc.addons.includes(item.addon) && !acc.taste?.includes(item.addon)) return 'locked'; // taste: free daily allowance
    return 'ok';
}

/** Menu with hidden items removed and `_locked` set; parents disappear when no child is left. */
function resolveMenu(menu, acc) {
    const out = [];
    for (const m of menu || []) {
        // { section: 'রোজের কাজ' } — a small, non-collapsible label in a flat menu (owner 2026-11-23, doctor menu)
        if (m.section) {
            out.push(m);
            continue;
        }
        const g = gate(m, acc);
        if (g === 'hidden' || (g === 'locked' && acc.hideLocked)) continue; // pharmacy: not owned → Settings → Plan, not the work menu
        if (m.children) {
            const children = m.children
                .map((c) => ({ c, g: gate(c, acc) }))
                .filter((x) => x.g !== 'hidden' && !(x.g === 'locked' && acc.hideLocked))
                .map(({ c, g: cg }) => ({ ...c, _locked: g === 'locked' || cg === 'locked', _need: cg === 'locked' ? c : m }));
            if (!children.length) continue;
            out.push({ ...m, children, _locked: g === 'locked', _need: m });
        } else out.push({ ...m, _locked: g === 'locked', _need: m });
    }
    // a label stays only when at least one visible line follows it (before the next label) — a nurse never sees an empty heading
    return out.filter((m, i) => !m.section || (out[i + 1] && !out[i + 1].section));
}

const needText = (item, L) => {
    if (!item) return '';
    if (item.addon) return L(`${ADDONS.find((a) => a.key === item.addon)?.name || item.addon} Add-on লাগবে`, `Needs ${ADDONS.find((a) => a.key === item.addon)?.name || item.addon} add-on`);
    if (item.tier || item.tierRank != null) return L(`${item.tierName || PLAN_NAME[item.tier]} প্ল্যানে আছে`, `Available on ${item.tierName || PLAN_NAME[item.tier]}`);
    return '';
};

function LockTag({ L }) {
    return (
        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
            <Lock className="h-2.5 w-2.5" /> {L('আপগ্রেড', 'Upgrade')}
        </span>
    );
}

// A menu line that opens a TAB (?tab=low, ?view=returns …) lights only when that tab is open; the plain line of the same
// page lights only when none of its tab lines does — so "স্টক" and "কম আছে" are never both bold (owner 2026-11-23 menu).
const queryOf = (to) => new URLSearchParams(String(to || '').split('?')[1] || '');
const queryHit = (to, search) => {
    const want = queryOf(to);
    const have = new URLSearchParams(search);
    return [...want.keys()].every((k) => have.get(k) === want.get(k));
};
function childOn(c, siblings, pathname, search, home) {
    if (!isActive(pathname, c.to, home)) return false;
    if ([...queryOf(c.to).keys()].length) return queryHit(c.to, search);
    const path = c.to.split('?')[0];
    return !siblings.some((s) => s !== c && s.to?.split('?')[0] === path && [...queryOf(s.to).keys()].length && queryHit(s.to, search));
}

function SideItem({ item, collapsed, home, lang, L, onLocked }) {
    const { pathname, search } = useLocation();
    const childActive = item.children?.some((c) => isActive(pathname, c.to, home));
    const active = isActive(pathname, item.to, home) || childActive;
    const [open, setOpen] = useState(active);
    const Icon = item.icon;
    const label = txt(item, lang);

    const row = (
        <div
            className={cx(
                'flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] transition',
                active ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100',
                !item.to && !item.children && 'opacity-60',
                item._locked && !active && 'text-slate-400',
            )}
        >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && (
                <>
                    <span className="flex-1 truncate">{label}</span>
                    {item._locked ? <LockTag L={L} /> : item.plan && <span className="text-[10px] uppercase tracking-wide opacity-70">{item.plan}</span>}
                    {item.children && <ChevronDown className={cx('h-4 w-4 transition', open && 'rotate-180')} />}
                </>
            )}
        </div>
    );

    return (
        <div>
            {item.children && !collapsed ? (
                <button className="w-full text-left" onClick={() => setOpen(!open)}>
                    {row}
                </button>
            ) : item._locked ? (
                <button className="w-full text-left" title={label} onClick={() => onLocked(item._need || item)}>
                    {row}
                </button>
            ) : item.to || item.children ? (
                <Link to={item.to || item.children.find((c) => c.to && !c._locked)?.to || item.children[0].to} title={label}>
                    {row}
                </Link>
            ) : (
                <div title={`${label} — ${L('শীঘ্রই', 'Coming soon')}`}>{row}</div>
            )}
            {item.children && open && !collapsed && (
                <div className="ml-[22px] mt-1 space-y-0.5 border-l border-line pl-3">
                    {item.children.map((c) =>
                        c._locked ? (
                            <button key={c.label} onClick={() => onLocked(c._need || c)} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-slate-400 hover:text-ink">
                                <span className="flex-1 truncate">{txt(c, lang)}</span>
                                <Lock className="h-3 w-3" />
                            </button>
                        ) : c.to ? (
                            <Link
                                key={c.label}
                                to={c.to}
                                className={cx('block rounded-lg px-2.5 py-1.5 text-[13px]', childOn(c, item.children, pathname, search, home) ? 'font-medium text-brand-800' : 'text-slate-500 hover:text-ink')}
                            >
                                {txt(c, lang)}
                            </Link>
                        ) : (
                            <div key={c.label} className="px-2.5 py-1.5 text-[13px] text-slate-400">
                                {txt(c, lang)}
                            </div>
                        ),
                    )}
                </div>
            )}
        </div>
    );
}

// Phone "আরও": big tiles under small headings (owner 2026-11-23 — like a home-screen grid, but sorted). A sidebar label
// ({ section }) or a menu group becomes a heading; the group's EVERY line becomes a tile (before, a group tile opened only
// its first line, so e.g. হোল্ড / ফেরত could not be reached from the phone grid). Lines without a heading sit in plain rows.
export function MoreGrid({ menu, onPick, lang = 'bn', onLocked }) {
    const { L } = useStore();
    const blocks = [];
    let cur = null;
    const open = (title) => blocks.push((cur = { title, items: [] }));
    for (const m of menu) {
        if (m.section) open(lang === 'en' ? m.en || m.section : m.section);
        else if (m.children?.length) {
            blocks.push({ title: lang === 'en' ? m.en || m.label : m.bn || m.label, items: m.children.map((c) => ({ ...c, icon: c.icon || m.icon })) });
            cur = null; // lines after a group start a fresh untitled row
        } else {
            if (!cur) open(null);
            cur.items.push(m);
        }
    }
    return (
        <div className="space-y-3">
            {blocks
                .filter((b) => b.items.length)
                .map((b, bi) => (
                    <section key={bi}>
                        {b.title && <h3 className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{b.title}</h3>}
                        <div className="grid grid-cols-3 gap-2">{b.items.map((m) => tile(m))}</div>
                    </section>
                ))}
        </div>
    );
    function tile(m) {
                const Icon = m.icon || LayoutGrid;
                const firstChild = m.children?.find((c) => c.to && !c._locked) || m.children?.find((c) => c.to);
                const to = m.to || firstChild?.to;
                const locked = m._locked || (!m.to && firstChild?._locked);
                const label = lang === 'en' ? m.en || m.label : m.bn || m.label;
                const inner = (
                    <div className={cx('relative flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border border-line p-2 text-center', !to && 'opacity-50', locked && 'bg-slate-50')}>
                        {locked && <Lock className="absolute right-2 top-2 h-3.5 w-3.5 text-amber-600" />}
                        <Icon className={cx('h-6 w-6', locked ? 'text-slate-400' : 'text-brand-700')} />
                        <span className="text-[12.5px] leading-tight">{label}</span>
                        {!to && <span className="text-[10px] text-muted">{L('শীঘ্রই', 'Soon')}</span>}
                        {locked && <span className="text-[10px] font-semibold text-amber-700">{L('আপগ্রেড', 'Upgrade')}</span>}
                    </div>
                );
                if (locked && onLocked)
                    return (
                        <button key={m.label} onClick={() => onLocked(m._need || firstChild?._need || m)}>
                            {inner}
                        </button>
                    );
                return to ? (
                    <Link key={m.label} to={to} onClick={onPick}>
                        {inner}
                    </Link>
                ) : (
                    <div key={m.label}>{inner}</div>
                );
    }
}

/* ---------- sheets ---------- */

function PlanSheet({ open, onClose, need }) {
    const st = useStore();
    const { L, sessionUpgrade, sessionToggleAddon, notify } = st;
    const acc = accessOf(st);
    const isOwner = acc.role === 'owner';
    return (
        <Modal closeOnOutside open={open} onClose={onClose} title={L('প্ল্যান ও Add-on', 'Plans & add-ons')} wide>
            {need && (
                <div className="mb-4 flex items-start gap-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                        <b>{txt(need, st.lang)}</b> — {needText(need, L)}{L('। ', '. ')}
                        {L('নিচে থেকে চালু করুন, সাথে সাথে মেনু খুলে যাবে।', 'Turn it on below and the menu unlocks right away.')}
                    </div>
                </div>
            )}
            {!isOwner && (
                <div className="mb-4 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">
                    {L('শুধু মালিক প্ল্যান বদলাতে পারেন।', 'Only the owner can change the plan.')}{' '}
                    <button className="font-medium text-brand-700" onClick={() => { notify(L('মালিককে আপগ্রেড রিকোয়েস্ট পাঠানো হয়েছে', 'Upgrade request sent to the owner')); onClose(); }}>
                        {L('মালিককে জানান', 'Ask the owner')}
                    </button>
                </div>
            )}
            <div className="grid gap-2 sm:grid-cols-3">
                {PLANS.map((p) => {
                    const current = acc.plan === p.id;
                    const wanted = need?.tier === p.id;
                    return (
                        <div key={p.id} className={cx('flex flex-col rounded-2xl border p-3', current ? 'border-brand-500 bg-brand-50' : wanted ? 'border-amber-400' : 'border-line')}>
                            <div className="flex items-center justify-between">
                                <b>{p.name}</b>
                                {current && <Badge tone="brand">{L('বর্তমান', 'Current')}</Badge>}
                            </div>
                            <div className="mt-1 text-lg font-semibold tabular-nums">৳{planPrice(st, `pharmacy_${p.id}`)}<span className="text-xs font-normal text-muted">/{L('মাস', 'mo')}</span></div>
                            <ul className="mt-2 flex-1 space-y-1 text-[12.5px] text-slate-600">
                                {p.features.map((f) => (
                                    <li key={f} className="flex gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />{f}</li>
                                ))}
                            </ul>
                            <Button className="mt-3 w-full" size="sm" variant={current ? 'outline' : 'primary'} disabled={current || !isOwner} onClick={() => sessionUpgrade(p.id)}>
                                {current ? L('চালু আছে', 'Active') : PLAN_RANK[p.id] > PLAN_RANK[acc.plan] ? L('আপগ্রেড', 'Upgrade') : L('ডাউনগ্রেড', 'Downgrade')}
                            </Button>
                        </div>
                    );
                })}
            </div>
            <div className="mt-5 mb-2 text-[15px] font-semibold">Add-ons</div>
            <div className="space-y-2">
                {ADDONS.map((a) => {
                    const on = acc.addons.includes(a.key);
                    return (
                        <div key={a.key} className={cx('flex items-center gap-3 rounded-2xl border p-3', need?.addon === a.key ? 'border-amber-400' : 'border-line')}>
                            <div className="min-w-0 flex-1">
                                <div className="text-sm font-medium">{a.name} <span className="text-xs text-muted">· ৳{a.price}/{L('মাস', 'mo')}</span></div>
                                <div className="text-xs text-muted">{a.desc}</div>
                            </div>
                            <Button size="sm" variant={on ? 'outline' : 'soft'} disabled={!isOwner} onClick={() => sessionToggleAddon(a.key, !on)}>
                                {on ? L('বন্ধ করুন', 'Turn off') : L('চালু করুন', 'Turn on')}
                            </Button>
                        </div>
                    );
                })}
            </div>
            <p className="mt-4 text-xs text-muted">{L('ডেমো: আসল অ্যাপে bKash / Nagad / Card দিয়ে পেমেন্টের পর চালু হবে।', 'Demo: the real app activates after bKash / Nagad / card payment.')}</p>
        </Modal>
    );
}

function OutletSheet({ open, onClose }) {
    const st = useStore();
    const { L, session, stk_outlets = [], sessionSetOutlet } = st;
    const isOwner = session.role === 'owner';
    const mine = stk_outlets.filter((o) => isOwner || (session.outlets || ['main']).includes(o.id));
    const pick = (id) => {
        sessionSetOutlet(id);
        onClose();
    };
    const Row = ({ id, name, sub, icon: Icon }) => (
        <button onClick={() => pick(id)} className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl border p-3 text-left', session.outletId === id ? 'border-brand-500 bg-brand-50' : 'border-line hover:bg-slate-50')}>
            <Icon className="h-5 w-5 shrink-0 text-brand-700" />
            <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{name}</div>
                {sub && <div className="truncate text-xs text-muted">{sub}</div>}
            </div>
            {session.outletId === id && <Check className="h-5 w-5 text-brand-700" />}
        </button>
    );
    return (
        <Drawer open={open} onClose={onClose} title={L('আউটলেট বেছে নিন', 'Choose outlet')}>
            <div className="space-y-2">
                {isOwner && <Row id="all" name={L('সব আউটলেট', 'All outlets')} sub={L('মালিকের তুলনামূলক ভিউ', "Owner's comparison view")} icon={LayoutGrid} />}
                {mine.map((o) => (
                    <Row key={o.id} id={o.id} name={o.name} sub={[o.type === 'warehouse' ? L('গুদাম', 'Warehouse') : L('আউটলেট', 'Outlet'), o.address, o.manager].filter(Boolean).join(' · ')} icon={o.type === 'warehouse' ? Building2 : Store} />
                ))}
            </div>
            {isOwner && (
                <Link to="/pharmacy/settings?sec=outlets" onClick={onClose} className="mt-3 flex h-11 items-center justify-center rounded-xl border border-dashed border-line text-sm font-medium text-brand-700 hover:bg-slate-50">
                    {L('+ শাখা বা গুদাম যোগ করুন', '+ Add a branch or warehouse')}
                </Link>
            )}
            {!isOwner &&<p className="mt-3 text-xs text-muted">{L('শুধু আপনার অ্যাসাইন করা আউটলেট দেখানো হচ্ছে।', 'Only outlets assigned to you are shown.')}</p>}
        </Drawer>
    );
}

function SearchSheet({ open, onClose, ext, menu, lang }) {
    const st = useStore();
    const { L } = st;
    const navigate = useNavigate();
    const [q, setQ] = useState('');
    const inputRef = useRef(null);
    useEffect(() => {
        if (open) {
            setQ('');
            setTimeout(() => inputRef.current?.focus(), 50);
        }
    }, [open]);

    const pages = useMemo(() => {
        const n = q.trim();
        if (n.length < 2) return [];
        const items = [];
        for (const m of menu.filter((x) => !x.section)) {
            const list = m.children ? m.children.map((c) => ({ ...c, icon: m.icon, parent: txt(m, lang) })) : [m];
            list.forEach((it) => it.to && !it._locked && items.push(it));
        }
        // Same smart search as the POS (lib/search): Bangla/English, sound-alike and small typos — "হিসাব"/"hisab",
        // "স্টক"/"stok" all find the page. Parent menu name counts a little too.
        return searchItems(items, n, (it) => [it.bn, it.en, it.label, [it.parent, 0.5]], { limit: 6 }).map((it) => ({ group: L('পাতা', 'Pages'), id: `p${it.to}`, icon: it.icon, title: txt(it, lang), sub: it.parent, to: it.to }));
    }, [q, menu, lang, L]);
    const data = useMemo(() => (ext?.search ? ext.search(q, st) : []), [q, ext, st]);
    const results = [...pages, ...data];
    const groups = [...new Set(results.map((r) => r.group))];

    const go = (to, run) => {
        run?.();
        onClose();
        if (to) navigate(to);
    };

    return (
        <Modal closeOnOutside open={open} onClose={onClose} title={L('খুঁজুন', 'Search')} wide>
            <div className="flex h-12 items-center gap-2 rounded-xl border border-line px-3 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
                <Search className="h-5 w-5 text-slate-400" />
                <input
                    ref={inputRef}
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && results[0] && go(results[0].to)}
                    placeholder={ext?.search ? L('ওষুধ, কাস্টমার, ফোন, ইনভয়েস, Rx কোড…', 'Medicine, customer, phone, invoice, Rx code…') : L('মেনু খুঁজুন…', 'Search menu…')}
                    className="h-full flex-1 bg-transparent text-[15px] outline-none"
                />
                {q && (
                    <button onClick={() => setQ('')} aria-label="Clear" className="grid h-8 w-8 place-items-center rounded-full hover:bg-slate-100">
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>
            {q.trim().length < 2 ? (
                <div className="mt-4 text-sm text-muted">
                    {L('কমপক্ষে ২ অক্ষর লিখুন। যেমন:', 'Type at least 2 characters. Try:')}
                    <div className="mt-2 flex flex-wrap gap-2">
                        {(ext?.search ? ['Napa', 'Omeprazole', '01711', 'INV-104', 'Karim'] : ['Dashboard', 'Settings']).map((x) => (
                            <button key={x} onClick={() => setQ(x)} className="h-9 rounded-full bg-slate-100 px-3 text-ink">
                                {x}
                            </button>
                        ))}
                    </div>
                </div>
            ) : results.length === 0 ? (
                <div className="py-10 text-center text-sm text-muted">{L(`"${q}" পাওয়া যায়নি`, `No results for "${q}"`)}</div>
            ) : (
                <div className="mt-3 space-y-4">
                    {groups.map((g) => (
                        <div key={g}>
                            <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{g}</div>
                            <ul className="divide-y divide-line rounded-2xl border border-line">
                                {results.filter((r) => r.group === g).map((r) => {
                                    const Icon = r.icon || Search;
                                    return (
                                        <li key={r.id} className="p-2">
                                            <button onClick={() => go(r.to)} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-1 text-left hover:bg-slate-50">
                                                <Icon className="h-5 w-5 shrink-0 text-brand-700" />
                                                <div className="min-w-0 flex-1">
                                                    <div className="truncate text-sm font-medium">{r.title}</div>
                                                    {r.sub && <div className="truncate text-xs text-muted">{r.sub}</div>}
                                                </div>
                                                {r.badge && <Badge tone={r.badge.tone}>{r.badge.text}</Badge>}
                                                <CornerDownLeft className="hidden h-4 w-4 text-slate-300 sm:block" />
                                            </button>
                                            {r.actions?.length > 0 && (
                                                <div className="ml-9 mt-1 flex flex-wrap gap-1.5">
                                                    {r.actions.map((a) => (
                                                        <button key={a.label} onClick={() => go(a.to, a.run)} className="h-8 rounded-full bg-brand-50 px-3 text-xs font-medium text-brand-800">
                                                            {a.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                </div>
            )}
        </Modal>
    );
}

function NotifSheet({ open, onClose, items, read }) {
    const { L, sessionMarkRead } = useStore();
    const navigate = useNavigate();
    const tones = { brand: 'bg-brand-50 text-brand-800', violet: 'bg-violet-50 text-violet-700', amber: 'bg-amber-50 text-amber-800', red: 'bg-rose-50 text-rose-700', blue: 'bg-sky-50 text-sky-700' };
    const unread = items.filter((i) => !read.includes(i.id));
    // owner 2026-11-24: 22 lines and a constant "9+" hid the 3 that mattered — now first, reminders below, no red number
    const now = items.filter((i) => !i.quiet);
    const later = items.filter((i) => i.quiet);
    // এখনই, by day like a social feed (owner 2026-11-24): আজ · গতকাল · এই সপ্তাহ · আগে — newest first; a line with no time is today's
    const dayOf = (at) => {
        if (!at) return 0;
        const d = new Date(at);
        const t = new Date();
        return Math.round((new Date(t.getFullYear(), t.getMonth(), t.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    };
    const DAY_BN = [L('আজ', 'Today'), L('গতকাল', 'Yesterday'), L('এই সপ্তাহ', 'This week'), L('আগে', 'Earlier')];
    const bucket = (at) => { const n = dayOf(at); return n <= 0 ? 0 : n === 1 ? 1 : n < 7 ? 2 : 3; };
    const nowByDay = [0, 1, 2, 3].map((b) => ({ b, list: now.filter((i) => bucket(i.at) === b).sort((x, y) => String(y.at || '9').localeCompare(String(x.at || '9'))) })).filter((g) => g.list.length);
    const unreadNow = now.filter((i) => !read.includes(i.id));
    // owner 2026-11-24: two tabs (phone had to scroll past 18 reminders) — the sheet opens on এখনই
    const [tab, setTab] = useState('now');
    useEffect(() => {
        if (open) setTab('now');
    }, [open]);
    const when = (at) => (isToday(at) ? fmtTime(at) : `${fmtDate(at)} · ${fmtTime(at)}`);
    const row = (n) => {
        const Icon = n.icon || Bell;
        const isNew = !n.quiet && !read.includes(n.id);
        return (
            <li key={n.id}>
                <button
                    onClick={() => {
                        if (sessionMarkRead) sessionMarkRead([n.id]);
                        onClose();
                        if (n.to) navigate(n.to);
                    }}
                    className={cx('flex w-full items-start gap-3 rounded-2xl border p-3 text-left', n.quiet ? 'border-line bg-white' : isNew ? 'border-brand-200 bg-white' : 'border-line bg-slate-50 opacity-75')}
                >
                    <span className={cx('grid shrink-0 place-items-center rounded-xl', n.quiet ? 'h-8 w-8' : 'h-10 w-10', tones[n.tone] || tones.brand)}>
                        <Icon className={n.quiet ? 'h-4 w-4' : 'h-5 w-5'} />
                    </span>
                    <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">{n.title}</div>
                        {n.sub && <div className="line-clamp-2 text-xs text-muted">{n.sub}</div>}
                        {n.at && !n.quiet && <div className="mt-0.5 text-[11px] text-slate-400">{when(n.at)}</div>}
                    </div>
                    {isNew && <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" />}
                </button>
            </li>
        );
    };
    return (
        <Drawer
            open={open}
            onClose={onClose}
            title={`${L('নোটিফিকেশন', 'Notifications')}${unreadNow.length ? ` · ${fmtNum(unreadNow.length)}` : ''}`}
            footer={
                items.length > 0 && (
                    <Button variant="outline" className="w-full" disabled={!unreadNow.length} onClick={() => sessionMarkRead(items.map((i) => i.id))}>
                        <Check className="h-4 w-4" /> {L('সব পড়া হয়েছে', 'Mark all read')}
                    </Button>
                )
            }
        >
            {items.length === 0 ? (
                <div className="grid place-items-center py-10 text-center text-sm text-muted">
                    <BellOff className="h-9 w-9 text-slate-300" />
                    <div className="mt-2">{L('কোনো নতুন নোটিফিকেশন নেই', 'No new notifications')}</div>
                </div>
            ) : (
                <div>
                    {later.length > 0 && (
                        <div role="tablist" aria-label={L('নোটিফিকেশনের ভাগ', 'Notification groups')} className="sticky top-0 z-10 -mx-1 mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                            {[
                                { v: 'now', t: L('এখনই', 'Now'), n: now.length, red: unreadNow.length > 0 },
                                { v: 'later', t: L('মনে রাখার মতো', 'Reminders'), n: later.length },
                            ].map((x) => (
                                <button
                                    key={x.v}
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === x.v}
                                    onClick={() => setTab(x.v)}
                                    className={cx('flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2 text-sm', tab === x.v ? 'bg-white font-semibold text-ink shadow-sm' : 'text-muted')}
                                >
                                    {x.t}
                                    <span className={cx('grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-semibold', x.red ? 'bg-rose-500 text-white' : 'bg-slate-200 text-slate-700')}>{fmtNum(x.n)}</span>
                                </button>
                            ))}
                        </div>
                    )}
                    {(tab === 'now' || !later.length) &&
                        (now.length ? (
                            <div role="tabpanel" className="space-y-4">
                                {nowByDay.map((g) => (
                                    <section key={g.b}>
                                        <h3 className="mb-2 text-sm font-semibold">{DAY_BN[g.b]}</h3>
                                        <ul className="space-y-2">{g.list.map(row)}</ul>
                                    </section>
                                ))}
                            </div>
                        ) : (
                            <div className="rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-muted" role="tabpanel">
                                {L('এখনই করার মতো কিছু নেই।', 'Nothing urgent right now.')}
                                {later.length > 0 && (
                                    <button type="button" onClick={() => setTab('later')} className="mt-2 block w-full min-h-10 font-medium text-brand-700">
                                        {L(`মনে রাখার মতো ${fmtNum(later.length)}টা দেখুন →`, `See ${later.length} reminders →`)}
                                    </button>
                                )}
                            </div>
                        ))}
                    {tab === 'later' && later.length > 0 && (
                        <div role="tabpanel">
                            <p className="mb-2 text-xs text-muted">{L('এগুলো হোমের "আজকের কাজ" বা নিজের পাতায়ও আছে — লাল সংখ্যায় গোনা হয় না।', 'Also on the home tasks or their own pages — not counted in the red number.')}</p>
                            <ul className="space-y-1.5">{later.map(row)}</ul>
                        </div>
                    )}
                </div>
            )}
        </Drawer>
    );
}

function ProfileSheet({ open, onClose, ext, user, onPlans, home, org, onHelp }) {
    const st = useStore();
    const { L, session, stk_outlets = [], sessionLogin, sessionLogout, reset, lang, setLang } = st;
    // first row of every profile sheet: this page's help + সহজ মোড + বড় লেখা (was the "?" in the top bar)
    const helpRow = (
        <button onClick={onHelp} className="flex min-h-12 items-center gap-2 rounded-xl bg-brand-50 px-3 text-left text-sm font-medium text-brand-800 ring-1 ring-brand-200">
            <HelpCircle className="h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1">
                {L('এই পেজের সাহায্য', 'Help for this page')}
                <span className="block text-xs font-normal text-brand-700">{L('সহজ মোড · লেখা বড় · থিম', 'Simple mode · bigger text · theme')}</span>
            </span>
        </button>
    );
    const navigate = useNavigate();
    const [switching, setSwitching] = useState(false);
    const acc = accessOf(st);
    useEffect(() => {
        if (!open) setSwitching(false);
    }, [open]);

    if (org) {
        // Organisation portal: who is signed in + demo switch between staff (each sees only their role's menu).
        const oa = orgAccess(st, org);
        const members = (st.org_members?.[org] || []).filter((m) => m.active);
        return (
            <Drawer open={open} onClose={onClose} title={L('প্রোফাইল', 'Profile')}>
                <div className="flex items-center gap-3">
                    <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-100 text-lg font-semibold text-brand-800">{oa.member?.name?.[0]}</div>
                    <div className="min-w-0">
                        <div className="truncate font-semibold">{oa.member?.name}</div>
                        <div className="text-sm text-muted">{oa.member?.phone}</div>
                        <Badge tone="brand" className="mt-1">{oa.roleBn}</Badge>
                    </div>
                </div>
                <p className="mt-2 text-xs text-muted">{ORG_ROLES[org]?.[oa.role]?.duty}</p>
                <div className="mt-4 text-[13px] font-medium">{L('ডেমো: অন্য স্টাফ হিসেবে দেখুন', 'Demo: view as another staff member')}</div>
                <p className="text-xs text-muted">{L('আসল অ্যাপে প্রত্যেকে নিজের ফোন + OTP দিয়ে ঢোকেন; মেনু তার কাজ অনুযায়ী।', 'In the real app everyone signs in with their own phone + OTP.')}</p>
                <div className="mt-2 space-y-1.5">
                    {members.map((m) => (
                        <button key={m.id} onClick={() => { st.org_switch(org, m.id); onClose(); navigate(home); }} className={cx('flex min-h-12 w-full items-center gap-3 rounded-xl border p-2.5 text-left', m.id === oa.member?.id ? 'border-brand-500 bg-brand-50' : 'border-line hover:bg-slate-50')}>
                            <div className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</div>
                            <Badge tone="slate">{ORG_ROLES[org]?.[m.role]?.bn}</Badge>
                        </button>
                    ))}
                </div>
                <div className="mt-4 grid gap-2">
                    {helpRow}
                    <button onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm">
                        <Languages className="h-4 w-4" /> {L('ভাষা: বাংলা — English-এ দেখুন', 'Language: English — বাংলায় দেখুন')}
                    </button>
                    <Link to="/portals" onClick={onClose} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><LayoutGrid className="h-4 w-4" /> {L('সব পোর্টাল', 'All portals')}</Link>
                    <button onClick={() => { reset(); onClose(); }} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm text-rose-600"><RotateCcw className="h-4 w-4" /> {L('ডেমো রিসেট', 'Reset demo')}</button>
                </div>
            </Drawer>
        );
    }

    if (!ext?.session) {
        return (
            <Drawer open={open} onClose={onClose} title={L('প্রোফাইল', 'Profile')}>
                <div className="flex items-center gap-3">
                    <div className="grid h-12 w-12 place-items-center rounded-full bg-brand-100 text-lg font-semibold text-brand-800">{user.name[0]}</div>
                    <div className="font-semibold">{user.name}</div>
                </div>
                <div className="mt-4 grid gap-2">
                    {helpRow}
                    <button onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm">
                        <Languages className="h-4 w-4" /> {L('ভাষা: বাংলা — English-এ দেখুন', 'Language: English — বাংলায় দেখুন')}
                    </button>
                    <Link to="/portals"onClick={onClose} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><LayoutGrid className="h-4 w-4" /> {L('সব পোর্টাল', 'All portals')}</Link>
                    <button onClick={() => { reset(); onClose(); }} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm text-rose-600"><RotateCcw className="h-4 w-4" /> {L('ডেমো রিসেট', 'Reset demo')}</button>
                </div>
            </Drawer>
        );
    }

    const outlet = session.outletId === 'all' ? L('সব আউটলেট', 'All outlets') : stk_outlets.find((o) => o.id === session.outletId)?.name || session.outletId;
    const switchTo = (u) => {
        sessionLogin(u);
        onClose();
        navigate(u.role === 'cashier' ? `${home}/pos` : home);
    };

    return (
        <Drawer open={open} onClose={onClose} title={switching ? L('ইউজার বদলান', 'Switch user') : L('প্রোফাইল', 'Profile')}>
            {switching ? (
                <div className="space-y-2">
                    <p className="text-xs text-muted">{L('ডেমো: আসল অ্যাপে প্রতিটা স্টাফ নিজের ফোন + OTP দিয়ে ঢোকেন।', 'Demo: in the real app each staff signs in with their own phone + OTP.')}</p>
                    {DEMO_USERS.map((u) => (
                        <button key={u.phone} onClick={() => switchTo(u)} className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl border p-3 text-left', u.phone === session.phone ? 'border-brand-500 bg-brand-50' : 'border-line hover:bg-slate-50')}>
                            <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800">{u.userName[0]}</div>
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium">{u.userName}</div>
                                <div className="text-xs text-muted">{u.phone}</div>
                            </div>
                            <Badge tone="slate">{lang === 'en' ? ROLE_LABEL[u.role] : ROLE_BN[u.role]}</Badge>
                        </button>
                    ))}
                    <Button variant="ghost" className="w-full" onClick={() => setSwitching(false)}>{L('ফিরে যান', 'Back')}</Button>
                </div>
            ) : (
                <>
                    <div className="flex items-center gap-3">
                        <div className="grid h-14 w-14 place-items-center rounded-full bg-brand-100 text-xl font-semibold text-brand-800">{session.userName?.[0]}</div>
                        <div className="min-w-0">
                            <div className="truncate text-base font-semibold">{session.userName}</div>
                            <div className="text-sm text-muted">{session.phone}</div>
                            <div className="mt-1 flex flex-wrap gap-1">
                                <Badge tone="brand">{lang === 'en' ? acc.roleEn : acc.roleBn}</Badge>
                                <Badge tone="violet"><Crown className="h-3 w-3" /> {PLAN_NAME[acc.plan]}</Badge>
                            </div>
                        </div>
                    </div>
                    <dl className="mt-4 space-y-1.5 rounded-2xl bg-slate-50 p-3 text-sm">
                        <div className="flex justify-between gap-2"><dt className="text-muted">{L('আউটলেট', 'Outlet')}</dt><dd className="truncate text-right">{outlet}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted">Add-ons</dt><dd className="truncate text-right">{acc.addons.map((k) => ADDONS.find((a) => a.key === k)?.name || k).join(', ') || '—'}</dd></div>
                    </dl>
                    <div className="mt-4 grid gap-2">
                        {helpRow}
                        <button onClick={onPlans} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><Crown className="h-4 w-4 text-amber-600" /> {L('প্ল্যান ও Add-on', 'Plans & add-ons')}</button>
                        <button onClick={() => setSwitching(true)} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><Repeat className="h-4 w-4" /> {L('ইউজার বদলান', 'Switch user')}</button>
                        <button onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm">
                            <Languages className="h-4 w-4" /> {L('ভাষা: বাংলা — English-এ দেখুন', 'Language: English — বাংলায় দেখুন')}
                        </button>
                        {acc.role === 'owner' && (
                            <Link to="/onboarding" onClick={onClose} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><Wand2 className="h-4 w-4" /> {session.setupDone ? L('সেটআপ উইজার্ড আবার দেখুন', 'Re-run setup wizard') : L('সেটআপ শেষ করুন', 'Finish setup')}</Link>
                        )}
                        <Link to="/portals"onClick={onClose} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><LayoutGrid className="h-4 w-4" /> {L('সব পোর্টাল', 'All portals')}</Link>
                        <button onClick={() => { reset(); onClose(); }} className="flex h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm text-slate-600"><RotateCcw className="h-4 w-4" /> {L('ডেমো রিসেট', 'Reset demo')}</button>
                        <button
                            onClick={() => {
                                sessionLogout();
                                onClose();
                                navigate('/login');
                            }}
                            className="flex h-11 items-center gap-2 rounded-xl bg-rose-50 px-3 text-sm font-medium text-rose-700"
                        >
                            <LogOut className="h-4 w-4" /> {L('লগআউট', 'Log out')}
                        </button>
                    </div>
                </>
            )}
        </Drawer>
    );
}

function LockedPage({ item, L, lang, onUpgrade }) {
    return (
        <div className="mx-auto max-w-md py-12 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700"><Lock className="h-7 w-7" /></div>
            <h1 className="mt-4 text-xl font-semibold">{txt(item, lang)}</h1>
            <p className="mt-1 text-sm text-muted">{needText(item, L)}{L('। ', '. ')}{L('আপগ্রেড করলেই এই পেজ খুলে যাবে।', 'Upgrade to open this page.')}</p>
            <Button className="mt-5" onClick={onUpgrade}><Crown className="h-4 w-4" /> {L('প্ল্যান দেখুন', 'See plans')}</Button>
        </div>
    );
}

export function PausedPage({ text }) {
    const { L } = useStore();
    return (
        <div className="mx-auto max-w-md py-12 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700"><Lock className="h-7 w-7" /></div>
            <h1 className="mt-4 text-xl font-semibold">{L('আপনার লগইন আপাতত বন্ধ', 'Your login is paused for now')}</h1>
            <p className="mt-1 text-sm text-muted">{text || L('প্রতিষ্ঠানের প্ল্যানে এখন শুধু মালিক ঢুকতে পারেন। মালিক বড় প্ল্যান নিলে আবার ঢুকতে পারবেন — আপনার কাজের হিসাব সব আছে।', "On the organisation's plan only the owner can sign in now. Once the owner takes a bigger plan you can sign in again — all your work records are kept.")}</p>
        </div>
    );
}

function NoAccessPage({ L, home }) {
    return (
        <div data-tour="no-access" className="mx-auto max-w-md py-12 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-rose-50 text-rose-600"><Lock className="h-7 w-7" /></div>
            <h1 className="mt-4 text-xl font-semibold">{L('এই পেজের অনুমতি নেই', 'No permission for this page')}</h1>
            <p className="mt-1 text-sm text-muted">{L('আপনার রোলে এটা খোলা নেই। মালিক বা ম্যানেজার স্টাফ → অনুমতি থেকে চালু করে দিতে পারেন।', 'Your role cannot open this. The owner/manager can grant it in Staff & Permissions.')}</p>
            <Link to={home} className="mt-5 inline-flex h-11 items-center rounded-xl bg-brand-700 px-4 text-sm font-medium text-white">{L('হোমে যান', 'Go home')}</Link>
        </div>
    );
}

/* ---------- shell ---------- */

export default function AppShell({ portal }) {
    const { home, title, subtitle, icon: BrandIcon, menu, bottomNav, primary, user, searchPlaceholder, topExtra } = portal;
    const ext = portal.shell || SHELL_EXT[home] || null;
    const st = useStore();
    // the pharmacy's own name (Settings → profile / setup), not the demo's fixed one
    const brand = (home === '/pharmacy' && st.stk_settings?.profile?.name) || portal.brand;
    const { reset, lang, setLang, L, session, stk_outlets = [], ses_notifRead = [] } = st;
    const { pathname } = useLocation();
    const [collapsed, setCollapsed] = useState(false);
    const [more, setMore] = useState(false);
    const [sheet, setSheet] = useState(null); // 'search' | 'notif' | 'profile' | 'outlet' | 'plan'
    const [need, setNeed] = useState(null);
    // Close any open sheet (help, search, notifications …) when the page changes.
    const [lastPath, setLastPath] = useState(pathname);
    if (lastPath !== pathname) {
        setLastPath(pathname);
        setSheet(null);
        setMore(false);
    }

    // Organisation portals (supplier / doctor / facility) bring their own staff + role access; pharmacy keeps accessOf.
    const acc0 = portal.org ? orgAccess(st, portal.org) : accessOf(st);
    const keyPortal = home === '/pharmacy' ? 'pharmacy' : home === '/supplier' ? 'supplier' : null;
    // a portal may bring its own plan (supplier: its company plan) — locked doors leave the work menu, a link shows "প্ল্যান দেখুন"
    const acc1 = { ...acc0, ...(portal.planAcc || {}), ...(home === '/pharmacy' ? { taste: tasteAddons(st) } : {}) };
    const keyUser = keyPortal ? userFor(st, keyPortal) : null;
    const acc = keyUser ? { ...acc1, keys: keyUser.permission_keys, paused: !!keyUser.paused } : acc1;
    const canSimplify = home === '/pharmacy';
    // সহজ মোড starts ON for a one-outlet shop (ux-audit 2026-11-19); "সব মেনু দেখান" at the sidebar foot turns it off and
    // that choice is kept. Backend: per-user setting, not localStorage (docs/backend/changes-2026-11-19.md).
    const [simple, setSimpleState] = useState(() => lsGet('care-ui-simple', acc.multi === false));
    const [big, setBigState] = useState(() => lsGet('care-ui-bigtext', false));
    const [installable, setInstallable] = useState(!!deferredInstall);
    const setSimple = (v) => {
        setSimpleState(v);
        lsSet('care-ui-simple', v);
    };
    const setBig = (v) => {
        setBigState(v);
        lsSet('care-ui-bigtext', v);
        applyBigText(v);
    };
    useEffect(() => {
        const on = () => setInstallable(true);
        window.addEventListener('care-install-ready', on);
        return () => window.removeEventListener('care-install-ready', on);
    }, []);
    const install = async () => {
        if (!deferredInstall) return;
        deferredInstall.prompt();
        await deferredInstall.userChoice.catch(() => {});
        deferredInstall = null;
        setInstallable(false);
    };
    const shownMenu = useMemo(() => {
        const r = resolveMenu(menu, acc);
        return canSimplify && simple ? simplify(r) : r;
    }, [menu, acc.role, acc.plan, acc.planRank, acc.multi, acc.addons.join(), acc.taste?.join(), JSON.stringify(acc.perms), JSON.stringify(acc.features), acc.keys?.join(), simple, canSimplify]); // eslint-disable-line react-hooks/exhaustive-deps

    // Bottom nav: role-filtered, keep max 4 with the primary in the centre.
    const nav = useMemo(() => {
        const vis = resolveMenu(bottomNav, acc);
        const prim = vis.find((b) => b.primary);
        const rest = vis.filter((b) => !b.primary).slice(0, prim ? 3 : 4);
        if (prim) rest.splice(Math.min(2, rest.length), 0, prim);
        return rest;
    }, [bottomNav, acc.role, acc.plan, acc.planRank, acc.multi, acc.addons.join(), acc.taste?.join(), JSON.stringify(acc.perms), JSON.stringify(acc.features), acc.keys?.join()]); // eslint-disable-line react-hooks/exhaustive-deps

    // Route guard for gated items (only items that declare gating fields).
    const guard = useMemo(() => {
        const flat = [];
        for (const m of menu || []) {
            if (m.children) for (const c of m.children) flat.push({ ...c, roles: c.roles || m.roles, perm: c.perm || m.perm, permission: c.permission || m.permission, tier: c.tier || m.tier, addon: c.addon || m.addon });
            else flat.push(m);
        }
        const hits = flat.filter((i) => isActive(pathname, i.to, home)).sort((a, b) => b.to.length - a.to.length);
        if (!hits.length) return null;
        // `multi` only hides a menu item; opened by link, the page explains itself (e.g. one shop → "no transfers needed").
        // The same page can sit in two places (e.g. ওষুধ চাওয়া under Stock and as a shortcut) — any open door lets you in.
        const RANK = { ok: 0, locked: 1, hidden: 2 };
        const best = hits
            .filter((i) => i.to.length === hits[0].to.length)
            .map((i) => ({ item: i, state: gate({ ...i, hideIf: null }, { ...acc, multi: true, features: null }) }))
            .sort((a, b) => RANK[a.state] - RANK[b.state])[0];
        return best;
    }, [menu, pathname, home, acc.role, acc.plan, acc.planRank, acc.addons.join(), acc.taste?.join(), JSON.stringify(acc.perms), acc.keys?.join()]); // eslint-disable-line react-hooks/exhaustive-deps

    const canKey = useCan(); // a bell line with a permission key reaches only people who have it (cashier ≠ supplier offers)
    const notifs = useMemo(() => (ext?.notifications ? ext.notifications(st).filter((n) => !n.perm || canKey(n.perm)) : []), [ext, st, canKey]);
    // the red number counts only what needs doing now; reminders (quiet: true) wait in the list without a number
    const unread = notifs.filter((n) => !n.quiet && !ses_notifRead.includes(n.id)).length;
    // 💬 one inbox per portal (docs/cross/messaging-inbox.md) — unread across every thread this person may see
    const inboxCount = portal.inbox ? inboxUnread(st, portal.inbox.side, portal.inbox.side === 'pharmacy' ? accessOf(st).role : null) : 0;

    useEffect(() => {
        const onKey = (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setSheet('search');
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, []);

    const goTo = useNavigate();
    if (ext?.session && !session?.loggedIn) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;

    const openLocked = (item) => {
        if (portal.planTo) {
            setMore(false);
            goTo(`${portal.planTo}${portal.planTo.includes('?') ? '&' : '?'}back=${encodeURIComponent(pathname)}`); // after upgrading, back to this page
            return;
        }
        setNeed(item);
        setMore(false);
        setSheet('plan');
    };
    const close = () => setSheet(null);

    // Org portals: the owner keeps the portal's own name (e.g. the selected doctor account); staff show their own name.
    const userName = ext?.session ? session.userName : portal.org && !acc.isOwner ? acc.member?.name || user.name : user.name;
    const outletName = ext?.outlets
        ? session.outletId === 'all'
            ? L('সব আউটলেট', 'All outlets')
            : stk_outlets.find((o) => o.id === session.outletId)?.name || subtitle
        : subtitle;
    const showPrimary = primary && (!ext?.primaryRoles || ext.primaryRoles.includes(acc.role));
    const extraActions = (ext?.actions || []).filter((a) => gate(a, acc) === 'ok');

    // Pages are code-split (routes.jsx lazy) — a light skeleton shows for the split second a page loads.
    let content = (
        <PageGuard home={home}>
            {portal.banner /* e.g. the pharmacy's অনুশীলন দোকান line — on every page of the portal */}
            <Suspense fallback={<PageLoading />}>
                <Outlet />
            </Suspense>
        </PageGuard>
    );
    // A menu item may bring its own locked view (feature preview + plan card); otherwise the generic page.
    if (guard?.state === 'locked') {
        const View = guard.item?.lockedView;
        content = View ? <View /> : <LockedPage item={guard.item} L={L} lang={lang} onUpgrade={() => openLocked(guard.item)} />;
    }
    else if (guard?.state === 'hidden') content = <NoAccessPage L={L} home={home} />;
    // the company's plan is for one person now — staff logins pause; their data stays (supplier স্টার্টার)
    if (acc.paused) content = <PausedPage text={portal.pausedText} />;

    return (
        <div className="min-h-full lg:flex">
            <aside className={cx('sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-white transition-all lg:flex', collapsed ? 'w-[72px]' : 'w-64')}>
                <div className="flex h-16 items-center gap-2 px-4">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-700 text-white">
                        <BrandIcon className="h-5 w-5" />
                    </div>
                    {!collapsed && (
                        <div className="min-w-0">
                            <div className="truncate text-[15px] font-semibold">{brand}</div>
                            <div className="truncate text-xs text-muted">{title}</div>
                        </div>
                    )}
                </div>
                <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
                    {shownMenu.map((m, i) =>
                        m.section ? (
                            // thin label, never clickable; a short line when the sidebar is folded
                            collapsed ? (
                                <div key={`s-${i}`} className="mx-2 my-2 border-t border-line" aria-hidden="true" />
                            ) : (
                                <div key={`s-${i}`} className={cx('px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400', i ? 'pt-4' : 'pt-1')}>
                                    {lang === 'en' ? m.en || m.section : m.section}
                                </div>
                            )
                        ) : (
                            <SideItem key={m.label} item={m} collapsed={collapsed} home={home} lang={lang} L={L} onLocked={openLocked} />
                        ),
                    )}
                </nav>
                {/* No footer buttons: সহজ মোড lives in সাহায্য, প্ল্যান and সব পোর্টাল in the profile — one door each (owner, 2026-11-22). */}
            </aside>

            <div className="min-w-0 flex-1">
                <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
                    <div className="flex h-14 items-center gap-1.5 px-3 sm:h-16 sm:gap-2 sm:px-5">
                        <button className="hidden h-10 w-10 place-items-center rounded-xl hover:bg-slate-100 lg:grid" onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar">
                            <Menu className="h-5 w-5" />
                        </button>
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-700 text-white lg:hidden">
                            <BrandIcon className="h-5 w-5" />
                        </div>
                        {ext?.outlets && stk_outlets.length > 1 ? (
                            <button onClick={() => setSheet('outlet')} title={`${brand} · ${outletName}`} className="flex min-w-0 shrink items-center gap-1 rounded-xl px-2 py-1 text-left hover:bg-slate-100">
                                <div className="min-w-0">
                                    <div className="truncate text-sm font-semibold lg:hidden">{brand}</div>
                                    <div className="truncate text-xs text-muted lg:text-sm lg:text-ink">{outletName}</div>
                                </div>
                                <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                            </button>
                        ) : (
                            <div title={subtitle ? `${brand} · ${subtitle}` : brand} className="flex min-w-0 shrink items-center gap-1 rounded-xl px-2 py-1 text-left">
                                <div className="min-w-0">
                                    <div className="truncate text-sm font-semibold lg:hidden">{brand}</div>
                                    <div className="truncate text-xs text-muted lg:text-sm lg:text-ink">{ext?.outlets ? outletName : subtitle}</div>
                                </div>
                            </div>
                        )}
                        <button onClick={() => setSheet('search')} className="mx-2 hidden min-w-10 max-w-md flex-1 md:block">
                            <div className="flex h-10 items-center gap-2 rounded-xl bg-slate-100 px-3 text-sm text-muted hover:bg-slate-200/70">
                                <Search className="h-4 w-4 shrink-0" />
                                <span className="flex-1 truncate text-left">{lang === 'en' || !searchPlaceholder ? L('খুঁজুন…', 'Search…') : searchPlaceholder}</span>
                                <kbd className="hidden rounded border border-line bg-white px-1.5 text-[10px] lg:inline">Ctrl K</kbd>
                            </div>
                        </button>
                        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1.5">
                            {topExtra}
                            <button onClick={() => setSheet('search')} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100 md:hidden" aria-label="Search">
                                <Search className="h-5 w-5" />
                            </button>
                            {showPrimary && (
                                <Link to={primary.to} className="hidden h-10 items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 text-sm font-medium text-white sm:flex">
                                    <Plus className="h-4 w-4" /> {lang === 'en' ? primary.en || primary.label : primary.bn || ext?.primaryBn || primary.label}
                                </Link>
                            )}
                            {extraActions.map((a) => (
                                <Link key={a.to} to={a.to} className="hidden h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-sm font-medium sm:flex">
                                    {a.icon ? <a.icon className="h-4 w-4 text-brand-700" /> : <Plus className="h-4 w-4" />} {txt(a, lang)}
                                </Link>
                            ))}
                            {installable && (
                                <button onClick={install} className="hidden h-10 items-center gap-1.5 rounded-xl bg-brand-50 px-3 text-sm font-medium text-brand-800 sm:flex" title={L('অ্যাপ হিসেবে ইনস্টল করুন', 'Install as app')}>
                                    <Download className="h-4 w-4" /> {L('অ্যাপ ইনস্টল', 'Install app')}
                                </button>
                            )}
                            {/* help + সহজ মোড + লেখা বড় moved into the profile sheet (owner 2026-11-16: not a daily button) */}
                            {/* language: not a daily thing → profile (account) sheet + "আরও", not the top bar (owner 2026-11-16) */}
                            {/* ✨ one AI per portal (lib/ai) — topics inside; pages open it on their own subject via openAi() */}
                            <AiTopButton home={home} />
                            {portal.inbox && (
                                <Link to={portal.inbox.to} className="relative grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100" aria-label={L('মেসেজ', 'Messages')} title={L('মেসেজ', 'Messages')}>
                                    <MessagesSquare className="h-5 w-5" />
                                    {inboxCount > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">{inboxCount > 9 ? fmtNum(9) + '+' : fmtNum(inboxCount)}</span>}
                                </Link>
                            )}
                            <button onClick={() => setSheet('notif')} className="relative grid h-10 w-10 place-items-center rounded-xl hover:bg-slate-100" aria-label="Notifications">
                                <Bell className="h-5 w-5" />
                                {unread > 0 && (
                                    <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">{unread > 9 ? fmtNum(9) + '+' : fmtNum(unread)}</span>
                                )}
                            </button>
                            <button data-tour="help-btn" onClick={() => setSheet('profile')} className="grid h-10 w-10 place-items-center" aria-label="Profile" title={L('প্রোফাইল · সাহায্য · সহজ মোড', 'Profile · help')}>
                                <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800" title={userName}>
                                    {userName?.[0]}
                                </span>
                            </button>
                        </div>
                    </div>
                </header>

                <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-4 sm:px-5 lg:pb-10">
                    {/* page enter: a short rise on each route change (no transform left behind → sticky/fixed children keep working) */}
                    <div key={pathname} className="anim-rise">{content}</div>
                </main>
            </div>

            <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur lg:hidden">
                <div className="mx-auto grid h-16 max-w-xl items-center" style={{ gridTemplateColumns: `repeat(${nav.length + 1}, minmax(0, 1fr))` }}>
                    {nav.map((b) => {
                        const Icon = b.icon;
                        const label = txt(b, lang);
                        if (b._locked)
                            return (
                                <button key={b.to} onClick={() => openLocked(b)} className="relative flex flex-col items-center gap-0.5 text-[11px] text-slate-400">
                                    <Icon className="h-[22px] w-[22px]" />
                                    <Lock className="absolute right-[calc(50%-18px)] top-0 h-3 w-3 text-amber-600" />
                                    {label}
                                </button>
                            );
                        return b.primary ? (
                            // Raised centre button; pages with a sticky bottom bar (data-sticky-bar) flatten it via index.css.
                            <NavLink key={b.to} to={b.to} className="flex flex-col items-center gap-0.5">
                                <span data-fab className="-mt-7 grid h-14 w-14 place-items-center rounded-2xl bg-brand-700 text-white shadow-lg shadow-brand-700/30 ring-4 ring-white">
                                    <Icon className="h-6 w-6" />
                                </span>
                                <span data-fab-flat className="place-items-center text-brand-700">
                                    <Icon className="h-[22px] w-[22px]" />
                                </span>
                                <span className="text-[11px] font-medium text-brand-700">{label}</span>
                            </NavLink>
                        ) : (
                            <NavLink
                                key={b.to}
                                to={b.to}
                                end={b.end}
                                className={({ isActive: a }) => cx('flex flex-col items-center gap-0.5 text-[11px]', a ? 'text-brand-700' : 'text-slate-500')}
                            >
                                <Icon className="h-[22px] w-[22px]" />
                                {label}
                            </NavLink>
                        );
                    })}
                    <button onClick={() => setMore(true)} className="flex flex-col items-center gap-0.5 text-[11px] text-slate-500">
                        <LayoutGrid className="h-[22px] w-[22px]" />
                        {L('আরও', 'More')}
                    </button>
                </div>
            </nav>

            <AiHost home={home} />
            <Drawer open={more} onClose={() => setMore(false)} title={L('সব মেনু', 'All menus')}>
                <MoreGrid menu={shownMenu} onPick={() => setMore(false)} lang={lang} onLocked={openLocked} />
                <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                    {canSimplify && (
                        <button onClick={() => setSimple(!simple)} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line font-medium">
                            <Wand2 className="h-4 w-4 text-brand-700" /> {simple ? L('সব মেনু', 'All menus') : L('সহজ মোড', 'Simple mode')}
                        </button>
                    )}
                    <button onClick={() => setBig(!big)} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line font-medium">
                        <Type className="h-4 w-4 text-brand-700" /> {big ? L('সাধারণ লেখা', 'Normal text') : L('বড় লেখা', 'Large text')}
                    </button>
                    <div className="col-span-2">
                        <LessMotionRow L={L} />
                    </div>
                    <ThemePicker lang={lang} className="col-span-2" />
                    {installable && (
                        <button onClick={install} className="col-span-2 flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-700 font-medium text-white">
                            <Download className="h-4 w-4" /> {L('ফোনে অ্যাপ হিসেবে ইনস্টল করুন', 'Install on this phone')}
                        </button>
                    )}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 p-3 text-sm">
                    <Link to="/portals"onClick={() => setMore(false)} className="font-medium text-brand-700">
                        ← {L('সব পোর্টাল', 'All portals')}
                    </Link>
                    <button onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} className="font-medium text-slate-600">
                        {lang === 'bn' ? 'English' : 'বাংলা'}
                    </button>
                    <button
                        className="text-rose-600"
                        onClick={() => {
                            reset();
                            setMore(false);
                        }}
                    >
                        {L('ডেমো রিসেট', 'Reset demo')}
                    </button>
                </div>
            </Drawer>

            <SearchSheet open={sheet === 'search'} onClose={close} ext={ext} menu={shownMenu} lang={lang} />
            <NotifSheet open={sheet === 'notif'} onClose={close} items={notifs} read={ses_notifRead} />
            <ProfileSheet open={sheet === 'profile'} onClose={close} ext={ext} user={user} home={home} org={portal.org} onPlans={() => { setNeed(null); setSheet('plan'); }} onHelp={() => setSheet('help')} />
            {ext?.outlets && <OutletSheet open={sheet === 'outlet'} onClose={close} />}
            <PlanSheet open={sheet === 'plan'} onClose={close} need={need} />
            <HelpSheet open={sheet === 'help'} onClose={close} pathname={pathname} L={L} simple={simple} setSimple={setSimple} big={big} setBig={setBig} canSimplify={canSimplify} />
        </div>
    );
}

/** Shown while a page chunk downloads (first visit only). Same shape as a page so nothing jumps. */
export function PageLoading() {
    return (
        <div className="animate-pulse space-y-3 py-2" aria-busy="true" aria-label={lx('লোড হচ্ছে', 'Loading')}>
            <div className="h-7 w-48 rounded-lg bg-slate-200/70" />
            <div className="h-4 w-72 max-w-full rounded bg-slate-200/60" />
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-20 rounded-2xl bg-slate-200/50" />
                ))}
            </div>
            <div className="h-40 rounded-2xl bg-slate-200/40" />
        </div>
    );
}

export function ToastHost() {
    const { toast, dismissToast, L } = useStore();
    if (!toast) return null;
    const act = toast.action;
    return (
        <div key={toast.id} data-toast className="anim-sheet pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 lg:bottom-6" role="status" aria-live="polite">
            <div className={cx('flex items-center gap-2 rounded-2xl px-4 py-3 text-sm text-white shadow-xl', toast.tone === 'error' ? 'bg-rose-600' : 'bg-slate-800 ring-1 ring-slate-600', act && 'pointer-events-auto py-1.5 pr-1.5')}>
                {toast.tone === 'error' ? <AlertCircle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />}
                <span className="min-w-0">{toast.message}</span>
                {act && (
                    <button
                        type="button"
                        onClick={() => {
                            dismissToast?.();
                            act.onClick?.();
                        }}
                        className="ml-1 min-h-11 shrink-0 rounded-xl bg-slate-600 px-3 font-semibold text-white hover:bg-slate-500"
                    >
                        {act.label || L('ফিরিয়ে নিন', 'Undo')}
                    </button>
                )}
            </div>
        </div>
    );
}

export { Badge };
