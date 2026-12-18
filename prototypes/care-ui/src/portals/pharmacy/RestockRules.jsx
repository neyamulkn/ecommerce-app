// কেনার লিস্ট → "স্টক কমলে নিজে": set once who brings each medicine and at what stock the supplier should know.
// Defaults are filled already (company rule / usual supplier, the app's own reorder level) — the owner changes only
// what is different. Two switches for all: when a supplier may see stock (only at the limit / always) and whether
// medicines with nobody chosen go to every supplier of the area (open, name hidden until an offer is accepted).
// Rules + signals: mock/slices/restock.js.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Store, Users, Ban, Send, ChevronDown } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, CheckRow, Drawer, FormDrawer, Input, PageHeader, Segmented, Select } from '../../ui/kit';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { cx, digits, fmtNum, fmtQty, unitBase, unitName } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { LEVEL_BN, LEVEL_TONE, restockRows, rsSettingsOf } from '../../mock/slices/restock';
import { inProgress, progressTextShop } from '../../mock/slices/orderDeal';
import { CompanyRules } from './flows/OutOfStock';
import { autoReorderLevels } from './auto/reorder';

/** A row's on / off switch (44px tap area). */
const Switch = ({ on, onChange, label }) => (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={on ? 'অটো চালু — বন্ধ করতে চাপুন' : 'বন্ধ — চালু করতে চাপুন'} onClick={() => onChange(!on)} className="flex min-h-14 w-14 shrink-0 flex-col items-center justify-center gap-0.5">
        <span className={cx('relative block h-6 w-11 shrink-0 overflow-hidden rounded-full transition-colors', on ? 'bg-brand-600' : 'bg-slate-300')}>
            <span className={cx('absolute left-0 top-0.5 block h-5 w-5 rounded-full bg-white shadow transition-transform', on ? 'translate-x-[22px]' : 'translate-x-0.5')} />
        </span>
        <span className={cx('text-[10px] leading-none', on ? 'text-brand-700' : 'text-muted')}>{on ? 'অটো' : 'বন্ধ'}</span>
    </button>
);

/** typed "৫" or "5" → 5 (at least 1) */
const whole = (t) => Math.max(1, parseInt(String(t).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/\D/g, ''), 10) || 1);

const SEE_SHORT = { none: 'কিছুই না', below: 'শুধু কম হলে', always: 'সবসময়' };
const SEE_HINT = {
    none: 'সাপ্লায়ার কিছুই দেখবেন না — শুধু আপনার আগের কেনা দেখে লিস্ট আনবেন। কম পড়লে আপনাকেই জানাতে হবে।',
    below: 'ওষুধ সীমায় নামলে শুধু সেটা আর কত লাগবে দেখবেন — আসল সংখ্যা নয়।',
    always: 'তিনি যে ওষুধ আনেন, শুধু সেগুলোর স্টক আর বিক্রি দেখবেন — ফুরোনোর আগেই ঠিক পরিমাণ আনবেন। অন্য কিছু নয়।',
};

/**
 * অটো অর্ডার as its own page (owner 2026-11-24): three levels (companies → a company's medicines → one medicine) are
 * easier to move through on a page than inside a drawer, the phone's back button works, and others can link here
 * (অর্ডার দিন's button, শর্ট লিস্ট সেটিং).
 */
export function AutoOrderPage() {
    return (
        <div className="mx-auto max-w-3xl">
            <PageHeader
                title="অটো অর্ডার"
                en="Auto order"
                subtitle={
                    <>
                        স্টক কমলে কোন সাপ্লায়ার অটো জানবে — একবার সেট করুন।{' '}
                        <Link to="/pharmacy/buy-list" className="font-semibold text-brand-700 underline">
                            অর্ডার দিন
                        </Link>
                    </>
                }
            />
            <RestockRules />
        </div>
    );
}

