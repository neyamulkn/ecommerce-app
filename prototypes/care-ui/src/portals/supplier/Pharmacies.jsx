// Pharmacies — connected list + My Outlet Book (on platform / unclaimed / invited), Invite (SMS/WhatsApp), QR invite link.

import { useState } from 'react';
import { Plus, Send, QrCode, Phone, Copy, MessageCircle, Link2, Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import JoinRequests from './JoinRequests';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, PageHeader, Popover, Stat } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import RowActions from '../../ui/RowActions';
import { openPharmacyPeek, openPharmacyJob } from './PharmacyPeek';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { taka, fmtDate as shortDate, fmtNum, lx } from '../../lib/format';
import { FakeQr, FormSheet, Note, StatusBadge, useCopy, useTab } from '../admin/common';
import { creditOf, dueBuckets } from './util';
import { orderingLess, orderDueToday, weekdayName, LESS_BN } from '../../mock/slices/mrRoute';
import { Store, HandCoins, Truck, Wallet, ClipboardPen, ChevronRight } from 'lucide-react';
import { HowItWorks } from '../../ui/Motion';

// a function, so the labels follow the language switch
const ST = () => ({
    connected: { label: lx('সংযুক্ত', 'Connected'), tone: 'green' },
    on_platform: { label: lx('প্ল্যাটফর্মে আছে', 'On the app'), tone: 'blue' },
    requested: { label: lx('যুক্ত হওয়ার অনুরোধ পাঠানো', 'Connect request sent'), tone: 'violet' },
    unclaimed: { label: lx('প্ল্যাটফর্মে নেই', 'Not on the app'), tone: 'slate' },
    invited: { label: lx('দাওয়াত পাঠানো', 'Invite sent'), tone: 'amber' },
});
const LESS_EN = { late: 'Running late', stopped: 'Seems to have stopped ordering' };
const lessTx = (k) => lx(LESS_BN[k], LESS_EN[k]);

