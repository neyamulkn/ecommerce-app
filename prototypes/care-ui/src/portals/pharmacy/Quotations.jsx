// Quotations / Draft orders (Agent P1) — a customer asks by phone / WhatsApp: build the list with prices,
// send the quote by SMS, then convert to a sale (POS, prices & stock re-checked) or let it expire.

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, FileText, Send, ShoppingCart, Clock, Trash2, Search, Phone, MessageCircle, Store, Pencil, Ban } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { SMS_TEMPLATES, fillTemplate } from '../../mock/slices/pharmacySales';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, QtyStepper, Segmented, Select, Stat, ChipTabs, Modal, StatusBadge } from '../../ui/kit';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import RowActions from '../../ui/RowActions';
import { taka, unitBase, unitName, daysFromNow, daysUntil, fmtDate, fmtTime, fmtNum, fmtQty, isToday, cx } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { CustomerChip, CustomerPickerSheet } from './P1_CustomerPicker';
import { digits } from './P1_counter';

const SOURCE = {
    phone: { bn: 'ফোন', icon: Phone },
    whatsapp: { bn: 'WhatsApp', icon: MessageCircle },
    counter: { bn: 'কাউন্টার', icon: Store },
};

/** Effective status: an open quote past its date shows as expired. */
const statusOf = (q) => (['draft', 'sent'].includes(q.status) && daysUntil(q.validTill) < 0 ? 'expired' : q.status);
const STATUS_MAP = {
    draft: { bn: 'খসড়া', en: 'Draft', tone: 'slate' },
    sent: { bn: 'পাঠানো', en: 'Sent', tone: 'blue' },
    converted: { bn: 'বিক্রি হয়েছে', en: 'Converted', tone: 'green' },
    expired: { bn: 'মেয়াদ শেষ', en: 'Expired', tone: 'red' },
};

function priceLines(lines, medicineById, discountPct) {
    const rows = lines.map((l) => {
        const med = medicineById(l.medicineId);
        const gross = med ? l.qty * unitBase(med, l.unit) * med.mrp : 0;
        return { ...l, med, gross };
    });
    const gross = rows.reduce((a, r) => a + r.gross, 0);
    const total = Math.round(gross * (1 - (discountPct || 0) / 100));
    return { rows, gross, total };
}

