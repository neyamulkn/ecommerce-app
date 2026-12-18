// Sales & Finance — invoices, collections, receivables, ledger, shared statements (pharmacy confirmation status).

import { useMemo, useState } from 'react';
import { Plus, Send, Lock, MessageCircle, FileText, MessageSquareText, Receipt, Wallet, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, ChipTabs, Field, FormPopover, PageHeader, Select, Stat, StatusBadge } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtNum, lx } from '../../lib/format';
import { DataTable, KV, useTab } from '../admin/common';
import { ME, dueBuckets, ageTone, waTo, smsTo } from './util';
import { PayFields, newPay, payOk, payExtraOf, afterSave, payHow, ChequeActions } from './CollectForm';
import { OUR_OUTLET, bookMatch } from '../../mock/supplierSync';
import ProfitBook from './ProfitBook';
import { monthRange } from '../../mock/slices/supplierBooks';
import PharmacyLink from './PharmacyLink';
import { shopLedger } from './shopLedger';

const CN_KIND = { return: 'ফেরত', expiry: 'মেয়াদ শেষ', challan: 'চালান', breakage: 'ভাঙা' };
const CN_KIND_EN = { return: 'Return', expiry: 'Expired', challan: 'Challan', breakage: 'Broken' };
const cnKind = (k) => lx(CN_KIND[k], CN_KIND_EN[k]) || k;

