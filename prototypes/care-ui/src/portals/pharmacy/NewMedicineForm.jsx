// "ওষুধ যোগ" → not in the master → this short form (inside the same drawer). Three tabs, only the first is needed:
//   দরকারি: brand, generic, strength, form, company, ONE selling price (per the unit the shop thinks in), cost, Rx
//   আরও (ঐচ্ছিক): category, packet, rack, reorder level
//   ওষুধ জানুন (ঐচ্ছিক): uses, side effects, who must not take it …
// Lists come from Admin (ComboPick, "+ কাস্টম" when missing). Saved at once (usable now) and sent to Admin for review.
// SKU, barcode (linked later by scanning at the POS), min price, max discount use the shop's defaults.

import { useMemo, useState } from 'react';
import { ChevronLeft, Plus } from 'lucide-react';
import { useStore } from '../../mock/store';
import { packTemplates, buildPack } from '../../mock/slices/pharmacySales';
import { Button, CheckRow, Field, Input, LinkButton, Select, SubTabs } from '../../ui/kit';
import ComboPick from '../../ui/ComboPick';
import MedInfoFields, { cleanMedInfo } from '../../ui/MedInfoFields';
import { masterOf, inShop } from '../../lib/master';
import { likelyCompany, onCompanyList } from '../../lib/companyName';
import { shopOf } from '../../lib/shop';
import { isRegularMed } from '../../lib/medCourse';
import { fmtNum, fmtQty, taka, unitName } from '../../lib/format';
import RackPicker from './RackPicker';
import { PhotoField } from '../../ui/MedPack';

const FORM_BN = { Tablet: 'ট্যাবলেট', Capsule: 'ক্যাপসুল', Syrup: 'সিরাপ', Suspension: 'সাসপেনশন', Injection: 'ইনজেকশন', Drops: 'ড্রপ', Cream: 'ক্রিম', Ointment: 'মলম', Inhaler: 'ইনহেলার', Sachet: 'স্যাশে' };
const FORMS = Object.keys(FORM_BN);
/** usual packet for a form — the shop can change it under "আরও" */
const tplFor = (form) => (/cap/i.test(form) ? 'c10x10' : /syrup|susp|drop|liquid/i.test(form) ? 'bottle24' : /inj/i.test(form) ? 'vial10' : 't10x10');
const conversion = (pack) => pack.map((p, i) => fmtQty(i === 0 ? 1 : pack[0].base / p.base, p.unit)).join(' = ');

