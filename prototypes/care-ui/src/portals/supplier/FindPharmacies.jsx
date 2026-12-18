// "নতুন ফার্মেসি খুঁজুন" — the supplier finds shops from the office instead of walking market to market (pair of the
// pharmacy's "সাপ্লায়ার খুঁজুন"). ONE search box: a shop name / area → the list filters; a MEDICINE → who needs it now
// (open requests first, then the shop's sales level বেশি / মাঝারি / কম — never real numbers). Quick chips: আমার এলাকায় ·
// নতুন দোকান · এখন চাহিদা আছে, plus a filter popover (area, shop size, companies it buys most).
// Each shop: call · message · offer · "যুক্ত হতে বলুন" · visit plan; tick several → the same in bulk.
// Shops that asked to connect show on top ("যুক্ত হতে চায়" → Pharmacies page). Data/rules: mock/slices/supplierMarket.js.

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus, Link2, Lock, MessageSquare, Phone, Search, Send, Store, Tag, UserPlus, X } from 'lucide-react';
import { MarketPrefsButton } from './MarketPrefs';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Field, FilterPopover, Input, Modal, PageHeader, Select } from '../../ui/kit';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { masterOf } from '../../lib/master';
import { exactMed, searchMeds } from '../../lib/search';
import { cx, daysFromNow, digits, fmtNum, fmtQty, lx } from '../../lib/format';
import { isOpenReq, visibleRequests } from './util';
import { pharmacyAutoServices, pharmacyKey, seen, servicesOf } from '../../lib/profile';
import { LEVEL_BN, SIZE_BN, levelOf, marketPharmacies, myAreasOf, sameTypeLevel, sameTypeMeds } from '../../mock/slices/supplierMarket';

const REL = {
    customer: { label: 'আমার কাস্টমার', en: 'My customer', tone: 'green' },
    wants: { label: 'যুক্ত হতে চায়', en: 'Wants to connect', tone: 'violet' },
    asked: { label: 'অনুরোধ পাঠানো', en: 'Request sent', tone: 'blue' },
    book: { label: 'খাতায় আছে', en: 'In my book', tone: 'slate' },
    new: { label: 'নতুন দোকান', en: 'New shop', tone: 'amber' },
};
// English for supplierMarket.js SIZE_BN / LEVEL_BN
const SIZE_EN = { small: 'Small shop', medium: 'Medium shop', large: 'Big shop' };
const LEVEL_EN = { high: 'High', mid: 'Medium', low: 'Low' };
const sizeTx = (k) => lx(SIZE_BN[k], SIZE_EN[k]);
const levelTx = (k) => lx(LEVEL_BN[k], LEVEL_EN[k]);
const LEVEL_RANK = { high: 3, mid: 2, low: 1 };
const LEVEL_TONE = { high: 'green', mid: 'blue', low: 'slate' };

const Chip = ({ on, onClick, children }) => (
    <button type="button" aria-pressed={on} onClick={onClick} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', on ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
        {children}
    </button>
);

