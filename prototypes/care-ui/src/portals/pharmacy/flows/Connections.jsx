// Small cross-portal panels that connect what other portals send to the pharmacy:
//  - PhotoOrders: patient sent a prescription photo → pharmacist builds the cart → patient confirms (patient app).
//  - SupplierMrpFeed: distributor published an MRP change → apply to catalog.
//  - OurLiquidations: our dead-stock listings that nearby pharmacies can see on Stock Network.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, Plus, Trash2, Tag, Megaphone, Send } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Badge, Button, Card, Input, ReviewModal, Select, SectionTitle } from '../../../ui/kit';
import { taka, fmtTime, fmtDate, fmtQty, fmtNum, isToday, lx, unitBase, unitName } from '../../../lib/format';

export function PhotoOrders() {
    const { orders, patients, medicines, net_quotePhotoOrder } = useStore();
    const list = orders.filter((o) => o.pharmacyId === 'shifa' && ['photo_review', 'quote'].includes(o.status));
    const [open, setOpen] = useState(null);
    if (!list.length) return null;
    const pname = (id) => patients.find((p) => p.id === id)?.name ?? lx('রোগী', 'Patient');
    return (
        <Card className="mb-4 border-violet-200 p-4">
            <SectionTitle>
                <span className="flex items-center gap-2"><Camera className="h-5 w-5 text-violet-600" /> {lx('প্রেসক্রিপশনের ছবি থেকে অর্ডার', 'Orders from prescription photos')}</span>
            </SectionTitle>
            <div className="space-y-2">
                {list.map((o) => (
                    <div key={o.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                        <div className="grid h-12 w-10 shrink-0 place-items-center rounded-lg bg-slate-100 text-[10px] text-muted">{lx('প্রেস.', 'Rx')}<br />{lx('ছবি', 'photo')}</div>
                        <div className="min-w-0 flex-1">
                            <div className="font-medium">{o.id} · {pname(o.forPatientId || o.patientId)}</div>
                            <div className="text-xs text-muted">{isToday(o.at) ? fmtTime(o.at) : fmtDate(o.at)} · {o.delivery === 'home' ? lx('হোম ডেলিভারি', 'Home delivery') : lx('দোকানে নেবেন', 'Pick up at shop')}{o.note ? ` · “${o.note}”` : ''}</div>
                        </div>
                        {o.status === 'photo_review' ? (
                            <Button size="sm" onClick={() => setOpen(o)}>{lx('কার্ট বানান', 'Make cart')}</Button>
                        ) : (
                            <Badge tone="violet">{lx('রোগীর কনফার্মের অপেক্ষায়', 'Waiting for patient to confirm')} · {taka(o.total)}</Badge>
                        )}
                    </div>
                ))}
            </div>
            {open && <BuildCart order={open} medicines={medicines} onClose={() => setOpen(null)} onSend={(lines, note) => { net_quotePhotoOrder(open.id, lines, note); setOpen(null); }} />}
        </Card>
    );
}

function BuildCart({ order, medicines, onClose, onSend }) {
    const { stockOf, lang } = useStore();
    const [lines, setLines] = useState([]);
    const [pick, setPick] = useState('');
    const [note, setNote] = useState('');
    const add = () => {
        const m = medicines.find((x) => x.id === Number(pick));
        if (!m) return;
        setLines((l) => [...l, { medicineId: m.id, unit: m.sell.includes('Strip') ? 'Strip' : m.sell[0], qty: 1 }]);
        setPick('');
    };
    return (
        // photo on the left, cart lines to check on the right → ReviewModal
        <ReviewModal open onClose={onClose} title={lx(`${order.id} — ছবি দেখে কার্ট`, `${order.id} — cart from photo`)}
            dirty={lines.length > 0 || !!note.trim()}
            preview={
                <div className="grid min-h-56 place-items-center rounded-2xl bg-slate-100 p-6 text-center text-sm text-muted">
                    <div>
                        <Camera className="mx-auto mb-2 h-8 w-8" />
                        {lx('রোগীর পাঠানো প্রেসক্রিপশনের ছবি', 'Prescription photo sent by the patient')}
                        <div className="mt-1 text-xs">{lx('(ডেমো — আসল অ্যাপে জুম করে পড়া যাবে; ছবি-পড়া (OCR) অ্যাড-অন থাকলে খসড়া নিজে আসবে)', '(Demo — the real app lets you zoom in; with the photo-reading (OCR) add-on the draft fills itself)')}</div>
                    </div>
                </div>
            }
            footer={<Button size="lg" className="w-full" disabled={!lines.length} onClick={() => onSend(lines, note)}><Send className="h-4 w-4" /> {lx('রোগীকে পাঠান', 'Send to patient')}</Button>}>
                <div className="space-y-3">
                    <div className="flex gap-2">
                        <Select value={pick} onChange={(e) => setPick(e.target.value)}>
                            <option value="">{lx('ওষুধ বাছুন…', 'Choose medicine…')}</option>
                            {medicines.map((m) => <option key={m.id} value={m.id}>{m.brand} ({m.generic}){m.rx ? lx(' · প্রেসক্রিপশন লাগে', ' · needs prescription') : ''}</option>)}
                        </Select>
                        <Button variant="outline" size="icon" onClick={add} disabled={!pick} aria-label={lx('যোগ করুন', 'Add')}><Plus className="h-4 w-4" /></Button>
                    </div>
                    {lines.map((l, i) => {
                        const m = medicines.find((x) => x.id === l.medicineId);
                        const short = stockOf(m.id) < l.qty * unitBase(m, l.unit);
                        return (
                            <div key={i} className="rounded-xl border border-line p-3">
                                <div className="flex items-center justify-between">
                                    <div className="font-medium">{m.brand}</div>
                                    <button type="button" onClick={() => setLines(lines.filter((_, j) => j !== i))} className="grid h-11 w-11 place-items-center rounded-xl text-rose-600 hover:bg-rose-50" aria-label={lx('বাদ দিন', 'Remove')}><Trash2 className="h-4 w-4" /></button>
                                </div>
                                <div className="mt-2 grid grid-cols-2 gap-2">
                                    <Input inputMode="numeric" value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: parseInt(e.target.value || '1', 10) } : x)))} />
                                    <Select value={l.unit} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))}>
                                        {m.sell.map((u) => <option key={u} value={u}>{unitName(u, lang)}</option>)}
                                    </Select>
                                </div>
                                <div className={short ? 'mt-1 text-xs text-rose-600' : 'mt-1 text-xs text-muted'}>
                                    {lx('স্টক', 'Stock')}: {stockOf(m.id) > 0 ? fmtQty(stockOf(m.id), m.pack) : lx('নেই', 'None')} · {taka(m.mrp * unitBase(m, l.unit) * l.qty)}
                                </div>
                            </div>
                        );
                    })}
                    <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={lx('রোগীকে নোট (যেমন: ২য় লাইন অস্পষ্ট, Comet ধরেছি)', 'Note to patient (e.g. line 2 unclear, took it as Comet)')} />
                </div>
        </ReviewModal>
    );
}