export default function Finance() {
    const s = useStore();
    const { sup_invoices, sup_collections: allCollections, sup_creditNotes = [], supplierOutletBook: book, statements, sup_recordCollection, bizUpdate, L } = s;
    // A collection the shared-book pharmacy hasn't confirmed (or disputed), or a cheque the bank hasn't cleared, is not money in yet.
    const sup_collections = allCollections.filter((c) => !c.status || c.status === 'confirmed');
    const waiting = allCollections.filter((c) => c.status === 'pending' && !c.cheque);
    const cheques = allCollections.filter((c) => c.cheque?.state === 'pending');
    const match = bookMatch(s, ME);
    const ourName = book.find((o) => o.id === OUR_OUTLET)?.name || L('ফার্মেসি', 'Pharmacy');
    const [tab, setTab] = useTab('invoices');
    const [collect, setCollect] = useState(null); // { outletId, el }
    const [pay, setPay] = useState(newPay());
    const [stmtShop, setStmtShop] = useState(null); // statement of which shop (null = the biggest due)

    const receivable = book.reduce((a, o) => a + o.outstanding, 0);
    // this month only (the cards say এই মাসে) — older months are in লাভ-খরচ
    const thisMonth = monthRange(0);
    const inMonth = (at) => new Date(at) >= thisMonth.from && new Date(at) < thisMonth.to;
    const monthSales = sup_invoices.filter((i) => inMonth(i.at)).reduce((a, i) => a + i.amount, 0);
    // what is still owed on each bill = THE book rule (dueBuckets: money clears the oldest bill first), not the bill's own
    // "paid" — that only knew money taken with the goods, so collections later never reached it (walkthrough 2026-11-25:
    // a ৳৭২০ collected and confirmed still showed "বাকি ৳৭২০" on its bill; bills added up to ৳৭২০ more than the book)
    const invoiceRows = useMemo(() => {
        const due = {};
        for (const o of book || []) for (const b of dueBuckets(s, o).bills) due[b.id] = b.due;
        const inBook = new Set((book || []).map((o) => o.id));
        return sup_invoices.map((i) => (inBook.has(i.outletId) ? { ...i, paid: Math.max(0, i.amount - (due[i.id] || 0)) } : i));
    }, [sup_invoices, book, allCollections]); // eslint-disable-line react-hooks/exhaustive-deps
    const collected = sup_collections.filter((c) => inMonth(c.at)).reduce((a, c) => a + c.amount, 0);

    // each shop's own running বাকি from its opening due (shopLedger) — picking one shop shows THAT shop's balance; before
    // 2026-11-27 one running sum went over all shops and started at ৳0, so a filtered shop never ended at its real বাকি
    const ledgerRows = (book || []).flatMap((o) => shopLedger(s, o).map((r) => ({ id: r.id, at: r.at, party: o.name, text: `${r.text}${r.state ? ` (${r.state})` : ''}`, dr: r.dr, cr: r.cr, bal: r.bal }))).sort((x, y) => String(y.at).localeCompare(String(x.at)));

    // el = the clicked button — the collection FormPopover points at it
    const openCollect = (outletId = '', el = null) => { setCollect({ outletId, el }); setPay(newPay()); };
    const save = () => {
        sup_recordCollection(collect.outletId, parseFloat(pay.amount), pay.method, 'Office', payExtraOf(pay));
        setCollect(null);
    };
    const openStatement = (outletId) => { setStmtShop(outletId); setTab('statements'); };
    const myStatements = statements.filter((st) => st.supplierId === ME);
    const stmtId = stmtShop || [...book].sort((a, b) => (b.outstanding || 0) - (a.outstanding || 0))[0]?.id;

    return (
        <div>
            <PageHeader title="হিসাব" en="Accounts" subtitle={L('বিক্রি, টাকা আদায় আর কোন দোকানে কত বাকি', 'Sales, money collected and which shop owes how much')} primary={<Button onClick={(e) => openCollect('', e.currentTarget)}><Plus className="h-4 w-4" /> {L('টাকা আদায়', 'Collect money')}</Button>} />
            <HowItWorks
                id="supplier-finance"
                steps={[
                    { icon: Receipt, t: L('বিল / ইনভয়েস', 'Bill / invoice') },
                    { icon: Wallet, t: L('টাকা বা চেক নিন', 'Take cash or cheque') },
                    { icon: CheckCircle2, t: L('জমা হলে বাকি কমে', 'Due drops once it clears') },
                ]}
                note={L('চেক জমা না হওয়া পর্যন্ত বাকি কমে না · বাকির “কতদিন” = সবচেয়ে পুরোনো না-দেওয়া বিল', 'Due does not drop until the cheque clears · “How long” = the oldest unpaid bill')}
            />
            <div data-tour="sup-finance" className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={L('এই মাসে বিক্রি', 'Sales this month')} value={taka(monthSales)} />
                <Stat label={L('এই মাসে আদায়', 'Collected this month')} value={taka(collected)} tone="green" />
                <Stat label={L('ফার্মেসির মোট বাকি', 'Total due from pharmacies')} value={taka(receivable)} tone="red" />
                <Stat label={L('স্টেটমেন্ট নিশ্চিত বাকি', 'Statements not confirmed')} value={fmtNum(myStatements.filter((x) => x.pharmacyStatus !== 'confirmed').length)} tone="amber" />
            </div>
            {(waiting.length > 0 || match) && (
                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                    {match && (
                        <Badge tone={match.same ? 'green' : 'red'}>
                            {match.same ? L(`${ourName}-র খাতার সাথে মিলেছে · ${taka(match.theirs)}`, `Matches ${ourName}'s book · ${taka(match.theirs)}`) : L(`${ourName}-র খাতায় ${taka(match.ours)}, আপনার খাতায় ${taka(match.theirs)}`, `${ourName}'s book ${taka(match.ours)}, your book ${taka(match.theirs)}`)}
                        </Badge>
                    )}
                    {waiting.map((c) => (
                        <Badge key={c.id} tone="amber">{c.pharmacy}: {taka(c.amount)} {L('আদায় — ফার্মেসির "ঠিক আছে"-র অপেক্ষায়', 'collected — waiting for the pharmacy\'s "OK"')}</Badge>
                    ))}
                </div>
            )}
            {/* cheques waiting for the bank — answered here in one tap (cleared = paid, bounced = the due stays) */}
            {cheques.length > 0 && (
                <Card className="mb-3 divide-y divide-line p-0">
                    {cheques.map((c) => (
                        <div key={c.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                            <div className="min-w-0 flex-1">
                                <b>{c.pharmacy}</b> · {taka(c.amount)} <span className="text-xs text-muted">— {payHow(c)}</span>
                            </div>
                            <ChequeActions c={c} />
                        </div>
                    ))}
                </Card>
            )}
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[{ value: 'receivables', label: L('কার কাছে কত বাকি', 'Who owes how much') }, { value: 'invoices', label: L('ইনভয়েস', 'Invoices') }, { value: 'collections', label: L('টাকা আদায়', 'Collections') }, { value: 'statements', label: L('স্টেটমেন্ট', 'Statements') }, { value: 'ledger', label: L('খাতা', 'Ledger') }, { value: 'profit', label: L('লাভ-খরচ', 'Profit & costs') }]}
            />

            {tab === 'profit' && <ProfitBook />}

            {tab === 'invoices' && (
                <DataTable
                    title={L('ইনভয়েসের লিস্ট', 'Invoice list')}
                    search={{ placeholder: L('ইনভয়েস নং / দোকান', 'Invoice no. / shop'), text: (i) => `${i.id} ${i.pharmacy}` }}
                    filters={[
                        { name: 'state', label: L('অবস্থা', 'Status'), placeholder: L('সব', 'All'), toolbar: true, options: [{ value: 'due', label: L('বাকি আছে', 'Has due') }, { value: 'paid', label: L('পরিশোধ', 'Paid') }], test: (i, v) => (v === 'paid' ? i.paid >= i.amount : i.paid < i.amount) },
                        { name: 'pharmacy', label: L('দোকান', 'Shop'), placeholder: L('সব দোকান', 'All shops'), options: [...new Set(sup_invoices.map((i) => i.pharmacy))].map((p) => ({ value: p, label: p })) },
                    ]}
                    rows={invoiceRows}
                    empty={L('এখনো কোনো ইনভয়েস নেই', 'No invoices yet')}
                    columns={[
                        { key: 'id', label: L('ইনভয়েস', 'Invoice'), render: (i) => <div><div className="font-mono text-xs">{i.id}</div><div className="font-medium">{i.pharmacy}</div></div> },
                        { key: 'at', label: L('তারিখ', 'Date'), render: (i) => shortDate(i.at) },
                        { key: 'amount', label: L('মোট', 'Total'), render: (i) => taka(i.amount) },
                        { key: 'paid', label: L('পেইড', 'Paid'), render: (i) => taka(i.paid) },
                        { key: 's', label: L('অবস্থা', 'Status'), render: (i) => (i.paid >= i.amount ? <StatusBadge status="paid" /> : <Badge tone="amber">{L('বাকি', 'Due')} {taka(i.amount - i.paid)}</Badge>) },
                    ]}
                    actions={(i) => (i.paid >= i.amount ? null : { onView: (e) => openCollect(i.outletId, e.currentTarget), viewLabel: L('টাকা নিন', 'Take money'), viewIcon: Wallet })}
                />
            )}

            {tab === 'collections' && (
                <DataTable
                    title={L('টাকা আদায়ের খাতা', 'Collection book')}
                    search={{ placeholder: L('দোকান / কে নিয়েছে', 'Shop / taken by'), text: (c) => `${c.pharmacy} ${c.by || ''} ${c.method || ''}` }}
                    filters={[
                        { name: 'st', label: L('অবস্থা', 'Status'), placeholder: L('সব', 'All'), toolbar: true, options: [{ value: 'ok', label: L('জমা হয়েছে', 'Received') }, { value: 'wait', label: L('অপেক্ষায় (চেক / ফার্মেসি)', 'Waiting (cheque / pharmacy)') }, { value: 'bad', label: L('ফেরত / মেলেনি', 'Bounced / not matched') }], test: (c, v) => (v === 'ok' ? !c.status || c.status === 'confirmed' : v === 'wait' ? c.status === 'pending' || c.cheque?.state === 'pending' : ['bounced', 'disputed'].includes(c.status)) },
                        { name: 'method', label: L('মাধ্যম', 'Method'), placeholder: L('সব মাধ্যম', 'All methods'), options: [...new Set(allCollections.map((c) => c.method).filter(Boolean))].map((m) => ({ value: m, label: m })) },
                    ]}
                    rows={allCollections}
                    empty={L('এখনো কোনো টাকা আদায় লেখা হয়নি', 'No collections written yet')}
                    columns={[
                        { key: 'pharmacy', label: L('দোকান', 'Shop'), render: (c) => <div><div className="font-medium">{c.pharmacy}</div>{c.cheque?.state === 'pending' && <Badge tone="amber">{L('চেক — জমার অপেক্ষায়', 'Cheque — waiting to clear')}</Badge>}{c.cheque?.state === 'cleared' && <Badge tone="green">{L('চেক জমা হয়েছে', 'Cheque cleared')}</Badge>}{c.status === 'bounced' && <Badge tone="red">{L('চেক ফেরত — বাকি রয়ে গেছে', 'Cheque bounced — due remains')}</Badge>}{c.status === 'pending' && !c.cheque && <Badge tone="amber">{L('ফার্মেসি নিশ্চিত করবে', 'Pharmacy will confirm')}</Badge>}{c.status === 'disputed' && <Badge tone="red">{L('ফার্মেসি বলেছে মেলেনি', 'Pharmacy says it does not match')}</Badge>}{c.fromPharmacy && <span className="text-[11px] text-muted">{L('ফার্মেসি থেকে নিজে এসেছে', 'Came from the pharmacy itself')}</span>}</div> },
                        { key: 'amount', label: L('টাকা', 'Amount'), render: (c) => taka(c.amount) },
                        { key: 'method', label: L('মাধ্যম', 'Method'), render: (c) => <div className="space-y-1"><div>{payHow(c)}</div><ChequeActions c={c} /></div> },
                        { key: 'by', label: L('কে নিয়েছে', 'Taken by') },
                        { key: 'at', label: L('তারিখ', 'Date'), render: (c) => shortDate(c.at) },
                    ]}
                />
            )}

            {tab === 'receivables' && (
                <DataTable
                    title={L('কোন দোকানে কত বাকি', 'Which shop owes how much')}
                    search={{ placeholder: L('দোকান / এলাকা', 'Shop / area'), text: (o) => `${o.name} ${o.area || ''}` }}
                    filters={[
                        { name: 'age', label: L('কতদিন', 'How long'), placeholder: L('সব', 'All'), toolbar: true, options: [{ value: 'over', label: L('মেয়াদ পার', 'Overdue') }, { value: '30', label: L('৩০ দিনের বেশি', 'Over 30 days') }], test: (o, v) => { const d = dueBuckets(s, o); return v === 'over' ? d.overdue > 0 : d.oldestDays > 30; } },
                        { name: 'area', label: L('এলাকা', 'Area'), placeholder: L('সব এলাকা', 'All areas'), options: [...new Set(book.map((o) => o.area).filter(Boolean))].map((a) => ({ value: a, label: a })) },
                    ]}
                    actions={(o) => ({
                        onView: (e) => openCollect(o.id, e.currentTarget),
                        viewLabel: L('টাকা নিন', 'Take money'),
                        viewIcon: Wallet,
                        items: [
                            { key: 'stmt', icon: FileText, label: L('স্টেটমেন্ট', 'Statement'), onSelect: () => openStatement(o.id) },
                            { key: 'remind', icon: Send, label: L('মনে করিয়ে দিন', 'Remind'), hint: L('অ্যাপে থাকলে ফ্রি, না থাকলে SMS', 'Free if on the app, else SMS'), onSelect: () => s.sup_remindDue(o.id) },
                            o.phone && { key: 'wa', icon: MessageCircle, label: L('WhatsApp-এ বলুন', 'Tell on WhatsApp'), onSelect: () => window.open(waTo(o.phone, `${s.sup_profile?.name || 'Rahman Medicine'}: আপনার বাকি ${taka(o.outstanding)}। সুবিধামতো দিয়ে দিন — ধন্যবাদ।`), '_blank', 'noreferrer') },
                        ],
                    })}
                    rows={[...book].filter((o) => o.outstanding > 0).sort((a, b) => b.outstanding - a.outstanding)}
                    empty={{ title: L('কোনো দোকানে বাকি নেই', 'No shop has due'), text: L('সব টাকা আদায় হয়ে গেছে।', 'All money is collected.') }}
                    columns={[
                        { key: 'name', label: L('দোকান', 'Shop'), render: (o) => <div><PharmacyLink id={o.id} className="font-medium">{o.name}</PharmacyLink><div className="text-xs text-muted">{o.area}</div></div> },
                        { key: 'outstanding', label: L('বাকি', 'Due'), render: (o) => <b className="tabular-nums text-rose-700">{taka(o.outstanding)}</b> },
                        {
                            key: 'age',
                            label: L('কতদিন', 'How long'),
                            // the OLDEST unpaid bill (money clears the oldest first — util dueBuckets), same rule as the home
                            // "বাজারে বাকি" bar: green within the shop's credit days (15 if none), amber past them, red 30+
                            render: (o) => {
                                const d = dueBuckets(s, o);
                                if (!d.bills.length) return '—';
                                return (
                                    <span className="inline-flex flex-col items-start gap-0.5">
                                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${ageTone(d)}`} title={L('সবচেয়ে পুরোনো না-দেওয়া বিল', 'Oldest unpaid bill')}>{L(`${fmtNum(d.oldestDays)} দিন`, `${fmtNum(d.oldestDays)} days`)}</span>
                                        {d.overdue > 0 && <span className="text-[11px] text-rose-700">{L('মেয়াদ পার', 'Overdue')} {taka(d.overdue)}</span>}
                                    </span>
                                );
                            },
                        },
                    ]}
                />
            )}

            {tab === 'ledger' && (
                <DataTable
                    title={L('খাতা', 'Ledger')}
                    search={{ placeholder: L('দোকান / ডিটেইলস', 'Shop / details'), text: (l) => `${l.party} ${l.text} ${l.id}` }}
                    filters={[
                        { name: 'kind', label: L('ধরন', 'Type'), placeholder: L('সব', 'All'), toolbar: true, options: [{ value: 'dr', label: L('বাকি বাড়ল (ইনভয়েস)', 'Due up (invoice)') }, { value: 'cr', label: L('আদায় / ফেরত', 'Collected / return') }], test: (l, v) => (v === 'dr' ? l.dr > 0 : l.cr > 0) },
                        { name: 'party', label: L('দোকান', 'Shop'), placeholder: L('সব দোকান', 'All shops'), options: [...new Set(ledgerRows.map((l) => l.party))].map((p) => ({ value: p, label: p })) },
                    ]}
                    rows={ledgerRows}
                    empty={L('খাতায় এখনো কিছু নেই', 'Nothing in the ledger yet')}
                    columns={[
                        { key: 'at', label: L('তারিখ', 'Date'), render: (l) => shortDate(l.at) },
                        { key: 'party', label: L('দোকান', 'Shop') },
                        { key: 'text', label: L('ডিটেইলস', 'Details'), hideMobile: true, render: (l) => L(l.text.replace(/^Invoice/, 'ইনভয়েস').replace(/^Collection/, 'আদায়'), l.text) },
                        { key: 'dr', label: L('বাকি বাড়ল', 'Due up'), render: (l) => (l.dr ? taka(l.dr) : '—') },
                        { key: 'cr', label: L('আদায়', 'Collected'), render: (l) => (l.cr ? taka(l.cr) : '—') },
                        { key: 'bal', label: L('ঐ দোকানের বাকি', "That shop's due"), render: (l) => <b>{taka(l.bal)}</b> },
                    ]}
                />
            )}

            {tab === 'statements' && (
                <div className="grid gap-3 md:grid-cols-2">
                    {/* every shop: pick one → this month's ledger → WhatsApp / SMS (works for shops not on the app) */}
                    <ShopStatement outletId={stmtId} onPick={setStmtShop} />
                    {myStatements.map((st) => (
                        <Card key={st.id} className="p-4">
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <div className="font-semibold">{ourName} · {st.month === 'This month' ? L('এই মাস', 'This month') : st.month} <span className="text-xs font-normal text-muted">· {L('অ্যাপে দুই পক্ষ', 'both sides on the app')}</span></div>
                                <Badge tone={st.pharmacyStatus === 'confirmed' ? 'green' : st.pharmacyStatus === 'disputed' ? 'red' : 'amber'}>
                                    {st.pharmacyStatus === 'confirmed' ? L('ফার্মেসি নিশ্চিত করেছে', 'Pharmacy confirmed') : st.pharmacyStatus === 'disputed' ? L('আপত্তি', 'Disputed') : L('নিশ্চিত হওয়া বাকি', 'Not confirmed yet')}
                                </Badge>
                            </div>
                            <dl>
                                <KV k={L('শুরুর বাকি', 'Opening due')} v={taka(st.opening)} />
                                <KV k={L('কেনা', 'Bought')} v={taka(st.purchases)} />
                                <KV k={L('টাকা পাওয়া', 'Money received')} v={`− ${taka(st.payments)}`} />
                                <KV k={L('ফেরত', 'Returns')} v={`− ${taka(st.returns)}`} />
                                <div className="border-t border-dashed border-line"><KV k={<b>{L('শেষ বাকি', 'Closing due')}</b>} v={<b>{taka(st.closing)}</b>} /></div>
                            </dl>
                            {st.pharmacyStatus !== 'confirmed' && (
                                <Button className="mt-3 w-full" variant="outline" onClick={() => bizUpdate('statements', st.id, { sentAt: new Date().toISOString() }, L('স্টেটমেন্ট পাঠানো — ফার্মেসি দেখে নিশ্চিত বা আপত্তি করবে', 'Statement sent — the pharmacy will confirm or dispute'))}>
                                    <Send className="h-4 w-4" /> {st.sentAt ? L('আবার পাঠান', 'Send again') : L('ফার্মেসিকে পাঠান', 'Send to pharmacy')}
                                </Button>
                            )}
                        </Card>
                    ))}
                    <Card className="p-4">
                        <div className="flex items-center gap-2 font-semibold"><Lock className="h-4 w-4" /> {L('দুই পক্ষের হিসাব মেলানো', 'Matching both sides')}</div>
                        <p className="mt-1 text-sm text-muted">{L('অ্যাপে নেই এমন দোকানকে উপরের স্টেটমেন্ট WhatsApp বা SMS-এ পাঠান। দোকান অ্যাপে যুক্ত হলে দুই পক্ষ মিলিয়ে নিশ্চিত করতে পারবে।', 'Send the statement above by WhatsApp or SMS to shops not on the app. Once the shop joins the app, both sides can match and confirm.')}</p>
                    </Card>
                </div>
            )}

            <FormPopover
                open={!!collect}
                onOpenChange={(o) => !o && setCollect(null)}
                anchor={collect?.el}
                placement="bottom-end"
                width={320}
                sheetMaxH="75vh"
                title={L('টাকা আদায় লিখুন', 'Write collection')}
                saveDisabled={!collect?.outletId || !payOk(pay)}
                onSave={save}
            >
                {collect && (
                    <div className="space-y-3">
                        <Field label={L('দোকান', 'Shop')}>
                            <Select value={collect.outletId} onChange={(e) => setCollect({ ...collect, outletId: e.target.value })}>
                                <option value="">{L('— বাছুন —', '— Pick —')}</option>
                                {book.map((o) => <option key={o.id} value={o.id}>{o.name} — {L('বাকি', 'due')} {taka(o.outstanding)}</option>)}
                            </Select>
                        </Field>
                        {/* the one collection form (CollectForm.jsx): ready amounts, নগদ / bKash / Nagad / Rocket / চেক */}
                        <PayFields outletId={collect.outletId} value={pay} onChange={setPay} autoFocus={!!collect.outletId} />
                        {collect.outletId && <p className="text-xs text-muted">{afterSave(collect.outletId, pay.method)}</p>}
                    </div>
                )}
            </FormPopover>
        </div>
    );
}

/**
 * One shop's statement for this month from the supplier's own book (any shop, on the app or not):
 * শুরুর বাকি + নতুন মাল − টাকা পাওয়া − ফেরত = এখন বাকি (= the book's outstanding). Opening is worked back from the
 * closing, so the card always agrees with "কার কাছে কত বাকি". Cheques not cleared yet are shown, not counted.
 */
function shopStatement(s, o) {
    const start = new Date();
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
    const from = start.toISOString();
    const inPeriod = (x) => String(x.at) >= from;
    const cols = (s.sup_collections || []).filter((c) => c.outletId === o.id);
    const rows = [
        ...(s.sup_invoices || []).filter((i) => i.outletId === o.id).map((i) => ({ id: i.id, at: i.at, text: lx(`ইনভয়েস ${i.id}`, `Invoice ${i.id}`), dr: i.amount, cr: 0, kind: 'order' })),
        ...cols.filter((c) => !c.status || c.status === 'confirmed').map((c) => ({ id: c.id, at: c.at, text: lx(`টাকা — ${payHow(c)}`, `Money — ${payHow(c)}`), dr: 0, cr: c.amount, kind: 'pay' })),
        ...(s.sup_creditNotes || []).filter((c) => !c.own && (c.outletId ? c.outletId === o.id : c.pharmacy === o.name)).map((c) => ({ id: c.id, at: c.at, text: lx(`ফেরত (${cnKind(c.kind)})`, `Return (${cnKind(c.kind)})`), dr: 0, cr: c.amount, kind: 'return' })),
    ]
        .filter(inPeriod)
        .sort((a, b) => String(a.at).localeCompare(String(b.at)));
    const sum = (k) => rows.filter((r) => r.kind === k).reduce((a, r) => a + (r.dr || r.cr), 0);
    const orders = sum('order');
    const payments = sum('pay');
    const returns = sum('return');
    const closing = Math.round(o.outstanding || 0);
    const opening = Math.round(closing - orders + payments + returns);
    let bal = opening;
    return {
        month: start.toLocaleDateString('bn-BD', { month: 'long' }), // stays Bangla: goes into the WhatsApp text
        monthUi: start.toLocaleDateString(lx('bn-BD', 'en-GB'), { month: 'long' }),
        opening, orders, payments, returns, closing,
        rows: rows.map((r) => ({ ...r, bal: (bal += r.dr - r.cr) })),
        waitingCheques: cols.filter((c) => c.cheque?.state === 'pending'),
    };
}

// fixed = shown on one pharmacy's page (no shop picker)
export function ShopStatement({ outletId, onPick, fixed = false }) {
    const s = useStore();
    const book = s.supplierOutletBook || [];
    const o = book.find((x) => x.id === outletId);
    if (!o) return null;
    const st = shopStatement(s, o);
    const due = dueBuckets(s, o);
    const oldest = due.bills[0];
    const from = s.sup_profile?.name || 'Rahman Medicine';
    const oldLine = oldest ? `সবচেয়ে পুরোনো বিল ${oldest.opening ? 'আগের বাকি' : oldest.id} — ${fmtNum(oldest.days)} দিন (${taka(oldest.due)})` : '';
    const wa = [`${from} — ${o.name}-এর হিসাব (${st.month})`, `শুরুর বাকি ${taka(st.opening)}`, `নতুন মাল ${taka(st.orders)}`, `টাকা দিয়েছেন ${taka(st.payments)}`, st.returns ? `ফেরত ${taka(st.returns)}` : '', `এখন বাকি ${taka(st.closing)}`, oldLine, 'কোনো অমিল থাকলে জানাবেন। ধন্যবাদ।'].filter(Boolean).join('\n');
    const sms = `${from}: ${o.name}-এর বাকি ${taka(st.closing)}${oldest ? `, সবচেয়ে পুরোনো বিল ${fmtNum(oldest.days)} দিনের` : ''}। ধন্যবাদ।`;
    const { L } = s;
    const oldLineUi = oldest ? L(oldLine, `Oldest bill ${oldest.opening ? 'old due' : oldest.id} — ${fmtNum(oldest.days)} days (${taka(oldest.due)})`) : '';
    return (
        <Card className="p-4 md:col-span-2">
            {!fixed && (
            <Field label={L('কোন দোকানের স্টেটমেন্ট', 'Statement of which shop')}>
                <Select value={o.id} onChange={(e) => onPick(e.target.value)}>
                    {[...book].sort((a, b) => (b.outstanding || 0) - (a.outstanding || 0)).map((x) => (
                        <option key={x.id} value={x.id}>
                            {x.name} — {L('বাকি', 'due')} {taka(x.outstanding || 0)}
                        </option>
                    ))}
                </Select>
            </Field>
            )}
            <div className={fixed ? "grid gap-4 md:grid-cols-2" : "mt-3 grid gap-4 md:grid-cols-2"}>
                <dl>
                    <div className="mb-1 text-sm font-semibold">{o.name} · {st.monthUi}</div>
                    <KV k={L('শুরুর বাকি', 'Opening due')} v={taka(st.opening)} />
                    <KV k={L('নতুন মাল', 'New goods')} v={taka(st.orders)} />
                    <KV k={L('টাকা পাওয়া', 'Money received')} v={`− ${taka(st.payments)}`} />
                    <KV k={L('ফেরত', 'Returns')} v={`− ${taka(st.returns)}`} />
                    <div className="border-t border-dashed border-line"><KV k={<b>{L('এখন বাকি', 'Due now')}</b>} v={<b className="text-rose-700">{taka(st.closing)}</b>} /></div>
                    {oldest && <p className="mt-1 text-xs text-muted">{oldLineUi}</p>}
                    {st.waitingCheques.map((c) => <p key={c.id} className="mt-1 text-xs text-amber-800">{L('ধরা হয়নি: ', 'Not counted: ')}{payHow(c)} · {taka(c.amount)} — {L('জমার অপেক্ষায়', 'waiting to clear')}</p>)}
                </dl>
                <ul className="max-h-56 space-y-1 overflow-y-auto text-sm">
                    {!st.rows.length && <li className="text-muted">{L('এ মাসে কোনো লেনদেন নেই', 'No transactions this month')}</li>}
                    {st.rows.map((r) => (
                        <li key={r.id} className="flex items-baseline justify-between gap-2 border-b border-line/60 pb-1">
                            <span className="min-w-0">
                                <span className="text-xs text-muted">{shortDate(r.at)}</span> {r.text}
                            </span>
                            <span className="shrink-0 tabular-nums">
                                {r.dr ? taka(r.dr) : `− ${taka(r.cr)}`} <span className="text-xs text-muted">= {taka(r.bal)}</span>
                            </span>
                        </li>
                    ))}
                </ul>
            </div>
            {o.phone ? (
                <div className="mt-3 grid grid-cols-2 gap-2">
                    <a href={waTo(o.phone, wa)} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-700">
                        <MessageCircle className="h-4 w-4" /> {L('WhatsApp-এ পাঠান', 'Send on WhatsApp')}
                    </a>
                    <a href={smsTo(o.phone, sms)} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-line text-sm hover:bg-slate-50" title={L('আপনার ফোনের SMS থেকে যাবে', 'Goes from your phone SMS')}>
                        <MessageSquareText className="h-4 w-4" /> SMS
                    </a>
                </div>
            ) : (
                <p className="mt-3 text-xs text-muted">{L('দোকানের ফোন নম্বর নেই — ফার্মেসি পাতায় যোগ করলে পাঠাতে পারবেন।', 'No shop phone number — add it on the Pharmacies page to send.')}</p>
            )}
        </Card>
    );
}
