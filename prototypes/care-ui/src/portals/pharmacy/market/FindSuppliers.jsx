// "সাপ্লায়ার খুঁজুন" — the pharmacy finds suppliers without going around the market. ONE search box (no tabs):
//   type a supplier / company / area → the supplier list filters; pick a MEDICINE → who has it, at what trade rate,
//   % off MRP, offer, delivery, credit (2+ medicines → the whole list). Nothing found → suggestions: a filter to drop,
//   other brands of the same generic, nearby suppliers, or ask the AI. Filters: delivers to my area, same-day, gives credit, verified, company, area. Sort: price /
//   nearest / rating. Compare up to 3. Each result: call · message · ask price (a request only to that supplier) ·
//   connect. Prices follow each supplier's own choice (all / connected only / on request).

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck, MessageSquare, Phone, Send, Star, Truck, Plug, Check, Search, Scale, Sparkles, X } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Card, Drawer, Field, Input, Modal, PageHeader } from '../../../ui/kit';
import SmartSearch, { AiHelpButton, itemOf, supplierMatches } from './SmartSearch';
import AiChat from './AiChat';
import BasketResults, { basketOf } from './BasketResults';
import { BLANK_FILTERS, FilterBar, FilterPanel, loosenOne, passSupplier } from './Filters';
import { masterOf } from '../../../lib/master';
import { exactMed, searchMeds } from '../../../lib/search';
import { cx, fmtNum, fmtTime, taka } from '../../../lib/format';
import { catalogOf, marketSuppliers, pricesVisible, quotesFor, shopArea, similarSuppliers, unitBn } from './marketData';
import { MarketPrivacyButton } from './MarketPrivacy';
import { accessOf } from '../../../mock/slices/session';
const PRICE_NOTE = { connected: 'দাম শুধু যুক্ত ফার্মেসি দেখে', request: 'দাম চাইলে জানায়' };

