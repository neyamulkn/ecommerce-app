// Medicine Master — global medicines, generics, manufacturers, forms/units/packaging,
// pharmacy submissions (approve / merge / keep private / reject), DGDA import, MRP update queue.

import { likelyCompany } from '../../lib/companyName';
import { useMemo, useState } from 'react';
import { Plus, Upload, Check, GitMerge, Lock, X, Database } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, DetailDrawer, EmptyState, Field, FormDrawer, FormPopover, Input, PageHeader, Select, SectionTitle, StatusBadge, SubTabs } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtNum } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { DataTable, FormSheet, Note, ReasonSheet, SearchBox, useTab } from './common';
import { allSubmissions } from './selectors';
import MedicineDetailDrawer, { medMissing } from './MedicineDetail';
import { PhotoField, MedImage } from '../../ui/MedPack';

export default function MedicineMaster() {
    const s = useStore();
    const [tab, setTab] = useTab('medicines');
    const pending = allSubmissions(s).filter((x) => !x.decision).length;
    const catPending = (s.adm_categories || []).filter((c) => c.pending).length;
    return (
        <div>
            <PageHeader title="ওষুধের লিস্ট" en="Medicine master" subtitle="সব ফার্মেসি একই ওষুধ-ID ব্যবহার করে; দাম ও স্টক প্রতিটি ফার্মেসির নিজের (গোপন)" />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'medicines', label: 'ওষুধ' },
                    { value: 'submissions', label: 'ফার্মেসির জমা', count: fmtNum(pending) },
                    { value: 'categories', label: 'ক্যাটাগরি', count: catPending ? fmtNum(catPending) : null },
                    { value: 'mrp', label: 'DGDA · MRP' },
                    { value: 'generics', label: 'জেনেরিক' },
                    { value: 'manufacturers', label: 'কোম্পানি' },
                    { value: 'units', label: 'ধরন · একক · প্যাকেট' },
                ]}
            />
            {tab === 'medicines' && <Medicines />}
            {tab === 'categories' && <Categories />}
            {tab === 'generics' && <Generics />}
            {tab === 'manufacturers' && <Manufacturers />}
            {tab === 'units' && <Units />}
            {tab === 'submissions' && <Submissions />}
            {tab === 'mrp' && <Mrp />}
        </div>
    );
}

/** The one platform master (lib/master.js) — pharmacies, doctors and patients all read these rows. */
function useAllMedicines() {
    const { adm_globalMedicines = [] } = useStore();
    return useMemo(() => adm_globalMedicines, [adm_globalMedicines]);
}