export function SupplierMrpFeed() {
    const { sup_mrpFeed = [], medicines, net_applySupplierMrp } = useStore();
    const pending = sup_mrpFeed.filter((f) => f.status === 'published' && !f.appliedByShifa && medicines.find((m) => m.id === f.medicineId)?.mrp !== f.newMrp);
    if (!pending.length) return null;
    return (
        <Card className="mb-4 border-amber-200 bg-amber-50/50 p-4">
            <SectionTitle><span className="flex items-center gap-2"><Tag className="h-5 w-5 text-amber-600" /> {lx('সাপ্লায়ার থেকে নতুন গায়ের দাম (MRP)', 'New MRP from suppliers')}</span></SectionTitle>
            {pending.map((f) => {
                const m = medicines.find((x) => x.id === f.medicineId);
                return (
                    <div key={f.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-amber-200">
                        <div className="min-w-0 flex-1 text-sm">
                            <div className="font-medium">{m?.brand}</div>
                            <div className="text-xs text-muted">{taka(m?.mrp)} → <b>{taka(f.newMrp)}</b> / {lx('একক', 'unit')} · {lx('কার্যকর', 'from')} {fmtDate(f.effective)}{f.note ? ` · ${f.note}` : ''}</div>
                        </div>
                        <Button size="sm" onClick={() => net_applySupplierMrp(f.id)}>{lx('ক্যাটালগে বসান', 'Apply to catalog')}</Button>
                    </div>
                );
            })}
        </Card>
    );
}

// supplier: only that supplier's offers inside its drawer (demo deals come from the supplier portal = Rahman, id 1)
export function SupplierHotDeals({ supplier } = {}) {
    const { sup_deals = [], medicines } = useStore();
    const live = sup_deals.filter((d) => d.status === 'live' && (d.outletIds || []).includes('o1') && (!supplier || (d.supplierId ?? 1) === supplier.id));
    if (!live.length) return null;
    return (
        <Card className="mb-4 border-brand-200 p-4">
            <SectionTitle><span className="flex items-center gap-2"><Megaphone className="h-5 w-5 text-brand-700" /> {lx('সাপ্লায়ারের অফার', 'Supplier offers')}</span></SectionTitle>
            <div className="space-y-2">
                {live.map((d) => (
                    <div key={d.id} className="flex items-center gap-3 rounded-xl border border-line p-3 text-sm">
                        <div className="min-w-0 flex-1">
                            <div className="font-medium">{d.title}</div>
                            <div className="text-xs text-muted">{supplier?.name || d.supplierName || 'Rahman Medicine Distribution'} · {medicines.find((m) => m.id === d.medicineId)?.brand} · {lx('শেষ', 'ends')} {fmtDate(d.validTill)}</div>
                        </div>
                        <Link to="/pharmacy/buy-list?tab=po" className="inline-flex min-h-11 items-center rounded-lg bg-brand-50 px-3 text-xs font-medium text-brand-800">{lx('অর্ডার দিন', 'Order')}</Link>
                    </div>
                ))}
            </div>
        </Card>
    );
}

export function OurLiquidations() {
    const { stk_liquidations = [], medicines } = useStore();
    const listed = stk_liquidations.filter((l) => l.status === 'listed');
    return (
        <Card className="mb-4 p-4">
            <div className="flex items-center justify-between gap-2">
                <div className="text-sm">
                    <div className="font-semibold">{lx('আমাদের ডেড-স্টক অফার', 'Our dead-stock offers')}</div>
                    <div className="text-xs text-muted">{lx('কম বিক্রি হওয়া / মেয়াদ কাছে — কাছের ফার্মেসিগুলো ছাড়ে কিনতে পারবে', 'Slow-selling / near expiry — nearby pharmacies can buy at a discount')}</div>
                </div>
                <Link to="/pharmacy/stock?tab=dead" className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-slate-100 px-3 text-xs font-medium">{listed.length ? lx('সব দেখুন', 'See all') : lx('অফার দিন', 'Make an offer')}</Link>
            </div>
            {listed.length > 0 && (
                <div className="mt-3 space-y-1.5 text-sm">
                    {listed.map((l) => {
                        const m = medicines.find((x) => x.id === l.medicineId);
                        return (
                            <div key={l.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                                <span>{m?.brand} · {fmtQty(l.baseQty, m?.pack || [])}</span>
                                <Badge tone="amber">{lx(`${fmtNum(l.discPct)}% ছাড় · ${fmtNum((l.inquiries || []).length)} জিজ্ঞাসা`, `${fmtNum(l.discPct)}% off · ${(l.inquiries || []).length} inquiries`)}</Badge>
                            </div>
                        );
                    })}
                </div>
            )}
        </Card>
    );
}