export default function Quotations() {
    const { sales_quotes = [], medicineById, sendToPos, sales_sendSms, sales_setQuoteStatus, L } = useStore();
    const navigate = useNavigate();
    const [tab, setTab] = useState('open');
    const [edit, setEdit] = useState(null); // quote object or {} for new

    const withStatus = sales_quotes.map((q) => ({ ...q, eff: statusOf(q) }));
    const lists = {
        open: withStatus.filter((q) => ['draft', 'sent'].includes(q.eff)),
        converted: withStatus.filter((q) => q.eff === 'converted'),
        expired: withStatus.filter((q) => q.eff === 'expired'),
    };
    const QF0 = { search: '', source: '' };
    const [qf, setQf] = useState(QF0);
    const list = lists[tab].filter((q) => !qf.source || (q.source || 'phone') === qf.source).filter((q) => {
        const s = qf.search.trim().toLowerCase();
        return !s || `${q.id} ${q.name} ${q.phone || ''} ${q.lines.map((l) => medicineById(l.medicineId)?.brand || '').join(' ')}`.toLowerCase().includes(s);
    });
    const qtbl = useLocalTable(list, { perPage: 25, resetOn: [qf, tab] });
    const openValue = lists.open.reduce((a, q) => a + q.total, 0);

    const send = (q) => {
        const { rows } = priceLines(q.lines, medicineById, q.discountPct);
        const text = fillTemplate(SMS_TEMPLATES.quote, {
            quote: q.id,
            items: rows.map((r) => `${r.med?.brand} ${fmtQty(r.qty, r.unit)}`).join(', '),
            total: taka(q.total),
            valid: fmtDate(q.validTill),
        });
        sales_sendSms({ to: q.name, phone: q.phone, kind: 'quote', text, ref: q.id });
        if (q.status === 'draft') sales_setQuoteStatus(q.id, 'sent', { sentAt: new Date().toISOString() });
    };

    const convert = (q) => {
        sendToPos(q.lines, { quoteId: q.id, customerId: q.customerId || undefined, customerName: q.customerId ? undefined : q.name, discount: { mode: 'pct', value: q.discountPct || 0 }, title: `কোটেশন ${q.id}` });
        navigate('/pharmacy/pos');
    };

    return (
        <div>
            <PageHeader
                title="কোটেশন ও খসড়া অর্ডার"
                en="Quotations"
                subtitle={L('ফোন বা WhatsApp-এ চাওয়া ওষুধের দাম পাঠান — কনফার্ম হলে এক চাপে বিক্রি', 'Quote phone / WhatsApp requests, convert to sale in one tap')}
                primary={{ label: L('নতুন কোটেশন', 'New quotation'), icon: Plus, onClick: () => setEdit({}) }}
            />
            <HowItWorks
                id="ph-quotations"
                steps={[
                    { icon: FileText, t: 'দামের লিস্ট বানান' },
                    { icon: MessageCircle, t: 'কাস্টমারকে পাঠান' },
                    { icon: ShoppingCart, t: 'কনফার্ম হলে বিক্রি' },
                ]}
                note="“বিক্রিতে নিন” চাপলে POS আজকের দাম আর স্টক আবার মিলিয়ে নেয়; মেয়াদ পেরোলে নতুন দামে আবার বানান।"
            />
            <div className="mb-3 grid grid-cols-3 gap-2">
                <Stat label={L('চালু', 'Open')} value={fmtNum(lists.open.length)} hint={taka(openValue)} />
                <Stat label={L('বিক্রি হয়েছে', 'Converted')} value={fmtNum(lists.converted.length)} tone="green" />
                <Stat label={L('মেয়াদ শেষ', 'Expired')} value={fmtNum(lists.expired.length)} tone="red" />
            </div>
            <ChipTabs
                value={tab}
                onChange={setTab}
                aria-label={L('কোটেশনের অবস্থা', 'Quote status')}
                items={[
                    { value: 'open', label: L('চালু', 'Open'), count: fmtNum(lists.open.length) },
                    { value: 'converted', label: L('বিক্রি হয়েছে', 'Converted'), count: fmtNum(lists.converted.length) },
                    { value: 'expired', label: L('মেয়াদ শেষ', 'Expired'), count: fmtNum(lists.expired.length) },
                ]}
            />
            {!lists[tab].length ? (
                <Card>
                    {tab === 'open' ? (
                        <EmptyState icon={FileText} title={L('কোনো চালু কোটেশন নেই', 'No open quotations')} text={L('কাস্টমার ফোনে বা WhatsApp-এ দাম জানতে চাইলে এখান থেকে কোটেশন পাঠান।', 'Create one when a customer asks for prices')} actionLabel={L('নতুন কোটেশন', 'New quotation')} onAction={() => setEdit({})} />
                    ) : (
                        <EmptyState icon={FileText} tone="slate" title={tab === 'converted' ? L('এখনো কোনো কোটেশন বিক্রি হয়নি', 'Nothing converted yet') : L('কোনো মেয়াদ শেষ কোটেশন নেই', 'No expired quotations')} text={tab === 'converted' ? L('কাস্টমার কনফার্ম করলে "বিক্রিতে নিন" চাপুন — এখানে চলে আসবে।', 'Converted quotes show here') : L('যেসব কোটেশনের সময় পেরিয়ে গেছে সেগুলো এখানে থাকবে।', 'Quotes past their date show here')} />
                    )}
                </Card>
            ) : (
            <>
            {/* the same card header + full-width table + paging + row actions as every list */}
            <DataTableFilters
                variant="dropdown"
                title={L('কোটেশনের লিস্ট', 'Quotations')}
                className="mb-3"
                manual={false}
                debounceMs={200}
                filters={qf}
                setFilters={setQf}
                onReset={() => setQf(QF0)}
                fields={[
                    { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: L('নাম / ফোন / ওষুধ / নম্বর', 'Name / phone / medicine / no.') },
                    { name: 'source', type: 'select', showInToolbar: true, label: L('কোথা থেকে', 'Source'), placeholder: L('সব জায়গা', 'All sources'), options: Object.entries(SOURCE).map(([value, s]) => ({ value, label: s.bn })) },
                ]}
            />
            <DataTable
                columns={[
                    { label: L('কোটেশন', 'Quote'), width: '170px' },
                    { label: L('কাস্টমার', 'Customer'), width: '170px' },
                    { label: L('কবে', 'When'), width: '150px' },
                    { label: L('ওষুধ', 'Medicines'), width: '260px' },
                    { label: L('বৈধ', 'Valid'), width: '130px' },
                    { label: L('মোট', 'Total'), width: '100px', className: 'text-right' },
                    { label: L('কাজ', 'Actions'), width: '190px', className: 'text-right' },
                ]}
                data={qtbl.data}
                rowKey={(q) => q.id}
                notFoundMessage={L('এই বাছাইয়ে কিছু নেই — ওপরে ফিল্টার বদলান।', 'Nothing matches')}
                renderRow={(q) => {
                    const S = SOURCE[q.source] || SOURCE.phone;
                    const left = daysUntil(q.validTill);
                    return (
                        <DataTableRow key={q.id}>
                            <DataTableCell>
                                <div className="font-medium">{q.id}</div>
                                <span className="mt-0.5 flex flex-wrap gap-1">
                                    <StatusBadge status={q.eff} map={STATUS_MAP} />
                                    {q.discountPct > 0 && <Badge tone="green">ছাড় {fmtNum(q.discountPct)}%</Badge>}
                                </span>
                            </DataTableCell>
                            <DataTableCell>
                                <div className="truncate">{q.name}</div>
                                <div className="text-xs text-muted">{q.phone || '—'}</div>
                            </DataTableCell>
                            <DataTableCell className="text-xs text-muted">
                                {S.bn} · {isToday(q.at) ? `আজ ${fmtTime(q.at)}` : fmtDate(q.at)}
                            </DataTableCell>
                            <DataTableCell truncate className="text-xs">{q.lines.map((l) => `${medicineById(l.medicineId)?.brand || '?'} ${fmtQty(l.qty, l.unit)}`).join(', ')}</DataTableCell>
                            <DataTableCell className="text-xs">{q.eff === 'converted' ? `বিল ${q.invoiceId || '—'}` : left >= 0 ? `${left === 0 ? 'আজ' : `${fmtNum(left)} দিন`} পর্যন্ত` : <span className="text-rose-600">{fmtDate(q.validTill)} শেষ</span>}</DataTableCell>
                            <DataTableCell className="text-right font-semibold tabular-nums">{taka(q.total)}</DataTableCell>
                            <DataTableCell>
                                {q.eff === 'converted' ? null : q.eff === 'expired' ? (
                                    <RowActions onView={() => setEdit({ ...q, id: undefined, status: 'draft', validTill: daysFromNow(2), copyOf: q.id })} viewLabel={L('আবার তৈরি', 'Re-quote')} viewIcon={Clock} />
                                ) : (
                                    <RowActions
                                        onView={() => convert(q)}
                                        viewLabel={L('বিক্রিতে নিন', 'To sale')}
                                        viewIcon={ShoppingCart}
                                        items={[
                                            { key: 'sms', icon: Send, label: q.status === 'sent' ? L('আবার SMS', 'Resend SMS') : 'SMS', disabled: digits(q.phone).length < 11, onSelect: () => send(q) },
                                            { key: 'edit', icon: Pencil, label: L('বদলান', 'Edit'), onSelect: () => setEdit(q) },
                                            { key: 'expire', icon: Ban, label: L('বন্ধ করুন', 'Expire'), danger: true, onSelect: () => sales_setQuoteStatus(q.id, 'expired', { validTill: daysFromNow(-1) }) },
                                        ]}
                                    />
                                )}
                            </DataTableCell>
                        </DataTableRow>
                    );
                }}
                footer={<DataTablePagination type={qtbl.type} meta={qtbl.meta} page={qtbl.page} setPage={qtbl.setPage} perPage={qtbl.perPage} onPerPageChange={qtbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={qtbl.loadMore} />}
                mobileCard={(q) => {
                    const S = SOURCE[q.source] || SOURCE.phone;
                    const left = daysUntil(q.validTill);
                    return (
                        <Card key={q.id} className="p-3.5">
                            <div className="flex items-start gap-3">
                                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
                                    <S.icon className="h-5 w-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                        {q.id} · {q.name}
                                        <StatusBadge status={q.eff} map={STATUS_MAP} />
                                        {q.discountPct > 0 && <Badge tone="green">ছাড় {fmtNum(q.discountPct)}%</Badge>}
                                    </div>
                                    <div className="text-xs text-muted">
                                        {S.bn} · {isToday(q.at) ? `আজ ${fmtTime(q.at)}` : fmtDate(q.at)} · {q.phone || '—'} ·{' '}
                                        {q.eff === 'converted' ? `বিল ${q.invoiceId || '—'}` : left >= 0 ? `${left === 0 ? 'আজ' : `${fmtNum(left)} দিন`} পর্যন্ত বৈধ` : `${fmtDate(q.validTill)} শেষ`}
                                    </div>
                                    <div className="mt-1.5 text-sm text-slate-700">{q.lines.map((l) => `${medicineById(l.medicineId)?.brand || '?'} ${fmtQty(l.qty, l.unit)}`).join(', ')}</div>
                                    {q.note && <div className="mt-1 text-xs text-muted">“{q.note}”</div>}
                                </div>
                                <b className="tabular-nums">{taka(q.total)}</b>
                            </div>
                            {q.eff !== 'converted' && (
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {q.eff !== 'expired' ? (
                                        <>
                                            <Button className="flex-1" onClick={() => convert(q)}>
                                                <ShoppingCart className="h-4 w-4" /> {L('বিক্রিতে নিন', 'Convert to sale')}
                                            </Button>
                                            <Button variant="outline" disabled={digits(q.phone).length < 11} onClick={() => send(q)}>
                                                <Send className="h-4 w-4" /> {q.status === 'sent' ? L('আবার SMS', 'Resend') : 'SMS'}
                                            </Button>
                                            <Button size="icon" variant="outline" onClick={() => setEdit(q)} aria-label={L('বদলান', 'Edit')}>
                                                <Pencil className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" className="text-rose-600" onClick={() => sales_setQuoteStatus(q.id, 'expired', { validTill: daysFromNow(-1) })}>
                                                <Ban className="h-4 w-4" /> {L('বন্ধ করুন', 'Expire')}
                                            </Button>
                                        </>
                                    ) : (
                                        <Button variant="outline" className="flex-1" onClick={() => setEdit({ ...q, id: undefined, status: 'draft', validTill: daysFromNow(2), copyOf: q.id })}>
                                            <Clock className="h-4 w-4" /> {L('নতুন দামে আবার তৈরি', 'Re-quote at today’s price')}
                                        </Button>
                                    )}
                                </div>
                            )}
                        </Card>
                    );
                }}
            />
            </>
            )}

            {edit && <QuoteForm initial={edit} onClose={() => setEdit(null)} onSend={send} />}
        </div>
    );
}

function QuoteForm({ initial, onClose, onSend }) {
    const { medicines, medicineById, stockOf, customers, sales_customerTerms = {}, sales_saveQuote, L, lang } = useStore();
    const [f, setF] = useState(() => ({
        source: 'phone',
        customerId: 0,
        name: '',
        phone: '',
        lines: [],
        discountPct: 0,
        note: '',
        ...initial,
        validDays: initial.validTill ? Math.max(1, daysUntil(initial.validTill)) : 2,
    }));
    const [q, setQ] = useState('');
    const [picker, setPicker] = useState(false);
    const results = useMemo(() => {
        const s = q.trim();
        return s ? searchMeds(medicines, s, { limit: 6 }) : [];
    }, [q, medicines]);
    const { rows, gross, total } = priceLines(f.lines, medicineById, f.discountPct);
    const cust = customers.find((c) => c.id === f.customerId);
    const name = f.customerId ? cust?.name : f.name;
    const phone = f.customerId ? cust?.phone : f.phone;
    const ok = f.lines.length > 0 && name?.trim();

    const pickCustomer = (id) => {
        const c = customers.find((x) => x.id === id);
        setF((p) => ({ ...p, customerId: id, name: c?.name || '', phone: c?.phone || '', discountPct: sales_customerTerms[id]?.discountPct || 0 }));
    };
    const addMed = (m) => {
        const unit = m.sell.includes('Strip') ? 'Strip' : m.sell[0];
        setF((p) => ({ ...p, lines: p.lines.some((l) => l.medicineId === m.id && l.unit === unit) ? p.lines : [...p.lines, { medicineId: m.id, unit, qty: 1 }] }));
        setQ('');
    };
    const setLine = (i, patch) => setF((p) => ({ ...p, lines: p.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));

    const save = (andSend) => {
        const row = {
            id: initial.id,
            source: f.source,
            customerId: f.customerId,
            name,
            phone: phone || '',
            lines: f.lines,
            discountPct: Number(f.discountPct) || 0,
            total,
            validTill: daysFromNow(Number(f.validDays) || 1),
            note: f.note,
            status: initial.id ? (initial.status === 'expired' ? 'draft' : initial.status) : 'draft',
        };
        const id = sales_saveQuote(row);
        if (andSend) onSend({ ...row, id });
        onClose();
    };

    return (
        // Modal (wide): multi-part quote (customer + lines + terms) — must be finished; closing with lines asks first.
        // The customer picker opens as the next step (the kit hides this Modal while it is open).
        <Modal
            open
            onClose={onClose}
            wide
            dirty={f.lines.length > 0 && !initial.id}
            dirtyText={L('কোটেশনের ওষুধগুলো সেভ হয়নি — বন্ধ করলে মুছে যাবে।', 'This quote is not saved yet.')}
            title={initial.id ? `${L('কোটেশন', 'Quotation')} ${initial.id}` : initial.copyOf ? `${L('আবার কোটেশন', 'Re-quote')} (${initial.copyOf})` : L('নতুন কোটেশন', 'New quotation')}
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" disabled={!ok} onClick={() => save(false)}>
                        {L('ড্রাফট সেভ', 'Save draft')}
                    </Button>
                    <Button className="flex-[2]" disabled={!ok || digits(phone).length < 11} onClick={() => save(true)}>
                        <Send className="h-4 w-4" /> {L('সেভ + SMS পাঠান', 'Save + send SMS')} · {taka(total)}
                    </Button>
                </div>
            }
        >
            <div className="space-y-4">
                <Segmented
                    value={f.source}
                    onChange={(source) => setF({ ...f, source })}
                    options={Object.entries(SOURCE).map(([value, s]) => ({ value, label: s.bn }))}
                />
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('কাস্টমার', 'Customer')}</div>
                    <CustomerChip customerId={f.customerId} onClick={() => setPicker(true)} discountPct={f.discountPct} />
                    {!f.customerId && (
                        <div className="mt-2 grid grid-cols-2 gap-2">
                            <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={L('নাম (খাতায় না থাকলে)', 'Name (if not saved)')} />
                            <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                        </div>
                    )}
                </div>

                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('ওষুধ', 'Medicines')}</div>
                    <div className="relative">
                        <div className="flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:ring-2 focus-within:ring-brand-500">
                            <Search className="h-4 w-4 text-slate-400" />
                            <input className="h-full w-full bg-transparent outline-none" placeholder={L('ওষুধ / জেনেরিক খুঁজুন', 'Search medicine / generic')} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && results[0] && addMed(results[0])} />
                        </div>
                        {results.length > 0 && (
                            <div className="absolute inset-x-0 top-12 z-10 overflow-hidden rounded-xl border border-line bg-white shadow-lg">
                                {results.map((m) => (
                                    <button key={m.id} type="button" onClick={() => addMed(m)} className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50">
                                        <span>
                                            {m.brand} <span className="text-xs text-muted">· {m.generic}</span>
                                        </span>
                                        <span className={cx('text-xs', stockOf(m.id) > 0 ? 'text-emerald-700' : 'text-rose-600')}>{stockOf(m.id) > 0 ? fmtQty(stockOf(m.id), m.pack) : L('স্টকে নেই', 'Out of stock')}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="mt-2 space-y-2">
                        {rows.map((r, i) => {
                            const short = r.med && r.qty * unitBase(r.med, r.unit) > stockOf(r.medicineId);
                            return (
                                <div key={`${r.medicineId}-${i}`} className="rounded-xl border border-line p-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="truncate font-medium">{r.med?.brand}</div>
                                            <div className={cx('text-xs', short ? 'text-amber-700' : 'text-muted')}>
                                                {taka(unitBase(r.med, r.unit) * r.med.mrp)}/{unitName(r.unit, lang)} {short && `· ${L('স্টক কম — আনিয়ে দিতে হবে', 'short — needs sourcing')}`}
                                            </div>
                                        </div>
                                        <b className="tabular-nums">{taka(r.gross)}</b>
                                    </div>
                                    <div className="mt-2 flex items-center gap-2">
                                        <Select value={r.unit} onChange={(e) => setLine(i, { unit: e.target.value, qty: 1 })} className="h-12 w-28">
                                            {r.med.sell.map((u) => (
                                                <option key={u} value={u}>
                                                    {unitName(u, lang)}
                                                </option>
                                            ))}
                                        </Select>
                                        <div className="w-32">
                                            <QtyStepper value={r.qty} onChange={(v) => setLine(i, { qty: Math.max(1, v) })} />
                                        </div>
                                        <button className="ml-auto grid h-11 w-11 place-items-center rounded-xl text-rose-600 hover:bg-rose-50" onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })} aria-label={L('বাদ দিন', 'Remove')}>
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                        {!rows.length && <p className="rounded-xl bg-slate-50 p-3 text-sm text-muted">{L('উপরে খুঁজে ওষুধ যোগ করুন', 'Search above to add medicines')}</p>}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <Field label={L('ছাড় %', 'Discount %')} hint={f.customerId && sales_customerTerms[f.customerId]?.discountPct ? L('কাস্টমারের ডিফল্ট', 'customer default') : undefined}>
                        <Input inputMode="decimal" value={f.discountPct} onChange={(e) => setF({ ...f, discountPct: e.target.value })} />
                    </Field>
                    <Field label={L('কত দিন বৈধ', 'Valid for (days)')} hint={L('এর পরে এই দাম আর চলবে না', 'After this the price no longer holds')}>
                        <div className="flex gap-1.5">
                            {[1, 2, 3, 7].map((d) => (
                                <button key={d} type="button" aria-pressed={Number(f.validDays) === d} onClick={() => setF({ ...f, validDays: d })} className={cx('h-11 flex-1 rounded-xl text-sm ring-1', Number(f.validDays) === d ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                                    {fmtNum(d)}
                                </button>
                            ))}
                        </div>
                    </Field>
                </div>
                <Field label={L('নোট', 'Note')}>
                    <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="যেমন: বিকেলে লোক পাঠাবে" />
                </Field>
                <div className="flex justify-between rounded-xl bg-brand-50 p-3 text-sm text-brand-900">
                    <span>
                        {L('গায়ের দাম', 'MRP')} {taka(gross)} {f.discountPct > 0 && `− ${fmtNum(Number(f.discountPct))}%`}
                    </span>
                    <b className="tabular-nums">{taka(total)}</b>
                </div>
            </div>
            <CustomerPickerSheet open={picker} onClose={() => setPicker(false)} value={f.customerId} onPick={pickCustomer} />
        </Modal>
    );
}
