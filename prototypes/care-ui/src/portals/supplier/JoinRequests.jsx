// "যুক্ত হতে চায়" — pharmacies that asked to connect. রাজি = the supplier sets ITS OWN credit limit / days (the pharmacy
// sees them); না = a reason the shop is told. Several at once → accepted on the supplier's usual terms
// (sup_joinDefaults), changeable later per shop. An existing book row (same phone / name) is merged — old dues stay.

import { useState } from 'react';
import { Check, Phone, X } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, EmptyState, Popover } from '../../ui/kit';
import { fmtNum, fmtTime, taka } from '../../lib/format';
import { FormSheet } from '../admin/common';
import BulkBar from '../../ui/BulkBar';
import { SelectableCard } from '@backend/components/table/DataTable';
import { SIZE_BN, bookRowOf, marketPharmacies } from '../../mock/slices/supplierMarket';
import { UserPlus } from 'lucide-react';

// bn = what is saved and sent to the shop; en = label only
const REASONS = [
    { bn: 'আপনার এলাকায় এখন দিই না', en: 'Not serving your area now' },
    { bn: 'এখন নতুন দোকান নিচ্ছি না', en: 'Not taking new shops now' },
    { bn: 'আগে দোকানে গিয়ে কথা বলব', en: 'Will visit and talk first' },
    { bn: 'আপনার দরকারি কোম্পানির মাল আমার নেই', en: "I don't carry the companies you need" },
];

export default function JoinRequests() {
    const s = useStore();
    const { sup_acceptJoin, sup_declineJoin, sup_joinDefaults: def, L } = s;
    const shops = marketPharmacies(s);
    const list = (s.sup_joinRequests || [])
        .filter((j) => j.status === 'pending')
        .map((j) => ({ j, p: shops.find((x) => x.id === j.pharmacyId) || (s.networkPharmacies || []).find((x) => x.id === j.pharmacyId) }))
        .filter((x) => x.p);
    const [picked, setPicked] = useState([]);
    const [acceptFor, setAcceptFor] = useState(null);

    if (!list.length) return <EmptyState icon={UserPlus} title={L('কেউ অপেক্ষায় নেই', 'No one waiting')} text={L('ফার্মেসি “সাপ্লায়ার খুঁজুন” থেকে যুক্ত হতে চাইলে এখানে আসবে।', 'When a pharmacy asks to connect from “Find suppliers”, it shows here.')} />;
    return (
        <div className="space-y-3">
            <p className="text-sm text-muted">{L('রাজি হলে দোকান সরাসরি চাহিদা আর অর্ডার পাঠাতে পারবে, আর বাকির হিসাব দুই দিকে মিলবে। বাকির সীমা আপনি ঠিক করবেন।', 'Once accepted, the shop can send demand and orders directly, and dues match on both sides. You set the credit limit.')}</p>
            <div className="grid gap-3 md:grid-cols-2">
                {list.map(({ j, p }) => {
                    const row = bookRowOf(s, p);
                    const card = (
                        <Card className="h-full space-y-2.5 p-4">
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="font-semibold">{p.name}</div>
                                    <div className="text-xs text-muted">
                                        {p.area}
                                        {p.size ? ` · ${SIZE_BN[p.size]}` : ''}
                                        {p.companies ? L(` · বেশি নেয়: ${p.companies.join(', ')}`, ` · buys most: ${p.companies.join(', ')}`) : ''} · {fmtTime(j.at)}
                                    </div>
                                </div>
                            </div>
                            {j.note && <p className="rounded-lg bg-violet-50 px-2.5 py-1.5 text-sm text-violet-900">“{j.note}”</p>}
                            {row && <p className="text-xs text-muted">{L('আপনার খাতায় আগে থেকেই আছে', 'Already in your book')}{row.outstanding ? L(` — বাকি ${taka(row.outstanding)}`, ` — due ${taka(row.outstanding)}`) : ''}{L('। রাজি হলে একই খাতায় জুড়ে যাবে।', '. If accepted, it joins the same book.')}</p>}
                            <div className="flex gap-2">
                                <a href={`tel:${p.phone}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line hover:bg-slate-50" aria-label={L(`${p.name}-এ কল করুন`, `Call ${p.name}`)}>
                                    <Phone className="h-4 w-4" />
                                </a>
                                <Popover
                                    title={L('কেন না?', 'Why not?')}
                                    width={300}
                                    placement="top-start"
                                    trigger={({ ref, props }) => (
                                        <Button ref={ref} {...props} variant="outline" className="flex-1">
                                            <X className="h-4 w-4" /> {L('না', 'No')}
                                        </Button>
                                    )}
                                >
                                    {({ close }) => (
                                        <div className="space-y-1.5">
                                            {REASONS.map((r) => (
                                                <button key={r.bn} type="button" onClick={() => (sup_declineJoin(j.id, r.bn), close())} className="block min-h-11 w-full rounded-lg px-2 text-left text-sm hover:bg-slate-50">
                                                    {L(r.bn, r.en)}
                                                </button>
                                            ))}
                                            <p className="px-2 text-xs text-muted">{L('দোকান কারণটা দেখবে, আর অন্য সাপ্লায়ারের পরামর্শ পাবে।', 'The shop sees the reason and gets other supplier tips.')}</p>
                                        </div>
                                    )}
                                </Popover>
                                <Button className="flex-[1.6]" onClick={() => setAcceptFor(j)}>
                                    <Check className="h-4 w-4" /> {L('রাজি', 'Accept')}
                                </Button>
                            </div>
                        </Card>
                    );
                    // several waiting → tick many (hold the card on a phone, round tick on PC) → রাজি on the usual terms
                    return list.length > 1 ? (
                        <SelectableCard key={j.id} selected={picked.includes(j.id)} selecting={picked.length > 0} onToggle={() => setPicked((x) => (x.includes(j.id) ? x.filter((y) => y !== j.id) : [...x, j.id]))}>
                            {card}
                        </SelectableCard>
                    ) : (
                        <div key={j.id}>{card}</div>
                    );
                })}
            </div>
            <BulkBar
                entityName={L('টা দোকান', 'shops')}
                selectedIds={picked}
                total={list.length}
                onSelectAll={() => setPicked(list.map((x) => x.j.id))}
                onClear={() => setPicked([])}
                actions={[{ key: 'accept', label: L(`রাজি — ${taka(def.creditLimit)} · ${fmtNum(def.creditDays)} দিন`, `Accept — ${taka(def.creditLimit)} · ${fmtNum(def.creditDays)} days`), short: L('রাজি', 'Accept'), icon: Check, handler: () => (sup_acceptJoin(picked, def), true) }]}
            />
            <FormSheet
                open={!!acceptFor}
                onClose={() => setAcceptFor(null)}
                title={L('রাজি — এই দোকানের শর্ত', 'Accept — terms for this shop')}
                initial={{ creditLimit: def.creditLimit, creditDays: def.creditDays }}
                fields={[
                    { key: 'creditLimit', label: L('সর্বোচ্চ বাকি (৳)', 'Credit limit (৳)'), type: 'number', required: true, hint: L('০ দিলে শুধু নগদে', '0 = cash only') },
                    { key: 'creditDays', label: L('কত দিনের বাকি', 'Credit days'), type: 'number' },
                ]}
                onSave={(v) => {
                    sup_acceptJoin([acceptFor.id], v);
                    setAcceptFor(null);
                }}
            />
        </div>
    );
}