/** initialBrand: what was typed in the search · onPickMaster(g): the brand IS in the master → go to that instead */
// saveLabel / note: the words fit where the form is opened — from নতুন অর্ডার the medicine has no stock yet, so "এখনই
// বিক্রি করা যাবে" would be wrong there (owner test 2026-11-24)
export default function NewMedicineForm({
    initialBrand = '',
    onBack,
    onDone,
    onPickMaster,
    saveLabel = 'লিস্টে যোগ করুন — এখনই বিক্রি করা যাবে',
    note = 'সবার লিস্টে নেই — আপনার নিজের ওষুধ হিসেবে যোগ হবে, এখনই বিক্রি করা যাবে। Admin দেখে সবার লিস্টে তুলবেন।',
}) {
    const st = useStore();
    const { medicines, addCatalogMedicine, lang, adm_generics = [], adm_forms = [], adm_categories = [], adm_manufacturers = [], stk_settings } = st;
    const un = (u) => unitName(u, lang);
    const [tab, setTab] = useState('main');
    const [f, setF] = useState({ brand: initialBrand, generic: '', strength: '', form: 'Tablet', company: '', category: '', rx: false, controlled: false, price: '', priceUnit: '', cost: '', tpl: tplFor('Tablet'), rack: '', reorder: '', info: {}, custom: {}, photo: '' });
    const set = (p) => setF((x) => ({ ...x, ...p }));
    const tpl = packTemplates.find((t) => t.id === f.tpl) || packTemplates[1];
    const pack = useMemo(() => buildPack(tpl.levels), [tpl]);
    const sellUnits = pack.slice(-2).map((p) => p.unit);
    const priceUnit = pack.some((p) => p.unit === f.priceUnit) ? f.priceUnit : pack.find((p) => p.unit === 'Strip')?.unit || pack[pack.length - 1].unit;
    const per = pack.find((p) => p.unit === priceUnit)?.base || 1;
    const mrp = (parseFloat(f.price) || 0) / per; // per smallest unit
    const cost = (parseFloat(f.cost) || 0) / per;

    // Admin's lists; the shop's own word only when missing
    const genericOptions = useMemo(() => [...new Set([...adm_generics.map((g) => g.name), ...masterOf(st).map((g) => g.generic)].filter((x) => x && x !== '—'))].sort().map((x) => ({ value: x })), [adm_generics, st.adm_globalMedicines]); // eslint-disable-line react-hooks/exhaustive-deps
    const formOptions = [...new Set([...FORMS, ...adm_forms])].map((x) => ({ value: x, label: lang === 'en' ? x : FORM_BN[x] || x, sub: lang === 'en' ? undefined : x }));
    const catOptions = adm_categories.filter((c) => !c.pending && c.active !== false).map((c) => ({ value: c.name, label: lang === 'en' ? c.name : c.bn || c.name }));
    const companyOptions = adm_manufacturers.map((m) => ({ value: m.short, sub: m.name !== m.short ? m.name : undefined }));
    const pick = (k) => (v, o) => set({ [k]: v, custom: { ...f.custom, [k]: !o }, ...(k === 'form' ? { tpl: tplFor(v) } : {}) });

    const name = f.brand.trim().toLowerCase();
    const inMaster = name ? masterOf(st).find((g) => g.brand.toLowerCase() === name && !inShop(medicines, g)) : null;
    const inCatalog = name ? medicines.find((m) => m.brand.toLowerCase() === name) : null;
    const ok = f.brand.trim() && f.generic.trim() && mrp > 0 && !(cost > mrp) && !inMaster && !inCatalog;

    const save = () => {
        const info = cleanMedInfo(f.info);
        const id = addCatalogMedicine(
            {
                brand: f.brand.trim(), generic: f.generic.trim(), strength: f.strength.trim() || '—', form: f.form, company: f.company.trim() || '—', category: f.category || 'General',
                pack, sell: sellUnits, purchase: [pack[0].unit],
                mrp: Math.round(mrp * 10000) / 10000, cost: Math.round((cost || mrp * 0.85) * 10000) / 10000,
                maxDisc: Number(stk_settings?.pos?.maxDisc) || 8, rack: f.rack.trim().toUpperCase() || '—', reorder: parseInt(f.reorder, 10) || (pack[Math.max(0, pack.length - 2)]?.base || 1) * 5,
                rx: f.rx, controlled: f.controlled, ...(typeof f.regular === 'boolean' ? { regular: f.regular } : {}), trackBatch: true, nonMedicine: f.category === 'Non-medicine' || undefined,
                photo: f.photo || undefined, // goes with the submission → Admin can use it as the master picture
                info: Object.keys(info).length ? info : undefined, customFields: Object.keys(f.custom).filter((k) => f.custom[k]),
            },
            { submit: true },
        );
        // a company not on Admin's list → Admin's review list (add for everyone, or merge with an existing name)
        if (f.company.trim() && !onCompanyList(f.company, adm_manufacturers)) st.adm_noteCompanyName?.(f.company.trim(), shopOf(st)?.name || '');
        onDone(id); // the new id — the purchase line goes straight on with it
    };

    return (
        <div className="space-y-3 text-sm">
            <LinkButton onClick={onBack}>
                <ChevronLeft className="h-4 w-4" /> খোঁজায় ফিরুন
            </LinkButton>
            <p className="rounded-xl bg-violet-50 p-2.5 text-xs text-violet-900 ring-1 ring-violet-200">{note}</p>
            <SubTabs
                aria-label="নতুন ওষুধ"
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'main', label: 'দরকারি *' },
                    { value: 'more', label: 'আরও (ঐচ্ছিক)' },
                    { value: 'info', label: 'ওষুধ জানুন (ঐচ্ছিক)' },
                ]}
            />

            {tab === 'main' && (
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="ব্র্যান্ড নাম (বাক্সে যেমন লেখা) *" className="sm:col-span-2">
                        <Input autoFocus value={f.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="যেমন Tofen 1" />
                    </Field>
                    {inMaster && (
                        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900 ring-1 ring-emerald-200 sm:col-span-2">
                            “{inMaster.brand}” সবার লিস্টে আছে — নতুন বানাতে হবে না।
                            <Button size="sm" onClick={() => onPickMaster(inMaster)}>লিস্ট থেকে নিন</Button>
                        </div>
                    )}
                    {inCatalog && <p className="text-xs text-rose-700 sm:col-span-2">এই নামে ওষুধ আপনার লিস্টে আগেই আছে।</p>}
                    <Field label="জেনেরিক *">
                        <ComboPick value={f.generic} options={genericOptions} placeholder="Ketotifen" isCustom={f.custom.generic} onPick={pick('generic')} />
                    </Field>
                    <Field label="শক্তি">
                        <Input value={f.strength} onChange={(e) => set({ strength: e.target.value })} placeholder="1 mg" />
                    </Field>
                    <Field label="রূপ">
                        <ComboPick value={lang === 'en' ? f.form : FORM_BN[f.form] || f.form} options={formOptions} placeholder="ট্যাবলেট" isCustom={f.custom.form} onPick={pick('form')} />
                    </Field>
                    <Field label="কোম্পানি">
                        <ComboPick value={f.company} options={companyOptions} placeholder="Square" isCustom={f.custom.company} onPick={pick('company')} />
                        {/* a typed name close to one on Admin's list → offer that one (no "Square" / "SQUARE" twins) */}
                        {f.custom.company && f.company.trim() && !onCompanyList(f.company, adm_manufacturers) && likelyCompany(f.company, adm_manufacturers) && (
                            <button
                                type="button"
                                onClick={() => set({ company: likelyCompany(f.company, adm_manufacturers).short, custom: { ...f.custom, company: false } })}
                                className="mt-1 block text-left text-xs font-medium text-brand-700 hover:underline"
                            >
                                আগে থেকে আছে: {likelyCompany(f.company, adm_manufacturers).name} — এটা নিন
                            </button>
                        )}
                        {f.custom.company && f.company.trim() && !likelyCompany(f.company, adm_manufacturers) && <span className="mt-1 block text-xs text-muted">নতুন নাম — এখনই কাজ করবে, অ্যাডমিন যাচাই করে সবার লিস্টে দেবেন</span>}
                    </Field>
                    <Field label="বিক্রির দাম (MRP) *" hint={mrp > 0 ? conversion(pack) : undefined}>
                        <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
                            <Input inputMode="decimal" value={f.price} onChange={(e) => set({ price: e.target.value.replace(/[^\d.]/g, '') })} placeholder="৳ 0" />
                            <Select value={priceUnit} onChange={(e) => set({ priceUnit: e.target.value })} aria-label="কোন ইউনিটের দাম">
                                {pack.map((p) => (
                                    <option key={p.unit} value={p.unit}>
                                        প্রতি {un(p.unit)}
                                    </option>
                                ))}
                            </Select>
                        </div>
                    </Field>
                    <Field label={`কেনা দাম / ${un(priceUnit)} — ঐচ্ছিক`} hint={cost > mrp ? 'কেনা দাম বিক্রির দামের বেশি' : mrp > 0 && cost > 0 ? `লাভ ${fmtNum(((mrp - cost) / mrp) * 100, { decimals: 0 })}% · প্রতি ${un(priceUnit)} ${taka((mrp - cost) * per)}` : 'লাভের হিসাবের জন্য'}>
                        <Input inputMode="decimal" value={f.cost} onChange={(e) => set({ cost: e.target.value.replace(/[^\d.]/g, '') })} placeholder="৳ 0" />
                    </Field>
                    <CheckRow checked={f.rx} onChange={(on) => set({ rx: on })} label="প্রেসক্রিপশন লাগবে" />
                    <CheckRow checked={f.controlled} onChange={(on) => set({ controlled: on })} label="নিয়ন্ত্রিত ওষুধ" />
                    {/* starts from the category (Admin); tick only if this one is different */}
                    <CheckRow checked={f.regular ?? isRegularMed(st, { category: f.category })} onChange={(on) => set({ regular: on })} label="নিয়মিত খাওয়ার ওষুধ (বিক্রির পর রিফিল প্রশ্ন)" />
                    <PhotoField className="sm:col-span-2" value={f.photo} onChange={(photo) => set({ photo })} med={{ brand: f.brand || 'নতুন', strength: f.strength, form: f.form, company: f.company }} />
                </div>
            )}

            {tab === 'more' && (
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="ধরন (কোন রোগের)">
                        <ComboPick value={catOptions.find((c) => c.value === f.category)?.label || f.category} options={catOptions} placeholder="ব্যথা ও জ্বর" isCustom={f.custom.category} onPick={pick('category')} />
                    </Field>
                    <Field label="প্যাকেট" hint={conversion(pack)}>
                        <Select value={f.tpl} onChange={(e) => set({ tpl: e.target.value })}>
                            {packTemplates.map((t) => (
                                <option key={t.id} value={t.id}>
                                    {t.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="তাক" className="col-span-2">
                        <RackPicker value={f.rack} onChange={(rack) => set({ rack })} />
                    </Field>
                    <Field label={`কত কমলে আবার কিনবেন (${un(pack[pack.length - 1].unit)})`}>
                        <Input inputMode="numeric" value={f.reorder} onChange={(e) => set({ reorder: e.target.value.replace(/\D/g, '') })} placeholder={String((pack[Math.max(0, pack.length - 2)]?.base || 1) * 5)} />
                    </Field>
                    <p className="text-xs text-muted sm:col-span-2">বারকোড পরে POS-এ স্ক্যান করলেই এই ওষুধের সাথে জুড়ে যাবে। ছাড়ের সীমা দোকানের সেটিংস থেকে বসবে — পরে ওষুধের পাতায় বদলানো যায়।</p>
                </div>
            )}

            {tab === 'info' && (
                <div className="space-y-3">
                    <p className="text-xs text-muted">সব ঐচ্ছিক — যা জানেন লিখুন। অ্যাডমিন যাচাই করে এই জেনেরিকের সব ব্র্যান্ডে দেখাবেন।</p>
                    <MedInfoFields optional value={f.info} onChange={(info) => set({ info })} />
                </div>
            )}

            <Button size="lg" className="w-full" disabled={!ok} onClick={save}>
                <Plus className="h-4 w-4" /> {saveLabel}
            </Button>
            {!ok && !inMaster && !inCatalog && <p className="text-center text-xs text-muted">লাগবে শুধু: ব্র্যান্ড, জেনেরিক আর বিক্রির দাম</p>}
        </div>
    );
}
