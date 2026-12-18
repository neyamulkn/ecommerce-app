// Facility profile — what patients see: name, phone, hours, licence (verified by the platform), and per type:
// tests → partner fee for pharmacies; ambulance → vehicle kinds, starting fare, "available now".
// Demo: switch which facility the portal acts as (and see which types are coming next).
import { BadgeCheck, Clock } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Card, Field, Input, PageHeader, Select } from '../../ui/kit';
import { cx, taka } from '../../lib/format';
import AddressFields from '../../ui/AddressFields';
import HoursFields from '../../ui/HoursFields';
import { scheduleFrom } from '../../lib/hours';
import { nameOf, findLocation, locationByName } from '../../lib/locations';
import { AMBULANCE_KINDS, FACILITY_TYPES, facilityById, hasFeature, typeBn } from '../../lib/facilities';

export default function Profile() {
    const st = useStore();
    const fac = facilityById(st, st.fc_current);
    if (!fac) return null;
    const save = (k) => (e) => {
        const v = e.target.value.trim();
        if (v !== String(fac[k] ?? '')) st.fc_update({ [k]: ['fare', 'pharmacyFee'].includes(k) ? Number(v.replace(/\D/g, '')) || 0 : v });
    };
    const toggleKind = (k) => st.fc_update({ fleet: (fac.fleet || []).includes(k) ? fac.fleet.filter((x) => x !== k) : [...(fac.fleet || []), k] });

    return (
        // key: switching facility remounts the fields (they use defaultValue + save on blur)
        <div key={fac.id} className="mx-auto max-w-3xl space-y-4">
            <PageHeader title="প্রোফাইল" en="Profile" subtitle="রোগীরা এগুলোই দেখেন — ঠিক রাখুন" />
            <Card className="space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <Badge>{typeBn(fac.type)}</Badge>
                    {fac.verified ? <Badge tone="green"><BadgeCheck className="h-3 w-3" /> লাইসেন্স যাচাইকৃত</Badge> : <Badge tone="amber">লাইসেন্স যাচাই বাকি</Badge>}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="নাম (বাংলা)"><Input defaultValue={fac.nameBn} onBlur={save('nameBn')} /></Field>
                    <Field label="নাম (English)"><Input defaultValue={fac.name} onBlur={save('name')} /></Field>
                    <Field label="ফোন"><Input inputMode="tel" defaultValue={fac.phone} onBlur={save('phone')} /></Field>
                    <Field label="লাইসেন্স নম্বর"><Input defaultValue={fac.license} onBlur={save('license')} /></Field>
                </div>
                {/* address: area from the one list (patients find labs by area) + building / floor + pin */}
                <AddressFields
                    value={{ locationId: fac.locationId ?? locationByName(st.adm_locations, fac.area || '')?.id, line: fac.addressLine ?? '', lat: fac.lat, lng: fac.lng, pinFrom: fac.pinFrom }}
                    onChange={(a, text) => {
                        const node = a.locationId && findLocation(st.adm_locations, a.locationId)?.node;
                        st.fc_update({ locationId: a.locationId || null, addressLine: a.line || '', ...(a.lat != null ? { lat: a.lat, lng: a.lng, pinFrom: a.pinFrom || 'area' } : {}), address: text, ...(node ? { area: node.name, areaBn: nameOf(node, 'bn') } : {}) }, true);
                    }}
                    by={fac.nameBn || fac.name}
                    placeWord="ল্যাবে"
                    lineLabel="ভবন / রোড / চিহ্ন"
                    linePlaceholder="যেমন: রোড ২, প্লট ৭, মেট্রো স্টেশনের পাশে"
                />
                <p className="text-[11px] text-muted">লাইসেন্স নম্বর বদলালে প্ল্যাটফর্ম আবার যাচাই করবে।</p>
            </Card>

            {/* opening hours — "এখন খোলা" for patients comes from this (lib/hours.js); hospitals usually just 24 hours */}
            <Card className="p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Clock className="h-4 w-4 text-brand-700" /> খোলার সময়</div>
                <HoursFields value={fac.schedule || scheduleFrom(fac)} onChange={(schedule) => st.fc_update({ schedule, open24: !!schedule.open24 }, true)} what={typeBn(fac.type)} />
            </Card>

            {hasFeature(fac, 'statement') && (
                <Card className="p-4">
                    <label className="flex items-center gap-2 text-sm">
                        <span className="flex-1"><b>ফার্মেসি থেকে বুকিং ফি</b><span className="block text-xs text-muted">প্রতি শেষ হওয়া বুকিংয়ে নির্দিষ্ট টাকা — রোগীর দাম বাড়ে না, ফার্মেসি এটা খোলাখুলি দেখায়</span></span>
                        <span className="text-muted">৳</span>
                        <input inputMode="numeric" defaultValue={fac.pharmacyFee} onBlur={save('pharmacyFee')} aria-label="বুকিং ফি" className="h-11 w-24 rounded-xl border border-line px-3 text-right tabular-nums" />
                    </label>
                </Card>
            )}

            {hasFeature(fac, 'fleet') && (
                <Card className="space-y-3 p-4">
                    <div className="text-sm font-semibold">গাড়ির ধরন</div>
                    <div className="flex flex-wrap gap-2">
                        {AMBULANCE_KINDS.map((k) => (
                            <button key={k.id} type="button" onClick={() => toggleKind(k.id)} aria-pressed={(fac.fleet || []).includes(k.id)} className={cx('min-h-11 rounded-full px-4 text-sm ring-1', (fac.fleet || []).includes(k.id) ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{k.bn}</button>
                        ))}
                    </div>
                    <label className="flex items-center gap-2 text-sm">
                        <span className="flex-1"><b>শুরুর ভাড়া</b><span className="block text-xs text-muted">ঢাকার ভেতরে — রোগীরা আগে থেকে আন্দাজ পান (এখন {taka(fac.fare)})</span></span>
                        <span className="text-muted">৳</span>
                        <input inputMode="numeric" defaultValue={fac.fare} onBlur={save('fare')} aria-label="শুরুর ভাড়া" className="h-11 w-24 rounded-xl border border-line px-3 text-right tabular-nums" />
                    </label>
                </Card>
            )}

            <Card className="p-4">
                <div className="mb-2 text-sm font-semibold">ডেমো: অন্য প্রতিষ্ঠান হিসেবে দেখুন</div>
                <Select value={fac.id} onChange={(e) => st.fc_setCurrent(e.target.value)} aria-label="প্রতিষ্ঠান বাছুন">
                    {(st.fc_facilities || []).map((f) => <option key={f.id} value={f.id}>{f.nameBn || f.name} — {typeBn(f.type)}</option>)}
                </Select>
                <div className="mt-3 space-y-1.5">
                    {Object.entries(FACILITY_TYPES).filter(([, t]) => !t.ready).map(([k, t]) => (
                        <div key={k} className="flex items-start gap-2 text-xs text-muted"><Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span><b>{t.bn}</b> — শীঘ্রই ({t.next})</span></div>
                    ))}
                </div>
            </Card>
        </div>
    );
}