export default function FindSuppliers() {
    const st = useStore();
    const { stk_requestConnect, stk_cancelConnect, stk_acceptConnect, stk_declineConnect, sendSupplierRequest, notify } = st;
    const canPrivacy = ['owner', 'co_owner', 'general_manager', 'branch_manager', 'manager'].includes(accessOf(st).role);
    const [connectTo, setConnectTo] = useState(null); // supplier for the "যুক্ত হোন" sheet
    const [items, setItems] = useState([]); // [{ medicineId, qty, unit }] — 1 = one medicine, 2+ = a list
    const [q, setQ] = useState('');
    const [f, setF] = useState(BLANK_FILTERS);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [sort, setSort] = useState('near');
    const [cmp, setCmp] = useState([]); // supplier ids to compare (max 3)
    const [cmpOpen, setCmpOpen] = useState(false);
    const nav = useNavigate();
    // "মেসেজ" → the ONE inbox: connected supplier = its trade thread; not yet = first-contact thread that moves into
    // the trade thread on connect. The medicine / list being looked at goes along as a "কিসের কথা" card.
    const openChat = (s) => {
        const about = listMode ? `লিস্টের দাম: ${listText()}` : med ? `${med.brand} — দাম জানতে` : '';
        const q = about ? `&about=${encodeURIComponent(about)}&to=${encodeURIComponent('/pharmacy/find-suppliers')}` : '';
        if (s.connected && s.mine) return nav(`/pharmacy/messages?t=tc:${s.mine.id}`);
        st.ib_open(`mk:${s.id}`);
        nav(`/pharmacy/messages?t=mk:${s.id}${q}`);
    };
    const [ask, setAsk] = useState(null); // { s, qty } (one medicine) or { s, list: true }
    const [catOf, setCatOf] = useState(null);
    const [aiOpen, setAiOpen] = useState(null); // null = closed · { text } = open (text: what was typed in the box)
    const [byAi, setByAi] = useState(false);
    const area = shopArea(st);
    const all = useMemo(() => marketSuppliers(st), [st.stk_platformSuppliers, st.stk_connectRequests, st.suppliers]); // eslint-disable-line react-hooks/exhaustive-deps
    const companies = [...new Set(all.flatMap((s) => s.companies))].sort();
    const services = [...new Set(all.flatMap((s) => s.services || []))].sort();
    const areas = [...new Set(all.flatMap((s) => s.deliversTo))].sort();
    const master = masterOf(st);
    const med = items.length === 1 ? master.find((m) => m.id === items[0].medicineId) : null;
    const listMode = items.length > 1;
    const mode = items.length ? 'med' : 'sup'; // what the results show — decided by what was searched, not a tab
    useEffect(() => setSort(mode === 'med' ? 'price' : 'near'), [mode]);
    const near = (s) => (s.deliversTo.includes(area) ? 0 : 1) + (s.area === area ? -0.5 : 0);

    const quotes = useMemo(() => (med ? quotesFor(st, med) : []), [med, st.stk_platformSuppliers, st.stk_connectRequests]); // eslint-disable-line react-hooks/exhaustive-deps
    const medRows = quotes
        .filter((x) => passSupplier(x.supplier, f, area, x))
        .sort((a, b) => (sort === 'price' ? (pricesVisible(a.supplier) ? a.effective : 1e9) - (pricesVisible(b.supplier) ? b.effective : 1e9) : sort === 'near' ? near(a.supplier) - near(b.supplier) : b.supplier.rating - a.supplier.rating));
    const supCount = (ff) => supplierMatches(all.filter((s) => passSupplier(s, ff, area)), q).length;
    const supRows = supplierMatches(all.filter((s) => passSupplier(s, f, area)), q).sort((a, b) => (sort === 'rating' ? b.rating - a.rating : near(a) - near(b)));
    // Typed a medicine's exact name ("Napa 500") and no supplier is called that → show its prices without a tap
    // (a short pause first, so typing is never interrupted). Anything less sure stays a suggestion to tap.
    const typedMed = !items.length && q.trim() && !supplierMatches(all, q).length ? exactMed(master, q) : null;
    useEffect(() => {
        if (!typedMed) return undefined;
        const t = setTimeout(() => (setQ(''), setItems([itemOf(typedMed)])), 700);
        return () => clearTimeout(t);
    }, [typedMed?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const medCount = (ff) => quotes.filter((x) => passSupplier(x.supplier, ff, area, x)).length;
    // the same medicine under other brands (same generic + strength) that someone supplies
    const sameGeneric = med && !quotes.length ? master.filter((m) => m.id !== med.id && m.generic && m.generic === med.generic && (!med.strength || m.strength === med.strength) && quotesFor(st, m).length).slice(0, 4) : [];
    const count = mode === 'sup' ? supRows.length : listMode ? basketOf(st, items, f, area).rows.length : medRows.length;
    const toggleCmp = (id) => setCmp((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 3 ? (notify('একসাথে ৩টা পর্যন্ত তুলনা করা যায়', 'info'), c) : [...c, id]));
    const listText = () => items.map((it) => `${master.find((m) => m.id === it.medicineId)?.brand} ${it.qty} ${unitBn(it.unit)}`).join(', ');
    const card = (s, body, extra = {}) => (
        <SupplierCard
            key={s.id}
            s={s}
            area={area}
            {...extra}
            onChat={() => openChat(s)}
            onConnect={() => setConnectTo(s)}
            onCancel={() => stk_cancelConnect(s.requestId)}
            onDemoAccept={() => stk_acceptConnect(s.requestId, { creditDays: s.credit || 7 })}
            onDemoDecline={() => stk_declineConnect(s.requestId, 'আপনার এলাকায় এখন দিই না')}
            similar={s.declined ? similarSuppliers(st, s.id) : []}
            onSimilar={(x) => setCatOf(x)}
        >
            {body}
        </SupplierCard>
    );

    return (
        <div className="mx-auto max-w-5xl">
            <PageHeader title="সাপ্লায়ার খুঁজুন" en="Find suppliers" subtitle={`বাজারে না ঘুরে — কে কোন ওষুধ কত দামে দেয়, এখান থেকেই দেখুন, কথা বলুন, অর্ডার করুন · আপনার এলাকা: ${area}`} actions={
                    <span className="flex gap-2">
                        {canPrivacy && <MarketPrivacyButton />}
                        <AiHelpButton onAi={() => setAiOpen({ text: '' })} />
                    </span>
                }
            />
            <div className="space-y-3">
                <SmartSearch items={items} onItems={(next) => (setItems(next), setCmp([]))} q={q} onQ={setQ} suppliers={all} onSupplier={setCatOf} onAi={(text) => setAiOpen({ text: text || '' })} />
                <FilterBar f={f} setF={setF} area={area} open={filtersOpen} setOpen={setFiltersOpen} sort={sort} setSort={setSort} sortOptions={[...(mode === 'med' ? [['price', 'কম দাম আগে']] : []), ['near', 'কাছের আগে'], ['rating', 'রেটিং ভালো আগে']]} />

                {byAi && (mode === 'sup' || items.length > 0) && (
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-violet-800">
                        <Sparkles className="h-3.5 w-3.5" /> {mode === 'sup' ? 'AI ফিল্টার সাজিয়েছে' : 'AI লিস্ট আর ফিল্টার সাজিয়েছে'} — উপরের চিপ / ফিল্টার বদলাতে পারেন
                        <button type="button" className="font-semibold underline" onClick={() => setAiOpen({ text: '' })}>
                            AI-র সাথে আবার কথা বলুন
                        </button>
                    </p>
                )}
                {mode === 'med' && med && (
                    <>
                        <p className="text-sm text-muted">
                            <b className="text-ink">{med.brand}</b> {med.strength} · {med.company} · MRP {taka(quotes[0]?.mrpUnit || 0)}/{unitBn(quotes[0]?.unit || 'Box')} — {fmtNum(medRows.length)} জন সাপ্লায়ার · আরও ওষুধ যোগ করলে পুরো লিস্ট ধরে খুঁজবে
                        </p>
                        {!medRows.length && (
                            <NotFound
                                title={quotes.length ? 'এই শর্তে কেউ এটা দেয় না' : `${med.brand} এখনো কোনো সাপ্লায়ারের লিস্টে নেই`}
                                loosen={quotes.length ? loosenOne(f, area, medCount) : null}
                                onLoosen={(patch) => setF({ ...f, ...patch })}
                                meds={sameGeneric}
                                medsLabel="একই ওষুধ, অন্য ব্র্যান্ড — এগুলো পাওয়া যায়:"
                                onMed={(m) => setItems([itemOf(m, items[0].qty)])}
                                onAi={() => setAiOpen({ text: '' })}
                            />
                        )}
                        <div className="grid gap-2 md:grid-cols-2">
                            {medRows.map((x, i) =>
                                card(
                                    x.supplier,
                                    pricesVisible(x.supplier) ? (
                                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                                            <span className="text-xl font-bold tabular-nums">{taka(x.rate)}</span>
                                            <span className="text-xs text-muted">/{unitBn(x.unit)}</span>
                                            <Badge tone="green">MRP থেকে {fmtNum(x.disc, { decimals: 1 })}% কম</Badge>
                                            {x.offer && <Badge tone="violet">{x.offer.text} — আসলে {taka(x.effective)}</Badge>}
                                        </div>
                                    ) : (
                                        <p className="text-sm text-muted">{PRICE_NOTE[x.supplier.prices]} — “দাম চান” বা “যুক্ত হোন”</p>
                                    ),
                                    { best: i === 0 && sort === 'price' && pricesVisible(x.supplier), checked: cmp.includes(x.supplier.id), onCompare: () => toggleCmp(x.supplier.id), onAsk: () => setAsk({ s: x.supplier, qty: String(items[0].qty || 10) }) },
                                ),
                            )}
                        </div>
                    </>
                )}
                {mode === 'med' && listMode && <BasketResults items={items} f={f} area={area} renderCard={(r, body) => card(r.s, body, { onAsk: () => setAsk({ s: r.s, list: true }), askLabel: 'পুরো লিস্টের দাম চান' })} />}
                {mode === 'sup' && (
                    <>
                        {supRows.length > 0 && (
                            <p className="text-sm text-muted">
                                {q.trim() ? `“${q.trim()}” — ${fmtNum(supRows.length)} জন সাপ্লায়ার` : `${fmtNum(supRows.length)} জন সাপ্লায়ার`} · ওষুধের নাম লিখে বাছলে তাদের দাম পাশাপাশি দেখাবে
                            </p>
                        )}
                        {!supRows.length && (
                            <NotFound
                                title={
                                    typedMed
                                        ? `${typedMed.brand} — কে কত দামে দেয়, দেখাচ্ছি…`
                                        : q.trim() && searchMeds(master, q).length
                                          ? `“${q.trim()}” নামে সাপ্লায়ার নেই — ওষুধ হলে নিচে বাছুন`
                                          : q.trim()
                                            ? `“${q.trim()}” — কোনো সাপ্লায়ার পাওয়া যায়নি`
                                            : 'এই ফিল্টারে কোনো সাপ্লায়ার নেই'
                                }
                                loosen={loosenOne(f, area, supCount)}
                                onLoosen={(patch) => setF({ ...f, ...patch })}
                                meds={q.trim() ? searchMeds(master, q).slice(0, 4) : []}
                                medsLabel="ওষুধ খুঁজছেন? বাছলে যারা দেয় তাদের দাম দেখাবে:"
                                onMed={(m) => (setQ(''), setItems([itemOf(m)]))}
                                similar={all.filter((s) => passSupplier(s, f, area)).sort((a, b) => near(a) - near(b)).slice(0, 3)}
                                onSimilar={(s) => setCatOf(s)}
                                onAi={() => setAiOpen({ text: q.trim() })}
                            />
                        )}
                        <div className="grid gap-2 md:grid-cols-2">
                            {supRows.map((s) =>
                                card(
                                    s,
                                    <button type="button" onClick={() => setCatOf(s)} className="text-sm font-medium text-brand-700">
                                        {fmtNum(catalogOf(st, s).length)}টা ওষুধ · দামের লিস্ট দেখুন →
                                    </button>,
                                ),
                            )}
                        </div>
                    </>
                )}
            </div>

            {cmp.length > 0 && mode === 'med' && med && (
                <div className="sticky bottom-20 z-20 mt-3 flex items-center justify-between gap-2 rounded-2xl bg-ink px-4 py-3 text-white shadow-lg lg:bottom-4">
                    <span className="text-sm">{fmtNum(cmp.length)}টা সাপ্লায়ার বাছা হয়েছে</span>
                    <span className="flex gap-2">
                        <Button size="sm" variant="ghost" className="text-white" onClick={() => setCmp([])}>
                            বাদ দিন
                        </Button>
                        <Button size="sm" disabled={cmp.length < 2} onClick={() => setCmpOpen(true)}>
                            <Scale className="h-4 w-4" /> তুলনা করুন
                        </Button>
                    </span>
                </div>
            )}

            <AiChat
                open={!!aiOpen}
                firstText={aiOpen?.text}
                onClose={() => setAiOpen(null)}
                items={items}
                f={f}
                area={area}
                areas={areas}
                companies={companies}
                onApply={(l, ff) => {
                    // medicines → compare their prices; only conditions → the supplier list with those filters
                    setQ('');
                    setItems(l);
                    setF(ff);
                    setCmp([]);
                    setByAi(true);
                }}
            />
            <FilterPanel open={filtersOpen} onClose={() => setFiltersOpen(false)} f={f} setF={setF} area={area} areas={areas} companies={companies} services={services} count={count} />
            <Modal open={cmpOpen} onClose={() => setCmpOpen(false)} title={`তুলনা — ${med?.brand || ''}`}>
                {cmpOpen && <Compare rows={quotes.filter((x) => cmp.includes(x.supplier.id))} area={area} />}
            </Modal>
            <Drawer open={!!catOf} onClose={() => setCatOf(null)} title={catOf ? `দামের লিস্ট — ${catOf.name}` : ''} wide>
                {catOf && <PriceList s={catOf} onPick={(m) => (setCatOf(null), setQ(''), setItems([{ medicineId: m.id, qty: 1, unit: m.pack?.[0]?.unit || 'Box' }]))} />}
            </Drawer>
            <Modal open={!!connectTo} onClose={() => setConnectTo(null)} title={connectTo ? `${connectTo.name}-এর সাথে যুক্ত হোন` : ''}>
                {connectTo && <ConnectSheet s={connectTo} onSend={(note) => (stk_requestConnect(connectTo.id, note), setConnectTo(null))} />}
            </Modal>
            <Modal open={!!ask} onClose={() => setAsk(null)} title={ask?.list ? 'পুরো লিস্টের দাম চান' : 'দাম চান'}>
                {ask && (
                    <div className="space-y-3 text-sm">
                        {ask.list ? (
                            <p>
                                <b>{ask.s.name}</b>-এর কাছে {fmtNum(items.length)}টা ওষুধের দাম একসাথে চাওয়া হবে: {listText()}। উত্তর আসবে অর্ডার দিন → “দরদাম চলছে”-তে।
                            </p>
                        ) : (
                            <>
                                <p>
                                    <b>{ask.s.name}</b>-এর কাছে <b>{med?.brand}</b>-এর দাম চাওয়া হবে — উত্তর আসবে অর্ডার দিন → “দরদাম চলছে”-তে।
                                </p>
                                <Field label={`কত ${unitBn(med?.pack?.[0]?.unit || 'Box')} লাগবে`}>
                                    <Input autoFocus inputMode="numeric" value={ask.qty} onChange={(e) => setAsk({ ...ask, qty: e.target.value.replace(/\D/g, '') })} />
                                </Field>
                            </>
                        )}
                        <Button
                            className="w-full"
                            disabled={!ask.list && !(Number(ask.qty) > 0)}
                            onClick={() => {
                                const lines = ask.list ? items.map((it) => ({ ...it })) : [{ medicineId: med.id, qty: Number(ask.qty), unit: med.pack?.[0]?.unit || 'Box' }];
                                sendSupplierRequest({ lines, visibility: 'selected', supplierIds: [], platformIds: [ask.s.id], urgent: false, note: 'সাপ্লায়ার খুঁজুন থেকে' });
                                setAsk(null);
                            }}
                        >
                            <Send className="h-4 w-4" /> দাম চান
                        </Button>
                    </div>
                )}
            </Modal>
        </div>
    );
}

/**
 * Nothing found → never a dead end: the one filter to drop (with how many come back), the medicine the text might be
 * (or other brands of the same generic), nearby suppliers, and "AI-কে বলুন".
 */
function NotFound({ title, loosen, onLoosen, meds = [], medsLabel, onMed, similar = [], onSimilar, onAi }) {
    const chip = 'inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 text-sm ring-1 ring-line hover:bg-slate-50';
    return (
        <Card className="space-y-3 p-4">
            <div className="flex items-center gap-2 font-semibold">
                <Truck className="h-5 w-5 shrink-0 text-slate-400" /> {title}
            </div>
            {loosen && (
                <button type="button" onClick={() => onLoosen(loosen.patch)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 text-left text-sm text-amber-900 ring-1 ring-amber-200">
                    <span>
                        “{loosen.label}” বাদ দিলে <b>{fmtNum(loosen.n)} জন</b> পাওয়া যায়
                    </span>
                    <span className="shrink-0 font-semibold">বাদ দিন</span>
                </button>
            )}
            {meds.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-xs text-muted">{medsLabel}</p>
                    <div className="flex flex-wrap gap-1.5">
                        {meds.map((m) => (
                            <button key={m.id} type="button" onClick={() => onMed(m)} className={chip}>
                                <b className="font-medium">{m.brand}</b> <span className="text-xs text-muted">{[m.strength, m.company].filter(Boolean).join(' · ')}</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {similar.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-xs text-muted">কাছাকাছি সাপ্লায়ার — দামের লিস্ট দেখুন:</p>
                    <div className="flex flex-wrap gap-1.5">
                        {similar.map((s) => (
                            <button key={s.id} type="button" onClick={() => onSimilar(s)} className={chip}>
                                {s.name} <span className="text-xs text-muted">{s.area}</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <AiHelpButton onAi={onAi} />
        </Card>
    );
}

/** "যুক্ত হোন" → what connecting gives + a short note to the supplier. */
function ConnectSheet({ s, onSend }) {
    const [note, setNote] = useState('');
    return (
        <div className="space-y-3 text-sm">
            <ul className="space-y-1.5">
                <li>✓ সব দাম দেখবেন — যে দাম শুধু যুক্ত দোকান দেখে, সেটাও</li>
                <li>✓ সরাসরি চাহিদা আর অর্ডার পাঠাবেন, অফার আগে পাবেন</li>
                <li>✓ বাকি আর পেমেন্টের হিসাব দুই দিকে নিজে থেকে মিলবে</li>
                {s.mine && <li>✓ আপনার খাতার আগের বাকি আর কেনার ইতিহাস একই খাতায় থাকবে</li>}
            </ul>
            <p className="text-xs text-muted">বাকির সীমা আর কত দিনের বাকি — সাপ্লায়ার রাজি হওয়ার সময় ঠিক করবেন, আপনি দেখে নেবেন।</p>
            <Field label="সাপ্লায়ারকে কিছু বলবেন? (ঐচ্ছিক)">
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন: Square-এর মাল নিয়মিত লাগবে, বাকিতে দেবেন?" />
            </Field>
            <Button className="w-full" onClick={() => onSend(note)}>
                <Send className="h-4 w-4" /> অনুরোধ পাঠান
            </Button>
        </div>
    );
}

function SupplierCard({ s, area, best, checked, onCompare, onChat, onConnect, onCancel, onDemoAccept, onDemoDecline, similar = [], onSimilar, onAsk, askLabel = 'দাম চান', children }) {
    return (
        <Card className={cx('space-y-2.5 p-3.5', best && 'ring-2 ring-emerald-400')}>
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        {s.name} {s.verified && <BadgeCheck className="h-4 w-4 text-sky-600" aria-label="যাচাই করা" />}
                        {best && <Badge tone="green">সবচেয়ে কম দাম</Badge>}
                    </div>
                    <div className="text-xs text-muted">
                        {s.rating ? (
                            <>
                                <Star className="mr-0.5 inline h-3 w-3 fill-amber-400 text-amber-400" />
                                {fmtNum(s.rating, { decimals: 1 })} ·{' '}
                            </>
                        ) : (
                            <span className="font-medium text-brand-700">নতুন · </span>
                        )}
                        {s.area} · {s.companies.join(', ')}
                    </div>
                </div>
                {onCompare && (
                    <label className="flex shrink-0 items-center gap-1 text-xs text-muted">
                        <input type="checkbox" className="h-4 w-4" checked={!!checked} onChange={onCompare} /> তুলনা
                    </label>
                )}
            </div>
            {children}
            <div className="flex flex-wrap gap-1.5 text-xs">
                <Badge tone={s.deliversTo.includes(area) ? 'green' : 'slate'}>
                    <Truck className="h-3 w-3" /> {s.deliversTo.includes(area) ? `${area}-এ দেয়` : `${area}-এ দেয় না`}
                </Badge>
                {s.sameDay && <Badge tone="blue">আজই ডেলিভারি</Badge>}
                <Badge>সর্বনিম্ন অর্ডার {taka(s.minOrder)}</Badge>
                <Badge tone={s.credit ? 'amber' : 'slate'}>{s.credit ? `বাকি ${fmtNum(s.credit)} দিন` : 'শুধু নগদ'}</Badge>
            </div>
            {/* the supplier's own picks (its profile); same-day / credit already show as badges above */}
            {(s.services || []).filter((x) => x !== 'একই দিনে ডেলিভারি' && !x.startsWith('বাকিতে দেয়')).length > 0 && (
                <p className="text-xs text-muted">
                    সার্ভিস: {s.services.filter((x) => x !== 'একই দিনে ডেলিভারি' && !x.startsWith('বাকিতে দেয়')).join(' · ')}
                </p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {s.phoneShown === false ? (
                    // the supplier hides its number (its profile) → message instead
                    <span className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl text-xs text-muted ring-1 ring-line" title="সাপ্লায়ার ফোন নম্বর দেখায় না">
                        <Phone className="h-4 w-4" /> নম্বর নেই
                    </span>
                ) : (
                <a href={`tel:${s.phone}`} className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                    <Phone className="h-4 w-4" /> ফোন
                </a>
                )}
                <Button size="sm" variant="outline" className="min-h-10" onClick={onChat}>
                    <MessageSquare className="h-4 w-4" /> মেসেজ
                </Button>
                {onAsk ? (
                    <Button size="sm" variant="outline" className="min-h-10" onClick={onAsk}>
                        <Send className="h-4 w-4" /> {askLabel}
                    </Button>
                ) : (
                    <span className="hidden sm:block" />
                )}
                {s.connected ? (
                    <span className="inline-flex min-h-10 items-center justify-center gap-1 rounded-xl bg-emerald-50 text-sm font-medium text-emerald-800">
                        <Check className="h-4 w-4" /> আপনার সাপ্লায়ার
                    </span>
                ) : s.pending ? (
                    <span className="inline-flex min-h-10 items-center justify-center rounded-xl bg-slate-100 text-sm text-muted">অপেক্ষায়</span>
                ) : (
                    <Button size="sm" className="min-h-10" onClick={onConnect}>
                        <Plug className="h-4 w-4" /> {s.mine ? 'অ্যাপে যুক্ত করুন' : 'যুক্ত হোন'}
                    </Button>
                )}
            </div>
            {s.mine && !s.connected && !s.pending && <p className="text-xs text-muted">আপনার খাতায় আছে (হাতে লেখা) — যুক্ত হলে আগের বাকি আর ইতিহাস একই খাতায় থাকবে।</p>}
            {s.pending && (
                <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted">
                    যুক্ত হওয়ার অনুরোধ গেছে — রাজি হলে খবর পাবেন।
                    <button type="button" onClick={onCancel} className="font-medium text-rose-700">
                        ফিরিয়ে নিন
                    </button>
                    <button type="button" onClick={onDemoAccept} className="font-medium text-brand-700">
                        সাপ্লায়ার রাজি (ডেমো)
                    </button>
                    <button type="button" onClick={onDemoDecline} className="font-medium text-slate-600">
                        না বলেছে (ডেমো)
                    </button>
                </p>
            )}
            {s.declined && !s.connected && !s.pending && (
                <div className="space-y-1.5 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
                    <p>
                        যুক্ত হতে রাজি হয়নি{s.declined.reason ? ` — কারণ: “${s.declined.reason}”` : ''}। চাইলে আবার অনুরোধ পাঠাতে পারেন।
                    </p>
                    {similar.length > 0 && (
                        <p className="flex flex-wrap items-center gap-1.5">
                            একই কোম্পানির মাল দেয়:
                            {similar.map((x) => (
                                <button key={x.id} type="button" onClick={() => onSimilar?.(x)} className="min-h-8 rounded-full bg-white px-2.5 font-medium text-ink ring-1 ring-amber-200 hover:bg-amber-100">
                                    {x.name}
                                </button>
                            ))}
                        </p>
                    )}
                </div>
            )}
        </Card>
    );
}

function Compare({ rows, area }) {
    const line = (label, get) => (
        <tr className="border-t border-line">
            <th className="py-2 pr-2 text-left text-xs font-medium text-muted">{label}</th>
            {rows.map((x) => (
                <td key={x.supplier.id} className="py-2 pr-2 text-sm tabular-nums">
                    {get(x)}
                </td>
            ))}
        </tr>
    );
    const cheapest = Math.min(...rows.filter((x) => pricesVisible(x.supplier)).map((x) => x.effective));
    return (
        <div className="overflow-x-auto">
            <table className="w-full">
                <thead>
                    <tr>
                        <th />
                        {rows.map((x) => (
                            <th key={x.supplier.id} className="pb-2 pr-2 text-left text-sm font-semibold">
                                {x.supplier.name}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {line(`দর / ${unitBn(rows[0]?.unit)}`, (x) => (pricesVisible(x.supplier) ? taka(x.rate) : '—'))}
                    {line('MRP থেকে ছাড়', (x) => (pricesVisible(x.supplier) ? `${fmtNum(x.disc, { decimals: 1 })}%` : '—'))}
                    {line('অফার', (x) => x.offer?.text || '—')}
                    {line('ফ্রি ধরে আসল দর', (x) => (pricesVisible(x.supplier) ? <b className={x.effective === cheapest ? 'text-emerald-700' : ''}>{taka(x.effective)}</b> : '—'))}
                    {line('আমার এলাকায় দেয়', (x) => (x.supplier.deliversTo.includes(area) ? 'হ্যাঁ' : 'না'))}
                    {line('আজই ডেলিভারি', (x) => (x.supplier.sameDay ? 'হ্যাঁ' : 'না'))}
                    {line('সর্বনিম্ন অর্ডার', (x) => taka(x.supplier.minOrder))}
                    {line('বাকি', (x) => (x.supplier.credit ? `${fmtNum(x.supplier.credit)} দিন` : 'না'))}
                    {line('রেটিং', (x) => fmtNum(x.supplier.rating, { decimals: 1 }))}
                </tbody>
            </table>
        </div>
    );
}

function PriceList({ s, onPick }) {
    const st = useStore();
    const [q, setQ] = useState('');
    const meds = catalogOf(st, s);
    const rows = (q.trim() ? searchMeds(meds, q) : meds).slice(0, 60);
    return (
        <div className="space-y-3 text-sm">
            {!pricesVisible(s) && <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">{PRICE_NOTE[s.prices]} — দাম দেখতে যুক্ত হোন বা মেসেজ করুন।</p>}
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="এই সাপ্লায়ারের লিস্টে খুঁজুন" aria-label="লিস্টে খুঁজুন" />
            <ul className="divide-y divide-line">
                {rows.map((m) => {
                    const x = quotesFor(st, m).find((y) => y.supplier.id === s.id);
                    return (
                        <li key={m.id}>
                            <button type="button" onClick={() => onPick(m)} className="flex w-full items-center justify-between gap-2 py-2.5 text-left hover:bg-slate-50">
                                <span className="min-w-0">
                                    <span className="block truncate font-medium">{m.brand}</span>
                                    <span className="block truncate text-xs text-muted">{[m.generic, m.strength].filter(Boolean).join(' · ')}</span>
                                </span>
                                <span className="shrink-0 text-right text-xs">
                                    {pricesVisible(s) && x ? (
                                        <>
                                            <b className="text-sm tabular-nums">{taka(x.rate)}</b>/{unitBn(x.unit)}
                                            <span className="block text-emerald-700">{fmtNum(x.disc, { decimals: 1 })}% কম</span>
                                        </>
                                    ) : (
                                        '—'
                                    )}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