export default function RestockRules() {
    const st = useStore();
    const { suppliers, rs_setSettings, rs_setRule, bl_add } = st;
    const set = rsSettingsOf(st);
    const masterOn = set.see !== 'none';
    const [q, setQ] = useState('');
    const [view, setView] = useState('all');
    // simple view first; the per-medicine table only when asked
    const [perMed, setPerMed] = useState(false);
    // "৯টা ওষুধ ›" on a company → its medicines only (owner 2026-11-24: switch / own limit per medicine, by company)
    const [company, setCompany] = useState(null);
    const openCompany = (c) => (setCompany(c), setView('all'), setQ(''), setSupF(''), setPicked({}));
    const [open, setOpen] = useState(null);
    const [editSet, setEditSet] = useState(false);
    // tick many → set them together (different suppliers are fine: only what you change in the bar changes)
    const [picked, setPicked] = useState({});
    const [bulkOpen, setBulkOpen] = useState(false);
    const pickedIds = Object.keys(picked).filter((k) => picked[k]).map(Number);
    const rows = restockRows(st);
    const prog = inProgress(st); // who already started what — one restock per medicine, never twice
    const supOf = (id) => suppliers.find((s) => s.id === id);
    const lowRows = rows.filter((r) => r.low && r.rule.supplierId !== 'off');
    // supplier filter: '' all · a supplier id · 'none' (nobody chosen) · 'off' (owner buys it) — the SR's visit is per supplier
    const [supF, setSupF] = useState('');
    const bySup = (r) => !supF || (supF === 'none' ? r.rule.supplierId == null : supF === 'off' ? r.rule.supplierId === 'off' : String(r.rule.supplierId) === supF);
    const shown = (q.trim() ? searchMeds(rows.map((r) => ({ ...r.med, _r: r })), q).map((m) => m._r) : view === 'low' ? lowRows : rows)
        .filter(bySup)
        .filter((r) => !company || r.med.company === company)
        .sort((a, b) => Number(b.low) - Number(a.low) || a.med.brand.localeCompare(b.med.brand));
    const pg = useLocalTable(shown, { perPage: 25, resetOn: [shown.length, q, view, supF, company] });
    const supsUsed = [...new Set(rows.map((r) => r.rule.supplierId).filter((x) => typeof x === 'number'))].map(supOf).filter(Boolean);
    const stats = { on: rows.filter((r) => r.rule.supplierId !== 'off').length, low: lowRows.length, busy: rows.filter((r) => r.busy).length };

    // what happens to each low medicine right now
    const stateOf = (r) => {
        const sid = r.rule.supplierId;
        if (sid === 'off') return { tone: 'slate', text: 'বন্ধ — নিজে কিনবেন' };
        if (r.busy) return { tone: 'green', text: progressTextShop(st, prog.get(r.med.id)) };
        if (!r.low) return null;
        if (sid == null) return set.open ? { tone: 'violet', text: 'এলাকার সাপ্লায়াররা দেখছেন — অফারের অপেক্ষায়' } : { tone: 'amber', text: 'সাপ্লায়ার বাছা নেই — কেউ জানে না, লিস্টে তুলে পাঠান' };
        const sp = supOf(sid);
        if (sp?.status === 'connected' && set.see === 'none') return { tone: 'amber', text: `${sp.name} জানেন না — স্টক দেখানো বন্ধ, লিস্টে তুলে পাঠান`, offApp: true };
        return sp?.status === 'connected' ? { tone: 'blue', text: `${sp.name} জানেন — অফারের অপেক্ষায়` } : { tone: 'amber', text: `${sp?.name || 'সাপ্লায়ার'} অ্যাপে নেই — লিস্ট পাঠাতে হবে`, offApp: true };
    };
    // a supplier "knows" only when on the app AND the shop shares stock; otherwise the list has to be sent
    const knows = (r) => set.see !== 'none' && supOf(r.rule.supplierId)?.status === 'connected';
    const offAppLow = lowRows.filter((r) => !r.busy && r.rule.supplierId != null && !knows(r));
    const counts = {
        app: lowRows.filter((r) => !r.busy && r.rule.supplierId != null && knows(r)).length,
        open: lowRows.filter((r) => !r.busy && r.rule.supplierId == null).length,
        off: offAppLow.length,
    };

    return (
        <div className="space-y-3">
            {/* Owner 2026-11-24 ("setting complex lagse"): what a shop owner thinks in — ONE switch, "which company's
                medicines who brings", how much the supplier sees. The per-medicine table (limits, qty, bulk) is behind
                one link for the few who need it. The low-stock list / numbers are not repeated here — they are in
                অর্ডার দিন → লাগবে. */}
            {!perMed && (
                <div className="space-y-4">
                    <Card className="flex items-center gap-3 p-3.5">
                        <div className="min-w-0 flex-1">
                            <div className="font-semibold">অটো অর্ডার</div>
                            <p className="text-xs text-muted">স্টক কমলে সাপ্লায়ার অটো জানবে আর “নিয়ে আসব?” পাঠাবে — আপনি রাজি দিলে তবেই অর্ডার।</p>
                        </div>
                        <Switch on={masterOn} onChange={(v) => rs_setSettings(v ? { see: set.lastSee || 'below' } : { see: 'none', lastSee: set.see })} label="অটো অর্ডার" />
                    </Card>
                    {!masterOn && <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">বন্ধ — কোনো সাপ্লায়ার আপনার স্টক কমার খবর পাবেন না। কী লাগবে তা “অর্ডার দিন → লাগবে”-তে দেখবেন, নিজে পাঠাবেন।</p>}
                    {masterOn && (
                        <>
                            <section>
                                <h3 className="mb-1 px-1 text-sm font-semibold">কোন কোম্পানির ওষুধ কে আনবে</h3>
                                <p className="mb-2 px-1 text-xs text-muted">আগে থেকে বসানো আছে — যা ভুল, শুধু সেটা বদলান।</p>
                                <CompanyRules onOpenCompany={openCompany} />
                            </section>
                            <section>
                                <h3 className="mb-1.5 px-1 text-sm font-semibold">সাপ্লায়ার আপনার স্টক কতটা দেখবে</h3>
                                <Segmented
                                    value={set.see}
                                    onChange={(v) => rs_setSettings({ see: v })}
                                    options={[
                                        { value: 'below', label: 'শুধু কম হলে' },
                                        { value: 'always', label: 'সবসময়' },
                                    ]}
                                />
                                <p className="mt-1 px-1 text-xs text-muted">{SEE_HINT[set.see]}</p>
                            </section>
                            <section className="space-y-1">
                                <h3 className="px-1 text-sm font-semibold">যে ওষুধে সাপ্লায়ার বাছা নেই</h3>
                                <CheckRow checked={set.open} onChange={(v) => rs_setSettings({ open: v })} label="এলাকার সব সাপ্লায়ার দেখবে" hint="তাঁরা অফার পাঠাবেন, আপনি যেটা ভালো সেটায় রাজি দেবেন — নতুন সাপ্লায়ারও পাবেন" />
                                {set.open && <CheckRow checked={set.hideName} onChange={(v) => rs_setSettings({ hideName: v })} label="রাজি না দেওয়া পর্যন্ত দোকানের নাম লুকানো" hint="তাঁরা দেখবেন শুধু “এলাকার একটা ফার্মেসি”, ওষুধ আর কত লাগবে" />}
                            </section>
                            <button type="button" onClick={() => setPerMed(true)} className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-white px-3 text-left text-sm ring-1 ring-line hover:bg-slate-50">
                                <span className="min-w-0 flex-1">কোনো ওষুধ আলাদা? সীমা বা পরিমাণ নিজে দিতে চান?</span>
                                <span className="shrink-0 font-semibold text-brand-700">ওষুধ ধরে বদলান →</span>
                            </button>
                        </>
                    )}
                </div>
            )}
            {/* every medicine (search / bulk) — in the page; one company's medicines — in a drawer over the company list */}
            {perMed && !company && (
                <>
                    <button type="button" onClick={() => setPerMed(false)} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        ← সহজ সেটিংয়ে ফিরুন
                    </button>
                    {medList()}
                </>
            )}
            {company && (
                <Drawer
                    open
                    onClose={() => (setCompany(null), setPerMed(false), setPicked({}))}
                    title={company}
                    subtitle={`${fmtNum(rows.filter((r) => r.med.company === company).length)}টা ওষুধ — যেটায় অটো লাগবে না, তার সুইচ বন্ধ করুন; কোনোটার সীমা আলাদা হলে খুলে বদলান`}
                    wide
                >
                    <div className="space-y-3">{medList()}</div>
                </Drawer>
            )}
        </div>
    );

    // the medicine list (search, filters, rows, bulk bar) — the page view and the company drawer share it
    function medList() {
        return (
            <>
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ওষুধ খুঁজুন" className="pl-9" aria-label="ওষুধ খুঁজুন" />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Select value={supF} onChange={(e) => (setSupF(e.target.value), setPicked({}))} aria-label="সাপ্লায়ার দিয়ে ছাঁকুন" className="h-11 min-w-0 flex-1">
                        <option value="">সব সাপ্লায়ার</option>
                        {supsUsed.map((s) => (
                            <option key={s.id} value={String(s.id)}>
                                {s.name}
                            </option>
                        ))}
                        <option value="none">সাপ্লায়ার বাছা নেই</option>
                        <option value="off">অটো বন্ধ — নিজে কিনব</option>
                    </Select>
                    {[
                        ['low', `কম আছে (${fmtNum(lowRows.filter((r) => !company || r.med.company === company).length)})`],
                        ['all', 'সব ওষুধ'],
                    ].map(([v, l]) => (
                        <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', view === v ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
                            {l}
                        </button>
                    ))}
                </div>
    
                {shown.length > 1 && (
                    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm">
                        <input
                            type="checkbox"
                            className="h-5 w-5"
                            checked={shown.every((r) => picked[r.med.id])}
                            onChange={(e) => setPicked(e.target.checked ? Object.fromEntries(shown.map((r) => [r.med.id, true])) : {})}
                        />
                        {supF && supOf(Number(supF)) ? `${supOf(Number(supF)).name}-এর সব বাছুন (${fmtNum(shown.length)}টা)` : `সব বাছুন (${fmtNum(shown.length)}টা) — একসাথে বদলাতে`}
                    </label>
                )}
                <ul className={cx('space-y-1.5', pickedIds.length > 0 && 'pb-20')}>
                    {pg.data.map((r) => {
                        const s = stateOf(r);
                        const isOpen = open === r.med.id;
                        const sid = r.rule.supplierId;
                        const who = sid === 'off' ? 'নিজে কিনবেন' : sid == null ? (set.open ? 'বাছা নেই · এলাকার সবাই দেখবে' : 'বাছা নেই') : supOf(sid)?.name || '—';
                        return (
                            <li key={r.med.id} className={cx('rounded-xl border bg-white', picked[r.med.id] ? 'border-brand-500 ring-2 ring-brand-100' : r.low && sid !== 'off' ? 'border-amber-200' : 'border-line')}>
                                <div className="flex items-center">
                                <label className="grid min-h-14 w-11 shrink-0 cursor-pointer place-items-center pl-1">
                                    <input type="checkbox" className="h-5 w-5" checked={!!picked[r.med.id]} onChange={() => setPicked((p) => ({ ...p, [r.med.id]: !p[r.med.id] }))} aria-label={`${r.med.brand} বাছুন`} />
                                </label>
                                <button type="button" onClick={() => setOpen(isOpen ? null : r.med.id)} aria-expanded={isOpen} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pr-3 text-left">
                                    <span className="min-w-0 flex-1">
                                        <span className="flex flex-wrap items-center gap-1.5">
                                            <span className="truncate font-medium">{r.med.brand}</span>
                                            {r.level !== 'ok' && <Badge tone={LEVEL_TONE[r.level]}>{LEVEL_BN[r.level]}</Badge>}
                                            {st.rs_rules?.[r.med.id]?.demo && <Badge>নমুনা</Badge>}
                                        </span>
                                        <span className="block text-xs text-muted">
                                            স্টক {fmtQty(r.stock, r.med.pack)} · কমের সীমা {fmtQty(r.rule.min, r.med.pack)} · সাপ্লায়ার: {who}
                                            {r.rule.qty ? ` · প্রতিবার ${fmtNum(r.rule.qty)} ${unitName(r.unit)}` : ''}
                                        </span>
                                        {s && <span className={cx('mt-0.5 block text-xs', s.tone === 'blue' ? 'text-sky-800' : s.tone === 'violet' ? 'text-violet-800' : s.tone === 'green' ? 'text-emerald-700' : s.tone === 'amber' ? 'text-amber-800' : 'text-muted')}>{s.text}</span>}
                                    </span>
                                    <ChevronDown className={cx('h-4 w-4 shrink-0 text-slate-400 transition', isOpen && 'rotate-180')} />
                                </button>
                                {/* on / off in one tap — off = "নিজে কিনব" (no supplier is told); on = back to the app's own choice */}
                                <Switch on={sid !== 'off'} onChange={(v) => rs_setRule(r.med.id, { supplierId: v ? undefined : 'off' })} label={`${r.med.brand} — স্টক কমলে নিজে থেকে`} />
                                </div>
                                {isOpen && <RuleEditor r={r} suppliers={suppliers} onRule={(p) => rs_setRule(r.med.id, p)} onAdd={() => bl_add([{ medicineId: r.med.id, qty: r.need, unit: r.unit, supplierId: typeof sid === 'number' ? sid : undefined, source: 'low' }])} offApp={s?.offApp} set={set} />}
                            </li>
                        );
                    })}
                </ul>
                {!shown.length && <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">{view === 'low' && !q.trim() ? 'এখন কোনো ওষুধ কম নেই — সব ঠিক আছে।' : 'কিছু পাওয়া যায়নি।'}</p>}
                <DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} loadMore={pg.loadMore} />
                {pickedIds.length > 0 && (
                    <div className="sticky bottom-20 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-brand-200 bg-white p-3 shadow-lg lg:bottom-4">
                        <div className="min-w-0 flex-1">
                            <div className="font-semibold">{fmtNum(pickedIds.length)}টা ওষুধ বাছাই</div>
                            <div className="text-xs text-muted">বাকি সব যার যার মতো থাকবে</div>
                        </div>
                        <Button variant="ghost" onClick={() => setPicked({})}>বাদ দিন</Button>
                        <Button onClick={() => setBulkOpen(true)}>একসাথে বসান</Button>
                    </div>
                )}
                {bulkOpen && (
                    <BulkRules
                        n={pickedIds.length}
                        suppliers={suppliers}
                        onClose={() => setBulkOpen(false)}
                        onApply={(patch, days) => {
                            if (Object.keys(patch).length) st.rs_setRules(pickedIds, patch);
                            // "N দিনের মাল থাকলে" → each medicine's own limit = its daily sale × N (no sales → left as it was)
                            if (days) {
                                const lv = autoReorderLevels(st);
                                pickedIds.forEach((id) => lv[id]?.daily > 0 && st.rs_setRule(id, { min: Math.max(1, Math.ceil(lv[id].daily * days)) }));
                            }
                            st.notify?.(`${fmtNum(pickedIds.length)}টা ওষুধের নিয়ম একসাথে বসানো হলো`);
                            setBulkOpen(false);
                            setPicked({});
                        }}
                    />
                )}
            </>
        );
    }
}

/**
 * Many medicines at once (owner 2026-11-24, kept to what shops really do): every field starts at "বদলাবো না", so only
 * what the owner changes is written. The limit is set in DAYS ("৭ দিনের মাল থাকলে") — one choice that fits every
 * medicine; each one turns it into its own boxes / strips from its sales speed. How much to bring is left to the app
 * (a fixed count for many different medicines is rarely right — set it on one medicine if needed).
 */
function BulkRules({ n, suppliers, onClose, onApply }) {
    const [who, setWho] = useState('keep');
    const [when, setWhen] = useState('keep');
    const list = suppliers.filter((s) => s.kind !== 'shop');
    const patch = {
        ...(who === 'keep' ? {} : { supplierId: who === 'off' ? 'off' : who === 'app' ? undefined : Number(who) }),
        ...(when === 'app' ? { min: undefined } : {}),
    };
    const days = /^\d+$/.test(when) ? Number(when) : null;
    const changed = who !== 'keep' || when !== 'keep';
    return (
        <FormDrawer open onClose={onClose} title={`${fmtNum(n)}টা ওষুধে একসাথে`} subtitle="যে ঘর বদলাবেন না, সেটা যার যার আগের মতো থাকবে" saveText="বসান" saveDisabled={!changed} onSave={() => onApply(patch, days)}>
            <div className="space-y-4">
                <label className="block text-sm">
                    <span className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
                        <Store className="h-3.5 w-3.5" /> কে আনবেন
                    </span>
                    <Select value={who} onChange={(e) => setWho(e.target.value)}>
                        <option value="keep">বদলাবো না</option>
                        <option value="app">অ্যাপ বেছে দিক</option>
                        {list.map((s) => (
                            <option key={s.id} value={s.id}>
                                সবগুলো: {s.name}
                            </option>
                        ))}
                        <option value="off">অটো বন্ধ — নিজে কিনব</option>
                    </Select>
                </label>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">কখন জানাবে</div>
                    <Select value={when} onChange={(e) => setWhen(e.target.value)} aria-label="কখন জানাবে">
                        <option value="keep">বদলাবো না</option>
                        <option value="app">অ্যাপের হিসাবে</option>
                        <option value="5">৫ দিনের মাল থাকলে</option>
                        <option value="7">৭ দিনের মাল থাকলে</option>
                        <option value="10">১০ দিনের মাল থাকলে</option>
                        <option value="15">১৫ দিনের মাল থাকলে</option>
                    </Select>
                    <p className="mt-1 text-xs text-muted">
                        {days ? 'প্রতিটা ওষুধ নিজের বিক্রির গতি দেখে বক্স / পাতায় হিসাব করবে। যে ওষুধের বিক্রির হিসাব নেই, তাতে আগের সীমা থাকবে।' : 'কত আনবে, তা অ্যাপ প্রতিটা ওষুধের বিক্রি দেখে ঠিক করে।'}
                    </p>
                </div>
            </div>
        </FormDrawer>
    );
}

/** One medicine: who brings it (or open / off) and the stock at which the supplier should know. */
function RuleEditor({ r, suppliers, onRule, onAdd, offApp, set }) {
    const med = r.med;
    const [unit, setUnit] = useState(() => [...med.pack].reverse().find((p) => p.base > 1 && r.rule.min >= p.base)?.unit || med.pack[med.pack.length - 1].unit);
    const per = unitBase(med, unit) || 1;
    // the app's OWN level (sales speed + delivery days) — med.reorder holds the owner's number once he set one
    const st = useStore();
    const auto = useMemo(() => autoReorderLevels(st)[med.id]?.level ?? (med.reorderManual ? med.reorderAuto : med.reorder) ?? r.rule.min, [st, med.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const value = r.rule.supplierId === 'off' ? 'off' : r.rule.supplierId == null ? 'open' : String(r.rule.supplierId);
    const list = suppliers.filter((s) => s.kind !== 'shop');
    // the rule in one plain sentence — what will actually happen (Gemini "Live Rule Preview", in the shop's words)
    const sid = r.rule.supplierId;
    const sp = typeof sid === 'number' ? suppliers.find((s) => s.id === sid) : null;
    const at = fmtQty(r.rule.min, med.pack);
    const howMuch = r.rule.qty ? `প্রতিবার ${fmtNum(r.rule.qty)} ${unitName(med.pack[0].unit)}` : `এখনকার হিসাবে ${fmtNum(r.need)} ${unitName(med.pack[0].unit)}`;
    const sentence =
        sid === 'off'
            ? `বন্ধ — স্টক কমলেও কোনো সাপ্লায়ার জানবেন না। আপনি নিজে কিনবেন।`
            : sid == null
              ? set?.open
                  ? `${med.brand}-এর স্টক ${at}-এ নামলে এলাকার সাপ্লায়াররা দেখবেন আর প্রস্তাব দেবেন (${howMuch}) — আপনি যেটায় রাজি দেবেন, সেটাই অর্ডার।`
                  : `${med.brand}-এর স্টক ${at}-এ নামলে শুধু আপনি জানবেন — কোনো সাপ্লায়ার বাছা নেই।`
              : sp?.status === 'connected' && set?.see !== 'none'
                ? `${med.brand}-এর স্টক ${at}-এ নামলে ${sp.name} জানবেন, ${howMuch} আনার প্রস্তাব দেবেন — আপনি রাজি দিলে তবেই অর্ডার।`
                : `${med.brand}-এর স্টক ${at}-এ নামলে অ্যাপ আপনাকে মনে করাবে — ${sp?.name || 'সাপ্লায়ার'}-কে (${howMuch}) লিস্ট পাঠাতে হবে, তিনি অ্যাপে দেখতে পান না।`;
    // off = the switch's job only (owner 2026-11-24: "বন্ধ" in the supplier list too read as a second, different thing);
    // nothing else matters while it is off, so one line + one button
    if (sid === 'off')
        return (
            <div className="flex flex-wrap items-center gap-2 border-t border-line p-3">
                <p className="min-w-0 flex-1 text-sm text-slate-600">অটো বন্ধ — স্টক কমলেও কোনো সাপ্লায়ার জানবেন না, আপনি নিজে কিনবেন।</p>
                <Button size="sm" onClick={() => onRule({ supplierId: undefined })}>
                    অটো চালু করুন
                </Button>
            </div>
        );
    // the app's own limit in the SAME unit as the box, so 6 স্ট্রিপ vs 2 বক্স is never compared by eye
    const autoIn = Math.round((auto / per) * 10) / 10;
    const topBase = unitBase(med, med.pack[0].unit);
    return (
        <div className="space-y-3 border-t border-line p-3">
            <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-900">{sentence}</p>
            <label className="block text-sm">
                <span className="mb-1 flex items-center gap-1.5 text-[13px] font-medium text-slate-700">
                    <Store className="h-3.5 w-3.5" /> কে আনবেন
                </span>
                <Select value={value} onChange={(e) => onRule({ supplierId: e.target.value === 'off' ? 'off' : e.target.value === 'open' ? null : Number(e.target.value) })}>
                    {list.map((s) => (
                        <option key={s.id} value={s.id}>
                            {s.name}
                            {s.status === 'connected' ? ' — অ্যাপে আছেন, নিজে জানবেন' : ' — অ্যাপে নেই (লিস্ট SMS)'}
                        </option>
                    ))}
                    <option value="open">{set?.open ? 'বাছা নেই — এলাকার সব সাপ্লায়ার দেখবেন' : 'বাছা নেই'}</option>
                </Select>
                {r.rule.from === 'company' && <span className="mt-1 block text-xs text-muted">কোম্পানির নিয়ম থেকে বসানো — এখানে বদলালে শুধু এই ওষুধে খাটবে।</span>}
            </label>
            <div>
                <div className="mb-1 text-[13px] font-medium text-slate-700">স্টক কততে নামলে সাপ্লায়ার জানবেন</div>
                <div className="flex flex-wrap items-center gap-2">
                    <Input inputMode="numeric" value={String(Math.round((r.rule.min / per) * 10) / 10)} onChange={(e) => onRule({ min: Math.max(0, Math.round((parseFloat(e.target.value.replace(/[^\d.]/g, '')) || 0) * per)) })} className="h-10 w-24 text-center" aria-label="সীমা" />
                    <div className="flex overflow-hidden rounded-xl ring-1 ring-line" role="group" aria-label="একক">
                        {med.pack.map((p) => (
                            <button key={p.unit} type="button" aria-pressed={unit === p.unit} onClick={() => setUnit(p.unit)} className={cx('min-h-10 px-3 text-sm', unit === p.unit ? 'bg-brand-700 text-white' : 'bg-white hover:bg-slate-50')}>
                                {unitName(p.unit)}
                            </button>
                        ))}
                    </div>
                </div>
                <p className="mt-1 text-xs text-muted">
                    অ্যাপের হিসাব: <b>{fmtNum(autoIn)} {unitName(unit)}</b>
                    {topBase !== per ? ` (= ${fmtQty(auto, med.pack)})` : ''} — বিক্রির গতি আর ডেলিভারির দিন দেখে
                    {r.rule.min !== auto && (
                        <button type="button" onClick={() => onRule({ min: undefined, autoLevel: auto })} className="ml-2 font-medium text-brand-700">
                            এটাই রাখুন
                        </button>
                    )}
                </p>
            </div>
            <div>
                <div className="mb-1 text-[13px] font-medium text-slate-700">প্রতিবার কত আনবেন</div>
                <div className="flex flex-wrap items-center gap-2">
                    <Segmented
                        value={r.rule.qty ? 'fixed' : 'auto'}
                        onChange={(v) => onRule({ qty: v === 'fixed' ? r.need : undefined })}
                        options={[
                            { value: 'auto', label: 'অ্যাপ হিসাব করবে' },
                            { value: 'fixed', label: 'নির্দিষ্ট' },
                        ]}
                    />
                    {r.rule.qty ? (
                        <span className="flex items-center gap-1.5 text-sm">
                            <Input inputMode="numeric" value={String(r.rule.qty)} onChange={(e) => onRule({ qty: whole(e.target.value) })} className="w-20" aria-label="কত আনবেন" />
                            {unitName(med.pack[0].unit)}
                        </span>
                    ) : (
                        <span className="text-xs text-muted">এখন হলে: {fmtNum(r.need)} {unitName(med.pack[0].unit)}</span>
                    )}
                </div>
            </div>
            <div className="flex flex-wrap gap-2">
                {offApp && (
                    <Button size="sm" onClick={onAdd}>
                        <Send className="h-4 w-4" /> লিস্টে তুলে SMS করুন
                    </Button>
                )}
                {r.rule.own && (
                    <Button size="sm" variant="ghost" onClick={() => onRule(null)}>
                        <Ban className="h-4 w-4" /> অ্যাপের হিসাবে ফিরুন
                    </Button>
                )}
                {r.rule.supplierId == null && (
                    <span className="inline-flex items-center gap-1 text-xs text-violet-800">
                        <Users className="h-3.5 w-3.5" /> এলাকার সাপ্লায়াররা অফার দেবেন
                    </span>
                )}
            </div>
        </div>
    );
}
