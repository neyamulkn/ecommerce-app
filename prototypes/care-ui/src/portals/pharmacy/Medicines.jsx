// My Catalog — medicines this pharmacy keeps, with packaging set once per medicine.
// Add from the Global Master (0 stock) or create a new one (Admin reviews later).

import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, Plus, MapPin, Globe, Pencil, Tag, Boxes, ChevronLeft, Clock, Camera, Trash2, ChevronDown, BadgeDollarSign, Upload, Undo2 } from 'lucide-react';
import TotalsBar from '../../ui/TotalsBar';
import { useStore, stockStatus } from '../../mock/store';
import { limitOf } from '../../mock/slices/restock';
import { packTemplates, buildPack } from '../../mock/slices/pharmacySales';
import { masterOf, inShop, packOfMaster } from '../../lib/master';
import { medInfoFor } from '../../lib/medInfo';
import NewMedicineForm from './NewMedicineForm';
import { Badge, Button, Card, CheckRow, ChipTabs, DetailDrawer, Drawer, EmptyState, Field, Input, LinkButton, Menu, Modal, PageHeader, Select, confirmAsk } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow, SelectAvatar } from '@backend/components/table/DataTable';
import BulkBar from '../../ui/BulkBar';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { MedImage, squareImage } from '../../ui/MedPack';
import { taka, fmtQty, fmtNum, fmtDate, daysUntil, unitName, cx } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { suppliersOf } from '../../mock/slices/orderDeal';
import { supplyText } from './supplyText';
import RackPicker from './RackPicker';
import useCan from '../../lib/useCan';
import RowActions from '../../ui/RowActions';

const MedTimeline = lazy(() => import('./MedTimeline'));

/** Category names in plain Bangla (data keeps the English key). */
const CAT_BN = {
    'Pain & Fever': 'ব্যথা ও জ্বর',
    Gastric: 'গ্যাস্ট্রিক',
    Gastro: 'পেটের সমস্যা',
    Allergy: 'অ্যালার্জি',
    Respiratory: 'শ্বাসকষ্ট / কাশি',
    Antibiotic: 'অ্যান্টিবায়োটিক',
    Diabetes: 'ডায়াবেটিস',
    Cardiac: 'হার্ট',
    Vitamin: 'ভিটামিন',
    'Non-medicine': 'ওষুধ নয়',
    'Neuro / Psychiatric': 'স্নায়ু / মানসিক',
};
const catName = (c, lang) => (lang === 'en' ? c : CAT_BN[c] || c);
/** "১ বক্স = ১০ স্ট্রিপ = ১০০ ট্যাবলেট" (follows lang). */
const conversionText = (pack) => (pack?.length ? pack.map((p, i) => fmtQty(i === 0 ? 1 : pack[0].base / p.base, p.unit)).join(' = ') : '');

/** "ওষুধ জানুন" at the counter: Admin's reviewed facts for the generic, else what the shop wrote itself (not reviewed yet). */
function MedFacts({ m }) {
    const reviewed = medInfoFor(m);
    const rows = reviewed || (m.info && Object.keys(m.info).length ? [{ g: m.generic, info: m.info, own: true }] : null);
    if (!rows) return <p className="text-xs text-muted">ওষুধ জানুন: এখনো তথ্য নেই — অ্যাডমিন যোগ করলে এখানে দেখাবে।</p>;
    const line = (label, v, tone) => (Array.isArray(v) ? v.length : v) ? <div className={tone}><b>{label}:</b> {Array.isArray(v) ? v.join(' · ') : v}</div> : null;
    return rows.map(({ g, info: x, own }) => (
        <details key={g} className="rounded-xl border border-line p-3 text-xs [&_b]:font-semibold">
            <summary className="cursor-pointer text-sm font-medium">
                ওষুধ জানুন — {g} {own && <span className="font-normal text-violet-700">(আপনার লেখা, যাচাই বাকি)</span>}
            </summary>
            <div className="mt-2 space-y-1.5">
                {line('ধরন', x.group)}
                {line('কেন খাবে', x.use)}
                {line('কীভাবে কাজ করে', x.how)}
                {line('সাধারণ পার্শ্বপ্রতিক্রিয়া', x.side)}
                {line('এগুলো হলে সাথে সাথে ডাক্তার', x.serious, 'text-rose-800')}
                {line('কারা খাবেন না', x.avoid, 'text-rose-800')}
                {line('সাবধানে / খেয়াল রাখুন', x.caution)}
                {line('গর্ভাবস্থা ও বুকের দুধ', x.pregnancy)}
                {line('শিশুদের', x.child)}
                {line('কখন খাবেন', x.food)}
                {line('কীভাবে রাখবেন', x.storage)}
            </div>
        </details>
    ));
}

/** Admin's decision on a medicine the shop wrote itself (mock/slices/business.js adm_decideSubmission). */
const REVIEW = {
    approved: { short: 'সবার লিস্টে', tone: 'green', box: 'bg-emerald-50 text-emerald-900 ring-emerald-200', text: () => 'অ্যাডমিন সবার লিস্টে তুলেছেন — এখন সব ফার্মেসি, ডাক্তার আর রোগী এই ওষুধ খুঁজে পাবেন।' },
    merged: { short: 'লিস্টের সাথে মেলানো', tone: 'blue', box: 'bg-sky-50 text-sky-900 ring-sky-200', text: (r) => `অ্যাডমিন লিস্টের “${r.mergeWith || 'একই ওষুধ'}”-এর সাথে মিলিয়েছেন — স্টক আর বিক্রি যেমন ছিল তেমনই আছে।` },
    private: { short: 'শুধু এই দোকানের', tone: 'amber', box: 'bg-amber-50 text-amber-900 ring-amber-200', text: () => 'অ্যাডমিন এটা শুধু আপনার দোকানের জন্য রেখেছেন — অন্য ফার্মেসি বা রোগী দেখবেন না, আপনি আগের মতো বিক্রি করতে পারবেন।' },
    rejected: { short: 'সবার লিস্টে নেয়নি', tone: 'red', box: 'bg-rose-50 text-rose-900 ring-rose-200', text: (r) => `অ্যাডমিন সবার লিস্টে নেননি${r.note ? ` — কারণ: ${r.note}` : ''}। ওষুধটা আপনার দোকানে থাকছে; নাম/তথ্য ঠিক করে আবার পাঠাতে পারেন।` },
};

/* ---------------- Global Master picker ---------------- */