/** Bangla name + aliases editor. "স্বয়ংক্রিয় প্রস্তাব" fills a transliteration; admin checks it before saving. */
function Medicines() {
    const { adm_monographs = {} } = useStore();
    const all = useAllMedicines();
    const [q, setQ] = useState('');
    const [bnFilter, setBnFilter] = useState('all');
    const [adding, setAdding] = useState(false);
    const [bnEdit, setBnEdit] = useState(null);
    const missingBn = all.filter((m) => !m.nameBn);
    // anything a pharmacy / doctor / patient would miss: generic, Bangla name, "ওষুধ জানুন" (uses, side effects, who must not take)
    const incomplete = all.filter((m) => medMissing(m, adm_monographs).length);
    const rows = searchMeds(bnFilter === 'missing' ? missingBn : bnFilter === 'incomplete' ? incomplete : all, q);
    const editing = bnEdit ? all.find((m) => m.id === bnEdit) : null;
    return (
        <>
            <div className="flex gap-2">
                <div className="flex-1"><SearchBox value={q} onChange={setQ} placeholder="ব্র্যান্ড, বাংলা নাম, জেনেরিক, কোম্পানি…" /></div>
                <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> ওষুধ যোগ</Button>
            </div>
            <SubTabs
                aria-label="বাংলা নাম"
                value={bnFilter}
                onChange={setBnFilter}
                items={[
                    { value: 'all', label: 'সব', count: fmtNum(all.length) },
                    { value: 'incomplete', label: 'তথ্য অসম্পূর্ণ', count: fmtNum(incomplete.length) },
                    { value: 'missing', label: 'বাংলা নাম নেই', count: fmtNum(missingBn.length) },
                ]}
            />
            <div className="mb-2 text-xs text-muted">{fmtNum(all.length)}টির মধ্যে {fmtNum(rows.length)}টি দেখাচ্ছে · সারিতে চাপলে পুরো তথ্য — পরিচয়, ওষুধ জানুন (কেন খাবে, পার্শ্বপ্রতিক্রিয়া, কারা খাবেন না), বাংলা নাম</div>
            <DataTable
                rows={rows}
                onRow={(m) => setBnEdit(m.id)}
                rowLabel="ওষুধের তথ্য দেখুন / বদলান"
                empty={bnFilter === 'missing' ? { title: 'সব ওষুধের বাংলা নাম আছে', text: 'নতুন ওষুধ যোগ হলে এখানে দেখাবে।' } : { title: 'এই নামে কোনো ওষুধ নেই', text: 'বানান বদলে বা জেনেরিক নাম দিয়ে খুঁজুন।' }}
                columns={[
                    {
                        key: 'brand', label: 'ব্র্যান্ড', render: (m) => (
                            <div>
                                <div className="font-medium">{m.brand} {m.controlled && <Badge tone="red">নিয়ন্ত্রিত</Badge>}</div>
                                <div className="text-xs text-muted">{m.generic} {m.strength}</div>
                                {m.nameBn ? <div className="text-xs text-muted" lang="bn">{m.nameBn}</div> : <Badge tone="amber">বাংলা নাম নেই</Badge>}
                                {medMissing(m, adm_monographs).filter((x) => x !== 'বাংলা নাম').length > 0 && <Badge tone="amber">নেই: {medMissing(m, adm_monographs).filter((x) => x !== 'বাংলা নাম').join(', ')}</Badge>}
                            </div>
                        ),
                    },
                    { key: 'form', label: 'ধরন' },
                    { key: 'category', label: 'ক্যাটাগরি', render: (m) => m.category || <span className="text-muted">—</span> },
                    { key: 'company', label: 'কোম্পানি' },
                    { key: 'mrp', label: 'MRP (প্রতি একক)', render: (m) => taka(m.mrp), className: 'tabular-nums' },
                    { key: 'dgda', label: 'DGDA', render: (m) => (m.dgda ? <Badge tone="green">নিবন্ধিত</Badge> : <Badge tone="amber">যাচাই বাকি</Badge>) },
                ]}
            />
            <MedicineDetailDrawer key={adding ? 'new' : 'closed'} create={adding} onClose={() => setAdding(false)} />
            <MedicineDetailDrawer key={editing?.id || 'none'} med={editing} onClose={() => setBnEdit(null)} />
        </>
    );
}

