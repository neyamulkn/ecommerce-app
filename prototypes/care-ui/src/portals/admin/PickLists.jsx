// Admin → সেটিংস → ড্রপডাউন লিস্ট (?tab=business-options — the core site's "Business Options"): every dropdown / chip
// list on the site (lib/pickLists.js), shown like core's GlobalOptions — one card per list, grouped by area:
//   card — the list as chips: ✎ edit · 🗑 remove (saved at once, "ফিরিয়ে নিন" undo) · "+ যোগ"
//   "নিজে যোগ করা" (?view=custom) — what people added themselves, by their id → "সবার জন্য চালু" or "বাদ"
// A new area (pharmacy, patient…) only adds rows to lib/pickLists.js — it shows up here as a new group of cards.

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, ClipboardPen, ShoppingCart, Lock, Pencil, Plus, RotateCcw, Stethoscope, Trash2, UserPlus, X } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, SubTabs } from '../../ui/kit';
import SettingsTabs from '../../ui/SettingsTabs';
import { cx, fmtNum } from '../../lib/format';
import { LIST_AREAS, PICK_LISTS, adminListOf, customsOf, listsOfArea, normalizePick, pickLabel, pickUserName } from '../../lib/pickLists';

const AREA_ICON = { rx: ClipboardPen, pos: ShoppingCart, doctor: Stethoscope }; // one icon per page tab (POS, patient… when their lists arrive)