export default function Pharmacies() {
    const s = useStore();
    const { supplierOutletBook: book, sup_profile, bizAdd, bizUpdate, sup_invitePharmacy, notify, L } = s;
    const copy = useCopy();
    const [creditFor, setCreditFor] = useState(null);
    const [tab, setTab] = useTab('all');
    const [adding, setAdding] = useState(false);
    const nav = useNavigate();
    const joins = (s.sup_joinRequests || []).filter((j) => j.status === 'pending').length;

    // shops that used to order regularly and went quiet (mrRoute.orderingLess) — a tab + a line on each card
    const less = orderingLess(s);
    const lessOf = Object.fromEntries(less.map((x) => [x.outlet.id, x]));
    // today is their order day and nothing came yet (mrRoute.orderDueToday) — call / WhatsApp, "আগের মতো" is ready
    const due = orderDueToday(s);
    const dueOf = Object.fromEntries(due.map((x) => [x.outlet.id, x]));
    const dueTx = (x) => (x.why === 'weekday' ? L(`প্রতি ${weekdayName(x.weekday)} অর্ডার দেয় — আজ এখনো আসেনি`, `orders every ${weekdayName(x.weekday)} — not in yet today`) : L(`সাধারণত ${fmtNum(x.gap)} দিন পরপর দেয় — ${fmtNum(x.since)} দিন হলো`, `usually orders every ${fmtNum(x.gap)} days — ${fmtNum(x.since)} days now`));
    const rows = tab === 'today' ? due.map((x) => x.outlet) : tab === 'less' ? less.map((x) => x.outlet) : book.filter((o) => tab === 'all' || o.status === tab || (tab === 'on_platform' && o.status === 'requested'));
    const n = (st) => book.filter((o) => o.status === st).length;
    const msg = `${sup_profile.name} has added your pharmacy as a customer. Join to view orders, invoices, outstanding balances and request medicines directly.`;
    const link = (o) => `https://care.example/c/${sup_profile.code}?o=${o?.id || 'new'}`;
    // one shop in full (credit bar, ordering-less note, invite / QR / connect buttons) — phone card and the table's drawer
    const card = (o) => (
    <Card key={o.id} className="p-4">
        <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
                {/* the name opens the pharmacy's page — everything with it (PharmacyProfile) */}
                <button type="button" onClick={() => openPharmacyPeek(o.id)} className="block max-w-full truncate text-left font-semibold text-brand-800 hover:underline">{o.name} ›</button>
                <div className="text-xs text-muted">{o.area}</div>
            </div>
            <StatusBadge map={ST()} value={o.status} />
        </div>
        {dueOf[o.id] && (
            <div className="mt-2 rounded-xl bg-sky-50 px-3 py-2 text-xs text-sky-900">
                <b>{L('আজ অর্ডারের দিন', 'Order day today')}</b> — {dueTx(dueOf[o.id])}
                {o.phone && <a href={`tel:${o.phone}`} className="ml-1 font-semibold underline">{L('কল করুন', 'Call')}</a>}
            </div>
        )}
        {lessOf[o.id] && (
            <div className={`mt-2 rounded-xl px-3 py-2 text-xs ${lessOf[o.id].state === 'stopped' ? 'bg-rose-50 text-rose-800' : 'bg-amber-50 text-amber-900'}`}>
                <b>{lessTx(lessOf[o.id].state)}</b> — {L(`সাধারণত ${fmtNum(lessOf[o.id].gap)} দিনে অর্ডার দেয়, ${fmtNum(lessOf[o.id].since)} দিন কিছু নেয়নি।`, `usually orders every ${fmtNum(lessOf[o.id].gap)} days, nothing for ${fmtNum(lessOf[o.id].since)} days.`)}
                {o.phone && <a href={`tel:${o.phone}`} className="ml-1 font-semibold underline">{L('কল করে জিজ্ঞেস করুন', 'Call and ask')}</a>}
            </div>
        )}
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl bg-slate-50 p-2">
                <div className="text-muted">{L('বাকি', 'Due')}</div>
                <div className={`font-semibold tabular-nums ${o.outstanding ? 'text-rose-700' : ''}`}>{taka(o.outstanding)}</div>
                {/* age of the oldest unpaid bill (util dueBuckets), not of the last order */}
                {o.outstanding > 0 && (() => { const d = dueBuckets(s, o); return d.bills.length ? <div className={`mt-0.5 ${d.late ? 'text-rose-700' : 'text-muted'}`}>{L(`${fmtNum(d.oldestDays)} দিনের`, `${fmtNum(d.oldestDays)} days old`)}</div> : null; })()}
            </div>
            <div className="rounded-xl bg-slate-50 p-2"><div className="text-muted">{L('শেষ অর্ডার', 'Last order')}</div><div className="font-medium">{o.lastOrder ? shortDate(o.lastOrder) : '—'}</div></div>
            <div className="rounded-xl bg-slate-50 p-2"><div className="text-muted">{L('শেষ ভিজিট', 'Last visit')}</div><div className="font-medium">{o.lastVisit ? shortDate(o.lastVisit) : '—'}</div></div>
        </div>
        {o.nextVisit && <p className="mt-2 text-xs text-brand-800">{L('ভিজিটের লিস্টে: ', 'On visit list: ')}{shortDate(o.nextVisit)}</p>}
        {(() => {
            const cr = creditOf(s, o);
            if (!cr) return null;
            return (
                <button type="button" onClick={() => setCreditFor(o)} className="mt-3 block min-h-11 w-full rounded-xl border border-line p-2.5 text-left hover:bg-slate-50 active:bg-slate-50">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{L('বাকির সীমা', 'Credit limit')} {cr.limit ? taka(cr.limit) : L('ঠিক করা নেই', 'not set')} {cr.days ? `· ${L(`${fmtNum(cr.days)} দিন`, `${fmtNum(cr.days)} days`)}` : ''}</span>
                        {cr.hold ? <Badge tone="red">{L('বাকি বন্ধ', 'Credit stopped')}</Badge> : cr.limit ? <span className={cr.pct >= 90 ? 'text-rose-700' : 'text-muted'}>{L('খালি', 'Free')} {taka(cr.available)}</span> : <span className="text-brand-700">{L('ঠিক করুন', 'Set')}</span>}
                    </div>
                    {cr.limit > 0 && (
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                            <div className={`h-full rounded-full ${cr.pct >= 90 ? 'bg-rose-500' : cr.pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${cr.pct}%` }} />
                        </div>
                    )}
                </button>
            );
        })()}
        <div className="mt-3 flex gap-2">
            <a href={`tel:${o.phone}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-line hover:bg-slate-50" aria-label={L(`${o.name}-এ কল করুন`, `Call ${o.name}`)}><Phone className="h-4 w-4" /></a>
            {o.status === 'unclaimed' && <InvitePopover o={o} msg={msg} link={link(o)} onSend={sup_invitePharmacy} trigger={({ ref, props }) => <Button ref={ref} {...props} variant="outline" className="flex-1"><Send className="h-4 w-4" /> {L('দাওয়াত দিন', 'Invite')}</Button>} />}
            {o.status === 'invited' && <InvitePopover o={o} msg={msg} link={link(o)} onSend={sup_invitePharmacy} trigger={({ ref, props }) => <Button ref={ref} {...props} variant="outline" className="flex-1">{L('আবার পাঠান', 'Send again')}</Button>} />}
            {o.status === 'on_platform' && <Button variant="outline" className="flex-1" onClick={() => bizUpdate('supplierOutletBook', o.id, { status: 'requested' }, L('যুক্ত হওয়ার অনুরোধ গেছে — ফার্মেসি দেখে নিশ্চিত করবে', 'Connect request sent — the pharmacy will confirm'))}><Link2 className="h-4 w-4" /> {L('যুক্ত হতে বলুন', 'Ask to connect')}</Button>}
            {o.status === 'requested' && <Button variant="ghost" className="flex-1" onClick={() => bizUpdate('supplierOutletBook', o.id, { status: 'connected' }, L('ডেমো: ফার্মেসি নিশ্চিত করেছে — এখন সংযুক্ত', 'Demo: pharmacy confirmed — now connected'))}>{L('ডেমো: নিশ্চিত হলো', 'Demo: confirmed')}</Button>}
            {o.status === 'connected' && <Button variant="outline" className="flex-1" onClick={() => nav('/supplier/finance?tab=receivables')}>{L('হিসাব ও বাকি', 'Account & due')}</Button>}
            <QrPopover link={link(o)} supplierName={sup_profile.name} copy={copy} trigger={({ ref, props }) => <Button ref={ref} {...props} size="icon" variant="outline" aria-label="QR"><QrCode className="h-4 w-4" /></Button>} />
        </div>
    </Card>
    );

    // card header filters + paging (core DataTableFilters / useLocalTable) on top of the status tabs
    const PF0 = { search: '', area: '', due: '' };
    const [pf, setPf] = useState(PF0);
    const shownRows = rows
        .filter((o) => !pf.area || o.area === pf.area)
        .filter((o) => (pf.due === 'has' ? o.outstanding > 0 : pf.due === 'none' ? !o.outstanding : pf.due === 'late' ? o.outstanding > 0 && dueBuckets(s, o).late : true))
        .filter((o) => !pf.search.trim() || `${o.name} ${o.area || ''} ${o.phone || ''}`.toLowerCase().includes(pf.search.trim().toLowerCase()));
    const pg = useLocalTable(shownRows, { perPage: 25, resetOn: [pf, tab] });
    return (
        <div>
            <PageHeader
                title="আমার ফার্মেসিগুলো"
                en="Pharmacies"
                subtitle={L('আমার দোকানের খাতা — প্ল্যাটফর্মের বাইরের দোকানও রাখুন, বাকির হিসাব চলবে', 'My shop book — keep shops not on the app too, the due account still works')}
                actions={<><Button variant="outline" onClick={() => nav('/supplier/find-pharmacies')}><Search className="h-4 w-4" /> {L('নতুন ফার্মেসি খুঁজুন', 'Find new pharmacies')}</Button><QrPopover link={link({ id: 'new' })} supplierName={sup_profile.name} copy={copy} placement="bottom-end" trigger={({ ref, props }) => <Button ref={ref} {...props} variant="outline"><QrCode className="h-4 w-4" /> QR</Button>} /></>}
                primary={{ label: L('দোকান যোগ', 'Add shop'), icon: Plus, onClick: () => setAdding(true) }}
            />
            <HowItWorks
                id="supplier-pharmacies"
                steps={[
                    { icon: Store, t: L('খাতায় দোকান', 'Shop in the book') },
                    { icon: HandCoins, t: L('বাকির সীমা ও দিন', 'Credit limit & days') },
                    { icon: Truck, t: L('সীমার ভেতরে মাল', 'Goods within the limit') },
                ]}
                note={L('দিন পেরোলে বাকি হলুদ, ৩০ দিনে লাল · “বাকি বন্ধ” করলে নতুন বাকির অর্ডারে সতর্কতা আসে', 'Past the days the due turns yellow, red at 30 days · “Credit stopped” warns on new credit orders')}
            />

            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('মোট দোকান', 'Total shops')} value={fmtNum(book.length)} />
                <Stat label={L('সংযুক্ত', 'Connected')} value={fmtNum(n('connected'))} tone="green" />
                <Stat label={L('প্ল্যাটফর্মে আছে', 'On the app')} value={fmtNum(n('on_platform') + n('requested'))} tone="brand" />
                <Stat label={L('প্ল্যাটফর্মে নেই', 'Not on the app')} value={fmtNum(n('unclaimed'))} tone="amber" hint={L('একে একে দাওয়াত দিন — একসাথে সবাইকে নয়', 'Invite one by one — not everyone at once')} />
            </div>

            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    ...(joins ? [{ value: 'join', label: L('যুক্ত হতে চায়', 'Want to connect'), count: fmtNum(joins) }] : []),
                    { value: 'all', label: L('সব', 'All'), count: fmtNum(book.length) },
                    ...(due.length ? [{ value: 'today', label: L('আজ অর্ডারের দিন', 'Order day today'), count: fmtNum(due.length) }] : []),
                    ...(less.length ? [{ value: 'less', label: L('অর্ডার কমেছে', 'Ordering less'), count: fmtNum(less.length) }] : []),
                    { value: 'connected', label: L('সংযুক্ত', 'Connected'), count: fmtNum(n('connected')) },
                    { value: 'on_platform', label: L('প্ল্যাটফর্মে আছে', 'On the app'), count: fmtNum(n('on_platform') + n('requested')) },
                    { value: 'unclaimed', label: L('প্ল্যাটফর্মে নেই', 'Not on the app'), count: fmtNum(n('unclaimed')) },
                    { value: 'invited', label: L('দাওয়াত পাঠানো', 'Invite sent'), count: fmtNum(n('invited')) },
                ]}
            />

            {tab === 'join' ? <JoinRequests /> : <>
            {rows.length === 0 ? (
                <EmptyState icon={Store} title={L('এই লিস্টে দোকান নেই', 'No shops in this list')} text={L('আপনার খাতার দোকান যোগ করুন — প্ল্যাটফর্মে না থাকলেও বাকির হিসাব রাখা যাবে।', 'Add the shops from your book — you can keep the due account even if they are not on the app.')} actionLabel={L('দোকান যোগ', 'Add shop')} onAction={() => setAdding(true)} />
            ) : (
                <>
                    {/* the same card header + full-width table + paging + row actions as every list; "দেখুন" = the full
                        shop card (credit bar, দাওয়াত / QR / যুক্ত হতে বলুন) in a drawer — phones keep the card */}
                    <DataTableFilters
                        variant="dropdown"
                        title={L('দোকানের খাতা', 'Shop book')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={pf}
                        setFilters={setPf}
                        onReset={() => setPf(PF0)}
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('দোকান / এলাকা / ফোন', 'Shop / area / phone') },
                            { name: 'area', type: 'select', showInToolbar: true, label: L('এলাকা', 'Area'), placeholder: L('সব এলাকা', 'All areas'), options: [...new Set(book.map((o) => o.area).filter(Boolean))].map((a) => ({ value: a, label: a })) },
                            { name: 'due', type: 'select', label: L('বাকি', 'Due'), placeholder: L('সবাই', 'Everyone'), options: [{ value: 'has', label: L('বাকি আছে', 'Has due') }, { value: 'late', label: L('দিন পার', 'Overdue') }, { value: 'none', label: L('বাকি নেই', 'No due') }] },
                        ]}
                    />
                    <DataTable
                        columns={[
                            { label: L('দোকান', 'Shop'), width: '230px' },
                            { label: L('অবস্থা', 'Status'), width: '140px' },
                            { label: L('বাকি', 'Due'), width: '130px', className: 'text-right' },
                            { label: L('বাকির সীমা', 'Credit limit'), width: '170px' },
                            { label: L('শেষ অর্ডার', 'Last order'), width: '110px' },
                            { label: L('শেষ ভিজিট', 'Last visit'), width: '110px' },
                            { label: L('কাজ', 'Action'), width: '130px', className: 'text-right' },
                        ]}
                        data={pg.data}
                        rowKey={(o) => o.id}
                        notFoundMessage={L('এই বাছাইয়ে দোকান নেই — ওপরে ফিল্টার বদলান বা "সব বাদ" চাপুন।', 'No shop for this filter — change the filter above or tap "Clear all".')}
                        renderRow={(o) => {
                            const d = o.outstanding > 0 ? dueBuckets(s, o) : null;
                            const cr = creditOf(s, o);
                            return (
                                <DataTableRow key={o.id} className="cursor-pointer" onClick={() => openPharmacyPeek(o.id)}>
                                    <DataTableCell>
                                        <div className="truncate font-medium">{o.name}</div>
                                        <div className="truncate text-xs text-muted">{o.area}</div>
                                        {dueOf[o.id] && <div className="text-[11px] text-sky-800">{dueTx(dueOf[o.id])}</div>}
                                        {lessOf[o.id] && <div className={`text-[11px] ${lessOf[o.id].state === 'stopped' ? 'text-rose-700' : 'text-amber-800'}`}>{lessTx(lessOf[o.id].state)}</div>}
                                    </DataTableCell>
                                    <DataTableCell>
                                        <StatusBadge map={ST()} value={o.status} />
                                    </DataTableCell>
                                    <DataTableCell className="text-right">
                                        <span className={`font-semibold tabular-nums ${o.outstanding ? 'text-rose-700' : ''}`}>{taka(o.outstanding)}</span>
                                        {d?.bills.length > 0 && <div className={`text-[11px] ${d.late ? 'text-rose-700' : 'text-muted'}`}>{L(`${fmtNum(d.oldestDays)} দিনের`, `${fmtNum(d.oldestDays)} days old`)}</div>}
                                    </DataTableCell>
                                    <DataTableCell className="text-xs">{!cr ? '—' : cr.hold ? <Badge tone="red">{L('বাকি বন্ধ', 'Credit stopped')}</Badge> : cr.limit ? `${taka(cr.limit)} · ${L('খালি', 'free')} ${taka(cr.available)}` : <span className="text-brand-700">{L('ঠিক করা নেই', 'Not set')}</span>}</DataTableCell>
                                    <DataTableCell className="text-xs">{o.lastOrder ? shortDate(o.lastOrder) : '—'}</DataTableCell>
                                    <DataTableCell className="text-xs">{o.lastVisit ? shortDate(o.lastVisit) : '—'}</DataTableCell>
                                    <DataTableCell>
                                        <RowActions
                                            onView={() => (d?.late && tab !== 'today' ? openPharmacyJob(o.id, 'collect') : openPharmacyJob(o.id, 'take'))}
                                            viewLabel={d?.late && tab !== 'today' ? L('টাকা নিন', 'Take money') : L('অর্ডার নিন', 'Take order')}
                                            viewIcon={d?.late && tab !== 'today' ? Wallet : ClipboardPen}
                                            items={[
                                                d?.late && tab !== 'today' ? { key: 'take', icon: ClipboardPen, label: L('অর্ডার নিন', 'Take order'), onSelect: () => openPharmacyJob(o.id, 'take') } : o.outstanding > 0 && { key: 'collect', icon: Wallet, label: L('টাকা নিন', 'Take money'), onSelect: () => openPharmacyJob(o.id, 'collect') },
                                                { key: 'page', icon: ChevronRight, label: L('পুরো পাতা', 'Full page'), onSelect: () => nav(`/supplier/pharmacies/${o.id}`) },
                                                o.phone && { key: 'call', icon: Phone, label: L('কল', 'Call'), onSelect: () => window.open(`tel:${o.phone}`) },
                                                cr && { key: 'credit', icon: HandCoins, label: L('বাকির সীমা ও দিন', 'Credit limit & days'), onSelect: () => setCreditFor(o) },
                                                o.status === 'connected' && { key: 'acc', icon: Truck, label: L('হিসাব ও বাকি', 'Account & due'), onSelect: () => nav('/supplier/finance?tab=receivables') },
                                            ]}
                                        />
                                    </DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        footer={<DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} perPage={pg.perPage} onPerPageChange={pg.setPerPage} perPageOptions={[25, 50, 100]} loadMore={pg.loadMore} />}
                        mobileCard={(o) => card(o)}
                    />
                </>
            )}
            </>}

            <FormSheet
                open={!!creditFor}
                onClose={() => setCreditFor(null)}
                title={L(`বাকির সীমা — ${creditFor?.name || ''}`, `Credit limit — ${creditFor?.name || ''}`)}
                initial={creditFor ? (() => { const cr = creditOf(s, creditFor); return { creditLimit: cr.limit, creditDays: cr.days, creditHold: cr.hold ? 'yes' : 'no' }; })() : {}}
                fields={[
                    { key: 'creditLimit', label: L('সর্বোচ্চ বাকি (৳)', 'Max due (৳)'), type: 'number', required: true, placeholder: L('যেমন ৫০০০০', 'e.g. 50000'), hint: L(`এখন বাকি ${taka(creditFor?.outstanding || 0)}`, `Due now ${taka(creditFor?.outstanding || 0)}`) },
                    { key: 'creditDays', label: L('বাকি দেওয়ার সময় (দিন)', 'Credit days'), type: 'number', placeholder: L('যেমন ১৫', 'e.g. 15'), hint: L('এর বেশি দিন পুরোনো বিল থাকলে হলুদ দেখাবে', 'Bills older than this show yellow') },
                    { key: 'creditHold', label: L('বাকিতে মাল দেওয়া', 'Goods on credit'), type: 'select', options: [{ value: 'no', label: L('চালু — স্বাভাবিক', 'On — normal') }, { value: 'yes', label: L('বন্ধ — নতুন বাকিতে মাল নয়', 'Stopped — no new goods on credit') }], required: true },
                ]}
                onSave={(v) => {
                    bizUpdate('supplierOutletBook', creditFor.id, { creditLimit: v.creditLimit, creditDays: v.creditDays || 0, creditHold: v.creditHold === 'yes' }, v.creditHold === 'yes' ? L('বাকি বন্ধ — নতুন অর্ডারে সতর্কতা দেখাবে', 'Credit stopped — new orders will show a warning') : L(`বাকির সীমা ${taka(v.creditLimit)} — ফার্মেসি তার পাতায় খালি সীমা দেখবে`, `Credit limit ${taka(v.creditLimit)} — the pharmacy will see its free limit`));
                    setCreditFor(null);
                }}
            />

            <FormSheet
                open={adding}
                onClose={() => setAdding(false)}
                title={L('খাতায় দোকান যোগ', 'Add shop to book')}
                fields={[
                    { key: 'name', label: L('দোকানের নাম', 'Shop name'), required: true },
                    { key: 'phone', label: L('মোবাইল', 'Mobile'), type: 'tel', required: true, hint: L('সেভের আগে প্ল্যাটফর্মে খোঁজা হবে — মিললে “প্ল্যাটফর্মে আছে” দেখাবে', 'Checked on the app before saving — if found it shows “On the app”') },
                    { key: 'area', label: L('এলাকা / বাজার', 'Area / bazar'), required: true },
                    { key: 'outstanding', label: L('আগের বাকি', 'Old due'), type: 'number' },
                ]}
                onSave={(v) => {
                    bizAdd('supplierOutletBook', { ...v, outstanding: v.outstanding || 0, status: 'unclaimed', lastOrder: null, lastVisit: null }, { msg: L('দোকান যোগ হয়েছে (প্ল্যাটফর্মে পাওয়া যায়নি)', 'Shop added (not found on the app)'), prefix: 'o' });
                    setAdding(false);
                }}
            />
        </div>
    );
}

/** Invite = pick a channel (SMS / WhatsApp) with the message preview → Popover beside the button. */
function InvitePopover({ o, msg, link, onSend, trigger }) {
    const { L } = useStore();
    return (
        <Popover title={L(`দাওয়াত — ${o.name}`, `Invite — ${o.name}`)} width={320} placement="top-start" sheetMaxH="70vh" trigger={trigger}>
            {({ close }) => (
                <div className="space-y-3">
                    <Note tone="slate">{msg}</Note>
                    <div className="break-all text-xs text-muted">{L('লিংক: ', 'Link: ')}{link} · {L('প্রাপক: ', 'To: ')}{o.phone}</div>
                    <div className="grid grid-cols-2 gap-2">
                        <Button onClick={() => { onSend(o.id, 'SMS'); close(); }}><Send className="h-4 w-4" /> SMS</Button>
                        <Button variant="soft" onClick={() => { onSend(o.id, 'WhatsApp'); close(); }}><MessageCircle className="h-4 w-4" /> WhatsApp</Button>
                    </div>
                    <p className="text-xs text-muted">{L('দোকান যোগ দিলে আপনার খাতার বাকি ও অর্ডারের ইতিহাস তার অ্যাকাউন্টে যুক্ত হবে — দুই পক্ষ দেখে নিশ্চিত করবে।', 'When the shop joins, your book due and order history link to its account — both sides check and confirm.')}</p>
                </div>
            )}
        </Popover>
    );
}

/** Connect-with-QR card → Popover (QR + copy link). */
function QrPopover({ link, supplierName, copy, trigger, placement = 'top-end' }) {
    const { L } = useStore();
    return (
        <Popover title={L('QR দিয়ে যুক্ত করুন', 'Connect with QR')} width={300} placement={placement} sheetMaxH="80vh" trigger={trigger}>
            <div className="space-y-3 text-center">
                <FakeQr text={link} size={180} />
                <div className="text-sm">{L('দোকানে স্ক্যান করালে: সাইনআপ → যাচাই → ', 'When a shop scans: sign up → verify → connected with ')}<b>{supplierName}</b>{L('-এর সাথে নিজে থেকেই যুক্ত', ' automatically')}</div>
                <div className="break-all rounded-xl bg-slate-50 p-2 text-xs">{link}</div>
                <Button variant="outline" className="w-full" onClick={() => copy(link, L('দাওয়াতের লিংক কপি হয়েছে', 'Invite link copied'))}><Copy className="h-4 w-4" /> {L('লিংক কপি', 'Copy link')}</Button>
            </div>
        </Popover>
    );
}
