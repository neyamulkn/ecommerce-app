// Product Catalog & pricing — companies, products from the platform medicine master (lib/master.js), trade rate, availability.
// A product not in the master: the supplier writes it (own row, usable at once) and Admin reviews it like a pharmacy's.

import { useState } from 'react';
import { Plus, Pencil, Package, Search } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, FormPopover, Input, Menu, Modal, PageHeader, Select } from '../../ui/kit';
import ComboPick from '../../ui/ComboPick';
import { masterOf } from '../../lib/master';
import { taka, fmtNum, fmtQty, cx } from '../../lib/format';
import { medFields, searchItems, searchMeds } from '../../lib/search';
import { Toggle } from '../admin/common';
import DataTable, { DataTableCell, DataTableRow } from '@backend/components/table/DataTable';
import DataTableFilters from '@backend/components/table/DataTableFilters';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { openAsks } from '../../mock/slices/supplierTrade';

export default function Catalog() {
    const st = useStore();
    const { sup_catalog, sup_profile, medicineById, bizUpdate, bizSet, L } = st;
    const medicines = masterOf(st); // the platform master — same ids as pharmacies, doctors, patients
    const [newMed, setNewMed] = useState(null); // product not in the master → the supplier writes it
    const [edit, setEdit] = useState(null); // draft { rate, minQty } of the row whose rate popover is open

    // Admin's ONE company list (same names the pharmacies use → "who supplies Square" finds this supplier)
    const allCompanies = [...new Set([...(st.adm_manufacturers || []).map((m) => m.short), ...medicines.map((m) => m.company)])].filter((c) => c && c !== '—' && !sup_profile.companies.includes(c)).sort();
    // card header filters (core DataTableFilters) + paging; search = the shared one (brand, Bangla name, generic, typos)
    const CF0 = { search: '', company: '', avail: '' };
    const [cf, setCf] = useState(CF0);
    const byCompany = sup_catalog.filter((c) => !cf.company || medicineById(c.medicineId)?.company === cf.company).filter((c) => !cf.avail || (cf.avail === 'yes' ? c.available : !c.available));
    const rows = searchItems(byCompany, cf.search, (c) => medFields(medicineById(c.medicineId) || {}));
    const ctbl = useLocalTable(rows, { perPage: 25, resetOn: [cf] });
    // "দর বদলান" — a FormPopover at its own button (never inside ⋮: a popover needs its anchor)
    const rateBtn = (c, m, labelled = false) => (
        <FormPopover
            title={L(`দর — ${m.brand}`, `Rate — ${m.brand}`)}
            placement="bottom-end"
            onOpenChange={(o) => o && setEdit({ rate: c.rate ?? '', minQty: c.minQty ?? '' })}
            saveDisabled={!String(edit?.rate ?? '').trim()}
            onSave={() => bizUpdate('sup_catalog', c.id, { rate: parseFloat(edit.rate) || 0, minQty: parseFloat(edit.minQty) || 0 }, L('দর আপডেট — নতুন অফারে আগে থেকে বসবে', 'Rate updated — new offers will use it'))}
            trigger={({ ref, props }) =>
                labelled ? (
                    <button ref={ref} {...props} type="button" className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-medium text-slate-700 ring-1 ring-line hover:bg-slate-50">
                        <Pencil className="h-3.5 w-3.5" /> {L('দর বদলান', 'Change rate')}
                    </button>
                ) : (
                    <Button ref={ref} {...props} size="icon" variant="ghost" aria-label={L(`${m.brand}-এর দর বদলান`, `Change rate of ${m.brand}`)}><Pencil className="h-4 w-4" /></Button>
                )
            }
        >
            <div className="grid grid-cols-2 gap-2">
                <Field label={L(`দর প্রতি ${fmtQty(1, c.unit)} (৳) *`, `Rate per ${fmtQty(1, c.unit)} (৳) *`)}><Input autoFocus data-autofocus inputMode="decimal" value={edit?.rate ?? ''} onChange={(e) => setEdit((x) => ({ ...x, rate: e.target.value }))} /></Field>
                <Field label={L('সর্বনিম্ন অর্ডার', 'Minimum order')}><Input inputMode="decimal" value={edit?.minQty ?? ''} onChange={(e) => setEdit((x) => ({ ...x, minQty: e.target.value }))} /></Field>
            </div>
        </FormPopover>
    );

    const addCompany = (co) => {
        const rateOf = (m) => Math.round((m.cost || m.mrp * 0.8) * m.pack[0].base); // trade rate ≈ 80% of MRP until the supplier sets it
        const items = medicines.filter((m) => m.company === co).map((m) => ({ id: m.id, medicineId: m.id, rate: rateOf(m), unit: m.pack[0].unit, available: true, minQty: 1 }));
        bizSet('sup_profile', (p) => ({ ...p, companies: [...p.companies, co] }));
        bizSet('sup_catalog', (c) => [...c, ...items.filter((i) => !c.some((x) => x.id === i.id))], L(`${co} — ${fmtNum(items.length)}টি পণ্য যোগ হয়েছে`, `${co} — ${fmtNum(items.length)} products added`));
    };

    // one product at a time: search the master; not there → "+ নতুন পণ্য" (Admin reviews)
    const left = medicines.filter((m) => !sup_catalog.some((c) => String(c.medicineId) === String(m.id)));
    const addOne = (m) => bizSet('sup_catalog', (c) => [...c, { id: m.id, medicineId: m.id, rate: Math.round((m.cost || (m.mrp || 0) * 0.8) * (m.pack?.[0]?.base || 1)), unit: m.pack?.[0]?.unit || 'Box', available: true, minQty: 1 }], L(`${m.brand} লিস্টে যোগ হয়েছে — দর দেখে নিন`, `${m.brand} added to the list — check the rate`));
    // short-list asks for medicines I do not carry, one row per medicine (or typed name)
    const notMine = Object.values(
        openAsks(st)
            .filter((a) => !a.medicineId || !sup_catalog.some((c) => c.medicineId === a.medicineId))
            .reduce((g, a) => {
                const key = a.medicineId ? `m${a.medicineId}` : `n${a.name.toLowerCase()}`;
                const r = (g[key] ||= { key, name: a.name, m: a.medicineId ? medicineById(a.medicineId) || medicines.find((x) => x.id === a.medicineId) : null, shops: [], ids: [], demo: false });
                r.shops.push(st.supplierOutletBook.find((o) => o.id === a.outletId)?.name || L('দোকান জানা নেই', 'Shop unknown'));
                r.ids.push(a.id);
                r.demo ||= !!a.demo;
                return g;
            }, {}),
    ).sort((a, b) => b.shops.length - a.shops.length);
    const saveNew = () => {
        const id = st.master_addCustom({ owner: { kind: 'supplier', id: sup_profile.id || 'supplier', name: sup_profile.name || 'সাপ্লায়ার' }, med: newMed });
        bizSet('sup_catalog', (c) => [...c, { id, medicineId: id, rate: Number(newMed.rate) || 0, unit: 'Box', available: true, minQty: 1 }]);
        setNewMed(null);
    };

    return (
        <div>
            <PageHeader title="ক্যাটালগ" en="Catalog" subtitle={L('প্রতিটি ওষুধ আলাদা লিখতে হবে না — কোম্পানি বাছলেই তার সব পণ্য চলে আসে', 'No need to write each medicine — pick a company and all its products come in')}
                primary={
                    // pick a company from a short list → Menu (already-added ones shown ticked)
                    <Menu
                        title={L('কোম্পানি যোগ', 'Add company')}
                        width={280}
                        items={[
                            ...(allCompanies.length ? allCompanies.map((co) => ({ key: co, label: co, icon: Plus, onSelect: () => addCompany(co) })) : [{ key: 'none', label: L('সব কোম্পানি যোগ করা আছে', 'All companies already added'), disabled: true }]),
                            ...(sup_profile.companies.length ? [{ key: 'div', divider: true }] : []),
                            ...sup_profile.companies.map((c) => ({ key: `on-${c}`, label: c, checked: true, disabled: true, hint: L('যোগ করা', 'Added') })),
                        ]}
                        footer={<p className="text-xs text-muted">{L('কোম্পানি যোগ করলে তার সব পণ্য আসবে — পরে যেকোনোটা বন্ধ করতে পারবেন।', 'Adding a company brings all its products — you can turn any off later.')}</p>}
                        trigger={({ ref, props }) => <Button ref={ref} {...props}><Plus className="h-4 w-4" /> {L('কোম্পানি যোগ', 'Add company')}</Button>}
                    />
                }
            />
            <div className="mb-3">
                <ComboPick
                    value=""
                    options={(text) => (text.trim() ? searchMeds(left, text) : left).slice(0, 30).map((m) => ({ value: m.id, label: m.brand, sub: [m.generic, m.strength, m.company].filter(Boolean).join(' · '), m }))}
                    placeholder={L('একটা পণ্য যোগ — সব ওষুধের লিস্টে খুঁজুন', 'Add one product — search the full medicine list')}
                    customHint={L('লিস্টে নেই — নতুন পণ্য হিসেবে যোগ করুন (Admin দেখবেন)', 'Not in the list — add as a new product (Admin will check)')}
                    onPick={(v, o) => (o ? addOne(o.m) : setNewMed({ brand: v, generic: '', strength: '', form: 'Tablet', company: sup_profile.companies?.[0] || '', rate: '' }))}
                />
            </div>
            {/* শর্ট লিস্ট: shops asked for these and they are not in my catalog — the reason to add a product, not a guess */}
            {notMine.length > 0 && (
                <Card className="mb-3 p-3">
                    <div className="mb-2 text-sm font-medium">{L('দোকান চেয়েছে, আপনার ক্যাটালগে নেই', 'Shops asked, not in your catalog')}</div>
                    <ul className="space-y-1.5">
                        {notMine.map((g) => (
                            <li key={g.key} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                                <span className="min-w-0 flex-1">
                                    <b>{g.name}</b>
                                    {g.m ? <span className="text-muted"> · {g.m.company}</span> : <Badge tone="slate" className="ml-1">{L('ওষুধের লিস্টে নেই', 'Not in medicine list')}</Badge>}
                                    {g.demo && <Badge tone="violet" className="ml-1">{L('নমুনা', 'Sample')}</Badge>}
                                    <span className="block text-xs text-muted">{L(`${fmtNum(g.shops.length)}টা দোকান চেয়েছে: `, `${fmtNum(g.shops.length)} shops asked: `)}{g.shops.join(', ')}</span>
                                </span>
                                {g.m ? (
                                    <Button size="sm" onClick={() => addOne(g.m)}>
                                        <Plus className="h-4 w-4" /> {L('ক্যাটালগে যোগ', 'Add to catalog')}
                                    </Button>
                                ) : (
                                    <Button size="sm" variant="outline" onClick={() => setNewMed({ brand: g.name, generic: '', strength: '', form: 'Tablet', company: sup_profile.companies?.[0] || '', rate: '' })}>
                                        {L('নতুন পণ্য', 'New product')}
                                    </Button>
                                )}
                                <Button size="sm" variant="ghost" onClick={() => st.sup_closeAsks(g.ids, L(`${g.name} শর্ট লিস্ট থেকে বাদ`, `${g.name} removed from short list`))}>
                                    {L('বাদ', 'Remove')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-2 text-xs text-muted">{L('যোগ করলে "মাল তুলুন"-এ সেই দোকানের নামসহ উঠবে — কোম্পানি থেকে আনলেই দোকান জানবে।', 'Once added it shows in "Bring stock" with the shop name — the shop knows as soon as you bring it from the company.')}</p>
                </Card>
            )}

            {sup_catalog.length === 0 ? (
                <EmptyState icon={Package} title={L('এখনো কোনো পণ্য নেই', 'No products yet')} text={L('উপরের “কোম্পানি যোগ” চাপুন — সেই কোম্পানির সব পণ্য দর সহ চলে আসবে।', 'Tap “Add company” above — all its products come in with rates.')} />
            ) : (
                <>
                    {/* the same card header + full-width table + paging as every list */}
                    <DataTableFilters
                        variant="dropdown"
                        title={L('পণ্যের লিস্ট', 'Product list')}
                        className="mb-3"
                        manual={false}
                        debounceMs={200}
                        filters={cf}
                        setFilters={setCf}
                        onReset={() => setCf(CF0)}
                        fields={[
                            { name: 'search', type: 'search', label: L('খুঁজুন', 'Search'), placeholder: 'Napa, নাপা, Paracetamol…' },
                            { name: 'company', type: 'select', showInToolbar: true, label: L('কোম্পানি', 'Company'), placeholder: L('সব কোম্পানি', 'All companies'), options: sup_profile.companies.map((x) => ({ value: x, label: x })) },
                            { name: 'avail', type: 'select', label: L('পাওয়া যায়', 'Available'), placeholder: L('সব', 'All'), options: [{ value: 'yes', label: L('পাওয়া যায়', 'Available') }, { value: 'no', label: L('বন্ধ / স্টক শেষ', 'Off / out of stock') }] },
                        ]}
                    />
                    <DataTable
                        columns={[
                            { label: L('পণ্য', 'Product'), width: '260px' },
                            { label: L('দর', 'Rate'), width: '150px', className: 'text-right' },
                            { label: 'MRP', width: '110px', className: 'text-right' },
                            { label: L('সর্বনিম্ন অর্ডার', 'Minimum order'), width: '130px' },
                            { label: L('পাওয়া যায়', 'Available'), width: '110px' },
                            { label: L('কাজ', 'Action'), width: '140px', className: 'text-right' },
                        ]}
                        data={ctbl.data}
                        rowKey={(c) => c.id}
                        notFoundMessage={L('এই নামে বা বাছাইয়ে কোনো পণ্য নেই — বানান বদলে বা জেনেরিক নাম দিয়ে খুঁজুন।', 'No product for this name or filter — try another spelling or the generic name.')}
                        renderRow={(c) => {
                            const m = medicineById(c.medicineId);
                            if (!m) return null;
                            return (
                                <DataTableRow key={c.id} className={cx(!c.available && 'opacity-60')}>
                                    <DataTableCell>
                                        <div className="truncate font-medium">{m.brand} {m.custom && !m.globalId && <Badge tone="violet">{L('আপনার লেখা', 'Added by you')}</Badge>}</div>
                                        <div className="truncate text-xs text-muted">{m.generic} · {m.company}</div>
                                    </DataTableCell>
                                    <DataTableCell className="text-right">
                                        <b className="tabular-nums">{taka(c.rate)}</b>
                                        <div className="text-[11px] text-muted">{L('প্রতি', 'per')} {fmtQty(1, c.unit)}</div>
                                    </DataTableCell>
                                    <DataTableCell className="text-right tabular-nums text-muted">{taka(m.mrp * m.pack[0].base)}</DataTableCell>
                                    <DataTableCell className="text-xs">{c.minQty ? fmtQty(c.minQty, c.unit) : '—'}</DataTableCell>
                                    <DataTableCell>
                                        <Toggle on={c.available} onChange={(v) => bizUpdate('sup_catalog', c.id, { available: v }, v ? L('পাওয়া যাচ্ছে', 'Available') : L('স্টক শেষ — চাহিদার পাতায় দেখাবে “পাওয়া যাচ্ছে না”', 'Out of stock — demand page will show “not available”'))} label={m.brand} />
                                    </DataTableCell>
                                    <DataTableCell className="text-right">{rateBtn(c, m, true)}</DataTableCell>
                                </DataTableRow>
                            );
                        }}
                        footer={<DataTablePagination type={ctbl.type} meta={ctbl.meta} page={ctbl.page} setPage={ctbl.setPage} perPage={ctbl.perPage} onPerPageChange={ctbl.setPerPage} perPageOptions={[25, 50, 100]} loadMore={ctbl.loadMore} />}
                        mobileCard={(c) => {
                    const m = medicineById(c.medicineId);
                    if (!m) return null;
                    return (
                        <Card key={c.id} className={cx('flex items-center gap-3 p-3', !c.available && 'opacity-60')}>
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-medium">{m.brand} {m.custom && !m.globalId && <Badge tone="violet">{L('আপনার লেখা — Admin দেখছেন', 'Added by you — Admin checking')}</Badge>}</div>
                                <div className="truncate text-xs text-muted">{m.generic} · {m.company}</div>
                                <div className="mt-1 text-sm"><b className="tabular-nums">{taka(c.rate)}</b> {L('প্রতি', 'per')} {fmtQty(1, c.unit)} <span className="text-xs text-muted">· MRP {taka(m.mrp * m.pack[0].base)}</span></div>
                            </div>
                            {rateBtn(c, m)}
                            <Toggle on={c.available} onChange={(v) => bizUpdate('sup_catalog', c.id, { available: v }, v ? L('পাওয়া যাচ্ছে', 'Available') : L('স্টক শেষ — চাহিদার পাতায় দেখাবে “পাওয়া যাচ্ছে না”', 'Out of stock — demand page will show “not available”'))} label={m.brand} />
                        </Card>
                    );
                        }}
                    />
                </>
            )}
            <Modal open={!!newMed} onClose={() => setNewMed(null)} title={L('নতুন পণ্য (লিস্টের বাইরে)', 'New product (not in list)')}>
                {newMed && (
                    <div className="space-y-3">
                        <p className="rounded-xl bg-violet-50 p-2.5 text-xs text-violet-900 ring-1 ring-violet-200">{L('এখনই আপনার লিস্টে বিক্রির জন্য থাকবে। Admin দেখে সবার লিস্টে তুললে ফার্মেসিরা নিজের লিস্টে খুঁজে পাবে।', 'It is in your list for sale right away. Once Admin adds it to the common list, pharmacies can find it in theirs.')}</p>
                        <Field label={L('ব্র্যান্ড নাম *', 'Brand name *')}><Input autoFocus value={newMed.brand} onChange={(e) => setNewMed({ ...newMed, brand: e.target.value })} /></Field>
                        <div className="grid grid-cols-2 gap-3">
                            <Field label={L('জেনেরিক *', 'Generic *')}><Input value={newMed.generic} onChange={(e) => setNewMed({ ...newMed, generic: e.target.value })} /></Field>
                            <Field label={L('শক্তি', 'Strength')}><Input value={newMed.strength} onChange={(e) => setNewMed({ ...newMed, strength: e.target.value })} placeholder="500 mg" /></Field>
                            <Field label={L('রূপ', 'Form')}>
                                <Select value={newMed.form} onChange={(e) => setNewMed({ ...newMed, form: e.target.value })}>
                                    {['Tablet', 'Capsule', 'Syrup', 'Suspension', 'Drops', 'Injection', 'Cream', 'Ointment', 'Inhaler', 'Sachet'].map((x) => <option key={x}>{x}</option>)}
                                </Select>
                            </Field>
                            <Field label={L('কোম্পানি', 'Company')}><Input value={newMed.company} onChange={(e) => setNewMed({ ...newMed, company: e.target.value })} /></Field>
                            <Field label={L('আপনার দর / বক্স (৳)', 'Your rate / box (৳)')} className="col-span-2"><Input inputMode="decimal" value={newMed.rate} onChange={(e) => setNewMed({ ...newMed, rate: e.target.value })} /></Field>
                        </div>
                        <Button className="w-full" disabled={!newMed.brand.trim() || !newMed.generic.trim()} onClick={saveNew}>
                            <Plus className="h-4 w-4" /> {L('লিস্টে যোগ করুন', 'Add to list')}
                        </Button>
                    </div>
                )}
            </Modal>
        </div>
    );
}