/** "ওষুধ যোগ" — one drawer: search the master first; found → this config view; not found → NewMedicineForm. */
function GlobalAdd({ onDone }) {
    const st = useStore();
    const { medicines, addCatalogMedicine, lang } = st;
    const un = (u) => unitName(u, lang);
    const [q, setQ] = useState('');
    const [pick, setPick] = useState(null);
    const [cfg, setCfg] = useState(null);
    const [creating, setCreating] = useState(false); // not in the master → short new-medicine form

    // The platform master (Admin's list, ~35k in the real build — there a server query, 50 at a time).
    // Only this picker searches it; POS / stock / sale search the shop's own list.
    const pool = useMemo(() => masterOf(st).filter((g) => g.status !== 'retired' && !inShop(medicines, g)), [st.adm_globalMedicines, medicines]); // eslint-disable-line react-hooks/exhaustive-deps
    const found = q.trim() ? searchMeds(pool, q) : pool;
    const list = found.slice(0, 50);

    const choose = (g) => {
        // the master's own box / strip / piece chain (shop can still change it)
        const pack = packOfMaster(g);
        const levels = pack.map((p, i) => (i < pack.length - 1 ? { unit: p.unit, per: Math.round(p.base / pack[i + 1].base) } : { unit: p.unit }));
        const same = packTemplates.find((t) => JSON.stringify(buildPack(t.levels)) === JSON.stringify(buildPack(levels)));
        setPick(g);
        setCfg({
            tpl: same?.id || '',
            levels,
            sell: levels.slice(-2).map((l) => l.unit),
            mrp: String(g.mrp),
            cost: String(Math.round(g.mrp * 0.84 * 100) / 100),
            maxDisc: '8',
            rack: '',
            reorder: '',
        });
    };

    if (creating && !pick) return <NewMedicineForm initialBrand={q.trim()} onBack={() => setCreating(false)} onDone={onDone} onPickMaster={(g) => (setCreating(false), choose(g))} />;

    if (pick && cfg) {
        const pack = buildPack(cfg.levels);
        const baseU = pack[pack.length - 1].unit;
        const mrp = parseFloat(cfg.mrp) || 0;
        const cost = parseFloat(cfg.cost) || 0;
        const valid = mrp > 0 && cost > 0 && cost <= mrp && cfg.sell.length;
        return (
            <div className="space-y-4 text-sm">
                <LinkButton onClick={() => setPick(null)}>
                    <ChevronLeft className="h-4 w-4" /> লিস্টে ফিরুন
                </LinkButton>
                <div>
                    <div className="text-lg font-semibold">{pick.brand}</div>
                    <div className="text-muted">
                        {pick.company} · {pick.generic} · {pick.strength} · {pick.form}
                    </div>
                </div>
                <Field label="প্যাকেট টেমপ্লেট">
                    <Select
                        value={cfg.tpl}
                        onChange={(e) => {
                            const t = packTemplates.find((x) => x.id === e.target.value);
                            if (!t) return;
                            setCfg({ ...cfg, tpl: t.id, levels: t.levels.map((l) => ({ ...l })), sell: t.levels.slice(-2).map((l) => l.unit) });
                        }}
                    >
                        {!cfg.tpl && <option value="">লিস্টের প্যাকেট — {conversionText(buildPack(cfg.levels))}</option>}
                        {packTemplates.map((t) => (
                            <option key={t.id} value={t.id}>
                                {t.name}
                            </option>
                        ))}
                    </Select>
                </Field>
                <div className="space-y-2">
                    {cfg.levels.map((l, i) => (
                        <div key={l.unit} className="flex items-center gap-2">
                            <span className="w-20 font-medium">{un(l.unit)}</span>
                            {i < cfg.levels.length - 1 ? (
                                <>
                                    <span className="text-muted">=</span>
                                    <Input
                                        inputMode="numeric"
                                        className="w-20 text-center"
                                        value={l.per}
                                        onChange={(e) => setCfg({ ...cfg, levels: cfg.levels.map((x, j) => (j === i ? { ...x, per: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) } : x)) })}
                                    />
                                    <span className="text-muted">{un(cfg.levels[i + 1].unit)}</span>
                                </>
                            ) : (
                                <span className="text-muted">ছোট ইউনিট</span>
                            )}
                            <CheckRow
                                className="ml-auto shrink-0 px-2"
                                checked={cfg.sell.includes(l.unit)}
                                onChange={(on) => setCfg({ ...cfg, sell: on ? [...cfg.sell, l.unit] : cfg.sell.filter((u) => u !== l.unit) })}
                                label={<span className="text-sm">বিক্রি</span>}
                            />
                        </div>
                    ))}
                    <p className="rounded-xl bg-slate-50 p-2 text-xs text-slate-600">{conversionText(pack)}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <Field label={`MRP / ${un(baseU)}`}>
                        <Input inputMode="decimal" value={cfg.mrp} onChange={(e) => setCfg({ ...cfg, mrp: e.target.value })} />
                    </Field>
                    <Field label={`কেনা দাম / ${un(baseU)}`}>
                        <Input inputMode="decimal" value={cfg.cost} onChange={(e) => setCfg({ ...cfg, cost: e.target.value })} />
                    </Field>
                    <Field label="সর্বোচ্চ ছাড় %">
                        <Input inputMode="decimal" value={cfg.maxDisc} onChange={(e) => setCfg({ ...cfg, maxDisc: e.target.value })} />
                    </Field>
                    <Field label="তাক" className="col-span-2">
                        <RackPicker value={cfg.rack} onChange={(rack) => setCfg({ ...cfg, rack })} />
                    </Field>
                    <Field label={`কত কমলে আবার কিনবেন (${un(baseU)})`} className="col-span-2">
                        <Input inputMode="numeric" value={cfg.reorder} onChange={(e) => setCfg({ ...cfg, reorder: e.target.value })} placeholder={String(pack[Math.max(0, pack.length - 2)].base * 5)} />
                    </Field>
                </div>
                <p className="text-xs text-muted">
                    প্রতি {un(pack[0].unit)}: MRP {taka(pack[0].base * mrp)} · কেনা {taka(pack[0].base * cost)}
                </p>
                <Button
                    size="lg"
                    className="w-full"
                    disabled={!valid}
                    onClick={() => {
                        addCatalogMedicine({
                            brand: pick.brand,
                            nameBn: pick.nameBn,
                            aliases: pick.aliases,
                            generic: pick.generic,
                            genericBn: pick.genericBn,
                            strength: pick.strength,
                            form: pick.form,
                            company: pick.company,
                            category: pick.category,
                            pack,
                            sell: pack.map((p) => p.unit).filter((u) => cfg.sell.includes(u)),
                            purchase: [pack[0].unit],
                            mrp,
                            cost,
                            maxDisc: parseFloat(cfg.maxDisc) || 0,
                            rack: cfg.rack || '—',
                            reorder: parseInt(cfg.reorder, 10) || pack[Math.max(0, pack.length - 2)].base * 5,
                            rx: pick.rx,
                            globalId: pick.id,
                        });
                        onDone();
                    }}
                >
                    ক্যাটালগে যোগ করুন (স্টক {fmtNum(0)})
                </Button>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            <div className="flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-3">
                <Search className="h-4 w-4 text-slate-400" />
                <input autoFocus className="h-full w-full bg-transparent outline-none" placeholder="সব ওষুধের লিস্টে খুঁজুন — নাম, জেনেরিক বা কোম্পানি" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <p className="text-xs text-muted">
                {found.length > list.length ? `${fmtNum(found.length)}টার মধ্যে প্রথম ${fmtNum(list.length)}টা — আরও নির্দিষ্ট করে লিখুন` : `${fmtNum(found.length)}টা ওষুধ`}
            </p>
            <div className="divide-y divide-line">
                {q.trim().length >= 2 && (
                    <button type="button" onClick={() => setCreating(true)} className="flex min-h-11 w-full items-center gap-2 py-3 text-left font-medium text-brand-700">
                        <Plus className="h-5 w-5 shrink-0" /> “{q.trim()}” লিস্টে নেই? নতুন ওষুধ হিসেবে যোগ করুন
                    </button>
                )}
                {list.map((g) => (
                    <button key={g.id} onClick={() => choose(g)} className="flex min-h-11 w-full items-center justify-between gap-2 py-3 text-left">
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium">
                                {g.brand} {g.rx && <Badge tone="violet">Rx</Badge>}
                            </div>
                            <div className="truncate text-xs text-muted">{[g.company, g.generic, g.strength].filter(Boolean).join(' · ')}</div>
                        </div>
                        <Plus className="h-5 w-5 shrink-0 text-brand-700" />
                    </button>
                ))}
            </div>
            {!list.length && (
                <EmptyState
                    icon={Globe}
                    title="সব ওষুধের লিস্টে পাওয়া যায়নি"
                    text="নতুন ওষুধ হিসেবে যোগ করুন — আপনি এখনই ব্যবহার করতে পারবেন, অ্যাডমিন পরে যাচাই করবে।"
                    actionLabel="নতুন ওষুধ যোগ করুন"
                    onAction={() => setCreating(true)}
                />
            )}
        </div>
    );
}