/** Therapeutic categories (used by POS search, patient app info, reports). Pharmacies can suggest; Admin approves or merges. */
function Categories() {
    const { adm_categories = [], bizAdd, bizUpdate, adm_mergeCategory } = useStore();
    const all = useAllMedicines();
    const [edit, setEdit] = useState(null);
    const [merging, setMerging] = useState(null);
    const [target, setTarget] = useState('');
    const [mergeEl, setMergeEl] = useState(null);
    const [open, setOpen] = useState(null);
    const [photoFor, setPhotoFor] = useState(null); // { cat, image } — the category's picture (placeholder for medicines with none)
    const count = (c) => all.filter((m) => m.category === c.name).length;
    const active = adm_categories.filter((c) => c.active && !c.pending);
    const pending = adm_categories.filter((c) => c.pending);
    const merged = adm_categories.filter((c) => c.mergedInto);
    const nameOf = (id) => adm_categories.find((c) => c.id === id)?.name;

    return (
        <>
            {pending.length > 0 && (
                <div className="mb-3 space-y-2">
                    <Note tone="amber">ফার্মেসি নতুন ক্যাটাগরি প্রস্তাব করেছে — একই অর্থের হলে পুরোনোটার সাথে মেলান, না হলে অনুমোদন দিন।</Note>
                    {pending.map((c) => (
                        <Card key={c.id} className="flex flex-wrap items-center gap-2 p-3">
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">{c.bn} <span className="text-sm text-muted">({c.name})</span></div>
                                <div className="text-xs text-muted">প্রস্তাব: {c.submittedBy}</div>
                            </div>
                            <Button variant="outline" onClick={(e) => { setMergeEl(e.currentTarget); setMerging(c); setTarget(adm_categories.find((x) => x.name === 'Gastric')?.id || ''); }}>
                                <GitMerge className="h-4 w-4" /> মেলান
                            </Button>
                            <Button onClick={() => bizUpdate('adm_categories', c.id, { pending: false }, { msg: 'ক্যাটাগরি অনুমোদিত — সব ফার্মেসি পাবে', audit: 'Category approved', target: c.name })}>
                                <Check className="h-4 w-4" /> অনুমোদন
                            </Button>
                        </Card>
                    ))}
                </div>
            )}
            <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-xs text-muted">{fmtNum(active.length)}টি ক্যাটাগরি · {fmtNum(all.filter((m) => !m.category).length)}টি ওষুধে ক্যাটাগরি নেই</span>
                <Button onClick={() => setEdit({})}><Plus className="h-4 w-4" /> ক্যাটাগরি</Button>
            </div>
            <DataTable
                rows={active}
                onRow={(c) => setOpen(c)}
                columns={[
                    { key: 'name', label: 'ক্যাটাগরি', render: (c) => <div className="flex items-center gap-2">{c.image && <MedImage med={{ brand: c.name, imageUrl: c.image }} size={32} rounded="rounded-lg" />}<div><div className="font-medium">{c.bn} {c.controlled && <Badge tone="red">নিয়ন্ত্রিত</Badge>}</div><div className="text-xs text-muted">{c.name}</div></div></div> },
                    { key: 'count', label: 'ওষুধ', render: (c) => <span className="tabular-nums">{fmtNum(count(c))}</span> },
                    { key: 'rxDefault', label: 'সাধারণত', render: (c) => (c.rxDefault ? <Badge tone="blue">প্রেসক্রিপশন লাগে (Rx)</Badge> : <Badge>প্রেসক্রিপশন ছাড়া (OTC)</Badge>) },
                    { key: 'regular', label: 'নিয়মিত খাওয়ার', render: (c) => (c.regular ? <Badge tone="green">হ্যাঁ — রিফিল প্রশ্ন</Badge> : <span className="text-xs text-muted">না</span>) },
                    {
                        key: 'a', label: 'কাজ', className: 'text-right', render: (c) => (
                            <span className="flex justify-end gap-1">
                                <Button variant="ghost" onClick={(e) => { e.stopPropagation(); setEdit(c); }}>বদলান</Button>
                                <Button variant="ghost" onClick={(e) => { e.stopPropagation(); setPhotoFor({ cat: c, image: c.image || '' }); }}>ছবি</Button>
                                <Button size="icon" variant="ghost" aria-label="অন্য ক্যাটাগরির সাথে মেলান" title="মেলান" onClick={(e) => { e.stopPropagation(); setMergeEl(e.currentTarget); setMerging(c); setTarget(''); }}><GitMerge className="h-4 w-4" /></Button>
                            </span>
                        ),
                    },
                ]}
            />
            {merged.length > 0 && <p className="mt-3 text-xs text-muted">পুরোনো নাম: {merged.map((c) => `${c.name} → ${nameOf(c.mergedInto)}`).join(' · ')}</p>}

            <FormSheet
                open={!!edit}
                onClose={() => setEdit(null)}
                title={edit?.id ? `ক্যাটাগরি — ${edit.bn || edit.name}` : 'নতুন ক্যাটাগরি'}
                initial={edit?.id ? { ...edit, rxDefault: edit.rxDefault ? 'rx' : 'otc', regular: edit.regular ? 'yes' : 'no' } : { rxDefault: 'otc', regular: 'no' }}
                fields={[
                    { key: 'bn', label: 'বাংলা নাম', required: true, placeholder: 'চর্মরোগ' },
                    { key: 'name', label: 'ইংরেজি নাম', required: true, placeholder: 'যেমন Dermatology' },
                    { key: 'rxDefault', label: 'নতুন ওষুধে সাধারণত', type: 'select', options: [{ value: 'otc', label: 'প্রেসক্রিপশন ছাড়া (OTC)' }, { value: 'rx', label: 'প্রেসক্রিপশন লাগে (Rx)' }], required: true },
                    { key: 'regular', label: 'নিয়মিত খাওয়ার ওষুধ? (প্রেশার, সুগার, থাইরয়েড, গর্ভাবস্থার আয়রন…)', type: 'select', options: [{ value: 'no', label: 'না' }, { value: 'yes', label: 'হ্যাঁ — বিক্রির পর "শেষ হওয়ার আগে জানাব?" আসবে' }], required: true, hint: 'পুরো ক্যাটাগরির জন্য একবার — হাজার ওষুধে আলাদা টিক লাগে না। কোনো ওষুধ আলাদা হলে ওষুধের ফর্মে বদলানো যায়।' },
                ]}
                onSave={(v) => {
                    const row = { name: v.name, bn: v.bn, rxDefault: v.rxDefault === 'rx', regular: v.regular === 'yes' };
                    if (edit.id) bizUpdate('adm_categories', edit.id, row, { msg: 'ক্যাটাগরি আপডেট হয়েছে', audit: 'Category edited', target: v.name });
                    else bizAdd('adm_categories', { ...row, parent: null, active: true }, { msg: 'ক্যাটাগরি যোগ হয়েছে', audit: 'Category added', prefix: 'CAT' });
                    setEdit(null);
                }}
            />

            <FormDrawer
                open={!!photoFor}
                onClose={() => setPhotoFor(null)}
                title={`ক্যাটাগরির ছবি — ${photoFor?.cat.bn || photoFor?.cat.name || ''}`}
                subtitle="যে ওষুধের নিজের ছবি নেই, POS-এ তার জায়গায় এই ছবি দেখায়"
                dirty={!!photoFor && photoFor.image !== (photoFor.cat.image || '')}
                onSave={() => bizUpdate('adm_categories', photoFor.cat.id, { image: photoFor.image || undefined }, { msg: 'ক্যাটাগরির ছবি সেভ হয়েছে — সব ফার্মেসি পাবে', audit: 'Category picture', target: photoFor.cat.name })}
            >
                {photoFor && (
                    <PhotoField
                        label="ছবি"
                        hint="এই ধরনের ওষুধ বোঝায় এমন ছবি — যেমন জ্বরের জন্য থার্মোমিটার। না দিলে ক্যাটাগরির রঙে আঁকা প্যাকেট দেখায়।"
                        doneText="ছবি দেওয়া আছে — ছবিহীন ওষুধে দেখাবে"
                        value={photoFor.image}
                        onChange={(image) => setPhotoFor({ ...photoFor, image })}
                        med={{ brand: photoFor.cat.name, category: photoFor.cat.name }}
                    />
                )}
            </FormDrawer>

            <FormPopover
                open={!!merging}
                onOpenChange={(o) => !o && setMerging(null)}
                anchor={mergeEl}
                placement="bottom-end"
                title={`মেলান — ${merging?.bn || merging?.name || ''}`}
                saveText={<><GitMerge className="h-4 w-4" /> মেলান</>}
                saveDisabled={!target}
                onSave={() => adm_mergeCategory(merging.id, target)}
            >
                <div className="space-y-3">
                    <Field label="কোন ক্যাটাগরির সাথে মিশবে">
                        <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                            <option value="">— বাছুন —</option>
                            {active.filter((c) => c.id !== merging?.id).map((c) => <option key={c.id} value={c.id}>{c.bn} — {c.name}</option>)}
                        </Select>
                    </Field>
                    <Note tone="slate">{fmtNum(merging ? count(merging) : 0)}টি ওষুধ নতুন ক্যাটাগরিতে যাবে। পুরোনো নামও খুঁজলে পাওয়া যাবে — কিছু মুছবে না।</Note>
                </div>
            </FormPopover>

            <DetailDrawer
                open={!!open}
                onClose={() => setOpen(null)}
                title={open ? `${open.bn || open.name} — ওষুধ` : ''}
                subtitle={open?.name}
                badges={open ? [{ tone: 'slate', label: `${fmtNum(count(open))}টি ওষুধ` }, open.rxDefault ? { tone: 'blue', label: 'সাধারণত Rx' } : { label: 'সাধারণত OTC' }, open.controlled && { tone: 'red', label: 'নিয়ন্ত্রিত' }] : null}
                actions={open ? [{ label: 'বদলান', onClick: () => { const c = open; setOpen(null); setEdit(c); } }] : null}
            >
                {open && (
                    <div className="divide-y divide-line">
                        {all.filter((m) => m.category === open.name).map((m) => (
                            <div key={m.id} className="flex items-center justify-between py-2 text-sm">
                                <span>{m.brand} <span className="text-xs text-muted">{m.generic}</span></span>
                                {m.rx ? <Badge tone="blue">Rx</Badge> : <Badge>OTC</Badge>}
                            </div>
                        ))}
                        {!all.some((m) => m.category === open.name) && <EmptyState compact tone="slate" title="এই ক্যাটাগরিতে এখনো ওষুধ নেই" />}
                    </div>
                )}
            </DetailDrawer>
        </>
    );
}