export default function FindPharmacies() {
    const st = useStore();
    const { sup_outletsFor, sup_askConnect, sup_planVisit, sup_pushDeal, sup_catalog, medicineById, notify, L } = st;
    const nav = useNavigate();
    const master = masterOf(st);
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(false);
    const [medId, setMedId] = useState(null);
    const [quick, setQuick] = useState({ myArea: false, fresh: false, demand: false });
    const [adv, setAdv] = useState({});
    const [picked, setPicked] = useState([]);
    const [offerFor, setOfferFor] = useState(null); // [pharmacyIds]

    const openReqs = useMemo(() => visibleRequests(st).filter(isOpenReq), [st.supplierRequests, st.networkPharmacies, st.supplierOutletBook]); // eslint-disable-line react-hooks/exhaustive-deps
    const all = useMemo(() => marketPharmacies(st, openReqs), [st.networkPharmacies, st.supplierOutletBook, st.sup_joinRequests, st.supplierZones, st.net_settings, openReqs]); // eslint-disable-line react-hooks/exhaustive-deps
    const med = medId ? master.find((m) => m.id === medId) : null;
    // owner 2026-11-25: also shops where ANOTHER company's brand of the same medicine sells (Ace 500 → where Napa 500 sells)
    const [onlyBrand, setOnlyBrand] = useState(false);
    const kin = useMemo(() => (med ? sameTypeMeds(master, med) : []), [med, master]);
    const kinOf = (p) => (med && !onlyBrand ? sameTypeLevel(p, kin) : null);
    const myAreas = myAreasOf(st);
    const areas = [...new Set(all.map((p) => p.area))].sort();
    const companies = [...new Set(all.flatMap((p) => p.companies))].sort();

    const wantsMed = (p) => p.demand.some((r) => r.lines.some((l) => l.medicineId === medId));
    const pass = (p, qk = quick, ad = adv, text = q) => {
        if (qk.myArea && !p.inMyArea) return false;
        if (qk.fresh && p.rel === 'customer') return false;
        if (qk.demand && !p.demand.length) return false;
        if (ad.areas?.length && !ad.areas.includes(p.area)) return false;
        if (ad.sizes?.length && !ad.sizes.includes(p.size)) return false;
        if (ad.companies?.length && !ad.companies.some((c) => p.companies.includes(c))) return false;
        if (med && !wantsMed(p) && !levelOf(p, medId) && !kinOf(p)) return false;
        const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
        if (!med && words.length) {
            const hay = `${p.name} ${p.nameBn || ''} ${p.area} ${p.areaBn || ''} ${p.companies.join(' ')}`.toLowerCase();
            if (!words.every((w) => hay.includes(w))) return false;
        }
        return true;
    };
    // medicine picked → who asks for it now, then sales level; otherwise shops that asked to connect come first
    const score = (p) => (p.rel === 'wants' && !med ? 1000 : 0) + (med ? (wantsMed(p) ? 100 : 0) + (LEVEL_RANK[levelOf(p, medId)] || 0) * 10 + (LEVEL_RANK[kinOf(p)?.level] || 0) * 6 : p.demand.length * 10) + (p.inMyArea ? 5 : 0) + (p.rel === 'new' ? 2 : 0);
    const rows = all.filter((p) => pass(p)).sort((a, b) => score(b) - score(a));
    const pg = useLocalTable(rows, { perPage: 12, resetOn: [rows.length, medId, q, onlyBrand] });
    const medHits = q.trim() && !med ? searchMeds(master, q).slice(0, 5) : [];
    const shopHits = q.trim() && !med ? all.filter((p) => pass(p, {}, {}, q)).slice(0, 4) : [];
    const wants = all.filter((p) => p.rel === 'wants').length;
    // typed a medicine's exact name and no shop is called that → "কে চাইছে" without a tap (after a short pause)
    const typedMed = !med && q.trim() && !shopHits.length ? exactMed(master, q) : null;
    useEffect(() => {
        if (!typedMed) return undefined;
        const t = setTimeout(() => (setMedId(typedMed.id), setQ(''), setOpen(false)), 700);
        return () => clearTimeout(t);
    }, [typedMed?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const toggle = (id) => setPicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
    const message = (p) => {
        // the shop chose "only connected suppliers may message first" → ask to connect instead
        if (p.msgLocked) return notify(L('এই দোকান শুধু যুক্ত সাপ্লায়ারের মেসেজ নেয় — আগে “যুক্ত হতে বলুন”, বা ফোন করুন', 'This shop takes messages only from connected suppliers — first “Ask to connect”, or call'), 'info');
        const [oid] = sup_outletsFor([p.id]);
        nav(`/supplier/messages?o=${oid}`);
    };
    const visit = (ids) => (sup_planVisit(ids, daysFromNow(1)), setPicked([]));
    const ask = (ids) => (sup_askConnect(ids), setPicked([]));
    const pickMed = (m) => (setMedId(m.id), setQ(''), setOpen(false), setOnlyBrand(false));

    // nothing found → one change that brings shops back
    const tries = [
        quick.myArea && { label: L('আমার এলাকায়', 'In my area'), apply: () => setQuick({ ...quick, myArea: false }), n: all.filter((p) => pass(p, { ...quick, myArea: false })).length },
        quick.fresh && { label: L('নতুন দোকান', 'New shop'), apply: () => setQuick({ ...quick, fresh: false }), n: all.filter((p) => pass(p, { ...quick, fresh: false })).length },
        quick.demand && { label: L('এখন চাহিদা আছে', 'Has demand now'), apply: () => setQuick({ ...quick, demand: false }), n: all.filter((p) => pass(p, { ...quick, demand: false })).length },
        Object.keys(adv).length > 0 && { label: L('ফিল্টার', 'Filter'), apply: () => setAdv({}), n: all.filter((p) => pass(p, quick, {})).length },
    ].filter((x) => x && x.n > 0).sort((a, b) => b.n - a.n);

    return (
        <div className="mx-auto max-w-5xl pb-24">
            <PageHeader
                title="নতুন ফার্মেসি খুঁজুন"
                en="Find new pharmacies"
                subtitle={L(`বাজারে না ঘুরে — কোন দোকানে কী চাহিদা, অফিসে বসেই দেখুন, কথা বলুন, অফার পাঠান · আপনার এলাকা: ${myAreas.join(', ')}`, `Without walking the market — see from the office which shop needs what, talk, send offers · Your areas: ${myAreas.join(', ')}`)}
                actions={
                    <span className="flex gap-2">
                        <MarketPrefsButton />
                        {wants > 0 && (
                            <Button variant="outline" onClick={() => nav('/supplier/pharmacies?tab=join')}>
                                <UserPlus className="h-4 w-4" /> {L('যুক্ত হতে চায়', 'Want to connect')} ({fmtNum(wants)})
                            </Button>
                        )}
                    </span>
                }
            />
            <div className="space-y-3">
                {/* one box: shop / area / company or a medicine */}
                <div className="relative">
                    <div className={cx('flex h-12 items-center gap-2 rounded-xl border bg-white px-3', open ? 'border-brand-500' : 'border-line')}>
                        <Search className="h-4 w-4 shrink-0 text-slate-400" />
                        {med ? (
                            <span className="inline-flex min-h-8 items-center gap-1 rounded-full bg-brand-50 pl-3 pr-1 text-sm font-medium text-brand-800 ring-1 ring-brand-200">
                                {med.brand} — {L('কে চাইছে', 'who wants it')}
                                <button type="button" aria-label={L('ওষুধ বাদ দিন', 'Remove medicine')} onClick={() => setMedId(null)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white">
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </span>
                        ) : (
                            <input
                                className="no-ring h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                                value={q}
                                onChange={(e) => (setQ(e.target.value), setOpen(true))}
                                onFocus={() => setOpen(true)}
                                onBlur={() => setTimeout(() => setOpen(false), 150)}
                                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), shopHits.length ? setOpen(false) : medHits[0] && pickMed(medHits[0]))}
                                placeholder={L('দোকান, এলাকা বা ওষুধ — Lakeside, Mirpur 2, Napa…', 'Shop, area or medicine — Lakeside, Mirpur 2, Napa…')}
                                aria-label={L('ফার্মেসি বা ওষুধ খুঁজুন', 'Search pharmacy or medicine')}
                            />
                        )}
                        {q && !med && (
                            <button type="button" onClick={() => setQ('')} aria-label={L('মুছুন', 'Clear')} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100">
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </div>
                    {open && !med && (medHits.length > 0 || shopHits.length > 0) && (
                        <ul className="absolute left-0 right-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-lg">
                            {shopHits.length > 0 && <li className="px-3 pb-1 pt-2 text-[11px] font-semibold text-muted">{L('দোকান', 'Shops')}</li>}
                            {shopHits.map((p) => (
                                <li key={p.id}>
                                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => (setQ(p.name), setOpen(false))} className="flex w-full justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50">
                                        <span className="truncate font-medium">{p.name}</span>
                                        <span className="shrink-0 text-xs text-muted">{p.area}</span>
                                    </button>
                                </li>
                            ))}
                            {medHits.length > 0 && <li className="px-3 pb-1 pt-2 text-[11px] font-semibold text-muted">{L('ওষুধ — বাছলে দেখাবে কোন দোকান এটা বা অন্য কোম্পানির একই ওষুধ চায় / বিক্রি করে', "Medicines — pick one to see which shops want / sell it or another company's same medicine")}</li>}
                            {medHits.map((m) => (
                                <li key={m.id}>
                                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickMed(m)} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50">
                                        <span className="block truncate font-medium">{m.brand}</span>
                                        <span className="block truncate text-xs text-muted">{[m.generic, m.strength, m.company].filter(Boolean).join(' · ')}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {med && kin.length > 0 && (
                        <Chip on={onlyBrand} onClick={() => setOnlyBrand(!onlyBrand)}>
                            {L('শুধু', 'Only')} {med.brand}
                        </Chip>
                    )}
                    <Chip on={quick.myArea} onClick={() => setQuick({ ...quick, myArea: !quick.myArea })}>
                        {L('আমার এলাকায়', 'In my area')}
                    </Chip>
                    <Chip on={quick.fresh} onClick={() => setQuick({ ...quick, fresh: !quick.fresh })}>
                        {L('এখনো আমার কাস্টমার নয়', 'Not my customer yet')}
                    </Chip>
                    <Chip on={quick.demand} onClick={() => setQuick({ ...quick, demand: !quick.demand })}>
                        {L('এখন চাহিদা আছে', 'Has demand now')}
                    </Chip>
                    <FilterPopover
                        value={adv}
                        onChange={(v) => setAdv(Object.fromEntries(Object.entries(v).filter(([, x]) => (Array.isArray(x) ? x.length : x != null))))}
                        groups={[
                            { key: 'areas', label: L('এলাকা', 'Area'), options: areas.map((a) => ({ value: a, label: a })) },
                            { key: 'sizes', label: L('দোকানের আকার', 'Shop size'), options: Object.keys(SIZE_BN).map((value) => ({ value, label: sizeTx(value) })) },
                            { key: 'companies', label: L('কোন কোম্পানির ওষুধ বেশি নেয়', 'Buys most from company'), options: companies.map((c) => ({ value: c, label: c })) },
                        ]}
                    />
                </div>

                <p className="text-sm text-muted">
                    {med
                        ? L(`${fmtNum(rows.length)}টা দোকান ${med.brand}${!onlyBrand && kin.length ? ` বা অন্য কোম্পানির একই ওষুধ (${[...new Set(kin.map((m) => m.brand))].slice(0, 3).join(', ')}${kin.length > 3 ? '…' : ''})` : ''} চায় বা বিক্রি করে — এখন চাওয়া আগে, তারপর বেশি বিক্রি`, `${fmtNum(rows.length)} shops want or sell ${med.brand}${!onlyBrand && kin.length ? ` or another company's same medicine (${[...new Set(kin.map((m) => m.brand))].slice(0, 3).join(', ')}${kin.length > 3 ? '…' : ''})` : ''} — asking now first, then top sellers`)
                        : L(`${fmtNum(rows.length)}টা দোকান · যুক্ত হতে চায় আর চাহিদা আছে এমন দোকান আগে`, `${fmtNum(rows.length)} shops · those wanting to connect and with demand first`)}
                    {' · '}{L('দোকান নিজের সেটিং থেকে ঠিক করে নতুন সাপ্লায়ারের খোঁজায় আসবে কিনা, বিক্রির মাত্রা দেখাবে কিনা আর কে মেসেজ দিতে পারবে', 'Each shop decides in its settings whether new suppliers can find it, whether it shows sales level, and who can message it')}
                </p>

                {!rows.length && (
                    <Card className="space-y-3 p-4">
                        <div className="flex items-center gap-2 font-semibold">
                            <Store className="h-5 w-5 shrink-0 text-slate-400" /> {q.trim() ? L(`“${q.trim()}” — কোনো দোকান পাওয়া যায়নি`, `“${q.trim()}” — no shop found`) : med ? L(`এই শর্তে কেউ ${med.brand} চায় না`, `No one wants ${med.brand} with these filters`) : L('এই শর্তে কোনো দোকান নেই', 'No shop with these filters')}
                        </div>
                        {tries[0] && (
                            <button type="button" onClick={tries[0].apply} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 text-left text-sm text-amber-900 ring-1 ring-amber-200">
                                <span>
                                    {L(`“${tries[0].label}” বাদ দিলে `, `Without “${tries[0].label}”: `)}<b>{L(`${fmtNum(tries[0].n)}টা দোকান`, `${fmtNum(tries[0].n)} shops`)}</b>
                                </span>
                                <span className="shrink-0 font-semibold">{L('বাদ দিন', 'Remove')}</span>
                            </button>
                        )}
                        {q.trim() && searchMeds(master, q).length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-sm">
                                <span className="text-xs text-muted">{L('ওষুধ খুঁজছেন?', 'Looking for a medicine?')}</span>
                                {searchMeds(master, q)
                                    .slice(0, 3)
                                    .map((m) => (
                                        <button key={m.id} type="button" onClick={() => pickMed(m)} className="min-h-9 rounded-full bg-white px-3 ring-1 ring-line hover:bg-slate-50">
                                            {m.brand}
                                        </button>
                                    ))}
                            </div>
                        )}
                        <p className="text-xs text-muted">{L('যে দোকান অ্যাপে নেই, তাকে “ফার্মেসি” পাতা থেকে খাতায় যোগ করে দাওয়াত দিন — বাকির হিসাব তখনই চলবে।', 'For a shop not on the app, add it to your book from the “Pharmacies” page and invite it — the due account works right away.')}</p>
                        <Button variant="outline" onClick={() => nav('/supplier/pharmacies')}>
                            <UserPlus className="h-4 w-4" /> {L('খাতায় দোকান যোগ করুন', 'Add shop to book')}
                        </Button>
                    </Card>
                )}

                <div className="grid gap-2 md:grid-cols-2">
                    {pg.data.map((p) => (
                        <ShopCard
                            key={p.id}
                            p={p}
                            medId={medId}
                            kin={kinOf(p)}
                            // the shop's own profile answers: phone for (new / my) suppliers, its services
                            phoneShown={seen(st, 'pharmacy', pharmacyKey(p.id), 'phone', p.rel === 'customer' ? 'mySupplier' : 'supplier')}
                            services={servicesOf(st, pharmacyKey(p.id), pharmacyAutoServices(st, p))}
                            medicineById={medicineById}
                            checked={picked.includes(p.id)}
                            onCheck={() => toggle(p.id)}
                            onMessage={() => message(p)}
                            onOffer={() => setOfferFor([p.id])}
                            onAsk={() => ask([p.id])}
                            onVisit={() => visit([p.id])}
                            onJoin={() => nav('/supplier/pharmacies?tab=join')}
                        />
                    ))}
                    <DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} loadMore={pg.loadMore} />
                </div>
            </div>

            {picked.length > 0 && (
                <div className="fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-3xl flex-wrap items-center gap-2 rounded-2xl bg-ink px-4 py-3 text-white shadow-lg lg:bottom-4">
                    <span className="mr-auto text-sm">{L(`${fmtNum(picked.length)}টা দোকান বাছা`, `${fmtNum(picked.length)} shops picked`)}</span>
                    <Button size="sm" variant="ghost" className="text-white" onClick={() => setPicked([])}>
                        {L('বাদ', 'Clear')}
                    </Button>
                    <Button size="sm" variant="soft" onClick={() => visit(picked)}>
                        <CalendarPlus className="h-4 w-4" /> {L('কাল ভিজিট', 'Visit tomorrow')}
                    </Button>
                    <Button size="sm" variant="soft" onClick={() => ask(picked)}>
                        <Link2 className="h-4 w-4" /> {L('যুক্ত হতে বলুন', 'Ask to connect')}
                    </Button>
                    <Button size="sm" onClick={() => setOfferFor(picked)}>
                        <Tag className="h-4 w-4" /> {L('অফার পাঠান', 'Send offer')}
                    </Button>
                </div>
            )}

            <Modal open={!!offerFor} onClose={() => setOfferFor(null)} title={offerFor ? L(`অফার পাঠান — ${fmtNum(offerFor.length)}টা দোকান`, `Send offer — ${fmtNum(offerFor.length)} shops`) : ''}>
                {offerFor && (
                    <OfferForm
                        catalog={sup_catalog}
                        medicineById={medicineById}
                        defaultMed={medId}
                        onSend={(deal) => {
                            const outletIds = sup_outletsFor(offerFor);
                            sup_pushDeal({ ...deal, audience: 'market', outletIds });
                            setOfferFor(null);
                            setPicked([]);
                        }}
                        onCancel={() => setOfferFor(null)}
                        notify={notify}
                    />
                )}
            </Modal>
        </div>
    );
}

function ShopCard({ p, medId, kin, phoneShown = true, services = [], medicineById, checked, onCheck, onMessage, onOffer, onAsk, onVisit, onJoin }) {
    const lvl = medId ? levelOf(p, medId) : null;
    const want = medId ? p.demand.flatMap((r) => r.lines.filter((l) => l.medicineId === medId)) : [];
    const lines = p.demand.flatMap((r) => r.lines).slice(0, 3);
    const { L } = useStore();
    return (
        <Card className={cx('space-y-2.5 p-3.5', p.rel === 'wants' && 'ring-2 ring-violet-300')}>
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        {p.name} <Badge tone={REL[p.rel].tone}>{L(REL[p.rel].label, REL[p.rel].en)}</Badge>
                    </div>
                    <div className="text-xs text-muted">
                        {p.area} · {sizeTx(p.size)} · {L('বেশি নেয়: ', 'Buys most: ')}{p.companies.join(', ')}
                    </div>
                </div>
                <label className="flex shrink-0 items-center gap-1 text-xs text-muted">
                    <input type="checkbox" className="h-4 w-4" checked={checked} onChange={onCheck} /> {L('বাছুন', 'Pick')}
                </label>
            </div>

            {medId ? (
                <div className="flex flex-wrap gap-1.5 text-xs">
                    {want.length > 0 && <Badge tone="violet">{L('এখন চাইছে: ', 'Wants now: ')}{want.map((l) => fmtQty(l.qty, l.unit)).join(', ')}</Badge>}
                    {lvl ? <Badge tone={LEVEL_TONE[lvl]}>{L('বিক্রি: ', 'Sales: ')}{levelTx(lvl)}</Badge> : (p.sharing === 'none' || p.levelOff) && <Badge>{L('দোকান বিক্রির তথ্য দেখায় না', 'Shop hides its sales')}</Badge>}
                    {/* another company's brand of the same medicine sells here — the chance to offer yours */}
                    {kin && <Badge tone={LEVEL_TONE[kin.level]}>{L('এখানে চলে: ', 'Sells here: ')}{kin.med.brand} ({kin.med.company}) · {levelTx(kin.level)}</Badge>}
                </div>
            ) : lines.length > 0 ? (
                <p className="text-xs text-violet-800">
                    {L('এখন চাইছে: ', 'Wants now: ')}{lines.map((l) => `${medicineById(l.medicineId)?.brand || '—'} ${fmtQty(l.qty, l.unit)}`).join(', ')}
                </p>
            ) : null}
            {services.length > 0 && <p className="text-xs text-muted">{L('সার্ভিস: ', 'Services: ')}{services.slice(0, 4).join(' · ')}</p>}
            {p.join?.note && <p className="rounded-lg bg-violet-50 px-2.5 py-1.5 text-xs text-violet-900">“{p.join.note}”</p>}
            {p.row?.nextVisit && <p className="text-xs text-muted">{L('ভিজিটের লিস্টে: ', 'On visit list: ')}{digits(new Date(p.row.nextVisit).toLocaleDateString(L('bn-BD', 'en-GB'), { day: 'numeric', month: 'short' }))}</p>}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {phoneShown ? (
                    <a href={`tel:${p.phone}`} className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                        <Phone className="h-4 w-4" /> {L('ফোন', 'Call')}
                    </a>
                ) : (
                    // the shop hides its number from suppliers (its profile) → message instead
                    <span className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl text-xs text-muted ring-1 ring-dashed ring-line" title={L('দোকান ফোন নম্বর দেখায় না', 'Shop hides its phone number')}>
                        <Phone className="h-4 w-4" /> {L('নম্বর নেই', 'No number')}
                    </span>
                )}
                <Button size="sm" variant="outline" className={cx('min-h-10', p.msgLocked && 'text-muted')} onClick={onMessage} title={p.msgLocked ? L('দোকান শুধু যুক্ত সাপ্লায়ারের মেসেজ নেয়', 'Shop takes messages only from connected suppliers') : undefined}>
                    {p.msgLocked ? <Lock className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />} {L('মেসেজ', 'Message')}
                </Button>
                <Button size="sm" variant="outline" className="min-h-10" onClick={onOffer}>
                    <Tag className="h-4 w-4" /> {L('অফার', 'Offer')}
                </Button>
                {p.rel === 'wants' ? (
                    <Button size="sm" className="min-h-10" onClick={onJoin}>
                        <UserPlus className="h-4 w-4" /> {L('রাজি / না', 'Yes / No')}
                    </Button>
                ) : p.rel === 'customer' || p.rel === 'asked' ? (
                    <Button size="sm" variant="outline" className="min-h-10" onClick={onVisit}>
                        <CalendarPlus className="h-4 w-4" /> {L('কাল ভিজিট', 'Visit tomorrow')}
                    </Button>
                ) : (
                    <Button size="sm" className="min-h-10" onClick={onAsk}>
                        <Link2 className="h-4 w-4" /> {L('যুক্ত হতে বলুন', 'Ask to connect')}
                    </Button>
                )}
            </div>
        </Card>
    );
}

/** One offer to the picked shops (same deal record as Hot deals, audience 'market'). */
function OfferForm({ catalog, medicineById, defaultMed, onSend, onCancel, notify }) {
    const first = catalog.find((c) => c.medicineId === defaultMed && c.available) || catalog.find((c) => c.available);
    const [f, setF] = useState({ medicineId: first?.medicineId, kind: 'scheme', buyQty: 10, freeQty: 1, discountPct: 5, days: 7 });
    const set = (p) => setF((x) => ({ ...x, ...p }));
    const { L } = useStore();
    const m = medicineById(Number(f.medicineId));
    const unit = catalog.find((c) => c.medicineId === Number(f.medicineId))?.unit || 'Box';
    const title = m ? (f.kind === 'scheme' ? `${m.brand} — ${fmtQty(Number(f.buyQty) || 0, unit)}-এ ${fmtQty(Number(f.freeQty) || 0, unit)} ফ্রি` : `${m.brand} — ${digits(f.discountPct)}% ছাড়`) : '';
    return (
        <div className="space-y-3 text-sm">
            {defaultMed && !catalog.some((c) => c.medicineId === defaultMed) && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{L('এই ওষুধ আপনার ক্যাটালগে নেই — ক্যাটালগের অন্য ওষুধে অফার দিতে পারেন।', 'This medicine is not in your catalog — you can offer another catalog medicine.')}</p>}
            <Field label={L('ওষুধ (আপনার ক্যাটালগ)', 'Medicine (your catalog)')}>
                <Select value={f.medicineId} onChange={(e) => set({ medicineId: Number(e.target.value) })}>
                    {catalog
                        .filter((c) => c.available)
                        .map((c) => (
                            <option key={c.medicineId} value={c.medicineId}>
                                {medicineById(c.medicineId)?.brand}
                            </option>
                        ))}
                </Select>
            </Field>
            <Field label={L('ধরন', 'Type')}>
                <Select value={f.kind} onChange={(e) => set({ kind: e.target.value })}>
                    <option value="scheme">{L('স্কিম — কিনলে ফ্রি', 'Scheme — buy and get free')}</option>
                    <option value="discount">{L('ছাড় %', 'Discount %')}</option>
                </Select>
            </Field>
            {f.kind === 'scheme' ? (
                <div className="grid grid-cols-2 gap-2">
                    <Field label={L(`কিনলে (${unit})`, `Buy (${unit})`)}>
                        <Input inputMode="numeric" value={f.buyQty} onChange={(e) => set({ buyQty: e.target.value.replace(/\D/g, '') })} />
                    </Field>
                    <Field label={L(`ফ্রি (${unit})`, `Free (${unit})`)}>
                        <Input inputMode="numeric" value={f.freeQty} onChange={(e) => set({ freeQty: e.target.value.replace(/\D/g, '') })} />
                    </Field>
                </div>
            ) : (
                <Field label={L('ছাড় %', 'Discount %')}>
                    <Input inputMode="numeric" value={f.discountPct} onChange={(e) => set({ discountPct: e.target.value.replace(/[^\d.]/g, '') })} />
                </Field>
            )}
            <Field label={L('কত দিন চলবে', 'Runs for days')}>
                <Input inputMode="numeric" value={f.days} onChange={(e) => set({ days: e.target.value.replace(/\D/g, '') })} />
            </Field>
            {title && <p className="rounded-lg bg-slate-50 p-2 text-xs">{L('দোকান দেখবে: ', 'Shop will see: ')}“{title}”</p>}
            <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={onCancel}>
                    {L('বাতিল', 'Cancel')}
                </Button>
                <Button
                    className="flex-[2]"
                    onClick={() => {
                        if (!m) return notify(L('ওষুধ বাছুন', 'Pick a medicine'), 'error');
                        onSend({ title, medicineId: Number(f.medicineId), kind: f.kind, buyQty: Number(f.buyQty) || 0, freeQty: Number(f.freeQty) || 0, discountPct: Number(f.discountPct) || 0, unit, validTill: daysFromNow(Number(f.days) || 7) });
                    }}
                >
                    <Send className="h-4 w-4" /> {L('পাঠান', 'Send')}
                </Button>
            </div>
        </div>
    );
}
