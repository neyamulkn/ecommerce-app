// New supplier (or a shop we deal with) — the same few fields on the Suppliers page and right inside a purchase.
// Opening balance works both ways: "আমি দেব" (we owe them, the usual) or "সে দেবে" (advance paid / they owe us).
// Stored as one signed number on the supplier: due > 0 = we owe, due < 0 = they owe us (same as every later entry).

import { Field, Input, Segmented } from '../../ui/kit';
import CompanyPick from '../../ui/CompanyPick';

export const blankSupplier = (name = '') => ({ name, phone: '', address: '', companies: [], opening: '', dir: 'we' });
/** a saved supplier → the same form (edit) */
export const supplierForm = (sp) => ({ name: sp.name || '', phone: sp.phone || '', address: sp.address || '', companies: [...(sp.companies || [])], opening: sp.opening ? String(Math.abs(sp.opening)) : '', dir: (sp.opening || 0) < 0 ? 'they' : 'we' });
export const supplierOk = (f) => f.name.trim() && f.phone.replace(/\D/g, '').length >= 11;
/** form → stk_addSupplier payload */
export const supplierPayload = (f, extra = {}) => ({
    name: f.name.trim(),
    phone: f.phone.trim(),
    address: (f.address || '').trim(),
    // one name per company, from Admin's list (old string forms still read)
    companies: Array.isArray(f.companies) ? f.companies : String(f.companies || '').split(/[,،]/).map((x) => x.trim()).filter(Boolean),
    opening: (parseFloat(f.opening) || 0) * (f.dir === 'they' ? -1 : 1),
    ...extra,
});

/**
 * locked = app-connected supplier (name / phone come from their account) · showOpening = may write "আগের হিসাব"
 * (permission pharmacy-suppliers-opening) · base = may change name / phone / address / companies.
 */
export default function NewSupplierFields({ value: f, onChange, autoFocus = true, shop = false, phoneOptional = false, locked = false, showOpening = true, base = true, noAddress = false, suggest = [] }) {
    const set = (p) => onChange({ ...f, ...p });
    return (
        <div className="space-y-3">
            <Field label={shop ? 'দোকানের নাম' : 'নাম'}>
                <Input disabled={locked || !base} autoFocus={autoFocus && !locked && base} placeholder={shop ? 'যেমন Lazz Pharma' : 'যেমন Rahman Medicine'} value={f.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label={phoneOptional ? 'মোবাইল (ঐচ্ছিক)' : 'মোবাইল'} hint={locked ? 'অ্যাপে যুক্ত — নাম আর নম্বর তাঁদের নিজের অ্যাকাউন্ট থেকে আসে' : phoneOptional ? 'মেমোতে না থাকলে পরে দিন — দিলে অ্যাপে যুক্ত হলে আগের হিসাবসহ জুড়ে যাবে' : 'এই নম্বরে পরে অ্যাপে যুক্ত হলে আগের পুরো হিসাবসহ জুড়ে যাবে'}>
                <Input disabled={locked || !base} inputMode="tel" placeholder="01XXXXXXXXX" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
            </Field>
            {/* where to go for pickup / a return; printed on the return challan. Never required (most deal through the SR). */}
            {!noAddress && (
            <Field label="ঠিকানা (ঐচ্ছিক)">
                <Input disabled={!base} placeholder={shop ? 'যেমন: রোড ৩, মিরপুর ১০' : 'যেমন: মিটফোর্ড, ঢাকা'} value={f.address || ''} onChange={(e) => set({ address: e.target.value })} />
            </Field>
            )}
            {!shop && (
                <Field label="কোন কোম্পানির ওষুধ দেন (ঐচ্ছিক)" hint="একাধিক দেওয়া যায় — এটা দেখেই অ্যাপ ঠিক সাপ্লায়ার বাছে (স্টক কমলে, অর্ডারে)">
                    <CompanyPick value={Array.isArray(f.companies) ? f.companies : []} onChange={(companies) => set({ companies })} suggest={suggest} disabled={!base} />
                </Field>
            )}
            {showOpening && (
            <Field label="আগের হিসাব (থাকলে)" hint={f.dir === 'they' ? 'অগ্রিম দেওয়া বা সে আমাকে দেবে — পরের কেনায় কাটবে' : 'আগের কেনার টাকা যা এখনো দেওয়া হয়নি'}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <Input inputMode="decimal" placeholder="৳ ০" value={f.opening} onChange={(e) => set({ opening: e.target.value.replace(/[^\d.]/g, '') })} />
                    <Segmented
                        value={f.dir}
                        onChange={(dir) => set({ dir })}
                        options={[
                            { value: 'we', label: 'আমি দেব' },
                            { value: 'they', label: 'সে দেবে' },
                        ]}
                    />
                </div>
            </Field>
            )}
        </div>
    );
}
