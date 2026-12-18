// Offers / Quotations — my offers across requests: Sent (open), Accepted, Rejected/closed.

import { Tag, Plus, ClipboardList, Send, ShoppingCart } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Button, Card, ChipTabs, EmptyState, LinkButton, PageHeader, StatusBadge } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtTime as timeOf, fmtNum, fmtQty } from '../../lib/format';
import { useTab } from '../admin/common';
import { ME, pharmacyOf, linesText } from './util';

const OFFER = {
    open: { bn: 'অপেক্ষায়', en: 'Waiting', tone: 'blue' },
    accepted: { bn: 'ফার্মেসি নিয়েছে', en: 'Accepted', tone: 'green' },
    closed: { bn: 'অন্য কেউ পেয়েছে', en: 'Closed', tone: 'slate' },
};

export default function Offers() {
    const s = useStore();
    const { supplierRequests, acceptOffer, bizUpdate, L } = s;
    const [tab, setTab] = useTab('sent');

    const mine = supplierRequests.flatMap((r) =>
        r.offers.filter((o) => o.supplierId === ME).map((o) => ({ ...o, req: r, ph: pharmacyOf(s, r.pharmacyId, r.pharmacyName) })),
    );
    const groups = { sent: mine.filter((o) => o.status === 'open'), accepted: mine.filter((o) => o.status === 'accepted'), rejected: mine.filter((o) => o.status === 'closed') };
    const rows = groups[tab].sort((a, b) => b.at.localeCompare(a.at));
    const EMPTY = {
        sent: [L('অপেক্ষায় থাকা কোনো অফার নেই', 'No offers waiting'), L('দাম চেয়েছে — অফার দিন দেখে দর দিন — ফার্মেসি নিলে সাথে সাথে অর্ডার হবে।', 'See price requests and quote — if the pharmacy accepts, the order is made at once.')],
        accepted: [L('এখনো কোনো অফার নেওয়া হয়নি', 'No offer accepted yet'), L('ফার্মেসি আপনার অফার নিলে এখানে দেখাবে।', 'Shows here when a pharmacy accepts your offer.')],
        rejected: [L('বন্ধ হওয়া কোনো অফার নেই', 'No closed offers'), L('অন্য সাপ্লায়ার অর্ডার পেলে সেই অফার এখানে আসে।', 'When another supplier gets the order, that offer comes here.')],
    }[tab];

    return (
        <div>
            <PageHeader title="অফার / দর" en="Offers" subtitle={L('আপনার পাঠানো অফার — ফার্মেসি রাজি হলেই অর্ডার তৈরি হয়', 'Offers you sent — an order is made when the pharmacy agrees')} primary={{ label: L('নতুন অফার', 'New offer'), icon: Plus, to: '/supplier/demand' }} />
            <HowItWorks
                id="supplier-offers"
                steps={[
                    { icon: ClipboardList, t: L('দোকানের চাহিদা', 'Shop demand') },
                    { icon: Send, t: L('আপনার দর', 'Your price') },
                    { icon: ShoppingCart, t: L('রাজি হলে অর্ডার', 'Order if accepted') },
                ]}
                note={L('একই চাহিদায় কয়েকজন দর দিতে পারে — দোকান যার দর নেয় সে অর্ডার পায়, বাকিদের অফার বন্ধ হয়', 'Several can quote on one request — the one the shop picks gets the order, other offers close')}
            />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'sent', label: L('পাঠানো', 'Sent'), count: fmtNum(groups.sent.length) },
                    { value: 'accepted', label: L('নেওয়া হয়েছে', 'Accepted'), count: fmtNum(groups.accepted.length) },
                    { value: 'rejected', label: L('বাতিল / বন্ধ', 'Rejected / closed'), count: fmtNum(groups.rejected.length) },
                ]}
            />
            {rows.length === 0 && <EmptyState icon={Tag} title={EMPTY[0]} text={EMPTY[1]} actionLabel={tab === 'sent' ? L('চাহিদা দেখুন', 'See demand') : undefined} to="/supplier/demand" />}
            <div className="grid gap-3 md:grid-cols-2">
                {rows.map((o) => (
                    <Card key={o.id} className="p-4">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="font-semibold">{o.ph.name}</div>
                                <div className="text-xs text-muted">{o.req.id} · {shortDate(o.at)} {timeOf(o.at)}</div>
                            </div>
                            <StatusBadge status={o.status} map={OFFER} />
                        </div>
                        <div className="mt-2 text-sm">{linesText(s, o.req.lines)}</div>
                        <div className="mt-1 text-sm"><b>{taka(o.rate)}</b> {L('প্রতি', 'per')} {fmtQty(1, o.unit)} · {L('পৌঁছাবে', 'arrives')} {o.eta}{o.note && ` · ${o.note}`}</div>
                        {o.req.offers.length > 1 && <div className="mt-1 text-xs text-muted">{L(`এই চাহিদায় মোট ${fmtNum(o.req.offers.length)}টি অফার`, `${fmtNum(o.req.offers.length)} offers on this request`)}</div>}
                        {o.status === 'open' && (
                            <div className="mt-3 flex flex-wrap gap-2">
                                <Button variant="outline" onClick={() => bizUpdate('supplierRequests', o.req.id, (r) => ({ offers: r.offers.filter((x) => x.id !== o.id), status: r.offers.length > 1 ? r.status : 'open' }), L('অফার ফিরিয়ে নেওয়া হয়েছে', 'Offer withdrawn'))}>{L('ফিরিয়ে নিন', 'Withdraw')}</Button>
                                <Button variant="ghost" onClick={() => acceptOffer(o.req.id, o.id)}>{L('ডেমো: ফার্মেসি রাজি হলো', 'Demo: pharmacy accepts')}</Button>
                            </div>
                        )}
                        {o.status === 'accepted' && <LinkButton to="/supplier/orders?tab=new" arrow className="mt-2 -ml-2">{L('অর্ডার দেখুন', 'See order')}</LinkButton>}
                    </Card>
                ))}
            </div>
        </div>
    );
}