function Generics() {
    const { adm_generics, bizAdd } = useStore();
    const [adding, setAdding] = useState(false);
    return (
        <>
            <div className="mb-3 flex justify-end"><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> জেনেরিক</Button></div>
            <DataTable rows={adm_generics} empty="এখনো কোনো জেনেরিক নেই" columns={[{ key: 'name', label: 'জেনেরিক' }, { key: 'cls', label: 'রোগের শ্রেণি (class)' }]} />
            <FormSheet
                open={adding}
                onClose={() => setAdding(false)}
                title="নতুন জেনেরিক"
                fields={[{ key: 'name', label: 'জেনেরিক নাম', required: true }, { key: 'cls', label: 'শ্রেণি (class)' }]}
                onSave={(v) => { bizAdd('adm_generics', v, { msg: 'জেনেরিক যোগ হয়েছে', audit: 'Generic added', prefix: 'GN' }); setAdding(false); }}
            />
        </>
    );
}

function Manufacturers() {
    const { adm_manufacturers, bizAdd, adm_companyNames = [], adm_resolveCompanyName } = useStore();
    const [adding, setAdding] = useState(false);
    const [mergeTo, setMergeTo] = useState({});
    const pending = adm_companyNames.filter((x) => x.status === 'new');
    return (
        <>
            {/* names shops typed that are not on the list — one tap: add for everyone, or merge into an existing one */}
            {pending.length > 0 && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                    <div className="mb-2 text-sm font-semibold">দোকান থেকে আসা নতুন নাম ({pending.length})</div>
                    <div className="space-y-2">
                        {pending.map((x) => {
                            const guess = likelyCompany(x.name, adm_manufacturers);
                            const to = mergeTo[x.id] ?? guess?.short ?? '';
                            return (
                                <div key={x.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white p-2.5 ring-1 ring-line">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-medium">{x.name}</div>
                                        <div className="text-xs text-muted">{x.shop || 'দোকান'}{guess ? ` · মনে হচ্ছে: ${guess.name}` : ''}</div>
                                    </div>
                                    <select value={to} onChange={(e) => setMergeTo((p) => ({ ...p, [x.id]: e.target.value }))} className="h-10 rounded-lg border border-line bg-white px-2 text-sm" aria-label={`${x.name} — কোনটার সাথে মেলাবেন`}>
                                        <option value="">— মেলানোর জন্য বাছুন —</option>
                                        {adm_manufacturers.map((m) => (
                                            <option key={m.id} value={m.short}>
                                                {m.name}
                                            </option>
                                        ))}
                                    </select>
                                    <Button variant="outline" disabled={!to} onClick={() => adm_resolveCompanyName(x.id, to)}>
                                        মিলিয়ে দিন
                                    </Button>
                                    <Button onClick={() => adm_resolveCompanyName(x.id, null)}>মূল লিস্টে যোগ</Button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
            <div className="mb-3 flex justify-end"><Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> কোম্পানি</Button></div>
            <DataTable rows={adm_manufacturers} empty="এখনো কোনো কোম্পানি নেই" columns={[{ key: 'name', label: 'নাম' }, { key: 'short', label: 'ছোট নাম' }, { key: 'products', label: 'পণ্য', className: 'tabular-nums', render: (m) => fmtNum(m.products) }]} />
            <FormSheet
                open={adding}
                onClose={() => setAdding(false)}
                title="নতুন কোম্পানি"
                fields={[{ key: 'name', label: 'পূর্ণ নাম', required: true }, { key: 'short', label: 'ছোট নাম', required: true }]}
                onSave={(v) => { bizAdd('adm_manufacturers', { ...v, products: 0 }, { msg: 'যোগ হয়েছে', audit: 'Manufacturer added', prefix: 'MF' }); setAdding(false); }}
            />
        </>
    );
}

function Units() {
    const { adm_forms, adm_units, adm_packTemplates, bizSet, bizAdd } = useStore();
    const [sheet, setSheet] = useState(null);
    return (
        <div className="grid gap-4 lg:grid-cols-3">
            <Card className="p-4">
                <SectionTitle action={<Button size="icon" variant="soft" aria-label="নতুন ধরন যোগ" onClick={() => setSheet('form')}><Plus className="h-4 w-4" /></Button>}>ওষুধের ধরন (Dosage form)</SectionTitle>
                <div className="flex flex-wrap gap-2">{adm_forms.map((f) => <Badge key={f}>{f}</Badge>)}</div>
            </Card>
            <Card className="p-4">
                <SectionTitle action={<Button size="icon" variant="soft" aria-label="নতুন একক যোগ" onClick={() => setSheet('unit')}><Plus className="h-4 w-4" /></Button>}>একক (Unit)</SectionTitle>
                <div className="divide-y divide-line text-sm">
                    {adm_units.map((u) => (
                        <div key={u.id} className="flex items-center justify-between py-2">
                            <span>{u.name}</span>
                            <span className="flex gap-1"><Badge>{u.kind === 'pack' ? 'প্যাক' : u.kind === 'base' ? 'ছোট একক' : u.kind}</Badge><Badge tone={u.scope === 'global' ? 'green' : 'amber'}>{u.scope === 'global' ? 'সবার জন্য' : 'একটি ফার্মেসির'}</Badge></span>
                        </div>
                    ))}
                </div>
            </Card>
            <Card className="p-4">
                <SectionTitle action={<Button size="icon" variant="soft" aria-label="নতুন প্যাকেট ছাঁচ যোগ" onClick={() => setSheet('pack')}><Plus className="h-4 w-4" /></Button>}>প্যাকেটের ছাঁচ (Packaging)</SectionTitle>
                <div className="divide-y divide-line text-sm">
                    {adm_packTemplates.map((p) => (
                        <div key={p.id} className="py-2">
                            <div className="font-medium">{p.name}</div>
                            <div className="text-xs text-muted">{p.levels}</div>
                        </div>
                    ))}
                </div>
            </Card>
            <FormSheet open={sheet === 'form'} onClose={() => setSheet(null)} title="নতুন ধরন (Dosage form)" fields={[{ key: 'name', label: 'নাম', required: true }]} onSave={(v) => { bizSet('adm_forms', (f) => [...f, v.name], 'যোগ হয়েছে'); setSheet(null); }} />
            <FormSheet open={sheet === 'unit'} onClose={() => setSheet(null)} title="নতুন একক" fields={[{ key: 'name', label: 'নাম', required: true }, { key: 'kind', label: 'ধরন', type: 'select', options: [{ value: 'pack', label: 'প্যাক (বক্স, স্ট্রিপ…)' }, { value: 'base', label: 'ছোট একক (ট্যাবলেট, ml…)' }], required: true }]} onSave={(v) => { bizAdd('adm_units', { ...v, scope: 'global' }, { msg: 'একক যোগ হয়েছে', audit: 'Unit added', prefix: 'U' }); setSheet(null); }} />
            <FormSheet open={sheet === 'pack'} onClose={() => setSheet(null)} title="নতুন প্যাকেটের ছাঁচ" fields={[{ key: 'name', label: 'নাম', required: true, placeholder: 'Tablet 3×10' }, { key: 'levels', label: 'ধাপ (বড় → ছোট)', required: true, placeholder: 'Box 30 → Strip 10 → Tablet 1' }]} onSave={(v) => { bizAdd('adm_packTemplates', v, { msg: 'ছাঁচ যোগ হয়েছে', audit: 'Packaging template added', prefix: 'PT' }); setSheet(null); }} />
        </div>
    );
}

const DECISION = { approve: { label: 'সবার লিস্টে যোগ', tone: 'green' }, merge: { label: 'মেলানো হয়েছে', tone: 'blue' }, private: { label: 'শুধু ওই ফার্মেসির', tone: 'amber' }, reject: { label: 'বাতিল', tone: 'red' } };

function Submissions() {
    const s = useStore();
    const all = useAllMedicines();
    const subs = allSubmissions(s);
    const [merging, setMerging] = useState(null);
    const [target, setTarget] = useState('');
    const [rejecting, setRejecting] = useState(null);
    const [mergeEl, setMergeEl] = useState(null);
    const [reviewing, setReviewing] = useState(null); // "সবার লিস্টে" → check & fill details first
    const shopMedOf = (x) => (s.medicines || []).find((m) => (x.medicineId != null && m.id === x.medicineId) || (m.submitted && m.brand === x.name));
    const open = subs.filter((x) => !x.decision);
    const done = subs.filter((x) => x.decision);

    return (
        <>
            <Note>ফার্মেসি নতুন ওষুধ/একক যোগ করলে প্রথমে শুধু তার কাছে থাকে। এখানে ঠিক করুন: সবার লিস্টে যোগ, পুরোনোটার সাথে মেলানো, শুধু ওই ফার্মেসির রাখা, অথবা বাতিল।</Note>
            {open.length === 0 && <EmptyState icon={Check} title="সব জমা দেখা হয়েছে" text="ফার্মেসি নতুন ওষুধ বা একক যোগ করলে এখানে আসবে।" />}
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {open.map((x) => (
                    <Card key={x.id} className="p-4">
                        <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                                <div className="font-semibold">{x.name}</div>
                                <div className="text-sm text-muted">{x.detail}</div>
                            </div>
                            <Badge tone={x.type === 'unit' ? 'violet' : 'brand'}>{x.type === 'unit' ? 'নতুন একক' : 'নতুন ওষুধ'}</Badge>
                        </div>
                        <div className="mt-2 text-xs text-muted">{x.from} · {shortDate(x.at)} {x.foreign && '· বিক্রি/ক্যাটালগ থেকে'}</div>
                        {x.duplicateOf && <div className="mt-2"><Badge tone="amber">একই ওষুধ হতে পারে: {s.medicineById(x.duplicateOf)?.brand}</Badge></div>}
                        <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button onClick={() => (x.type === 'unit' ? s.adm_decideSubmission(x, 'approve') : setReviewing(x))}><Check className="h-4 w-4" /> সবার লিস্টে</Button>
                            <Button variant="outline" onClick={(e) => { setMergeEl(e.currentTarget); setMerging(x); setTarget(x.duplicateOf ? String(x.duplicateOf) : ''); }}><GitMerge className="h-4 w-4" /> মেলান</Button>
                            <Button variant="outline" onClick={() => s.adm_decideSubmission(x, 'private')}><Lock className="h-4 w-4" /> শুধু ওই ফার্মেসির</Button>
                            <Button variant="outline" className="text-rose-600" onClick={() => setRejecting(x)}><X className="h-4 w-4" /> বাতিল</Button>
                        </div>
                    </Card>
                ))}
            </div>

            {done.length > 0 && (
                <>
                    <SectionTitle><span className="mt-5 block">সিদ্ধান্ত হয়েছে</span></SectionTitle>
                    <DataTable
                        rows={done}
                        columns={[
                            { key: 'name', label: 'নাম' },
                            { key: 'from', label: 'ফার্মেসি' },
                            { key: 'decision', label: 'সিদ্ধান্ত', render: (x) => <span className="flex flex-wrap items-center gap-1"><Badge tone={DECISION[x.decision.decision].tone}>{DECISION[x.decision.decision].label}</Badge>{x.decision.mergeWith && <span className="text-xs text-muted">→ {x.decision.mergeWith}</span>}{x.decision.note && <span className="text-xs text-muted">{x.decision.note}</span>}</span> },
                        ]}
                    />
                </>
            )}

            <FormPopover
                open={!!merging}
                onOpenChange={(o) => !o && setMerging(null)}
                anchor={mergeEl}
                title={`মেলান — ${merging?.name || ''}`}
                saveText={<><GitMerge className="h-4 w-4" /> এই ওষুধের সাথে মেলান</>}
                saveDisabled={!target}
                onSave={() => s.adm_decideSubmission(merging, 'merge', { mergeWith: all.find((m) => String(m.id) === target)?.brand, mergeId: all.find((m) => String(m.id) === target)?.id })}
            >
                <div className="space-y-3">
                    <Field label="লিস্টের কোন ওষুধ">
                        <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                            <option value="">— বাছুন —</option>
                            {all.map((m) => <option key={m.id} value={m.id}>{m.brand} — {m.generic} {m.strength} ({m.company})</option>)}
                        </Select>
                    </Field>
                    <Note tone="slate">ফার্মেসির রেকর্ড (স্টক, বিক্রি) লিস্টের ওষুধ-ID-তে যুক্ত হবে — কিছু মুছবে না।</Note>
                </div>
            </FormPopover>

            <MedicineDetailDrawer key={reviewing?.id || 'none'} sub={reviewing} shopMed={reviewing ? shopMedOf(reviewing) : null} onClose={() => setReviewing(null)} />
            <ReasonSheet
                open={!!rejecting}
                onClose={() => setRejecting(null)}
                title={`বাতিল — ${rejecting?.name || ''}`}
                presets={['DGDA-তে নিবন্ধিত নয়', 'তথ্য অসম্পূর্ণ', 'বানান ভুল — বিদ্যমান ওষুধ ব্যবহার করুন']}
                onSubmit={(note) => { s.adm_decideSubmission(rejecting, 'reject', { note }); setRejecting(null); }}
            />
        </>
    );
}

function Mrp() {
    const { adm_mrpQueue, adm_dgdaImports, bizUpdate, bizAdd } = useStore();
    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
                <SectionTitle>MRP বদলের লিস্ট</SectionTitle>
                <p className="mb-2 text-xs text-muted">প্রকাশ করলে ফার্মেসিগুলো “দাম আপডেট” পাতায় পরামর্শ পাবে — নিজের দাম নিজে নিশ্চিত করবে।</p>
                <div className="divide-y divide-line">
                    {adm_mrpQueue.length === 0 && <EmptyState compact tone="slate" title="MRP বদলের কিছু নেই" />}
                    {adm_mrpQueue.map((m) => (
                        <div key={m.id} className="py-3 text-sm">
                            <div className="flex items-center justify-between gap-2">
                                <span className="font-medium">{m.name}</span>
                                <span className="tabular-nums">{taka(m.oldMrp)} → <b>{taka(m.newMrp)}</b></span>
                            </div>
                            <div className="text-xs text-muted">{m.source}</div>
                            {m.status === 'pending' ? (
                                <div className="mt-2 flex gap-2">
                                    <Button onClick={() => bizUpdate('adm_mrpQueue', m.id, { status: 'published' }, { msg: 'MRP প্রকাশ হয়েছে — ফার্মেসিগুলো নোটিফিকেশন পেয়েছে', audit: `MRP ${m.oldMrp} → ${m.newMrp}`, target: m.name })}>প্রকাশ করুন</Button>
                                    <Button variant="ghost" onClick={() => bizUpdate('adm_mrpQueue', m.id, { status: 'rejected' }, { msg: 'বাতিল', audit: 'MRP update rejected', target: m.name })}>বাতিল</Button>
                                </div>
                            ) : (
                                <StatusBadge status={m.status} map={{ published: { bn: 'প্রকাশিত', en: 'Published', tone: 'green' } }} className="mt-2" />
                            )}
                        </div>
                    ))}
                </div>
            </Card>
            <Card className="p-4">
                <SectionTitle
                    action={
                        <Button variant="outline" onClick={() => bizAdd('adm_dgdaImports', { file: `DGDA_registered_allopathic_${new Date().toLocaleString('en', { month: 'short' })}2026.xlsx`, rows: 31452, added: 212, changed: 41, at: new Date().toISOString(), status: 'review' }, { msg: 'ফাইল পড়া হয়েছে — দেখে নিয়ে “চালু করুন” চাপুন', audit: 'DGDA import uploaded', prefix: 'DG' })}>
                            <Upload className="h-4 w-4" /> ইমপোর্ট
                        </Button>
                    }
                >
                    <span className="flex items-center gap-1.5"><Database className="h-4 w-4" /> DGDA ফাইল ইমপোর্ট</span>
                </SectionTitle>
                <div className="divide-y divide-line">
                    {adm_dgdaImports.length === 0 && <EmptyState compact tone="slate" icon={Database} title="এখনো কোনো ফাইল ইমপোর্ট হয়নি" />}
                    {adm_dgdaImports.map((x) => (
                        <div key={x.id} className="py-3 text-sm">
                            <div className="break-all font-medium">{x.file}</div>
                            <div className="text-xs text-muted">{fmtNum(x.rows)} সারি · নতুন {fmtNum(x.added)} · বদলেছে {fmtNum(x.changed)} · {shortDate(x.at)}</div>
                            {x.status === 'review' ? (
                                <Button className="mt-2" onClick={() => bizUpdate('adm_dgdaImports', x.id, { status: 'applied' }, { msg: `${fmtNum(x.added)}টি নতুন ওষুধ লিস্টে যোগ, ${fmtNum(x.changed)}টি MRP বদলের লিস্টে`, audit: 'DGDA import applied', target: x.file })}>চালু করুন</Button>
                            ) : (
                                <Badge tone="green" className="mt-2">চালু হয়েছে</Badge>
                            )}
                        </div>
                    ))}
                </div>
            </Card>
        </div>
    );
}