/** Shop's own photo of the pack (camera on phones). Shown on POS cards; without it a drawn pack is used. */
function PhotoBlock({ m }) {
    const { updateCatalogMedicine, notify, L } = useStore();
    const [busy, setBusy] = useState(false);
    const onFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        try {
            const photo = await squareImage(file, 300); // 300×300 square, white background (same rule everywhere)
            updateCatalogMedicine(m.id, { photo });
        } catch {
            notify(L('ছবিটা পড়া গেল না — আরেকটা ছবি দিন', 'Could not read that image'), 'error');
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
            <MedImage med={m} size={72} />
            <div className="min-w-0 flex-1 space-y-1.5">
                <div className="text-xs text-muted">
                    {m.photo ? L('দোকানের নিজের ছবি — POS কার্ডে দেখায়', 'Shop photo — shown on POS cards') : m.imageUrl ? L('ক্যাটালগের ছবি', 'Catalog image') : L('ছবি নেই — আঁকা প্যাকেট দেখাচ্ছে', 'No photo — drawn pack shown')}
                </div>
                <div className="flex flex-wrap gap-2">
                    <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-brand-700 px-3 text-sm font-medium text-white focus-within:ring-4 focus-within:ring-brand-100">
                        <Camera className="h-4 w-4" /> {busy ? L('সেভ হচ্ছে…', 'Saving…') : L('ছবি তুলুন / আপলোড', 'Take / upload photo')}
                        <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} disabled={busy} />
                    </label>
                    {m.photo && (
                        <Button variant="ghost" className="text-rose-600" onClick={() => updateCatalogMedicine(m.id, { photo: undefined })}>
                            <Trash2 className="h-4 w-4" /> {L('ছবি মুছুন', 'Remove')}
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}

/* ---------------- page ---------------- */

export default function Medicines() {
    const store = useStore();
    const { medicines, stockOf, updateCatalogMedicine, fix_archive, notify, L, lang } = store;
    const un = (u) => unitName(u, lang);
    // catalog filters (core DataTableFilters — docs/cross/tables-filters.md)
    const MF0 = { search: '', cat: '', company: '', stock: '' };
    const [mf, setMf] = useState(MF0);
    const q = mf.search;
    const cat = mf.cat || 'all';
    const [open, setOpen] = useState(() => Number(new URLSearchParams(window.location.hash.split('?')[1] || '').get('med')) || null); // ?med=ID opens it (from a notification)
    // ?add=1 opens "ওষুধ যোগ" (menu, purchase, packaging) — also when this page is already open
    const location = useLocation();
    const navigate = useNavigate();
    const canKey = useCan();
    const [globalOpen, setGlobalOpen] = useState(false);
    useEffect(() => {
        if (new URLSearchParams(location.search).get('add') === '1') {
            setGlobalOpen(true);
            navigate('/pharmacy/medicines', { replace: true });
        }
    }, [location.search]); // eslint-disable-line react-hooks/exhaustive-deps
    const [edit, setEdit] = useState(null);
    // Bulk edit (shop setup / re-arranging shelves): select mode → tick medicines → one change for all.
    // ticks always on for catalog editors (owner 2026-11-25, same as Customers) — bar at the bottom once ticked
    const [sel, setSel] = useState({});
    const [bulk, setBulk] = useState(null); // 'rack' | 'reorder' | 'category'
    const selected = medicines.filter((x) => sel[x.id]);
    // row ⋮ (দেখুন is its own button) — catalog jobs for ONE medicine; edit rights decide what shows
    const rowItems = (x, qty) => {
        const edit = canKey('pharmacy-catalog-edit');
        return [
            edit && { key: 'label', icon: Tag, label: L('লেবেল প্রিন্ট', 'Print label'), onSelect: () => navigate(`/pharmacy/labels?ids=${x.id}`) },
            edit && { key: 'pack', icon: Boxes, label: L('ইউনিট ও প্যাকেট', 'Units & pack'), onSelect: () => navigate(`/pharmacy/catalog?tab=units&med=${x.id}`) },
            canKey('pharmacy-stock-adjust') && { key: 'adj', icon: Pencil, label: L('স্টক ঠিক করুন', 'Fix stock'), onSelect: () => navigate(`/pharmacy/stock-count?view=adjust&med=${x.id}`) },
            edit && !x.archived && !qty && { key: 'arch', icon: Trash2, label: L('ডিলিট', 'Delete'), danger: true, onSelect: async () => (await confirmAsk({ title: L(`${x.brand} ডিলিট করবেন?`, `Delete ${x.brand}?`), body: L('লিস্ট আর বিক্রির খোঁজে আসবে না; ইতিহাস থাকবে, পরে ফেরানো যাবে।', 'Hidden; history stays; can be restored.'), confirmText: L('ডিলিট', 'Delete'), tone: 'danger' })) && fix_archive('medicine', [x.id], true) },
            edit && x.archived && { key: 'restore', label: L('আবার লিস্টে আনুন', 'Restore'), onSelect: () => fix_archive('medicine', [x.id], false) },
        ];
    };
    // core bulk pattern (crm/leads): say what will be SKIPPED and why before asking; the action re-checks and reports
    const archiveSelected = async () => {
        const restore = mf.stock === 'archived';
        const skip = restore ? [] : selected.filter((x) => stockOf(x.id) > 0);
        const go = selected.length - skip.length;
        if (!go) return notify(L(`সবগুলোর স্টক আছে — স্টক শেষ হলে ডিলিট করা যাবে`, 'All selected still have stock'), 'error'), false;
        const ok = await confirmAsk({
            title: restore ? L(`${fmtNum(go)}টা ওষুধ আবার লিস্টে আনবেন?`, `Restore ${go}?`) : L(`${fmtNum(go)}টা ওষুধ ডিলিট করবেন?`, `Delete ${go}?`),
            body: restore
                ? L('আবার লিস্ট, বিক্রি আর কেনায় দেখা যাবে।', 'They show again everywhere.')
                : L(`লিস্ট আর বিক্রির খোঁজে আর আসবে না (আবার কিনলে কেনার পাতায় পাবেন)। আগের বিল ও ইতিহাস যেমন আছে থাকবে — "স্টক: লিস্ট থেকে সরানো" ফিল্টারে গিয়ে ফিরিয়ে আনা যাবে।${skip.length ? ` স্টক আছে বলে বাদ যাবে: ${skip.map((x) => x.brand).join(', ')}।` : ''}`, 'Hidden from lists and search; history stays; can be restored.'),
            confirmText: restore ? L('ফিরিয়ে আনুন', 'Restore') : L('ডিলিট', 'Delete'),
            tone: restore ? undefined : 'danger',
        });
        if (!ok) return false;
        fix_archive('medicine', selected.map((x) => x.id), !restore);
        return true;
    };

    const cats = ['all', ...new Set(medicines.map((m) => m.category))];
    const list = useMemo(
        () =>
            searchMeds(
                medicines
                    .filter((m) => cat === 'all' || (cat === 'pending' ? m.submitted : m.category === cat))
                    .filter((m) => !mf.company || m.company === mf.company)
                    .filter((m) => (mf.stock === 'archived' ? m.archived : !m.archived)) // "লিস্ট থেকে সরানো" ones only on their own filter
                    .filter((m) => (mf.stock === 'out' ? !stockOf(m.id) : mf.stock === 'in' ? stockOf(m.id) > 0 : true)),
                q,
            ),
        [medicines, mf], // eslint-disable-line react-hooks/exhaustive-deps
    );
    const tbl = useLocalTable(list, { perPage: 25, resetOn: [mf] }); // hundreds of medicines → a page at a time
    // core DataTable "selection" — always on for whoever may change the catalog
    const pageIds = tbl.data.map((x) => x.id);
    const selection = canKey('pharmacy-catalog-edit')
        ? {
              isSelected: (id) => !!sel[id],
              toggleOne: (id, on) => setSel((p) => ({ ...p, [id]: on })),
              togglePage: (on) => setSel((p) => ({ ...p, ...Object.fromEntries(pageIds.map((id) => [id, on])) })),
              isPageSelected: pageIds.length > 0 && pageIds.every((id) => sel[id]),
              isPagePartiallySelected: pageIds.some((id) => sel[id]) && !pageIds.every((id) => sel[id]),
              entityName: 'ওষুধ',
              anySelected: selected.length > 0,
          }
        : null;
    useEffect(() => setSel({}), [mf]); // a new filter = a new list → old ticks go
    const pendingCount = medicines.filter((m) => m.submitted).length;
    // one small line, not cards (owner 2026-11-26): how many medicines / generics the shop keeps, how many in stock
    // laptop cards also get one line under each number: what it means for today (low = same rule as the Stock page)
    const totals = useMemo(() => {
        const live = medicines.filter((x) => !x.archived);
        const inStock = live.filter((x) => stockOf(x.id) > 0).length;
        const brandsOf = {};
        live.filter((x) => !x.nonMedicine && x.generic).forEach((x) => {
            const g = x.generic.trim().toLowerCase();
            brandsOf[g] = (brandsOf[g] || 0) + 1;
        });
        const generics = Object.keys(brandsOf).length;
        const oneBrand = Object.values(brandsOf).filter((n) => n === 1).length; // out of stock = no other brand to give
        const companies = new Set(live.map((x) => x.company).filter(Boolean)).size;
        const low = live.filter((x) => stockStatus(x, stockOf(x.id), limitOf(store, x)) === 'low').length;
        return { all: live.length, generics, oneBrand, companies, inStock, low, out: live.length - inStock };
    }, [medicines, stockOf]); // eslint-disable-line react-hooks/exhaustive-deps
    const m = medicines.find((x) => x.id === open);
    const [dtab, setDtab] = useState('info'); // drawer tab: তথ্য ও স্টক | ইতিহাস (MedTimeline)

    const startEdit = () => setEdit({ mrp: String(m.mrp), rack: m.rack, reorder: String(m.reorder), maxDisc: String(m.maxDisc) });
    const saveEdit = () => {
        updateCatalogMedicine(m.id, {
            mrp: parseFloat(edit.mrp) || m.mrp,
            rack: edit.rack || m.rack,
            reorder: parseInt(edit.reorder, 10) || 0,
            maxDisc: parseFloat(edit.maxDisc) || 0,
        });
        setEdit(null);
    };

    return (
        <div>
            <PageHeader
                title="ওষুধের লিস্ট"
                en="Medicines"
                subtitle={L('সব ওষুধের লিস্ট থেকে বাছাই করা আপনার দোকানের ওষুধ', 'Your catalog, picked from the Global Master')}
                primary={{ label: L('ওষুধ যোগ', 'Add medicine'), icon: Plus, onClick: () => setGlobalOpen(true) }}
                actions={
                    // the 3 jobs that were their own menu lines (owner 2026-11-23, ওষুধ menu 6 → 2) — one "আরও" here
                    canKey('pharmacy-catalog-edit') && (
                        <Menu
                            title={L('আরও', 'More')}
                            width={270}
                            items={[
                                { key: 'price', icon: BadgeDollarSign, label: L('দাম আপডেট', 'Price update'), hint: L('কোম্পানির নতুন দাম', 'Company price change'), onSelect: () => navigate('/pharmacy/price-update') },
                                { key: 'labels', icon: Tag, label: L('লেবেল প্রিন্ট', 'Print labels'), hint: L('বা লিস্টে টিক দিয়ে → নিচে "লেবেল"', 'Or tick medicines → Labels'), onSelect: () => navigate('/pharmacy/labels') },
                                { key: 'import', icon: Upload, label: L('ইমপোর্ট ও ওপেনিং স্টক', 'Import & opening stock'), onSelect: () => navigate('/pharmacy/import') },
                            ]}
                            trigger={({ ref, props, open }) => (
                                <Button ref={ref} variant="outline" {...props} aria-expanded={open}>
                                    {L('আরও', 'More')} <ChevronDown className="h-4 w-4" />
                                </Button>
                            )}
                        />
                    )
                }
            />
            {/* totals strip (owner 2026-11-26) — tap a stock cell = that filter, tap again = all */}
            <TotalsBar
                data-tour="med-totals"
                items={[
                    { key: 'all', label: L('ওষুধ', 'Medicines'), value: fmtNum(totals.all), tone: 'brand', sub: L(`${fmtNum(totals.companies)}টা কোম্পানির`, `from ${totals.companies} companies`), active: !mf.stock && !mf.search && !mf.cat && !mf.company, onClick: () => setMf(MF0) },
                    { key: 'gen', label: L('জেনেরিক', 'Generics'), value: fmtNum(totals.generics), tone: 'default', sub: totals.oneBrand ? L(`${fmtNum(totals.oneBrand)}টার বিকল্প ব্র্যান্ড নেই`, `${totals.oneBrand} have no other brand`) : L('সবগুলোর বিকল্প আছে', 'All have another brand') },
                    { key: 'in', label: L('স্টকে আছে', 'In stock'), value: fmtNum(totals.inStock), tone: 'green', sub: totals.low ? L(`এর মধ্যে কম স্টক ${fmtNum(totals.low)}`, `${totals.low} running low`) : L('কম স্টক নেই', 'None running low'), subTo: totals.low ? '/pharmacy/stock?tab=low' : undefined, active: mf.stock === 'in', onClick: () => setMf({ ...MF0, stock: mf.stock === 'in' ? '' : 'in' }) },
                    { key: 'out', label: L('স্টক নেই', 'Out of stock'), value: fmtNum(totals.out), tone: totals.out ? 'red' : 'default', sub: totals.out ? L('অর্ডার দিন', 'Order now') : L('সব ওষুধ স্টকে আছে', 'Everything in stock'), subTo: totals.out ? '/pharmacy/buy-list/new' : undefined, active: mf.stock === 'out', onClick: () => setMf({ ...MF0, stock: mf.stock === 'out' ? '' : 'out' }) },
                ]}
            />
            <DataTableFilters
                variant="dropdown"
                title="ওষুধ"
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={mf}
                setFilters={setMf}
                onReset={() => setMf(MF0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: 'ব্র্যান্ড, জেনেরিক বা কোম্পানি' },
                    { name: 'cat', type: 'select', label: L('ধরন', 'Category'), placeholder: L(`সব (${fmtNum(medicines.length)})`, 'All'), options: [...(pendingCount ? [{ value: 'pending', label: L(`অনুমোদনের অপেক্ষায় (${fmtNum(pendingCount)})`, 'Pending review') }] : []), ...cats.filter((c) => c !== 'all').map((c) => ({ value: c, label: catName(c, lang) }))] },
                    { name: 'company', type: 'select', label: L('কোম্পানি', 'Company'), placeholder: L('সব কোম্পানি', 'All companies'), options: [...new Set(medicines.map((x) => x.company).filter(Boolean))].sort().map((c) => ({ value: c, label: c })) },
                    { name: 'stock', type: 'select', showInToolbar: true, label: L('স্টক', 'Stock'), placeholder: L('সব', 'All'), options: [{ value: 'in', label: L('স্টকে আছে', 'In stock') }, { value: 'out', label: L('স্টক নেই', 'Out of stock') }, ...(medicines.some((x) => x.archived) ? [{ value: 'archived', label: L('লিস্ট থেকে সরানো', 'Removed from list') }] : [])] },
                ]}
            />
            {/* phone: the "একসাথে বদলান" button sits below the filter bar (toolbarActions shows on wide screens) */}

            {!list.length ? null : ( /* empty search → the EmptyState below (with "লিস্ট থেকে যোগ") */
                <DataTable
                    columns={[
                        { label: L('ওষুধ', 'Medicine'), width: '280px' },
                        { label: L('কোম্পানি', 'Company'), width: '130px' },
                        { label: L('স্টক', 'Stock'), width: '170px' },
                        { label: L('তাক', 'Rack'), width: '80px' },
                        { label: L('দাম', 'MRP'), width: '120px', className: 'text-right' },
                        { label: '', width: '120px' },
                        { label: L('কাজ', 'Actions'), width: '130px', className: 'text-right' },
                    ]}
                    data={tbl.data}
                    rowKey={(x) => x.id}
                    selection={selection}
                    notFoundMessage={L('কিছু পাওয়া যায়নি — বানান দেখুন বা "সব বাদ" চাপুন।', 'Nothing found')}
                    renderRow={(x) => {
                        const st = stockOf(x.id);
                        return (
                            <DataTableRow key={x.id} className="cursor-pointer" onClick={() => setOpen(x.id)}>
                                <DataTableCell>
                                    <span className="flex items-center gap-2">
                                        <MedImage med={x} size={32} />
                                        <span className="min-w-0">
                                            <span className="block truncate font-semibold">{x.brand}</span>
                                            <span className="block truncate text-xs text-muted">{x.generic} · {x.strength}</span>
                                        </span>
                                    </span>
                                </DataTableCell>
                                <DataTableCell truncate className="text-muted">{x.company}</DataTableCell>
                                <DataTableCell className={cx(st ? 'text-muted' : 'text-rose-600')}>{st ? fmtQty(st, x.pack) : L('স্টক নেই', 'Out of stock')}</DataTableCell>
                                <DataTableCell className="text-muted">{x.rack}</DataTableCell>
                                <DataTableCell className="text-right font-medium tabular-nums">{taka(x.mrp)}/{un(x.pack[x.pack.length - 1].unit)}</DataTableCell>
                                <DataTableCell>
                                    <span className="flex flex-wrap justify-end gap-1">
                                        {x.rx && <Badge tone="violet">Rx</Badge>}
                                        {x.nonMedicine && <Badge>{L('ওষুধ নয়', 'Non-med')}</Badge>}
                                        {x.submitted && (
                                            <Badge tone="amber">
                                                <Clock className="h-3 w-3" /> {L('যাচাই বাকি', 'Pending')}
                                            </Badge>
                                        )}
                                        {!x.submitted && REVIEW[x.review?.status] && <Badge tone={REVIEW[x.review.status].tone}>{REVIEW[x.review.status].short}</Badge>}
                                    </span>
                                </DataTableCell>
                                <DataTableCell>
                                    <RowActions onView={() => setOpen(x.id)} items={rowItems(x, st)} />
                                </DataTableCell>
                            </DataTableRow>
                        );
                    }}
                    mobileCard={(x, _i, sel2) => {
                        const st = stockOf(x.id);
                        return (
                        <button onClick={() => setOpen(x.id)} className="w-full text-left">
                            <Card className="h-full p-3.5 transition hover:border-brand-500">
                                <div className="flex items-start gap-2">
                                    {/* tap the picture = tick (or press and hold the card) */}
                                    <SelectAvatar sel={sel2} className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl">
                                        <MedImage med={x} size={40} />
                                    </SelectAvatar>
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-semibold">{x.brand}</div>
                                        <div className="truncate text-xs text-muted">
                                            {x.company} · {x.generic} · {x.strength}
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap justify-end gap-1">
                                        {x.rx && <Badge tone="violet">Rx</Badge>}
                                        {x.nonMedicine && <Badge>{L('ওষুধ নয়', 'Non-med')}</Badge>}
                                        {x.submitted && (
                                            <Badge tone="amber">
                                                <Clock className="h-3 w-3" /> {L('যাচাই বাকি', 'Pending')}
                                            </Badge>
                                        )}
                                        {!x.submitted && REVIEW[x.review?.status] && <Badge tone={REVIEW[x.review.status].tone}>{REVIEW[x.review.status].short}</Badge>}
                                    </div>
                                </div>
                                <div className="mt-2 flex items-center justify-between text-xs">
                                    <span className={cx(st ? 'text-muted' : 'text-rose-600')}>{st ? fmtQty(st, x.pack) : L('স্টক নেই', 'Out of stock')}{sel[x.id] ? ` · ${L('তাক', 'Rack')} ${x.rack}` : ''}</span>
                                    <span className="font-medium tabular-nums">
                                        {taka(x.mrp)}/{un(x.pack[x.pack.length - 1].unit)}
                                    </span>
                                </div>
                            </Card>
                        </button>
                        );
                    }}
                    footer={<DataTablePagination type={tbl.type} meta={tbl.meta} page={tbl.page} setPage={tbl.setPage} perPage={tbl.perPage} onPerPageChange={tbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={tbl.loadMore} />}
                />
            )}
            {!list.length && (
                <EmptyState
                    icon={Search}
                    title={L('কিছু পাওয়া যায়নি', 'Nothing found')}
                    text={L('বানান দেখুন, অথবা সব ওষুধের লিস্ট থেকে যোগ করুন।', 'Check the spelling, or add it from the Global Master.')}
                    actionLabel={L('লিস্ট থেকে যোগ', 'Add from Global Master')}
                    onAction={() => setGlobalOpen(true)}
                />
            )}

            <BulkBar
                entityName="টা ওষুধ"
                selectedIds={selected.map((x) => x.id)}
                total={list.length}
                onSelectAll={() => setSel(Object.fromEntries(list.map((x) => [x.id, true])))}
                onClear={() => setSel({})}
                actions={[
                    { key: 'labels', label: L('লেবেল', 'Labels'), icon: Tag, permission: 'pharmacy-catalog-edit', handler: () => (navigate(`/pharmacy/labels?ids=${selected.map((x) => x.id).join(',')}`), false) },
                    { key: 'rack', label: L('তাক বদল', 'Rack'), icon: MapPin, more: true, permission: 'pharmacy-catalog-edit', handler: () => (setBulk('rack'), false) },
                    { key: 'reorder', label: L('অর্ডার লেভেল', 'Reorder level'), icon: Boxes, more: true, permission: 'pharmacy-catalog-edit', handler: () => (setBulk('reorder'), false) },
                    { key: 'category', label: L('ধরন বদল', 'Category'), icon: Pencil, more: true, permission: 'pharmacy-catalog-edit', handler: () => (setBulk('category'), false) },
                    mf.stock === 'archived'
                        ? { key: 'restore', label: L('আবার লিস্টে আনুন', 'Restore'), icon: Undo2, permission: 'pharmacy-catalog-edit', handler: archiveSelected }
                        : { key: 'delete', label: L('ডিলিট', 'Delete'), icon: Trash2, variant: 'danger', permission: 'pharmacy-catalog-edit', handler: archiveSelected },
                ]}
            />
            {bulk && <BulkMedEdit kind={bulk} meds={selected} cats={cats.filter((c) => c !== 'all')} onClose={() => setBulk(null)} onDone={() => (setBulk(null), setSel({}))} />}

            {/* search + pick from the Global Master list beside the catalog → Drawer */}
            <Drawer open={globalOpen} onClose={() => setGlobalOpen(false)} title={L('ওষুধ যোগ', 'Add medicine')} subtitle={L('আগে খুঁজুন — পেলে সব নিজে বসে যাবে, না পেলে নতুন যোগ করুন', 'Search first — found fills everything, else add your own')} wide>
                {globalOpen && <GlobalAdd onDone={() => setGlobalOpen(false)} />}
            </Drawer>

            {/* medicine detail (+ quick edit in place) → DetailDrawer */}
            <DetailDrawer
                open={!!m}
                onClose={() => (setOpen(null), setEdit(null), setDtab('info'))}
                title={m?.brand}
                subtitle={m ? `${m.generic} · ${m.strength}` : undefined}
                dirty={!!edit}
                dirtyText="এডিট এখনো সেভ হয়নি — বন্ধ করলে বাদ যাবে।"
                actions={
                    m &&
                    (edit ? (
                        <div className="flex gap-2">
                            <Button variant="outline" className="flex-1" onClick={() => setEdit(null)}>
                                বাতিল
                            </Button>
                            <Button className="flex-[2]" onClick={saveEdit}>
                                সেভ
                            </Button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-3 gap-2">
                            <Button variant="soft" onClick={startEdit}>
                                <Pencil className="h-4 w-4" /> এডিট
                            </Button>
                            <Link to={`/pharmacy/labels?ids=${m.id}`} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium">
                                <Tag className="h-4 w-4" /> লেবেল
                            </Link>
                            <Link to={`/pharmacy/catalog?tab=units&med=${m.id}`} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm font-medium">
                                <Boxes className="h-4 w-4" /> প্যাকেট
                            </Link>
                        </div>
                    ))
                }
            >
                {m && !edit && (
                    <ChipTabs
                        className="mb-3"
                        aria-label="ওষুধের পাতা"
                        value={dtab}
                        onChange={setDtab}
                        items={[
                            { value: 'info', label: L('তথ্য ও স্টক', 'Details & stock') },
                            { value: 'history', label: L('ইতিহাস', 'History') },
                        ]}
                    />
                )}
                {m && dtab === 'history' && !edit && (
                    <Suspense fallback={<p className="text-sm text-muted">…</p>}>
                        <Link to={`/pharmacy/sales-book/med/${m.id}`} className="mb-3 flex min-h-11 items-center justify-between gap-2 rounded-xl bg-brand-50 px-3 text-sm font-semibold text-brand-800 hover:bg-brand-100">
                            {L('টাকার হিসাবসহ পুরো খাতা → ওষুধের খাতা', 'Full money ledger →')}
                        </Link>
                        <MedTimeline m={m} />
                    </Suspense>
                )}
                {m && (dtab === 'info' || edit) && (
                    <div className="space-y-4 text-sm">
                        {m.submitted && <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">অ্যাডমিনের যাচাইয়ের অপেক্ষায় — আপনি এখনই ব্যবহার করতে পারবেন</div>}
                        <PhotoBlock m={m} />
                        <div className="text-muted">
                            {m.company} · {m.generic} · {m.strength} · {m.form}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Badge tone="brand">{catName(m.category, lang)}</Badge>
                            {m.rx && <Badge tone="violet">প্রেসক্রিপশন লাগবে</Badge>}
                            {m.controlled && <Badge tone="red">নিয়ন্ত্রিত ওষুধ</Badge>}
                            <Badge>
                                <MapPin className="h-3 w-3" /> তাক {m.rack}
                            </Badge>
                            {m.barcode && <Badge>বারকোড {m.barcode}</Badge>}
                        </div>
                        {m.submitted && <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">আপনার যোগ করা ওষুধ — এখন শুধু আপনার দোকানে। অ্যাডমিন যাচাই করে সবার লিস্টে তুলবেন বা জানাবেন।</p>}
                        {!m.submitted && REVIEW[m.review?.status] && (
                            <p className={cx('rounded-xl p-2.5 text-xs ring-1', REVIEW[m.review.status].box)}>
                                {REVIEW[m.review.status].text(m.review)}
                            </p>
                        )}
                        <MedFacts m={m} />
                        {edit ? (
                            <div className="grid grid-cols-2 gap-3">
                                <Field label={`MRP / ${un(m.pack[m.pack.length - 1].unit)}`}>
                                    <Input inputMode="decimal" value={edit.mrp} onChange={(e) => setEdit({ ...edit, mrp: e.target.value })} />
                                </Field>
                                <Field label="তাক" className="col-span-2">
                                    <RackPicker value={edit.rack} onChange={(rack) => setEdit({ ...edit, rack })} />
                                </Field>
                                <Field label={`কত কমলে আবার কিনবেন (${un(m.pack[m.pack.length - 1].unit)})`}>
                                    <Input inputMode="numeric" value={edit.reorder} onChange={(e) => setEdit({ ...edit, reorder: e.target.value })} />
                                </Field>
                                <Field label="সর্বোচ্চ ছাড় %">
                                    <Input inputMode="decimal" value={edit.maxDisc} onChange={(e) => setEdit({ ...edit, maxDisc: e.target.value })} />
                                </Field>
                                <p className="col-span-2 text-xs text-muted">কোম্পানির MRP বদলালে একসাথে বদলাতে "দাম আপডেট" পাতা ব্যবহার করুন।</p>
                            </div>
                        ) : (
                            <>
                                <Card className="p-3">
                                    <div className="mb-2 font-medium">প্যাকেট ও দাম</div>
                                    <table className="w-full">
                                        <thead className="text-xs text-muted">
                                            <tr>
                                                <th className="text-left font-normal">ইউনিট</th>
                                                <th className="text-left font-normal">= ছোট ইউনিট</th>
                                                <th className="text-right font-normal">MRP</th>
                                                <th className="text-right font-normal">বিক্রি</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {m.pack.map((p) => (
                                                <tr key={p.unit} className="border-t border-line">
                                                    <td className="py-2 font-medium">{un(p.unit)}</td>
                                                    <td>{fmtQty(p.base, m.pack[m.pack.length - 1].unit)}</td>
                                                    <td className="text-right tabular-nums">{taka(p.base * m.mrp)}</td>
                                                    <td className="text-right">{m.sell.includes(p.unit) ? '✓' : '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </Card>
                                <dl className="grid grid-cols-2 gap-2">
                                    <Info k="কেনা দাম (গড়)" v={`${taka(m.cost)}/${un(m.pack[m.pack.length - 1].unit)}`} />
                                    <Info k="সর্বোচ্চ ছাড়" v={`${fmtNum(m.maxDisc)}%`} />
                                    <Info k="কত কমলে আবার কিনবেন" v={fmtQty(m.reorder, m.pack)} />
                                    <Info k="বর্তমান স্টক" v={fmtQty(stockOf(m.id), m.pack)} />
                                    {m.storage && <Info k="কীভাবে রাখবেন" v={m.storage} />}
                                    {m.minPrice != null && <Info k="সর্বনিম্ন দাম" v={taka(m.minPrice)} />}
                                </dl>
                                <WhoSupplies m={m} />
                                <BatchStock m={m} un={un} onHistory={() => setDtab('history')} />
                            </>
                        )}
                    </div>
                )}
            </DetailDrawer>
        </div>
    );
}

/**
 * One medicine's stock the way the shelf really is: every batch (expiry, qty, the MRP printed on it), FEFO order —
 * plus the three things staff do next: see the ledger, buy more, correct the stock (always with a reason).
 */
/** One change for many medicines: rack, reorder level (in each medicine's strip / bottle) or category. */
function BulkMedEdit({ kind, meds, cats, onClose, onDone }) {
    const { updateCatalogMedicine, notify, L, lang } = useStore();
    const [v, setV] = useState(kind === 'category' ? meds[0]?.category || '' : '');
    const [newCat, setNewCat] = useState('');
    const mid = (m) => m.pack[Math.max(0, m.pack.length - 2)]; // strip / bottle level
    const title = { rack: L('তাক বদলান', 'Change rack'), reorder: L('অর্ডার লেভেল ঠিক করুন', 'Set reorder level'), category: L('ধরন বদলান', 'Change category') }[kind];
    const apply = () => {
        for (const m of meds) {
            if (kind === 'rack') updateCatalogMedicine(m.id, { rack: v.trim().toUpperCase() });
            if (kind === 'reorder') updateCatalogMedicine(m.id, { reorder: (parseInt(v, 10) || 0) * mid(m).base });
            if (kind === 'category') updateCatalogMedicine(m.id, { category: (v === '__new' ? newCat : v).trim() });
        }
        notify(L(`${fmtNum(meds.length)}টা ওষুধ বদলানো হলো`, `${meds.length} medicines updated`));
        onDone();
    };
    const ok = kind === 'category' ? (v === '__new' ? newCat.trim() : v) : String(v).trim();
    return (
        <Modal
            open
            onClose={onClose}
            title={`${title} — ${fmtNum(meds.length)}টা ওষুধ`}
            footer={
                <Button size="lg" className="w-full" disabled={!ok} onClick={apply}>
                    {L(`${fmtNum(meds.length)}টায় একসাথে বসান`, `Apply to ${meds.length}`)}
                </Button>
            }
        >
            {kind === 'rack' && (
                <Field label={L('নতুন তাক', 'New rack')}>
                    <RackPicker value={v} onChange={setV} />
                </Field>
            )}
            {kind === 'reorder' && (
                <Field label={L('কত স্ট্রিপ / বোতল / পিস কমলে আবার কিনবেন', 'Reorder when it falls to (strips / bottles / pieces)')} hint={L('প্রতিটা ওষুধের নিজের প্যাকেট অনুযায়ী বসবে', 'Applied in each medicine’s own pack')}>
                    <Input autoFocus inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, ''))} placeholder="5" onKeyDown={(e) => e.key === 'Enter' && ok && apply()} />
                </Field>
            )}
            {kind === 'category' && (
                <>
                    <Field label={L('ধরন', 'Category')}>
                        <Select value={v} onChange={(e) => setV(e.target.value)}>
                            {cats.map((c) => (
                                <option key={c} value={c}>{catName(c, lang)}</option>
                            ))}
                            <option value="__new">{L('+ নতুন ধরন', '+ New category')}</option>
                        </Select>
                    </Field>
                    {v === '__new' && (
                        <Field label={L('নতুন ধরনের নাম', 'New category name')} className="mt-2">
                            <Input autoFocus value={newCat} onChange={(e) => setNewCat(e.target.value)} />
                        </Field>
                    )}
                </>
            )}
            <ul className="mt-3 max-h-56 divide-y divide-line overflow-auto rounded-xl border border-line text-sm">
                {meds.map((m) => (
                    <li key={m.id} className="flex justify-between gap-2 px-3 py-2">
                        <span className="truncate">{m.brand}</span>
                        <span className="shrink-0 text-xs text-muted">
                            {kind === 'rack' ? `${m.rack} → ${v || '…'}` : kind === 'reorder' ? `${fmtQty(m.reorder, m.pack)} → ${v ? fmtQty((parseInt(v, 10) || 0) * mid(m).base, m.pack) : '…'}` : catName(m.category, lang)}
                        </span>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}

/** "কে দেয়" — every supplier of ours that gives this medicine and why (their list / company / bought before). */
function WhoSupplies({ m }) {
    const st = useStore();
    const { L } = st;
    const rows = suppliersOf(st, m);
    return (
        <Card className="p-3">
            <div className="mb-1 font-medium">{L('কে দেয়', 'Who supplies it')}</div>
            {!rows.length ? (
                <p className="text-xs text-muted">{L('এখনো জানা নেই — এই ওষুধের মেমো একবার তুললে নিজে শিখবে।', 'Not known yet — entering one memo for it teaches the app.')}</p>
            ) : (
                <ul className="divide-y divide-line">
                    {rows.map(({ s, why }) => (
                        <li key={s.id}>
                            <Link to={`/pharmacy/suppliers/${s.id}`} className={cx('-mx-1 flex min-h-12 items-center gap-2 rounded-lg px-1 hover:bg-slate-50', why.kind === 'out' && 'opacity-60')}>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium">{s.name}</span>
                                    <span className="block truncate text-xs text-muted">{supplyText(why)}</span>
                                </span>
                                {s.status === 'connected' && <Badge tone="green">{L('অ্যাপে', 'On app')}</Badge>}
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

function BatchStock({ m, un, onHistory }) {
    const { batches = [], sales_quarantine = [] } = useStore();
    const list = batches.filter((b) => b.medicineId === m.id && b.qty > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
    const held = sales_quarantine.filter((q) => q.medicineId === m.id && q.status === 'held');
    const total = list.filter((b) => !b.hold && daysUntil(b.expiry) >= 0).reduce((a, b) => a + b.qty, 0);
    const st = (b) => (b.hold ? ['রিকল — বিক্রি বন্ধ', 'red'] : daysUntil(b.expiry) < 0 ? ['মেয়াদ শেষ', 'red'] : daysUntil(b.expiry) <= 90 ? ['আগে বিক্রি করুন', 'amber'] : ['ঠিক আছে', 'green']);
    return (
        <Card className="p-3">
            <div className="mb-1 flex items-baseline justify-between gap-2">
                <span className="font-medium">ব্যাচ অনুযায়ী স্টক</span>
                <span className="text-xs text-muted">
                    মোট {fmtQty(total, m.pack)} ({fmtNum(total)} {un(m.pack[m.pack.length - 1].unit)})
                </span>
            </div>
            {list.length ? (
                <table className="w-full text-sm">
                    <thead className="text-xs text-muted">
                        <tr>
                            <th className="text-left font-normal">ব্যাচ</th>
                            <th className="text-left font-normal">মেয়াদ</th>
                            <th className="text-right font-normal">আছে</th>
                            <th className="text-right font-normal">MRP</th>
                        </tr>
                    </thead>
                    <tbody>
                        {list.map((b, i) => {
                            const [label, tone] = st(b);
                            return (
                                <tr key={b.id} className="border-t border-line align-top">
                                    <td className="py-1.5 font-mono text-xs">
                                        {b.batch}
                                        {i === 0 && !b.hold && daysUntil(b.expiry) >= 0 && <span className="ml-1 font-sans text-[10px] text-brand-700">আগে যাবে</span>}
                                        <div className="font-sans">
                                            <Badge tone={tone}>{label}</Badge>
                                        </div>
                                    </td>
                                    <td className="py-1.5 text-xs">{fmtDate(b.expiry)}</td>
                                    <td className="py-1.5 text-right text-xs">{fmtQty(b.qty, m.pack)}</td>
                                    <td className="py-1.5 text-right text-xs tabular-nums">{taka((b.mrp ?? m.mrp) * m.pack[0].base)}/{un(m.pack[0].unit)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            ) : (
                <p className="text-xs text-muted">স্টকে কিছু নেই।</p>
            )}
            {held.length > 0 && <p className="mt-1 text-xs text-rose-700">কোয়ারেন্টাইনে (বিক্রি বন্ধ): {held.map((q) => `${q.batch} ${fmtQty(q.baseQty, m.pack)}`).join(', ')}</p>}
            <div className="mt-2 grid grid-cols-3 gap-2">
                {/* the drawer's ইতিহাস tab (MedTimeline) — the table ledger is linked from inside it */}
                <button type="button" onClick={onHistory} className="inline-flex h-11 items-center justify-center rounded-xl border border-line text-xs font-medium">
                    ইতিহাস দেখুন
                </button>
                <Link to="/pharmacy/purchase" className="inline-flex h-11 items-center justify-center rounded-xl border border-line text-xs font-medium">
                    আরও কিনুন
                </Link>
                <Link to={`/pharmacy/adjustments?med=${m.id}`} className="inline-flex h-11 items-center justify-center rounded-xl border border-line text-xs font-medium">
                    স্টক ঠিক করুন
                </Link>
            </div>
            {/* বিক্রির হিসাব — same page, this medicine only */}
            <Link to={`/pharmacy/sales-book?pin=med:${m.id}&p=this_month`} className="mt-2 inline-flex h-11 w-full items-center justify-center gap-1 rounded-xl bg-brand-50 text-sm font-medium text-brand-800 ring-1 ring-brand-100">
                কত বিক্রি হলো — দিন ধরে দেখুন →
            </Link>
        </Card>
    );
}

const Info = ({ k, v }) => (
    <div className="rounded-xl bg-slate-50 p-2.5">
        <dt className="text-xs text-muted">{k}</dt>
        <dd className="font-medium">{v}</dd>
    </div>
);
