// Owner: Agent X. First-time setup wizard for a new pharmacy.
// Pharmacy info + drug licence → location (Division → District → Upazila → Area + map pin) → medicines from Global
// Master / Excel → opening stock → staff → printer & receipt → done (session.setupDone). Draft survives reloads.

import { useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
    Store, MapPin, Pill, Boxes, Users, Printer, PartyPopper, ArrowLeft, ArrowRight, Check, Search, FileSpreadsheet,
    Upload, LocateFixed, Trash2, Plus, Languages, Bluetooth, X, Wallet,
} from 'lucide-react';
import { useStore } from './mock/store';
import { ROLE_BN, ROLE_LABEL } from './mock/slices/session';
import { Button, Card, CheckRow, ChipTabs, Field, Input, LinkButton, Select, Segmented, Badge } from './ui/kit';
import { cx, daysFromNow, taka, fmtDate, fmtNum, unitName as unitNameOf, getFormatLang } from './lib/format';
import { searchMeds } from './lib/search';
import { SHOP_SIZES } from './lib/shopSize';
import { readSheet, downloadCsv } from './lib/sheet';
import { inShop } from './lib/master';
import { OpeningForm, openingDraft } from './portals/pharmacy/finance/OpeningMoney';
import { TEMPLATE, rowsFromSheet, parseUnit, packFor, matchMedicine } from './lib/stockImport';

const unitName = (u) => unitNameOf(u, getFormatLang());

const FALLBACK_LOCATIONS = [
    { id: 'dv-dhk', name: 'Dhaka', children: [{ id: 'ds-dhk', name: 'Dhaka', children: [{ id: 'up-mir', name: 'Mirpur', children: [{ id: 'ar-m10', name: 'Mirpur 10' }, { id: 'ar-m2', name: 'Mirpur 2' }] }] }] },
    { id: 'dv-ctg', name: 'Chattogram', children: [{ id: 'ds-ctg', name: 'Chattogram', children: [{ id: 'up-kot', name: 'Kotwali', children: [{ id: 'ar-and', name: 'Anderkilla' }] }] }] },
];

const STAFF_ROLES = ['manager', 'pharmacist', 'cashier', 'store'];

/** "Napa 500" — a picked medicine's name (shop medicine or master row) */
const pickName = (p, medicines) => (p.medicineId ? medicines.find((m) => m.id === p.medicineId)?.brand : p.global?.brand) || '—';
/** cost of one counted unit (strip / bottle) when the owner leaves it blank — the shop's cost, else MRP less the usual ~14% */
const usualCost = (p, medicines) => {
    if (p.medicineId) {
        const m = medicines.find((x) => x.id === p.medicineId);
        const sb = m?.pack.find((x) => x.unit === 'Strip')?.base || 1;
        return Math.round((m?.cost || 0) * sb * 100) / 100;
    }
    const g = p.global;
    const bottle = /syrup|suspension/i.test(g?.form || '');
    return Math.round((g?.mrp || 0) * 0.86 * (bottle ? 1 : 10) * 100) / 100;
};
/** opening stock value — the stock step, the money step and the saved batches all count it this one way */
const stockValue = (picks, medicines) => picks.reduce((a, p) => a + (Number(p.strips) || 0) * (Number(p.costPerStrip) || usualCost(p, medicines)), 0);

