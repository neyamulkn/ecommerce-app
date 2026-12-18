// Admin → Medicine Master → one medicine's full details. Three short tabs:
//   পরিচয় (brand, generic, strength, form, company, category, Rx / controlled, MRP) — this master row;
//   ওষুধ জানুন (why take it, side effects, who must not take it …) — per GENERIC, so every brand of it shows the same;
//   বাংলা নাম ও খোঁজ (Bangla name, Bangla generic, other spellings).
// Create mode (`create`): Admin adds a new master medicine with every detail at once (same tabs as viewing it).
// Review mode (`sub`): a pharmacy's own medicine, prefilled from what the shop wrote → "সবার লিস্টে তুলুন".
// Saved facts reach every portal through lib/medInfo.js; name / identity edits copy to the shops that keep it.

import { useState } from 'react';
import { Wand2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Card, CheckRow, Field, FormDrawer, Input, Select, SubTabs } from '../../ui/kit';
import { genericBn, suggestBn } from '../../lib/names';
import { monographOf } from '../../lib/medInfo';
import { packOfMaster } from '../../lib/master';
import { fmtDate, fmtNum, unitName } from '../../lib/format';
import MedInfoFields, { cleanMedInfo, missingInfo } from '../../ui/MedInfoFields';
import { GenericName, MedName } from '../../ui/Names';
import { PhotoField } from '../../ui/MedPack';