export default function PickLists() {
    const s = useStore();
    // one tab per page of the app (প্রেসক্রিপশন, later POS …) + "নিজে যোগ করা"; inside a page, small groups (owner:
    // "page name wise tab … akon sob ak shate garbaze lagse")
    const [params, setParams] = useSearchParams();
    const areas = Object.keys(LIST_AREAS);
    const want = params.get('view') === 'custom' ? 'custom' : params.get('page');
    const page = want === 'custom' || LIST_AREAS[want] ? want : areas[0];
    const groups = page !== 'custom' ? Object.entries(LIST_AREAS[page].groups || { all: LIST_AREAS[page].bn }) : [];
    const group = groups.some(([g]) => g === params.get('group')) ? params.get('group') : groups[0]?.[0];
    const set = (patch) =>
        setParams(
            (p) => {
                const n = new URLSearchParams(p);
                n.delete('view');
                Object.entries(patch).forEach(([k, v]) => (v == null ? n.delete(k) : n.set(k, v)));
                return n;
            },
            { replace: true }
        );
    const pending = customsOf(s).filter((x) => x.status === 'pending').length;
    const openList = (key) => {
        const def = PICK_LISTS[key];
        set({ page: def.area, group: def.group || null });
        setTimeout(() => document.getElementById(`list-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    };
    const cards = page === 'custom' ? [] : listsOfArea(page).filter((l) => !LIST_AREAS[page].groups || l.group === group);
    return (
        <div className="space-y-3">
            <SettingsTabs
                aria-label="কোন পাতার লিস্ট"
                value={page}
                onChange={(v) => set({ page: v, group: null })}
                items={[
                    ...areas.map((a) => ({ value: a, label: LIST_AREAS[a].bn, icon: AREA_ICON[a] })),
                    { value: 'custom', label: 'নিজে যোগ করা', icon: UserPlus, count: pending },
                ]}
            />
            {page === 'custom' ? (
                <Customs onOpen={openList} />
            ) : (
                <>
                    {groups.length > 1 && <SubTabs aria-label="কোন অংশ" value={group} onChange={(g) => set({ group: g })} items={groups.map(([g, label]) => ({ value: g, label, count: fmtNum(listsOfArea(page).filter((l) => l.group === g).length) }))} />}
                    <p className="text-xs text-muted">{LIST_AREAS[page].bn}-এর পাতায় এই লিস্টগুলো আসে — {LIST_AREAS[page].who}দের সবার কাছে। যেগুলো বদলায় না (ডোজ ১+০+১, দিন, ছাড় %…) সেগুলো এখানে নেই — কোডে স্থির থাকে।</p>
                    <div className="grid items-start gap-3 xl:grid-cols-2">
                        {cards.map((l) => (
                            <ListEditor key={l.key} listKey={l.key} />
                        ))}
                    </div>
                </>
            )}
        </div>
    );
}

/** One list as chips — ✎ · 🗑 · + যোগ, each saved at once (remove has "ফিরিয়ে নিন"). */
function ListEditor({ listKey }) {
    const s = useStore();
    const def = PICK_LISTS[listKey];
    const items = adminListOf(s, listKey);
    const [adding, setAdding] = useState(false);
    const [editing, setEditing] = useState(null); // the value being renamed
    const [text, setText] = useState('');
    const [err, setErr] = useState('');
    const bad = def.type === 'pattern' ? 'এভাবে লিখুন: ১+০+১ বা ১+১+১+১' : def.type === 'number' ? 'একটা সংখ্যা লিখুন (০-এর বেশি)' : 'কিছু লিখুন';
    const save = (next, msg, undo) => {
        s.adm_setPickList(listKey, next, { silent: true });
        s.notify(msg, undo ? { action: { label: 'ফিরিয়ে নিন', onClick: () => s.adm_setPickList(listKey, items, { silent: true }) } } : undefined);
    };
    const close = () => {
        setAdding(false);
        setEditing(null);
        setText('');
        setErr('');
    };
    const submit = () => {
        const v = normalizePick(listKey, text);
        if (v == null) return setErr(bad);
        if (v !== editing && items.includes(v)) return setErr('এটা লিস্টে আগেই আছে');
        if (editing != null) save(items.map((x) => (x === editing ? v : x)), `"${pickLabel(listKey, editing)}" → "${pickLabel(listKey, v)}"`, true);
        else save([...items, v], `"${pickLabel(listKey, v)}" যোগ হলো — সবাই পাবেন`);
        close();
    };
    const box = (
        <div className="mt-3">
            <div className="flex gap-2">
                <input
                    autoFocus
                    value={text}
                    inputMode={def.type === 'number' ? 'decimal' : undefined}
                    onChange={(e) => {
                        setText(e.target.value);
                        setErr('');
                    }}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') submit();
                        if (e.key === 'Escape') close();
                    }}
                    placeholder={def.type === 'pattern' ? 'যেমন ১+১+০' : def.type === 'number' ? `সংখ্যা (${def.unit})` : `নতুন — ${def.bn}`}
                    aria-label={editing != null ? 'নতুন লেখা' : 'নতুন যোগ'}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-line px-3 text-[15px] outline-none focus:border-brand-500"
                />
                <Button onClick={submit} disabled={!text.trim()}>
                    <Check className="h-4 w-4" /> {editing != null ? 'বদলান' : 'যোগ'}
                </Button>
                <Button variant="ghost" size="icon" aria-label="বাতিল" onClick={close}>
                    <X className="h-4 w-4" />
                </Button>
            </div>
            {err && <p className="mt-1 text-xs text-rose-700">{err}</p>}
        </div>
    );
    const isDefault = JSON.stringify(items) === JSON.stringify(def.defaults);
    return (
        <Card id={`list-${listKey}`} className="p-4">
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <h4 className="font-semibold">{def.bn}</h4>
                    <p className="text-xs text-muted">{def.hint}</p>
                </div>
                {!adding && editing == null && (
                    <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
                        <Plus className="h-4 w-4" /> যোগ
                    </Button>
                )}
            </div>
            {(adding || editing != null) && box}
            <div className="mt-3 flex flex-wrap gap-2">
                {items.map((v) => {
                    const locked = (def.required || []).includes(v);
                    return (
                        <span key={v} className={cx('inline-flex min-h-10 items-center gap-0.5 rounded-full py-0.5 pl-3 pr-1 text-sm ring-1', editing === v ? 'bg-brand-50 ring-brand-400' : 'bg-white ring-line')}>
                            <span className="mr-1">{pickLabel(listKey, v)}</span>
                            {locked ? (
                                <span title="কোডের দরকার — সরানো যায় না" className="grid h-9 w-8 place-items-center text-slate-400">
                                    <Lock className="h-3.5 w-3.5" />
                                </span>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        aria-label={`${pickLabel(listKey, v)} বদলান`}
                                        onClick={() => {
                                            setAdding(false);
                                            setEditing(v);
                                            setText(String(v));
                                            setErr('');
                                        }}
                                        className="grid h-9 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-brand-700"
                                    >
                                        <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    <button type="button" aria-label={`${pickLabel(listKey, v)} সরান`} onClick={() => save(items.filter((x) => x !== v), `"${pickLabel(listKey, v)}" সরানো হলো`, true)} className="grid h-9 w-8 place-items-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </>
                            )}
                        </span>
                    );
                })}
                {!items.length && <p className="text-sm text-muted">লিস্ট খালি — "+ যোগ" দিয়ে শুরু করুন।</p>}
            </div>
            {!isDefault && (
                <button type="button" onClick={() => save(def.defaults, 'শুরুর লিস্টে ফিরল', true)} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-brand-700">
                    <RotateCcw className="h-4 w-4" /> শুরুর লিস্টে ফেরান
                </button>
            )}
        </Card>
    );
}

const DEMO_VALUES = ['পায়ে পানি আসা', 'দুধের সাথে']; // the seed's নমুনা additions (mock/slices/rxLists.js)

/** What people added themselves — by their id. "সবার জন্য চালু" → Admin's list; "বাদ" → stays only theirs. */
function Customs({ onOpen }) {
    const s = useStore();
    const rows = customsOf(s);
    const pending = rows.filter((x) => x.status === 'pending');
    const rejected = rows.filter((x) => x.status === 'rejected');
    const [showRejected, setShowRejected] = useState(false);
    const names = (ids) => ids.map((id) => pickUserName(s, id)).join(', ');
    const row = (x, done) => (
        <li key={x.id} className="py-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1">
                    <b>{pickLabel(x.key, x.value)}</b>{' '}
                    <button type="button" onClick={() => onOpen(x.key)} className="text-xs text-brand-700 underline-offset-2 hover:underline">
                        {LIST_AREAS[PICK_LISTS[x.key].area].bn} · {PICK_LISTS[x.key].bn}
                    </button>
                    <span className="block text-xs text-muted">
                        {fmtNum(x.users.length)} জন যোগ করেছেন: {names(x.users)}
                        {DEMO_VALUES.includes(x.value) ? ' · নমুনা' : ''}
                    </span>
                </span>
                <Button size="sm" onClick={() => s.adm_decidePick(x.key, x.value, 'added')}>
                    <Check className="h-4 w-4" /> সবার জন্য চালু
                </Button>
                {!done && (
                    <Button size="sm" variant="ghost" onClick={() => s.adm_decidePick(x.key, x.value, 'rejected')}>
                        বাদ
                    </Button>
                )}
            </div>
        </li>
    );
    return (
        <Card className="p-4">
            <h2 className="text-base font-semibold">নিজে যোগ করা ({fmtNum(pending.length)})</h2>
            <p className="text-xs text-muted">যাঁরা লিস্টে না পেয়ে নিজে লিখেছেন — বেশি জন যেটা দিয়েছেন সেটা আগে। চালু করলে সবার লিস্টে যায়; বাদ দিলে যিনি যোগ করেছেন শুধু তিনি দেখবেন।</p>
            {pending.length ? <ul className="mt-1 divide-y divide-line">{pending.map((x) => row(x, false))}</ul> : <p className="mt-3 text-sm text-muted">নতুন কিছু নেই।</p>}
            {rejected.length > 0 && (
                <div className="mt-2 border-t border-line pt-2">
                    <button type="button" onClick={() => setShowRejected((o) => !o)} className="min-h-11 text-sm font-medium text-brand-700">
                        {showRejected ? 'লুকান' : `বাদ দেওয়া (${fmtNum(rejected.length)}) — আবার দেখুন`}
                    </button>
                    {showRejected && <ul className="divide-y divide-line">{rejected.map((x) => row(x, true))}</ul>}
                </div>
            )}
        </Card>
    );
}