export default function Onboarding() {
    const st = useStore();
    const { L, lang, setLang, session, ses_setup, sessionSaveSetup, sessionCompleteSetup, fin_setOpening, stk_accounts, fin_books, notify, medicines, adm_globalMedicines = [], adm_locations, stk_settings } = st;
    const navigate = useNavigate();
    const d0 = ses_setup || {};
    const prof0 = stk_settings?.profile || {};

    const [step, setStep] = useState(d0.step || 0);
    const [profile, setProfile] = useState({
        name: d0.profile?.name ?? (session.setupDone ? prof0.name : ''),
        owner: d0.profile?.owner ?? session.userName,
        phone: d0.profile?.phone ?? session.phone,
        license: d0.profile?.license ?? (session.setupDone ? prof0.license : ''),
        licenseExpiry: d0.profile?.licenseExpiry ?? (session.setupDone ? prof0.licenseExpiry : daysFromNow(365)),
        tradeLicense: d0.profile?.tradeLicense ?? '',
        licensePhoto: d0.profile?.licensePhoto ?? '',
        pharmacist: d0.profile?.pharmacist ?? '',
        pharmacistReg: d0.profile?.pharmacistReg ?? '',
    });
    const [loc, setLoc] = useState(d0.location || { division: '', district: '', upazila: '', area: '', street: '', pin: null });
    const [picks, setPicks] = useState(d0.picks || []); // [{ key, medicineId?, global?, strips, costPerStrip, expiry, batch }]
    const [staff, setStaff] = useState(d0.staff || []);
    const [invoice, setInvoice] = useState(d0.invoice || { printer: '80mm', header: '', footer: 'ধন্যবাদ, আবার আসবেন। ওষুধ ফেরত ৭ দিনের মধ্যে, রসিদসহ।', showGeneric: true, qr: true });
    const [opening, setOpening] = useState(d0.opening || openingDraft(stk_accounts)); // first-day money & dues (fin_setOpening)
    const booksSet = !!(fin_books?.openingDone || fin_books?.demo); // already written — setup again never overwrites the books
    const [size, setSize] = useState(d0.size || 'small'); // shop size → which optional menus start hidden (lib/shopSize.js)
    const [err, setErr] = useState('');

    const steps = [
        { icon: Store, t: L('ফার্মেসি ও লাইসেন্স', 'Pharmacy & licence') },
        { icon: MapPin, t: L('লোকেশন', 'Location') },
        { icon: Pill, t: L('ওষুধ বাছাই', 'Pick medicines') },
        { icon: Boxes, t: L('শুরুর স্টক', 'Opening stock') },
        { icon: Wallet, t: L('টাকা ও বাকি', 'Money & dues') },
        { icon: Users, t: L('স্টাফ', 'Staff') },
        { icon: Printer, t: L('প্রিন্টার ও রসিদ', 'Printer & receipt') },
        { icon: PartyPopper, t: L('শেষ', 'Done') },
    ];

    const tree = adm_locations?.length ? adm_locations : FALLBACK_LOCATIONS;
    const locText = [loc.street, loc.area, loc.upazila, loc.district, loc.division].filter(Boolean).join(', ');

    const draft = (extra = {}) => ({ step, profile, location: { ...loc, text: locText }, picks, opening, staff, invoice, size, ...extra });

    const validate = () => {
        // only what a first sale really needs blocks the way; licence, map pin and medicines can come later
        // (owner 2026-11-24, first-day walk: a missing licence number at hand or a map pin stopped a new shop at step 1–2)
        if (step === 0 && !profile.name?.trim()) return L('ফার্মেসির নাম দিন', 'Enter the pharmacy name');
        if (step === 1 && (!loc.division || !loc.district || !loc.upazila || !loc.area)) return L('বিভাগ → জেলা → উপজেলা → এলাকা সব বাছুন', 'Choose division → district → upazila → area');
        // a guessed expiry is worse than none: medicines with stock need the date printed on the strip
        if (step === 3) {
            const noDate = picks.filter((p) => Number(p.strips) > 0 && !p.expiry).map((p) => pickName(p, medicines));
            if (noDate.length) return L(`মোড়কে লেখা মেয়াদ দিন: ${noDate.slice(0, 3).join(', ')}${noDate.length > 3 ? ` আর ${fmtNum(noDate.length - 3)}টা` : ''}`, `Enter the expiry printed on the pack: ${noDate.slice(0, 3).join(', ')}`);
        }
        return '';
    };

    const go = (to) => {
        if (to > step) {
            const e = validate();
            if (e) return setErr(e);
        }
        setErr('');
        setStep(to);
        sessionSaveSetup(draft({ step: to }));
        window.scrollTo(0, 0);
    };

    const finish = () => {
        sessionCompleteSetup({
            profile: { name: profile.name, owner: profile.owner, phone: profile.phone, license: profile.license, licenseExpiry: profile.licenseExpiry, tradeLicense: profile.tradeLicense },
            location: { ...loc, text: locText },
            picks: picks.map((p) => ({ medicineId: p.medicineId, global: p.global, mrp: p.mrp, strips: Number(p.strips) || 0, costPerStrip: Number(p.costPerStrip) || 0, expiry: p.expiry, batch: p.batch })),
            staff,
            size,
            invoice: { ...invoice, header: invoice.header || `${profile.name} — ${loc.area}` },
        });
        if (!booksSet) fin_setOpening(opening); // books start today with these balances
        navigate('/pharmacy', { replace: true });
    };

    if (!session?.loggedIn) return <Navigate to="/login?next=/onboarding" replace />;

    return (
        <div className="min-h-full bg-canvas">
            <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
                <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-4">
                    <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-700 text-white"><Store className="h-5 w-5" /></div>
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{L('ফার্মেসি সেটআপ', 'Pharmacy setup')}</div>
                        <div className="text-xs text-muted">{L(`ধাপ ${fmtNum(step + 1)} / ${fmtNum(steps.length)}`, `Step ${step + 1} of ${steps.length}`)} · {steps[step].t}</div>
                    </div>
                    <button type="button" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} className="flex h-11 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100" aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}>
                        <Languages className="h-4 w-4" /> {lang === 'bn' ? 'EN' : 'বাং'}
                    </button>
                    <Link to="/pharmacy" onClick={() => sessionSaveSetup(draft())} className="flex h-11 items-center rounded-xl px-2 text-sm text-slate-600 hover:bg-slate-100">
                        {L('পরে করব', 'Later')}
                    </Link>
                </div>
                {/* progress only — moving between steps is done with পিছনে / পরের ধাপ at the bottom */}
                <div
                    className="mx-auto flex max-w-3xl gap-1 px-4 pb-2"
                    role="progressbar"
                    aria-valuemin={1}
                    aria-valuemax={steps.length}
                    aria-valuenow={step + 1}
                    aria-valuetext={`${L('ধাপ', 'Step')} ${fmtNum(step + 1)} / ${fmtNum(steps.length)} — ${steps[step].t}`}
                >
                    {steps.map((s, i) => (
                        <span key={i} aria-hidden="true" className={cx('h-1.5 flex-1 rounded-full', i <= step ? 'bg-brand-600' : 'bg-slate-200')} />
                    ))}
                </div>
            </header>

            <main className="mx-auto max-w-3xl px-4 pb-32 pt-4">
                <div className="mb-4 hidden gap-2 sm:flex">
                    {steps.map((s, i) => (
                        <div key={i} className={cx('flex flex-1 items-center gap-1.5 rounded-xl px-2 py-1.5 text-[11.5px]', i === step ? 'bg-brand-50 font-semibold text-brand-800' : i < step ? 'text-emerald-700' : 'text-slate-400')}>
                            {i < step ? <Check className="h-3.5 w-3.5 shrink-0" /> : <s.icon className="h-3.5 w-3.5 shrink-0" />}
                            <span className="truncate">{s.t}</span>
                        </div>
                    ))}
                </div>

                {step === 0 && (
                    <>
                        <div className="mb-4">
                            <div className="mb-1 text-sm font-medium">{L('আপনার দোকান কেমন?', 'What is your shop like?')}</div>
                            <p className="mb-2 text-xs text-muted">{L('এই মাপে মেনু সাজানো হবে — পরে সেটিং → দোকানের মাপ ও মেনু থেকে বদলানো যায়।', 'The menu is set for this size — change it later in Settings.')}</p>
                            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
                                {SHOP_SIZES.map((z) => (
                                    <button key={z.v} type="button" role="radio" aria-checked={size === z.v} onClick={() => setSize(z.v)} className={cx('rounded-xl p-3 text-left ring-1', size === z.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-line hover:bg-slate-50')}>
                                        <span className="block text-sm font-semibold">{L(z.bn, z.en)}</span>
                                        <span className="block text-[11px] text-muted">{L(z.hBn, z.hEn)}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                        <StepInfo profile={profile} setProfile={setProfile} L={L} notify={notify} />
                    </>
                )}
                {step === 1 && <StepLocation tree={tree} loc={loc} setLoc={setLoc} L={L} notify={notify} />}
                {step === 2 && <StepMedicines picks={picks} setPicks={setPicks} medicines={medicines} globals={adm_globalMedicines.filter((g) => !inShop(medicines, g))} L={L} notify={notify} />}
                {step === 3 && <StepStock picks={picks} setPicks={setPicks} medicines={medicines} L={L} />}
                {step === 4 && booksSet && (
                    <Card className="p-4 text-sm">{L('প্রথম দিনের হিসাব আগেই লেখা আছে। বদলাতে: হিসাব → সারাংশ।', 'Opening balances are already saved. See Finance → Summary.')}</Card>
                )}
                {step === 4 && !booksSet && <OpeningForm value={opening} onChange={setOpening} stock={stockValue(picks, medicines)} />}
                {step === 5 && <StepStaff staff={staff} setStaff={setStaff} L={L} lang={lang} notify={notify} />}
                {step === 6 && <StepPrinter invoice={invoice} setInvoice={setInvoice} profile={profile} loc={loc} L={L} notify={notify} />}
                {step === 7 && <StepDone profile={profile} locText={locText} picks={picks} staff={staff} invoice={invoice} L={L} />}

            </main>

            <footer className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white">
                {err && (
                    <div role="alert" className="mx-auto max-w-3xl px-4 pt-3">
                        <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 ring-1 ring-rose-200">{err}</div>
                    </div>
                )}
                <div className="mx-auto flex max-w-3xl gap-2 px-4 py-3">
                    <Button variant="outline" className="w-28" disabled={step === 0} onClick={() => go(step - 1)}>
                        <ArrowLeft className="h-4 w-4" /> {L('পিছনে', 'Back')}
                    </Button>
                    {step < steps.length - 1 ? (
                        <Button className="flex-1" onClick={() => go(step + 1)}>
                            {step === 3 || step === 4 || step === 5 ? L('সেভ করে পরের ধাপ', 'Save & next') : L('পরের ধাপ', 'Next')} <ArrowRight className="h-4 w-4" />
                        </Button>
                    ) : (
                        <Button className="flex-1" onClick={finish}>
                            <Check className="h-4 w-4" /> {L('শেষ করে ড্যাশবোর্ডে যান', 'Finish & open dashboard')}
                        </Button>
                    )}
                </div>
            </footer>
        </div>
    );
}

/* ---------- steps ---------- */

function StepInfo({ profile, setProfile, L, notify }) {
    const set = (k) => (e) => setProfile({ ...profile, [k]: e.target.value });
    return (
        <Card className="space-y-3 p-4">
            <h2 className="text-lg font-semibold">{L('ফার্মেসির তথ্য', 'Pharmacy details')}</h2>
            <Field label={L('ফার্মেসির নাম *', 'Pharmacy name *')}><Input value={profile.name} onChange={set('name')} placeholder="যেমন: মা ফার্মেসি" /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label={L('মালিকের নাম', 'Owner name')}><Input value={profile.owner} onChange={set('owner')} /></Field>
                <Field label={L('মোবাইল', 'Mobile')}><Input inputMode="tel" value={profile.phone} onChange={set('phone')} /></Field>
            </div>
            <div className="border-t border-dashed border-line pt-3 text-[15px] font-semibold">{L('ড্রাগ লাইসেন্স (DGDA)', 'Drug licence (DGDA)')}</div>
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label={L('লাইসেন্স নম্বর', 'Licence number')} hint={L('এখন হাতে না থাকলে পরে দিন — রসিদে আর সরকারি খাতায় লাগে; হোমে মনে করিয়ে দেব।', 'Add later if not at hand — receipts and registers need it.')}><Input value={profile.license} onChange={set('license')} placeholder="DL-DHK-2024-00000" /></Field>
                <Field
                    label={L('মেয়াদ শেষ', 'Expiry')}
                    hint={`${profile.licenseExpiry ? `${fmtDate(profile.licenseExpiry)} (${L('দিন/মাস/বছর', 'dd/mm/yyyy')}) · ` : ''}${L('মেয়াদ শেষের ৬০ দিন আগে মনে করিয়ে দেব', 'We remind you 60 days before expiry')}`}
                >
                    <Input type="date" value={profile.licenseExpiry} onChange={set('licenseExpiry')} />
                </Field>
                <Field label={L('ট্রেড লাইসেন্স (ঐচ্ছিক)', 'Trade licence (optional)')}><Input value={profile.tradeLicense} onChange={set('tradeLicense')} /></Field>
                <Field label={L('লাইসেন্সের ছবি', 'Licence photo')} hint={L('অ্যাডমিন যাচাই করবেন', 'Admin verifies it')}>
                    <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-line px-3 text-sm text-slate-600 hover:bg-slate-50">
                        <Upload className="h-4 w-4" />
                        <span className="truncate">{profile.licensePhoto || L('ছবি তুলুন / আপলোড', 'Take photo / upload')}</span>
                        <input
                            type="file"
                            accept="image/*,application/pdf"
                            capture="environment"
                            className="hidden"
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (!f) return;
                                setProfile({ ...profile, licensePhoto: f.name });
                                notify(L('লাইসেন্সের ছবি যোগ হয়েছে — যাচাইয়ের জন্য পাঠানো হবে', 'Licence photo added — will be sent for verification'));
                            }}
                        />
                    </label>
                </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label={L('ফার্মাসিস্টের নাম', 'Pharmacist name')}><Input value={profile.pharmacist} onChange={set('pharmacist')} /></Field>
                <Field label={L('ফার্মাসিস্ট রেজি. নম্বর', 'Pharmacist reg. no')} hint={L('ফার্মেসি কাউন্সিলের গ্রেড A / B / C', 'Grade A/B/C — Pharmacy Council')}><Input value={profile.pharmacistReg} onChange={set('pharmacistReg')} /></Field>
            </div>
        </Card>
    );
}

export function StepLocation({ tree: tree0, loc, setLoc, L, notify, bare = false }) {
    const tree = tree0?.length ? tree0 : FALLBACK_LOCATIONS;
    const Wrap = bare ? 'div' : Card; // bare = inside the small "দোকানের এলাকা" popup (FirstDay.jsx)
    const division = tree.find((d) => d.name === loc.division);
    const district = division?.children?.find((d) => d.name === loc.district);
    const upazila = district?.children?.find((d) => d.name === loc.upazila);
    const [newArea, setNewArea] = useState('');
    const mapRef = useRef(null);

    const dropPin = (e) => {
        const r = mapRef.current.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * 100;
        const y = ((e.clientY - r.top) / r.height) * 100;
        setLoc({ ...loc, pin: { x, y, lat: +(23.86 - (y / 100) * 0.12).toFixed(5), lng: +(90.32 + (x / 100) * 0.12).toFixed(5) } });
    };
    const locate = () => {
        const fallback = () => setLoc({ ...loc, pin: { x: 50, y: 50, lat: 23.8069, lng: 90.3687 } });
        if (!navigator.geolocation) return fallback();
        navigator.geolocation.getCurrentPosition(
            (p) => setLoc({ ...loc, pin: { x: 50, y: 50, lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) } }),
            () => {
                fallback();
                notify(L('লোকেশন অনুমতি পাওয়া যায়নি — ডেমো পিন বসানো হলো', 'Location permission denied — demo pin placed'), 'error');
            },
            { timeout: 4000 },
        );
    };

    return (
        <Wrap className={bare ? 'space-y-3' : 'space-y-3 p-4'}>
            {!bare && <h2 className="text-lg font-semibold">{L('দোকানের লোকেশন', 'Shop location')}</h2>}
            <p className="text-sm text-muted">{L('রোগী ও সাপ্লায়ার আপনাকে এলাকা দিয়ে খুঁজবে, তাই সঠিক এলাকা দিন।', 'Patients and suppliers find you by area, so choose it correctly.')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label={L('বিভাগ', 'Division')}>
                    <Select value={loc.division} onChange={(e) => setLoc({ ...loc, division: e.target.value, district: '', upazila: '', area: '' })}>
                        <option value="">{L('বাছুন', 'Choose')}</option>
                        {tree.map((d) => <option key={d.id}>{d.name}</option>)}
                    </Select>
                </Field>
                <Field label={L('জেলা', 'District')}>
                    <Select value={loc.district} disabled={!division} onChange={(e) => setLoc({ ...loc, district: e.target.value, upazila: '', area: '' })}>
                        <option value="">{L('বাছুন', 'Choose')}</option>
                        {(division?.children || []).map((d) => <option key={d.id}>{d.name}</option>)}
                    </Select>
                </Field>
                <Field label={L('উপজেলা / থানা', 'Upazila / Thana')}>
                    <Select value={loc.upazila} disabled={!district} onChange={(e) => setLoc({ ...loc, upazila: e.target.value, area: '' })}>
                        <option value="">{L('বাছুন', 'Choose')}</option>
                        {(district?.children || []).map((d) => <option key={d.id}>{d.name}</option>)}
                    </Select>
                </Field>
                <Field label={L('এলাকা / বাজার', 'Area / Market')}>
                    <Select value={loc.area} disabled={!upazila} onChange={(e) => setLoc({ ...loc, area: e.target.value })}>
                        <option value="">{L('বাছুন', 'Choose')}</option>
                        {(upazila?.children || []).map((d) => <option key={d.id}>{d.name}</option>)}
                        {loc.area && !(upazila?.children || []).some((a) => a.name === loc.area) && <option>{loc.area}</option>}
                    </Select>
                </Field>
            </div>
            {upazila && (
                <div className="flex gap-2">
                    <Input value={newArea} onChange={(e) => setNewArea(e.target.value)} placeholder={L('এলাকা লিস্টে নেই? নাম লিখুন', 'Area not listed? Type it')} />
                    <Button
                        variant="soft"
                        size="icon"
                        aria-label={L('এলাকা যোগ করুন', 'Add area')}
                        disabled={!newArea.trim()}
                        onClick={() => {
                            setLoc({ ...loc, area: newArea.trim() });
                            setNewArea('');
                            notify(L('নতুন এলাকা যোগ হলো — Admin যাচাই করে লিস্টে তুলবে', 'New area added — Admin will review it'));
                        }}
                    >
                        <Plus className="h-4 w-4" />
                    </Button>
                </div>
            )}
            <Field label={L('রাস্তা / বাড়ি / ল্যান্ডমার্ক', 'Street / house / landmark')}>
                <Input value={loc.street} onChange={(e) => setLoc({ ...loc, street: e.target.value })} placeholder="House 12, Road 3, গোলচত্বরের পাশে" />
            </Field>
            <div>
                <div className="mb-1 flex items-center justify-between">
                    <span className="text-[13px] font-medium text-slate-700">{L('ম্যাপে পিন (ঐচ্ছিক)', 'Map pin (optional)')}</span>
                    <button type="button" onClick={locate} className="flex h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
                        <LocateFixed className="h-4 w-4" /> {L('আমার লোকেশন', 'My location')}
                    </button>
                </div>
                <div
                    ref={mapRef}
                    onClick={dropPin}
                    className="relative h-56 cursor-crosshair overflow-hidden rounded-2xl border border-line bg-emerald-50"
                    style={{ backgroundImage: 'linear-gradient(#d1fae5 1px, transparent 1px), linear-gradient(90deg, #d1fae5 1px, transparent 1px)', backgroundSize: '28px 28px' }}
                >
                    <div className="absolute left-0 right-0 top-[40%] h-3 bg-white/90" />
                    <div className="absolute bottom-0 top-0 left-[58%] w-3 bg-white/90" />
                    <div className="absolute left-[10%] top-[62%] h-2 w-[70%] -rotate-6 bg-white/80" />
                    <div className="absolute right-3 top-3 rounded-lg bg-white/90 px-2 py-1 text-[11px] text-slate-600">{loc.area || loc.upazila || 'Map'}</div>
                    {loc.pin && (
                        <MapPin className="absolute h-8 w-8 -translate-x-1/2 -translate-y-full fill-rose-500 text-white drop-shadow" style={{ left: `${loc.pin.x}%`, top: `${loc.pin.y}%` }} />
                    )}
                </div>
                <div className="mt-1 text-xs text-muted">{loc.pin ? `📍 ${loc.pin.lat}, ${loc.pin.lng}` : L('দোকানের জায়গায় ট্যাপ করুন — কাছের রোগী অনলাইনে খুঁজে পাবে। পরেও দেওয়া যাবে।', 'Tap your shop — nearby patients find you online. Can be added later.')}</div>
            </div>
        </Wrap>
    );
}

function StepMedicines({ picks, setPicks, medicines, globals, L, notify }) {
    const [tab, setTab] = useState('global');
    const [q, setQ] = useState('');
    const keys = new Set(picks.map((p) => p.key));
    const rows = useMemo(() => {
        const all = [
            ...globals.map((g) => ({ key: `g:${g.id}`, global: g, brand: g.brand, nameBn: g.nameBn, aliases: g.aliases, generic: g.generic, genericBn: g.genericBn, strength: g.strength, company: g.company, mrp: g.mrp, src: 'global' })),
            ...medicines.map((m) => ({ key: `m:${m.id}`, medicineId: m.id, brand: m.brand, nameBn: m.nameBn, aliases: m.aliases, generic: m.generic, genericBn: m.genericBn, strength: m.strength, company: m.company, mrp: m.mrp, src: 'catalog' })),
        ];
        return searchMeds(all.filter((r) => tab === 'all' || r.src === tab), q);
    }, [globals, medicines, q, tab]);
    const shown = rows.slice(0, 50); // the real master is ~35k — search first, 50 at a time (server query in the real build)

    const toggle = (r) =>
        setPicks((prev) =>
            prev.some((p) => p.key === r.key)
                ? prev.filter((p) => p.key !== r.key)
                : [...prev, { key: r.key, medicineId: r.medicineId, global: r.global, strips: '', costPerStrip: '', expiry: '', batch: '' }],
        );

    // The shop's own sheet (lib/sheet.js + lib/stockImport.js): rows that match the shop / master list come in with
    // their stock; the rest (unknown name, no expiry or cost) wait — after setup, "শুরুর স্টক যোগ" takes the same file
    // and adds unknown medicines as new (Admin review).
    const importExcel = async (file) => {
        let table;
        try {
            table = await readSheet(file);
        } catch (e) {
            return notify(e.message, 'error');
        }
        const { rows: sheet, missing } = rowsFromSheet(table);
        if (missing.includes('name')) return notify(L('ওষুধের নামের কলাম পাওয়া যায়নি — "খালি এক্সেল ফাইল" দেখে প্রথম সারিতে কলামের নাম দিন', 'No medicine-name column — see the template'), 'error');
        const add = [];
        let later = 0;
        for (const r of sheet) {
            const hit = matchMedicine(r.name, r.strength, medicines, globals);
            const pack = hit?.med?.pack || hit?.global?.pack || packFor(hit?.global?.form);
            const unit = parseUnit(r.unitRaw, pack);
            const key = hit ? (hit.med ? `m:${hit.med.id}` : `g:${hit.global.id}`) : null;
            if (!hit || !unit || !r.expiry || !(r.qty > 0) || !(r.cost > 0) || keys.has(key) || add.some((p) => p.key === key)) {
                later++;
                continue;
            }
            const per = pack.find((p) => p.unit === unit).base;
            const stripBase = pack.find((p) => p.unit === 'Strip')?.base || pack[0].base; // the wizard counts in strips (bottles for syrups)
            add.push({ key, medicineId: hit.med?.id, global: hit.global, strips: Math.round(((r.qty * per) / stripBase) * 100) / 100, costPerStrip: Math.round((r.cost / per) * stripBase * 100) / 100, expiry: r.expiry, batch: r.batch || 'OPEN', ...(r.mrp > 0 ? { mrp: Math.round((r.mrp / per) * 100) / 100 } : {}) });
        }
        setPicks([...picks, ...add]);
        notify(
            later
                ? L(`${file.name}: ${fmtNum(add.length)}টা ওষুধ স্টকসহ এসেছে। ${fmtNum(later)}টা সারি মেলেনি বা অসম্পূর্ণ — সেটআপ শেষে "শুরুর স্টক যোগ" পাতায় একই ফাইল দিন, সেখানে ঠিক করা যাবে।`, `${file.name}: ${add.length} medicines added with stock. ${later} rows need fixing — use the same file in Import after setup.`)
                : L(`${file.name}: ${fmtNum(add.length)}টা ওষুধ স্টকসহ এসেছে`, `${file.name}: ${add.length} medicines added with stock`),
            later ? 'info' : undefined,
        );
    };

    return (
        <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{L('কোন ওষুধ রাখেন?', 'Which medicines do you stock?')}</h2>
                <Badge tone="brand">{L(`${fmtNum(picks.length)}টি বাছাই`, `${picks.length} picked`)}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">{L('সবার ওষুধের লিস্ট থেকে বাছুন — নাম, জেনেরিক, প্যাকেট আগে থেকেই তৈরি। দাম/স্টক আপনার নিজের। এখন না বাছলেও চলবে — মাল কেনার মেমো তুললে বা এক্সেল থেকে আনলে ওষুধ নিজে লিস্টে উঠবে।', 'Pick from the master list — or skip: purchase memos add medicines by themselves.')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border border-dashed border-brand-300 bg-brand-50 px-3 text-sm font-medium text-brand-800">
                    <FileSpreadsheet className="h-5 w-5" /> {L('এক্সেল থেকে আনুন', 'Import from Excel')}
                    <input type="file" accept=".xlsx,.csv,.xls" className="hidden" onChange={(e) => (e.target.files?.[0] && importExcel(e.target.files[0]), (e.target.value = ''))} />
                </label>
                <button type="button" onClick={() => downloadCsv('nkpharmix-shuru-stock.csv', TEMPLATE)} className="min-h-12 rounded-2xl border border-line px-3 text-sm hover:bg-slate-50">
                    {L('খালি এক্সেল ফাইল', 'Excel template')}
                </button>
            </div>
            <div className="mt-3 flex h-11 items-center gap-2 rounded-xl border border-line px-3">
                <Search className="h-4 w-4 text-slate-400" />
                <input value={q} onChange={(e) => setQ(e.target.value)} aria-label={L('ওষুধ খুঁজুন', 'Search medicines')} placeholder={L('ব্র্যান্ড, জেনেরিক বা কোম্পানি', 'Brand, generic or company')} className="h-full flex-1 bg-transparent outline-none" />
            </div>
            <div className="mt-3">
                <ChipTabs
                    value={tab}
                    onChange={setTab}
                    items={[
                        { value: 'global', label: L('সবার লিস্ট', 'Global master'), count: fmtNum(globals.length) },
                        ...(medicines.length ? [{ value: 'catalog', label: L('আমার দোকানের', 'My shop'), count: fmtNum(medicines.length) }] : []),
                        { value: 'all', label: L('সব', 'All') },
                    ]}
                />
            </div>
            <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-xs text-muted">{rows.length > shown.length ? L(`${fmtNum(rows.length)}টার মধ্যে প্রথম ${fmtNum(shown.length)}টা — নাম লিখে খুঁজুন`, `First ${shown.length} of ${rows.length} — type to search`) : L(`${fmtNum(rows.length)}টা ওষুধ`, `${rows.length} medicines`)}</span>
                <LinkButton onClick={() => setPicks([...picks, ...shown.filter((r) => !keys.has(r.key)).map((r) => ({ key: r.key, medicineId: r.medicineId, global: r.global, strips: '', costPerStrip: '', expiry: '', batch: '' }))])}>
                    {L('লিস্টের সব বাছুন', 'Pick all listed')}
                </LinkButton>
            </div>
            <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto rounded-2xl border border-line">
                {shown.map((r) => {
                    const on = keys.has(r.key);
                    return (
                        <li key={r.key}>
                            <button type="button" aria-pressed={on} onClick={() => toggle(r)} className={cx('flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left', on && 'bg-brand-50')}>
                                <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-md border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300')}>{on && <Check className="h-4 w-4" />}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate text-sm font-medium">{r.brand} <span className="text-muted">· {r.strength}</span></div>
                                    <div className="truncate text-xs text-muted">{[r.company, r.generic].filter((x) => x && x !== '—').join(' · ')}</div>
                                </div>
                                <span className="text-xs tabular-nums text-muted">MRP {taka(r.mrp)}</span>
                            </button>
                        </li>
                    );
                })}
                {!rows.length && <li className="p-6 text-center text-sm text-muted">{L('পাওয়া যায়নি — পরে “নতুন ওষুধ” থেকে যোগ করুন', 'Not found — add it later from "Add Medicine"')}</li>}
            </ul>
        </Card>
    );
}

function StepStock({ picks, setPicks, medicines, L }) {
    const info = (p) => {
        if (p.medicineId) {
            const m = medicines.find((x) => x.id === p.medicineId);
            const sb = m?.pack.find((x) => x.unit === 'Strip')?.base || 1;
            return { name: `${m?.brand} ${m?.strength || ''}`, unit: m?.pack.find((x) => x.unit === 'Strip') ? 'Strip' : m?.pack[m.pack.length - 1].unit, cost: Math.round((m?.cost || 0) * sb * 100) / 100 };
        }
        const g = p.global;
        const bottle = /syrup|suspension/i.test(g.form || '');
        return { name: `${g.brand} ${g.strength}`, unit: bottle ? 'Bottle' : 'Strip', cost: Math.round(g.mrp * 0.86 * (bottle ? 1 : 10) * 100) / 100 };
    };
    const upd = (key, patch) => setPicks(picks.map((p) => (p.key === key ? { ...p, ...patch } : p)));
    const value = stockValue(picks, medicines);

    return (
        <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{L('শুরুর স্টক', 'Opening stock')}</h2>
                <Badge tone="green">{L('মোট দাম', 'Total value')} {taka(Math.round(value))}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">{L('এখন তাকে কতটা আছে লিখুন, মোড়কের মেয়াদ দেখে। খালি রাখলে স্টক ০ — মাল কেনার মেমো তুললে বাড়বে। কেনা দাম না জানলে খালি রাখুন: সাধারণ কেনা দাম (ছাইয়ে দেখানো) ধরা হবে, পরে বদলানো যায়।', 'Count the shelf, read the expiry on the pack. Blank cost = the usual cost shown.')}</p>
            <div className="mt-3 space-y-2">
                {picks.map((p) => {
                    const i = info(p);
                    return (
                        <div key={p.key} className="rounded-2xl border border-line p-3">
                            <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 truncate text-sm font-medium">{i.name}</div>
                                <button type="button" onClick={() => setPicks(picks.filter((x) => x.key !== p.key))} className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label={L(`${i.name} সরান`, `Remove ${i.name}`)}>
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                <Field label={L(`পরিমাণ (${unitName(i.unit)})`, `Qty (${i.unit})`)}><Input inputMode="numeric" value={p.strips} onChange={(e) => upd(p.key, { strips: e.target.value.replace(/\D/g, '') })} placeholder="0" /></Field>
                                <Field label={L(`কেনা দাম/${unitName(i.unit)}`, `Cost/${i.unit}`)}><Input inputMode="decimal" value={p.costPerStrip} onChange={(e) => upd(p.key, { costPerStrip: e.target.value.replace(/[^\d.]/g, '') })} placeholder={String(i.cost)} /></Field>
                                <Field label={L('মেয়াদ', 'Expiry')} hint={p.expiry ? fmtDate(p.expiry) : Number(p.strips) > 0 ? L('মোড়কে দেখে দিন', 'from the pack') : undefined}><Input type="date" value={p.expiry} onChange={(e) => upd(p.key, { expiry: e.target.value })} /></Field>
                                <Field label={L('ব্যাচ', 'Batch')}><Input value={p.batch} onChange={(e) => upd(p.key, { batch: e.target.value })} placeholder="OP-01" /></Field>
                            </div>
                        </div>
                    );
                })}
                {!picks.length && <div className="p-6 text-center text-sm text-muted">{L('আগের ধাপে ওষুধ বাছুন', 'Pick medicines in the previous step')}</div>}
            </div>
        </Card>
    );
}

function StepStaff({ staff, setStaff, L, lang, notify }) {
    const [f, setF] = useState({ name: '', phone: '', role: 'cashier' });
    const add = () => {
        if (!f.name.trim() || !/^01\d{9}$/.test(f.phone.replace(/\D/g, ''))) return notify(L('নাম ও সঠিক মোবাইল নম্বর দিন', 'Enter name and a valid mobile'), 'error');
        setStaff([...staff, { ...f, name: f.name.trim() }]);
        setF({ name: '', phone: '', role: 'cashier' });
        notify(L(`${f.name} যোগ হলো — সেটআপ শেষে SMS ইনভাইট যাবে`, `${f.name} added — SMS invite goes out after setup`));
    };
    return (
        <Card className="p-4">
            <h2 className="text-lg font-semibold">{L('স্টাফ যোগ করুন', 'Add staff')}</h2>
            <p className="mt-1 text-sm text-muted">{L('প্রত্যেকে নিজের ফোন + OTP দিয়ে ঢুকবে; রোল অনুযায়ী মেনু ও অনুমতি। চাইলে পরে করুন।', 'Each signs in with their own phone + OTP; menu and permissions follow the role. You can skip this.')}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_160px_auto]">
                <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={L('নাম', 'Name')} />
                <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
                    {STAFF_ROLES.map((r) => <option key={r} value={r}>{lang === 'en' ? ROLE_LABEL[r] : ROLE_BN[r]}</option>)}
                </Select>
                <Button onClick={add}><Plus className="h-4 w-4" /> {L('যোগ', 'Add')}</Button>
            </div>
            <ul className="mt-3 space-y-2">
                {staff.map((s, i) => (
                    <li key={i} className="flex items-center gap-3 rounded-2xl border border-line p-3">
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">{s.name[0]}</div>
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{s.name}</div>
                            <div className="text-xs text-muted">{s.phone}</div>
                        </div>
                        <Badge>{lang === 'en' ? ROLE_LABEL[s.role] : ROLE_BN[s.role]}</Badge>
                        <button type="button" onClick={() => setStaff(staff.filter((_, j) => j !== i))} className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-slate-100" aria-label={L(`${s.name} সরান`, `Remove ${s.name}`)}>
                            <Trash2 className="h-4 w-4" />
                        </button>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

function StepPrinter({ invoice, setInvoice, profile, loc, L, notify }) {
    const [preview, setPreview] = useState(false);
    const header = invoice.header || `${profile.name} — ${loc.area}`;
    const w = invoice.printer === '58mm' ? 'max-w-[220px]' : invoice.printer === '80mm' ? 'max-w-[290px]' : 'max-w-md';
    return (
        <Card className="space-y-3 p-4">
            <h2 className="text-lg font-semibold">{L('প্রিন্টার ও রসিদ', 'Printer & receipt')}</h2>
            <Field label={L('প্রিন্টার', 'Printer')}>
                <Segmented value={invoice.printer} onChange={(v) => setInvoice({ ...invoice, printer: v })} options={[{ value: '58mm', label: '58mm' }, { value: '80mm', label: '80mm' }, { value: 'A4', label: 'A4' }, { value: 'none', label: L('নেই', 'None') }]} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => notify(L('ব্লুটুথ প্রিন্টার খোঁজা হচ্ছে… "XP-P323B" পাওয়া গেছে (ডেমো)', 'Searching Bluetooth printers… found "XP-P323B" (demo)'))}>
                    <Bluetooth className="h-4 w-4" /> {L('পেয়ার করুন', 'Pair')}
                </Button>
                <Button variant="soft" onClick={() => { setPreview(true); notify(L('টেস্ট প্রিন্ট পাঠানো হয়েছে', 'Test print sent')); }}>
                    <Printer className="h-4 w-4" /> {L('টেস্ট প্রিন্ট', 'Test print')}
                </Button>
            </div>
            <Field label={L('রসিদের হেডার', 'Receipt header')}><Input value={invoice.header} onChange={(e) => setInvoice({ ...invoice, header: e.target.value })} placeholder={header} /></Field>
            <Field label={L('রসিদের ফুটার', 'Receipt footer')}><Input value={invoice.footer} onChange={(e) => setInvoice({ ...invoice, footer: e.target.value })} /></Field>
            <div className="grid gap-1 sm:grid-cols-2">
                <CheckRow checked={invoice.showGeneric} onChange={(v) => setInvoice({ ...invoice, showGeneric: v })} label={L('জেনেরিক নাম দেখান', 'Show generic name')} />
                <CheckRow checked={invoice.qr} onChange={(v) => setInvoice({ ...invoice, qr: v })} label={L('QR কোড (রিফিল/যাচাই)', 'QR code (refill/verify)')} />
            </div>
            {(preview || invoice.printer !== 'none') && (
                <div className={cx('mx-auto w-full rounded-xl border border-dashed border-slate-300 bg-white p-3 font-mono text-[11px] leading-relaxed', w)}>
                    <div className="text-center font-bold">{header}</div>
                    <div className="text-center">{profile.phone} · DL {profile.license}</div>
                    <div className="my-1 border-t border-dashed" />
                    <div className="flex justify-between"><span>Napa 500 ×10{invoice.showGeneric ? ' (Paracetamol)' : ''}</span><span>12.00</span></div>
                    <div className="flex justify-between"><span>Seclo 20 ×10</span><span>60.00</span></div>
                    <div className="my-1 border-t border-dashed" />
                    <div className="flex justify-between font-bold"><span>TOTAL</span><span>৳72.00</span></div>
                    {invoice.qr && <div className="mx-auto my-2 h-12 w-12 bg-[repeating-linear-gradient(45deg,#000_0_3px,#fff_3px_6px)]" />}
                    <div className="text-center">{invoice.footer}</div>
                </div>
            )}
        </Card>
    );
}

function StepDone({ profile, locText, picks, staff, invoice, L }) {
    const withStock = picks.filter((p) => Number(p.strips) > 0).length;
    const rows = [
        [L('ফার্মেসি', 'Pharmacy'), `${profile.name} · DL ${profile.license}`],
        [L('লোকেশন', 'Location'), locText],
        [L('ওষুধ', 'Medicines'), L(`${fmtNum(picks.length)}টি (স্টকসহ ${fmtNum(withStock)}টি)`, `${picks.length} (${withStock} with stock)`)],
        [L('স্টাফ', 'Staff'), staff.length ? staff.map((s) => s.name).join(', ') : L('পরে যোগ করবেন', 'Add later')],
        [L('প্রিন্টার', 'Printer'), invoice.printer === 'none' ? L('নেই', 'None') : invoice.printer],
    ];
    return (
        <Card className="p-5 text-center">
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-emerald-50 text-emerald-600"><PartyPopper className="h-8 w-8" /></div>
            <h2 className="mt-3 text-xl font-semibold">{L('সব তৈরি!', 'All set!')}</h2>
            <p className="mt-1 text-sm text-muted">{L('শেষ করলে শুরুর স্টক যোগ হবে আর স্টাফদের কাছে SMS দাওয়াত যাবে।', 'Finishing adds opening stock (Movement: Opening) and sends SMS invites to staff.')}</p>
            <dl className="mt-4 space-y-2 text-left text-sm">
                {rows.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
                        <dt className="text-muted">{k}</dt>
                        <dd className="text-right font-medium">{v}</dd>
                    </div>
                ))}
            </dl>
        </Card>
    );
}