const aliasText = (a) => (a || []).join(', ');
const aliasList = (t) => [...new Set(String(t || '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean))];
const parts = (g) => String(g || '').split('+').map((x) => x.trim()).filter(Boolean);

/** What is still missing for this master row (shown as a badge in the list and at the top here). */
export function medMissing(med, monographs) {
    const out = [];
    if (!med.generic || med.generic === '—') out.push('জেনেরিক');
    if (!med.nameBn) out.push('বাংলা নাম');
    const g = parts(med.generic)[0];
    const facts = g ? { ...(monographOf(g) || {}), ...(monographs?.[g] || {}) } : null;
    if (!facts || missingInfo(facts).length) out.push('ওষুধ জানুন');
    return out;
}

function initial(med, shopMed) {
    const src = { ...(shopMed || {}), ...(med || {}) };
    const g = parts(src.generic)[0];
    return {
        id: {
            brand: src.brand || '', generic: src.generic && src.generic !== '—' ? src.generic : '', strength: src.strength || '', form: src.form || 'Tablet',
            company: src.company && src.company !== '—' ? src.company : '', category: src.category || '', rx: !!src.rx, controlled: !!src.controlled, mrp: src.mrp ?? '',
            // master picture; reviewing a shop's medicine → the photo the shop took fills it
            imageUrl: src.imageUrl || shopMed?.photo || '',
        },
        name: { nameBn: src.nameBn || '', genericBn: src.genericBn || '', aliases: aliasText(src.aliases) },
        // the generic's reviewed facts; in review mode what the shop wrote fills the gaps
        info: { ...(shopMed?.info || {}), ...((g && monographOf(g)) || {}) },
    };
}

/** med: master row (edit) · sub + shopMed: a pharmacy's submission (review) · onApproved(newId) */
export default function MedicineDetailDrawer({ med, sub, shopMed, create = false, onClose, onApproved }) {
    const st = useStore();
    const { bizAdd, bizUpdate, updateCatalogMedicine, adm_saveMonograph, adm_decideSubmission, adm_forms = [], adm_manufacturers = [], adm_categories = [], adm_monographs = {}, medicines = [], notify } = st;
    const open = !!(med || sub || create);
    const base = med || (sub ? { brand: sub.name, generic: sub.generic, strength: sub.strength, form: sub.form, company: sub.company, mrp: sub.mrp } : create ? { form: 'Tablet' } : null);
    const [tab, setTab] = useState('id');
    const [f, setF] = useState(null);
    const v = f || (open ? initial(base, shopMed) : null);
    const set = (part, patch) => setF({ ...v, [part]: { ...v[part], ...patch } });
    const close = () => {
        setF(null);
        setTab('id');
        onClose();
    };
    if (!open || !v) return <FormDrawer open={false} onClose={close} title="" />;

    const generic = parts(v.id.generic)[0];
    const facts = cleanMedInfo(v.info);
    const reviewed = generic ? adm_monographs[generic] : null;
    const missing = [...(!v.id.generic ? ['জেনেরিক'] : []), ...(!v.name.nameBn ? ['বাংলা নাম'] : []), ...(missingInfo(facts).length ? ['ওষুধ জানুন'] : [])];
    const pack = packOfMaster(med || shopMed || { form: v.id.form });
    const sameGeneric = generic ? (st.adm_globalMedicines || []).filter((m) => parts(m.generic)[0] === generic && m.id !== med?.id).length : 0;

    const patch = {
        brand: v.id.brand.trim(), generic: v.id.generic.trim() || '—', strength: v.id.strength.trim(), form: v.id.form, company: v.id.company.trim() || '—', category: v.id.category || undefined,
        rx: v.id.rx, controlled: v.id.controlled, mrp: Number(v.id.mrp) || 0, imageUrl: v.id.imageUrl || undefined,
        nameBn: v.name.nameBn.trim() || undefined, genericBn: v.name.genericBn.trim() || undefined, aliases: aliasList(v.name.aliases),
    };
    const save = () => {
        if (create) {
            const dup = (st.adm_globalMedicines || []).some((m) => m.brand.toLowerCase() === patch.brand.toLowerCase() && String(m.strength || '').toLowerCase() === patch.strength.toLowerCase());
            if (dup) return notify('এই নাম আর শক্তির ওষুধ লিস্টে আগেই আছে', 'error');
            bizAdd('adm_globalMedicines', { ...patch, pack: packOfMaster({ form: patch.form }), dgda: false, status: 'approved' }, { msg: 'সবার লিস্টে যোগ হয়েছে — সব ফার্মেসি, ডাক্তার আর রোগী পাবেন', audit: 'Global medicine added', prefix: 'G' });
            if (generic && Object.keys(facts).length) adm_saveMonograph(generic, facts);
            close();
            return;
        }
        if (sub) {
            const id = adm_decideSubmission(sub, 'approve', { patch, info: Object.keys(facts).length ? facts : undefined });
            close();
            onApproved?.(id);
            return;
        }
        bizUpdate('adm_globalMedicines', med.id, patch, { msg: 'ওষুধের তথ্য সেভ হয়েছে — সব ফার্মেসি, ডাক্তার আর রোগী দেখবেন', audit: 'Medicine details edited', target: patch.brand });
        if (generic && JSON.stringify(facts) !== JSON.stringify(cleanMedInfo(initial(med).info))) adm_saveMonograph(generic, facts);
        // shops that keep it get the names / identity (never their own price, pack or rack) — real build: SyncMasterApproval
        const shared = { imageUrl: patch.imageUrl, nameBn: patch.nameBn, genericBn: patch.genericBn, aliases: patch.aliases, generic: patch.generic, strength: patch.strength, form: patch.form, company: patch.company, rx: patch.rx, controlled: patch.controlled };
        medicines.filter((m) => String(m.globalId) === String(med.id)).forEach((m) => updateCatalogMedicine(m.id, shared));
        close();
    };
    const suggest = () => {
        set('name', { nameBn: v.name.nameBn || suggestBn(v.id.brand), genericBn: v.name.genericBn || genericBn({ generic: v.id.generic }) });
        notify('প্রস্তাব বসানো হয়েছে — বানান দেখে তারপর সেভ করুন', 'info');
    };
    const preview = { ...base, ...patch };

    return (
        <FormDrawer
            open
            wide
            onClose={close}
            title={create ? 'সবার লিস্টে নতুন ওষুধ' : sub ? `দেখে সবার লিস্টে তুলুন — ${sub.name}` : med.brand}
            subtitle={create ? 'পরিচয় দিয়ে শুরু করুন — ওষুধ জানুন আর বাংলা নাম এখনই বা পরে' : sub ? `${sub.from} যোগ করেছে · যা নেই সেটা এখানে লিখে দিন` : [med.generic, med.strength, med.form, med.company].filter(Boolean).join(' · ')}
            saveText={create ? 'লিস্টে যোগ করুন' : sub ? 'সবার লিস্টে তুলুন' : 'সেভ করুন'}
            saveDisabled={!v.id.brand.trim() || !v.id.generic.trim()}
            dirty={!!f}
            onSave={save}
        >
            {missing.length > 0 ? (
                <p className="mb-3 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">এখনো নেই: {missing.join(' · ')} — যতটা জানেন লিখুন, বাকিটা পরে।</p>
            ) : (
                <p className="mb-3 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900 ring-1 ring-emerald-200">তথ্য সম্পূর্ণ ✓</p>
            )}
            <SubTabs
                aria-label="ওষুধের তথ্য"
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'id', label: 'পরিচয়' },
                    { value: 'info', label: 'ওষুধ জানুন' },
                    { value: 'name', label: 'বাংলা নাম ও খোঁজ' },
                ]}
            />
            {tab === 'id' && (
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="ব্র্যান্ড নাম (বাক্সে যেমন লেখা) *" className="sm:col-span-2">
                        <Input value={v.id.brand} onChange={(e) => set('id', { brand: e.target.value })} />
                    </Field>
                    <Field label="জেনেরিক *" hint="কয়েকটা থাকলে + দিয়ে: Paracetamol + Caffeine">
                        <Input value={v.id.generic} onChange={(e) => set('id', { generic: e.target.value })} placeholder="Paracetamol" />
                    </Field>
                    <Field label="শক্তি (Strength)">
                        <Input value={v.id.strength} onChange={(e) => set('id', { strength: e.target.value })} placeholder="500 mg" />
                    </Field>
                    <Field label="ওষুধের রূপ (Dosage form)">
                        <Select value={v.id.form} onChange={(e) => set('id', { form: e.target.value })}>
                            {[...new Set([v.id.form, ...adm_forms].filter(Boolean))].map((x) => (
                                <option key={x}>{x}</option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="কোম্পানি">
                        <Input list="mm-companies" value={v.id.company} onChange={(e) => set('id', { company: e.target.value })} />
                        <datalist id="mm-companies">{adm_manufacturers.map((m) => <option key={m.id || m.short} value={m.short} />)}</datalist>
                    </Field>
                    <Field label="ধরন (Category)">
                        <Select value={v.id.category} onChange={(e) => set('id', { category: e.target.value })}>
                            <option value="">— বাছুন —</option>
                            {adm_categories.filter((c) => !c.pending).map((c) => (
                                <option key={c.id} value={c.name}>
                                    {c.bn || c.name}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Field label="MRP (প্রতি ছোট একক)">
                        <Input inputMode="decimal" value={v.id.mrp} onChange={(e) => set('id', { mrp: e.target.value })} />
                    </Field>
                    <CheckRow checked={v.id.rx} onChange={(on) => set('id', { rx: on })} label="প্রেসক্রিপশন লাগবে (Rx)" />
                    <CheckRow checked={v.id.controlled} onChange={(on) => set('id', { controlled: on })} label="নিয়ন্ত্রিত ওষুধ (রেজিস্টারে লিখতে হয়)" />
                    <PhotoField
                        className="sm:col-span-2"
                        label="ছবি"
                        hint="বক্স বা পাতার সামনের দিক — সব ফার্মেসি, ডাক্তার আর রোগী দেখবেন"
                        doneText={sub && shopMed?.photo && v.id.imageUrl === shopMed.photo ? 'দোকানের তোলা ছবি — ঠিক থাকলে রাখুন, না হলে বদলান' : 'ছবি দেওয়া আছে — সবাই দেখবেন'}
                        value={v.id.imageUrl}
                        onChange={(imageUrl) => set('id', { imageUrl })}
                        med={{ brand: v.id.brand || 'নতুন', strength: v.id.strength, form: v.id.form, company: v.id.company }}
                    />
                    <p className="text-xs text-muted sm:col-span-2">প্যাকেট: {pack.map((p) => `${unitName(p.unit)} = ${fmtNum(p.base)}`).join(' · ')} — প্রতিটা দোকান নিজের মতো বদলাতে পারে।</p>
                </div>
            )}
            {tab === 'info' && (
                <div className="space-y-3">
                    <p className="rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700">
                        {generic ? (
                            <>
                                এই তথ্য <b>{generic}</b>-এর — {sameGeneric ? `লিস্টের আরও ${fmtNum(sameGeneric)}টা ব্র্যান্ডেও` : 'এই জেনেরিকের সব ব্র্যান্ডে'} দেখাবে: ফার্মেসি, ডাক্তার আর রোগী (রোগী দেখেন সহজ ভাষায়)। ডোজ এখানে নয় — ডোজ ডাক্তার লেখেন।
                                {reviewed?.reviewedAt && ` শেষ যাচাই: ${reviewed.reviewedBy || 'Admin'}, ${fmtDate(reviewed.reviewedAt)}।`}
                            </>
                        ) : (
                            'আগে “পরিচয়”-এ জেনেরিক লিখুন — তথ্য জেনেরিক অনুযায়ী রাখা হয়।'
                        )}
                    </p>
                    {shopMed?.info && Object.keys(shopMed.info).length > 0 && <Badge tone="violet">দোকানের লেখা তথ্য বসানো আছে — মিলিয়ে নিন</Badge>}
                    <MedInfoFields value={v.info} onChange={(info) => setF({ ...v, info })} />
                </div>
            )}
            {tab === 'name' && (
                <div className="space-y-3">
                    <button type="button" onClick={suggest} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                        <Wand2 className="h-4 w-4" /> স্বয়ংক্রিয় প্রস্তাব
                    </button>
                    <Field label="বাংলা উচ্চারণ (রোগী অ্যাপে ইংরেজি নামের নিচে)" hint={`যেমন: ${v.id.brand || 'Napa'} → ${suggestBn(v.id.brand || 'Napa')}`}>
                        <Input value={v.name.nameBn} onChange={(e) => set('name', { nameBn: e.target.value })} lang="bn" />
                    </Field>
                    <Field label="জেনেরিক — বাংলা">
                        <Input value={v.name.genericBn} onChange={(e) => set('name', { genericBn: e.target.value })} lang="bn" />
                    </Field>
                    <Field label="অন্য নাম / ভুল বানান (কমা দিয়ে)" hint="মানুষ যেভাবে টাইপ করে — খোঁজে কাজে লাগে, কোথাও দেখায় না">
                        <Input value={v.name.aliases} onChange={(e) => set('name', { aliases: e.target.value })} placeholder="napa, nappa, নাপা" />
                    </Field>
                    <Card className="bg-slate-50 p-3 text-sm">
                        <div className="mb-1 text-xs text-muted">রোগী অ্যাপে যেমন দেখাবে</div>
                        <MedName med={preview} bn truncate={false} />
                        <GenericName med={preview} bn className="text-xs text-muted" />
                    </Card>
                </div>
            )}
        </FormDrawer>
    );
}
