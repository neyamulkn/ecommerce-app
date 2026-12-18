import MoneyAccounts from './finance/MoneyAccounts';
// Settings — pharmacy profile & license, POS, invoice/printer, VAT, inventory,
// payment methods, notifications, subscription & add-ons, backup and offline POS.
// Phones: a Bangla list of sections → tap one → that section with "← সব সেটিং".
// Desktop (lg): list on the left, the open section on the right.

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Clock, Plus, Building2, ShoppingCart, Printer, Percent, Boxes, CreditCard, Bell, Crown, Database, WifiOff, Wifi, Check, Download, RefreshCw, RotateCcw, Sparkles, HandCoins, ChevronRight, ArrowLeft, Gift, Store, Stethoscope, ShieldCheck, LayoutList, Eye } from 'lucide-react';
import OutletSettings from './OutletSettings';
import { NetworkSettingsFields } from './flows/OutOfStock';
import { PharmacyProfileStudio } from './market/MarketPrivacy';
import InviteBusiness from './InviteBusiness';
import AddressFields from '../../ui/AddressFields';
import HoursFields from '../../ui/HoursFields';
import { scheduleFrom } from '../../lib/hours';
import { useStore } from '../../mock/store';
import { ServiceFeeFields, FEE_NOTE } from './care/ServiceFee';
import { ADDONS } from '../../mock/slices/pharmacyStock';
import { OUR } from '../../mock/slices/pharmacyCare';
import { monthKey, planPrice, quotaOf } from '../../mock/slices/fees';
import PlanCard, { FreeQuotaLine } from '../../ui/PlanCard';
import { Badge, Button, Card, Field, Input, LinkButton, PageHeader, Segmented, Select, StatusBadge, confirmAsk } from '../../ui/kit';
import { LookPicker, PAY_ACTIONS, IMG_MODES } from './pos/look';
import { SmsWalletCard } from '../../ui/SmsWallet';
import { OUR_PH } from '../../lib/smsWallet';
import { OPTIONAL_FEATURES, SHOP_SIZES, batchRequiredOf, presetOf } from '../../lib/shopSize';
import { closeTimeOf, countRequiredOf } from './dayCloseCalc';
import { daysUntil, fmtDate, fmtTime, fmtNum, taka, digits, cx } from '../../lib/format';
import PlanCards from '../../ui/PlanCards';
import { planCardsFor } from '../../ui/planCardData';
import { pharmacyMenu } from './menu';
import { planDiff } from '../../lib/planMenus';
import { planOf } from '../../lib/planList';
import { usePlanBack } from '../../ui/planBack';
import PlanDownPicker, { overOf } from './PlanDownPicker';
import { menuFeatures } from '../../lib/shopSize';
import TrialEndCard from './TrialEndCard';

const SECTIONS = [
    { key: 'profile', bn: 'দোকান ও লাইসেন্স', en: 'Profile & License', hint: 'নাম, ঠিকানা, ড্রাগ লাইসেন্স, TIN/BIN', icon: Building2 },
    { key: 'hours', bn: 'খোলার সময়', en: 'Opening hours', hint: 'প্রতিদিনের সময়, কোন দিন বন্ধ, ছুটি, আজ বন্ধ', icon: Clock },
    { key: 'publicProfile', bn: 'আমার প্রোফাইল — কে কী দেখে', en: 'My profile — who sees what', hint: 'রোগী আর সাপ্লায়ার কী দেখে, ফোন / ঠিকানা লুকানো, দোকানের সার্ভিস', icon: Eye },
    { key: 'outlets', bn: 'আউটলেট ও গুদাম', en: 'Outlets & warehouse', hint: 'একটা দোকান না একাধিক — শাখা বা গুদাম যোগ, ট্রান্সফারের নিয়ম', icon: Store },
    { key: 'menu', bn: 'দোকানের মাপ ও মেনু', en: 'Shop size & menu', hint: 'ছোট দোকানে কম মেনু — কোনটা দেখাবে', icon: LayoutList },
    { key: 'pos', bn: 'বিক্রির কাউন্টার', en: 'POS', hint: 'ছাড়ের সীমা, রাউন্ড, শর্টকাট', icon: ShoppingCart },
    { key: 'invoice', bn: 'রসিদ ও প্রিন্টার', en: 'Invoice & Printer', hint: 'প্রিন্টারের মাপ, হেডার, ফুটার', icon: Printer },
    { key: 'tax', bn: 'ভ্যাট', en: 'Tax / VAT', hint: 'ভ্যাট চালু/বন্ধ, হার', icon: Percent },
    { key: 'inventory', bn: 'স্টক ও মেয়াদ', en: 'Inventory', hint: 'আগে-মেয়াদ-আগে-বিক্রি, মেয়াদের সতর্কতা', icon: Boxes },
    { key: 'payments', bn: 'টাকার অ্যাকাউন্ট', en: 'Money accounts', hint: 'ক্যাশ, বিকাশ, নগদ, ব্যাংক, বাকি — দোকানে যা আছে শুধু সেটা', icon: CreditCard },
    { key: 'network', bn: 'নেটওয়ার্ক ও প্রাইভেসি', en: 'Network & privacy', hint: 'কাছের ফার্মেসি কী দেখবে, সাপ্লায়ার বাজারে আমার দোকান, রিকোয়েস্ট কার কাছে যাবে', icon: Wifi },
    { key: 'notify', bn: 'মেসেজ ও জানানো', en: 'Notifications', hint: 'SMS, WhatsApp, মালিকের দৈনিক সারাংশ', icon: Bell },
    { key: 'care', bn: 'কেয়ার ডেস্ক — সেবা ফি', en: 'Care desk fee', hint: 'ডাক্তার বুকিংয়ে দোকানের সেবা ফি', icon: HandCoins },
    { key: 'chamber', bn: 'ডাক্তারের চেম্বার', en: 'Doctor chamber', hint: 'আপনার দোকানে ডাক্তার বসেন? চালু করুন', icon: Stethoscope },
    { key: 'subscription', bn: 'প্ল্যান ও অ্যাড-অন', en: 'Subscription', hint: 'আপনার প্ল্যান, মাসিক খরচ', icon: Crown },
    { key: 'invite', bn: 'অন্য দোকান বা ডাক্তার আনুন', en: 'Invite & get free months', hint: 'প্রতি পেইড সাইনআপে ১ মাস ফ্রি', icon: Gift },
    { key: 'backup', bn: 'ব্যাকআপ ও এক্সপোর্ট', en: 'Backup / Export', hint: 'অটো ব্যাকআপ, এক্সেল ডাউনলোড', icon: Database },
    { key: 'offline', bn: 'নেট ছাড়া বিক্রি', en: 'Offline POS', hint: 'নেট না থাকলেও বিক্রি চলবে', icon: WifiOff },
];

const PAY_LABEL = { Cash: ['ক্যাশ', 'Cash'], bKash: ['বিকাশ (bKash)', 'bKash'], Nagad: ['নগদ (Nagad)', 'Nagad'], Card: ['কার্ড', 'Card'], Bank: ['ব্যাংক', 'Bank'], Due: ['বাকি', 'Due'] };

function Toggle({ label, hint, checked, onChange, danger }) {
    return (
        <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
            <div className="flex-1">
                <div className="text-sm font-medium">{label}</div>
                {hint && <div className={cx('text-xs', danger ? 'text-rose-600' : 'text-muted')}>{hint}</div>}
            </div>
            <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-brand-600' : 'bg-slate-300')}>
                <input type="checkbox" className="sr-only" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
                <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')} />
            </span>
        </label>
    );
}

/** One switch: does a doctor sit in this shop? On → "আজকের চেম্বার" in the menu + patients can find this chamber in their app. */
export function ChamberSwitch({ on, set }) {
    const { L } = useStore();
    return (
        <div data-tour="settings-chamber" className="max-w-md space-y-3">
            <Toggle label={L('আমার দোকানে ডাক্তার বসেন', 'A doctor sits in my shop')} hint={on ? L('চালু — মেনুতে “আজকের চেম্বার” আছে', 'On — “Today chamber” is in the menu') : L('বন্ধ — চালু করলে মেনুতে “আজকের চেম্বার” আসবে', 'Off — turn on to get “Today chamber” in the menu')} checked={on} onChange={set} />
            <ul className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                <li>✓ {L('ডাক্তার অ্যাপে না থাকলেও চলবে — আপনি তাঁর নাম, দিন আর সময় লিখে দেবেন।', 'Works even if the doctor is not on the app — you write the name, days and time.')}</li>
                <li>✓ {L('রোগী ফোন করে, দোকানে এসে বা নিজের অ্যাপে আপনার দোকান খুঁজে সিরিয়াল নিতে পারবেন।', 'Patients can take a serial by phone, at the shop, or by finding your shop in their app.')}</li>
                <li>✓ {L('কে কখন আসবেন রোগী SMS পাবেন; দিনশেষে ডাক্তারের হিসাব এক চাপে।', 'Patients get an SMS with their time; the doctor account at day close in one tap.')}</li>
            </ul>
            {on && (
                <Link to="/pharmacy/chamber" className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-700 px-4 text-sm font-medium text-white">
                    <Stethoscope className="h-4 w-4" /> {L('আজকের চেম্বারে যান', 'Go to today chamber')}
                </Link>
            )}
        </div>
    );
}

export default function Settings() {
    const store = useStore();
    const { stk_settings: st, stk_setSetting, stk_plan, stk_addons = {}, stk_toggleAddon, stk_setPlan, notify, reset, customers, L, pc_careSettings = {}, pcSetCareSettings } = store;
    const month = monthKey();
    const paidFees = (store.appointments || []).filter((a) => a.bookingFee?.bookerId === OUR && !a.bookingFee.refunded && String(a.at).slice(0, 7) === month).reduce((x, a) => x + (a.bookingFee.amount || 0), 0);
    const [params, setParams] = useSearchParams();
    // null = list page on phones; desktop always shows a section (profile by default).
    const [sec, setSecState] = useState(() => (SECTIONS.some((x) => x.key === params.get('sec')) ? params.get('sec') : null));
    const setSec = (key) => {
        setSecState(key);
        const next = new URLSearchParams(params);
        if (key) next.set('sec', key);
        else next.delete('sec');
        setParams(next, { replace: true });
        if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
    };
    const shown = sec || 'profile';
    const goBack = usePlanBack();
    // one confirm for every plan change: price + what opens (up) / what closes and that nothing is deleted (down)
    const [seatPick, setSeatPick] = useState(null); // { id, name, lim, closes }
    const changePlan = async (id, cycle) => {
        if (id === stk_plan.current && !stk_plan.trial) return;
        const name = planOf(store, 'pharmacy', id)?.name || id;
        const d = planDiff(store, 'pharmacy', pharmacyMenu, stk_plan.current, id);
        const price = planPrice(store, `pharmacy_${id}`);
        // going down with more people / outlets than the smaller plan allows → the owner picks what stays
        const over = overOf(store, id);
        if (!d.up && (over.people || over.outlets)) return setSeatPick({ id, name, closes: d.closes });
        const ok = await confirmAsk(
            d.up || id === stk_plan.current
                ? { title: L(`${name} নেবেন — ${taka(cycle === 'year' ? price * 10 : price)}/${cycle === 'year' ? 'বছর' : 'মাস'}?`, `Take ${name} — ${taka(cycle === 'year' ? price * 10 : price)}/${cycle === 'year' ? 'year' : 'month'}?`), body: L(`${d.opens.length ? `সাথে সাথে খুলবে: ${d.opens.join(', ')}।` : ''} (ডেমো — আসল অ্যাপে bKash / Nagad / কার্ডে পেমেন্টের পর চালু)`, `${d.opens.length ? `Opens right away: ${d.opens.join(', ')}.` : ''} (Demo — in the real app it starts after paying by bKash / Nagad / card)`), confirmText: L('হ্যাঁ, নিন', 'Yes, take it') }
                : { title: L(`${name}-এ যাবেন?`, `Move to ${name}?`), body: L(`বন্ধ হবে: ${d.closes.join(', ') || 'কিছু বাড়তি সীমা'}। রোজের কাজ চলবে, কোনো হিসাব মুছবে না — পুরোনো রিপোর্ট, বেতন, কেসের হিসাব সব থাকে; আবার বড় প্ল্যান নিলে যেমন ছিল তেমন ফিরে আসবে।`, `Will close: ${d.closes.join(', ') || 'some extra limits'}. Daily work goes on, no records are deleted — old reports, salary and case records all stay; take a bigger plan again and it comes back as it was.`), confirmText: L(`${name}-এ যান`, `Move to ${name}`) },
        );
        if (!ok) return;
        stk_setPlan(id);
        if (d.up && goBack) goBack();
    };
    const set = (section) => (key) => (value) => stk_setSetting(section, key, value);
    const S = SECTIONS.find((x) => x.key === shown);
    const [addAcc, setAddAcc] = useState(0); // টাকার অ্যাকাউন্ট: top-right "+ নতুন অ্যাকাউন্ট" opens the form
    const p = st.profile;
    const licenseDays = daysUntil(p.licenseExpiry);
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    const resetDemo = async () => {
        if (await confirmAsk({ title: L('ডেমো ডেটা রিসেট করবেন?', 'Reset demo data?'), body: L('যা যা বদলেছেন সব মুছে শুরুর অবস্থায় ফিরবে।', 'All changes will be erased.'), confirmText: L('হ্যাঁ, রিসেট', 'Yes, reset'), tone: 'danger' })) reset();
    };

    return (
        <div>
            <PageHeader title="সেটিংস" en="Settings" subtitle={L('যা বদলাবেন সাথে সাথে সেভ হবে — সব স্টাফের জন্য।', 'Changes save instantly for all staff.')} />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
                <nav aria-label={L('সেটিংয়ের ভাগ', 'Settings sections')} className={cx(sec && 'hidden lg:block')}>
                    <Card className="divide-y divide-line overflow-hidden p-0">
                        {SECTIONS.map((x) => {
                            const active = x.key === shown;
                            return (
                                <button
                                    key={x.key}
                                    type="button"
                                    onClick={() => setSec(x.key)}
                                    aria-current={active ? 'page' : undefined}
                                    className={cx('flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50', active && 'lg:bg-brand-50')}
                                >
                                    <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', active ? 'lg:bg-brand-700 lg:text-white bg-brand-50 text-brand-700' : 'bg-brand-50 text-brand-700')}>
                                        <x.icon className="h-[18px] w-[18px]" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block text-[15px] font-medium">{L(x.bn, x.en)}</span>
                                        <span className="block truncate text-xs text-muted">{L(x.hint, x.en)}</span>
                                    </span>
                                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                </button>
                            );
                        })}
                    </Card>
                </nav>

                <Card className={cx('p-4', !sec && 'hidden lg:block')}>
                    <LinkButton onClick={() => setSec(null)} className="-ml-2 mb-1 lg:hidden">
                        <ArrowLeft className="h-4 w-4" /> {L('সব সেটিং', 'All settings')}
                    </LinkButton>
                    <h2 className="mb-3 flex items-center gap-2 font-semibold">
                        <S.icon className="h-5 w-5 text-brand-700" /> {L(S.bn, S.en)}
                        {shown === 'payments' && (
                            <Button size="sm" className="ml-auto" onClick={() => setAddAcc((n) => n + 1)}>
                                <Plus className="h-4 w-4" /> {L('নতুন অ্যাকাউন্ট', 'New account')}
                            </Button>
                        )}
                    </h2>

                    {shown === 'profile' && (
                        <div className="grid gap-3 sm:grid-cols-2">
                            {[
                                ['name', L('ফার্মেসির নাম', 'Pharmacy name')],
                                ['owner', L('মালিক', 'Owner')],
                                ['phone', L('মোবাইল', 'Mobile')],
                                ['license', L('ড্রাগ লাইসেন্স নম্বর', 'Drug License No')],
                                ['tin', 'TIN'],
                                ['bin', L('BIN (ভ্যাট)', 'BIN (VAT)')],
                            ].map(([k, label]) => (
                                <Field key={k} label={label}>
                                    <Input value={p[k]} inputMode={k === 'phone' ? 'tel' : undefined} onChange={(e) => set('profile')(k)(e.target.value)} />
                                </Field>
                            ))}
                            {/* shop address: area from the one list (find by area) + house / road / landmark + optional pin */}
                            <div className="sm:col-span-2">
                                <AddressFields
                                    value={{ locationId: p.locationId, line: p.addressLine ?? (p.locationId ? '' : p.address), lat: p.lat, lng: p.lng, pinFrom: p.pinFrom }}
                                    onChange={(a, text) => store.stk_setShopPlace(a, text)}
                                    by={p.name}
                                    areaLabel={L('এলাকা', 'Area')}
                                    lineLabel={L('বাসা / রোড / চিহ্ন', 'House / road / landmark')}
                                />
                            </div>
                            <Field
                                label={L('লাইসেন্সের মেয়াদ', 'License expiry')}
                                hint={licenseDays < 60 ? L(`⚠ ${fmtNum(licenseDays)} দিন বাকি — নবায়ন করুন`, `⚠ ${licenseDays} days left — renew`) : L(`${fmtNum(licenseDays)} দিন বাকি — ৬০ দিন আগে মনে করিয়ে দেওয়া হবে`, `${licenseDays} days left — reminder 60 days before`)}
                            >
                                <Input type="date" value={p.licenseExpiry} onChange={(e) => set('profile')('licenseExpiry')(e.target.value)} />
                            </Field>
                            <Button variant="outline" className="sm:col-span-2" onClick={() => notify(L('লাইসেন্সের ছবি আপলোড হবে — যাচাই হলে "যাচাইকৃত" ব্যাজ পাবেন', 'License photo will upload — admin verifies for the badge'))}>
                                {L('লাইসেন্সের ছবি আপলোড', 'Upload license photo')}
                            </Button>
                        </div>
                    )}

                    {/* opening hours — "এখন খোলা" for patients is worked out from this (lib/hours.js) */}
                    {shown === 'hours' && (
                        <div className="max-w-xl">
                            <HoursFields value={p.schedule || scheduleFrom((store.networkPharmacies || []).find((x) => x.live))} onChange={store.stk_setShopHours} />
                        </div>
                    )}

                    {shown === 'invite' && <InviteBusiness />}
                    {shown === 'outlets' && <OutletSettings />}

                    {shown === 'care' && (
                        <div data-tour="settings-care-fee" className="max-w-md space-y-3">
                            <ServiceFeeFields value={pc_careSettings} onChange={(v) => pcSetCareSettings(v)} />
                            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{FEE_NOTE}</p>
                            <p className="text-xs text-muted">{L('হিসাব → “অ্যাকাউন্ট ও লেনদেন”-এ “সেবা ফি” আয় আলাদা দেখায়। কেয়ার ডেস্কের ⚙ “সেবা ফি” থেকেও বদলানো যায়।', 'Finance shows service-fee income separately. Also editable from Care Desk ⚙.')}</p>
                        </div>
                    )}

                    {shown === 'chamber' && <ChamberSwitch on={!!pc_careSettings.chamberOn} set={(v) => pcSetCareSettings({ chamberOn: v })} />}

                    {shown === 'menu' && (
                        <div className="space-y-4">
                            <div>
                                <div className="mb-1 text-sm font-medium">{L('আপনার দোকান কেমন?', 'What is your shop like?')}</div>
                                <p className="mb-2 text-xs text-muted">{L('বাছলে সেই মাপের মেনু সাজানো হয় — নিচে একটা একটা করেও বদলানো যায়। কিছু মোছে না, শুধু মেনু থেকে লুকায়।', 'Sets the menu for that size — fine-tune below. Nothing is deleted, only hidden from the menu.')}</p>
                                <div className="grid gap-2 sm:grid-cols-3" role="radiogroup">
                                    {SHOP_SIZES.map((z) => (
                                        <button
                                            key={z.v}
                                            type="button"
                                            role="radio"
                                            aria-checked={st.menu?.size === z.v}
                                            onClick={() => (set('menu')('size')(z.v), set('menu')('hidden')(presetOf(z.v).hidden))}
                                            className={cx('rounded-xl p-3 text-left ring-1', st.menu?.size === z.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-line hover:bg-slate-50')}
                                        >
                                            <span className="block text-sm font-semibold">{L(z.bn, z.en)}</span>
                                            <span className="block text-[11px] text-muted">{L(z.hBn, z.hEn)}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <div className="mb-1 text-sm font-medium">{L('মেনুতে দেখাবে', 'Show in the menu')}</div>
                                <div className="divide-y divide-line rounded-xl ring-1 ring-line">
                                    {OPTIONAL_FEATURES.map((f) => {
                                        const hidden = st.menu?.hidden || [];
                                        const on = !hidden.includes(f.key);
                                        return (
                                            <label key={f.key} className="flex min-h-12 items-center gap-3 px-3 py-1.5 text-sm">
                                                <span className="min-w-0 flex-1">
                                                    <span className="block font-medium">{L(f.bn, f.en)}</span>
                                                    <span className="block text-[11px] text-muted">{L(f.hBn, f.hEn)}</span>
                                                </span>
                                                <input type="checkbox" className="h-5 w-5" checked={on} onChange={() => set('menu')('hidden')(on ? [...hidden, f.key] : hidden.filter((k) => k !== f.key))} />
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                            <div className="rounded-xl bg-slate-50 p-3 text-xs text-muted">
                                <p className="mb-1 font-medium text-slate-700">{L('নিজে থেকে আসে — কিছু করতে হয় না', 'Comes by itself')}</p>
                                <p>• {L('দ্বিতীয় আউটলেট বা গুদাম যোগ করলে → আউটলেট বাছাই, ট্রান্সফার, গুদামের পরিকল্পনা।', 'Add a 2nd outlet or a warehouse → outlet switcher, transfers, warehouse plan.')}</p>
                                <p>• {L('প্রথম কর্মী যোগ করলে → হাজিরা, শিফট ও বেতন, শিফট বদল।', 'Add your first staff member → attendance, shifts & salary, handover.')}</p>
                                <p>• {L('প্ল্যান বা অ্যাড-অনের সুবিধা মেনুতে আসে চালু করার পর — দেখতে: “প্ল্যান ও অ্যাড-অন”।', 'Plan / add-on features appear once turned on — see “Subscription”.')}</p>
                            </div>
                        </div>
                    )}

                    {shown === 'pos' && (
                        <div className="divide-y divide-line">
                            <div className="pb-3">
                                <div className="mb-1 text-sm font-medium">{L('বিক্রির পাতা দেখতে কেমন (দোকানের জন্য)', 'POS look (shop default)')}</div>
                                <p className="mb-2 text-xs text-muted">{L('বিক্রির নিয়ম সব ধরনে একই — শুধু পাতার সাজ আর রঙ বদলায়। ফোনে সবসময় কার্ড।', 'Same sale process in every layout — only the screen and colour change. Phones always show cards.')}</p>
                                <LookPicker layout={st.pos.layout || 'card'} theme={st.pos.theme || 'green'} onLayout={set('pos')('layout')} onTheme={set('pos')('theme')} L={L} />
                                <div className="mt-3">
                                    <div className="mb-1 text-sm font-medium">{L('ওষুধের ছবি', 'Medicine pictures')}</div>
                                    <Segmented value={st.pos.imgMode || 'side'} onChange={set('pos')('imgMode')} options={IMG_MODES.map((x) => ({ value: x.value, label: L(x.bn, x.en) }))} />
                                    <p className="mt-1 text-xs text-muted">{L('নেই = শুধু লেখা (ধীর PC) · পাশে ছোট = নামের বাঁয়ে · ওপরে বড় = কার্ডের ওপরে বড় ছবি, নিচে সব তথ্য (এক পর্দায় কম ওষুধ; লিস্ট আর টেবিলে পাশেই থাকে)। ছবি না থাকলে ক্যাটাগরির ছবি দেখায়।', 'None = text only · Small = left of the name · Big = large picture on top (fewer per screen; list and table keep it small). No picture → the category picture.')}</p>
                                </div>
                            </div>
                            <div className="py-3">
                                <div className="mb-1 text-sm font-medium">{L('টাকা নিলে কী হবে ("টাকা নিন" বাটন)', 'What Pay does')}</div>
                                <p className="mb-2 text-xs text-muted">{L('দোকানের ডিফল্ট। প্রতিটা কাউন্টার "টাকা নিন"-এর পাশের ▲ থেকে নিজেরটা বেছে নিলে সেটাই মনে রাখে। F10 সবসময় প্রিন্টসহ।', 'Shop default. A counter that picks from the ▲ next to Pay keeps its own. F10 always prints.')}</p>
                                <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup">
                                    {PAY_ACTIONS.map((a) => (
                                        <button
                                            key={a.v}
                                            type="button"
                                            role="radio"
                                            aria-checked={(st.pos.payAction || 'show') === a.v}
                                            onClick={() => set('pos')('payAction')(a.v)}
                                            className={cx('rounded-xl p-2.5 text-left ring-1', (st.pos.payAction || 'show') === a.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'ring-line hover:bg-slate-50')}
                                        >
                                            <span className="block text-sm font-medium">{L(a.bn, a.en)}</span>
                                            <span className="block text-[11px] text-muted">{L(a.hBn, a.hEn)}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="py-3">
                                <div className="mb-1 text-sm font-medium">{L('দিনশেষ', 'Day close')}</div>
                                <p className="mb-2 text-xs text-muted">{L('বিক্রি কখনো আটকায় না, দিনও মেশে না — কেউ দিনশেষ না করলে পরের দিন আগের দিন নিজে থেকে বন্ধ হয় (“গোনা হয়নি”), পরে গুনে মেলানো যায়। মালিক রাতের সারাংশ অ্যাপের ঘণ্টায় পান (ফ্রি); চাইলে নিচের সুইচে SMS-এও।', 'Selling never stops and days never mix — an unclosed day closes by itself next day ("not counted"), to count later. The owner gets the night summary in the app bell; SMS too if switched on below.')}</p>
                                <label className="flex min-h-11 items-center gap-3 text-sm">
                                    <span className="min-w-0 flex-1">{L('দোকান বন্ধের সময়', 'Closing time')}</span>
                                    <input type="time" className="h-10 rounded-lg border border-line bg-white px-2 text-sm" value={closeTimeOf(store)} onChange={(e) => set('pos')('closeTime')(e.target.value || '22:00')} aria-label={L('দোকান বন্ধের সময়', 'Closing time')} />
                                </label>
                                {/* a close after midnight keeps the evening's day running (dayCloseCalc dayStartOf) */}
                                {Number(closeTimeOf(store).split(':')[0]) < 6 && <p className="text-xs text-muted">{L('রাত ১২টার পরে বন্ধ — ততক্ষণের বিক্রি আগের সন্ধ্যার দিনেই থাকবে', 'Closes after midnight — late sales stay in the evening’s day')}</p>}
                            </div>
                            <Toggle
                                label={L('কর্মীরা টাকা গুনে দিনশেষ করবেন', 'Staff count the drawer at day close')}
                                hint={countRequiredOf(store) ? L('চালু — কর্মী গুনে বন্ধ করবেন; বন্ধের সময় কাউন্টারে “দিনশেষ বাকি” আসবে, না গুনলে মালিক জানবেন। মালিক নিজে বন্ধ করলে গোনা ঐচ্ছিক।', 'On — reminder at closing time; the owner gets an SMS when a shift was not counted') : L('বন্ধ — গোনা ঐচ্ছিক, এক চাপে দিনশেষ; কেউ না করলে দিন নিজে থেকে বন্ধ হবে। মালিককে কখনো গুনতে হয় না।', 'Off — counting optional, one-tap close; nobody closes → it closes by itself. The owner is never made to count.')}
                                checked={countRequiredOf(store)}
                                onChange={set('pos')('countRequired')}
                            />
                            {menuFeatures(store).team && (
                                <Toggle
                                    label={L('দিনে একাধিক শিফট (সকাল / বিকাল আলাদা লোক)', 'More than one shift a day')}
                                    hint={st.pos.multiShift ? L('চালু — শিফট শেষে যিনি যাচ্ছেন ড্রয়ার গুনে "শিফট বদল" করবেন, যিনি আসছেন এক চাপে বুঝে নেবেন', 'On — the outgoing person counts, the next one accepts in one tap') : L('বন্ধ — সবাই এক শিফটে; রাতে দিনশেষ করলেই হয়', 'Off — one shift; the day close is enough')}
                                    checked={!!st.pos.multiShift}
                                    onChange={set('pos')('multiShift')}
                                />
                            )}
                            {/* staff closes the day → the owner's bell always gets the summary (free); SMS only if asked
                                (owner 2026-11-25: "atar setting raka jete pare" — for an owner who doesn't open the app at night) */}
                            {menuFeatures(store).team && (
                                <Toggle
                                    label={L('রাতের সারাংশ SMS-এও পাঠান', 'Also send the night summary by SMS')}
                                    hint={st.pos.ownerSms ? L(`চালু — স্টাফ দিনশেষ করলে মালিকের ফোনে SMS যাবে (দিনে ১টা SMS খরচ)`, 'On — one SMS a day to the owner') : L('বন্ধ — সারাংশ শুধু অ্যাপের ঘণ্টায় (ফ্রি)', 'Off — the app bell only (free)')}
                                    checked={!!st.pos.ownerSms}
                                    onChange={set('pos')('ownerSms')}
                                />
                            )}
                            <Toggle
                                label={L('ক্যাটাগরি দেখান (বেশি চলে, এলার্জি, গ্যাস্ট্রিক …)', 'Show categories on the POS')}
                                hint={st.pos.cats !== false ? L('চালু — বিক্রির পাতায় ওষুধের ওপরে ক্যাটাগরি, চাপলে সেই ধরনের ওষুধ। কোনো কাউন্টার নিজে বন্ধ করতে পারে (⋯ মেনু)।', 'On — category chips above the medicines; a counter can turn them off for itself.') : L('বন্ধ — শুধু বেশি বিক্রি হওয়া ওষুধ আর খোঁজা। কোনো কাউন্টার নিজে চালু করতে পারে।', 'Off — best sellers and search only; a counter can turn them on for itself.')}
                                checked={st.pos.cats !== false}
                                onChange={set('pos')('cats')}
                            />
                            <Toggle
                                label={L('সব কাউন্টারে একই চেহারা', 'Same look on every counter')}
                                hint={st.pos.lookLock ? L('চালু — ক্যাশিয়ার নিজে বদলাতে পারবে না (পাতার ধরন, রঙ, ক্যাটাগরি)', 'On — cashiers cannot change it (layout, colour, categories)') : L('বন্ধ — প্রতিটা কাউন্টার বিক্রির পাতার ⋯ থেকে নিজের মতো বেছে নিতে পারবে', 'Off — each counter can pick its own from the POS ⋯ menu')}
                                checked={!!st.pos.lookLock}
                                onChange={set('pos')('lookLock')}
                            />
                            <Toggle
                                label={L('স্টক না থাকলেও বিক্রি', 'Allow negative stock')}
                                hint={st.pos.negativeStock ? L('চালু — স্টক না থাকলেও বিক্রি হবে (ঝুঁকিপূর্ণ)', 'On — sells beyond stock (risky)') : L('বন্ধ (ভালো) — স্টকের বেশি বিক্রি আটকাবে', 'Off (recommended)')}
                                danger={st.pos.negativeStock}
                                checked={st.pos.negativeStock}
                                onChange={set('pos')('negativeStock')}
                            />
                            <Toggle
                                label={L('প্রেসক্রিপশন ছাড়া বিক্রি (কারণসহ)', 'Rx-only without prescription (with reason)')}
                                hint={st.pos.rxSkip !== false ? L('চালু — কারণ বেছে দেওয়া যাবে, রেজিস্টার ও মালিকের রিপোর্টে আলাদা দেখাবে। নিয়ন্ত্রিত ওষুধে কখনো না।', 'On — with a reason; shown in the register and to the owner. Never for controlled drugs.') : L('বন্ধ — প্রেসক্রিপশন ছাড়া কোনো প্রেসক্রিপশনের ওষুধ বিক্রি হবে না', 'Off — Rx-only needs a prescription')}
                                checked={st.pos.rxSkip !== false}
                                onChange={set('pos')('rxSkip')}
                            />
                            <div className="py-3">
                                <div className="mb-1.5 text-sm font-medium">{L('একসাথে কয়টা বিল থামিয়ে (হোল্ড) রাখা যাবে', 'Held bills at a time')}</div>
                                <Segmented value={String(st.pos.holdLimit ?? 5)} onChange={(v) => set('pos')('holdLimit')(Number(v))} options={[3, 5, 10].map((n) => ({ value: String(n), label: fmtNum(n) }))} />
                                <p className="mt-1 text-xs text-muted">{L('এর বেশি হলে আগেরটা শেষ বা বাতিল করতে বলবে — ভুলে যাওয়া বিল জমে থাকে না।', 'Beyond this, finish or cancel one first.')}</p>
                            </div>
                            <div className="py-3">
                                <div className="mb-1.5 text-sm font-medium">{L('"শেষ হওয়ার আগে জানাব?" কখন আসবে', 'When to offer a refill reminder')}</div>
                                <Segmented
                                    value={st.pos.refillAsk || 'regular'}
                                    onChange={set('pos')('refillAsk')}
                                    options={[
                                        { value: 'regular', label: L('নিয়মিত ওষুধে', 'Regular medicines') },
                                        { value: 'all', label: L('সব বিক্রিতে', 'Every sale') },
                                        { value: 'never', label: L('নিজে আসবে না', 'Do not ask') },
                                    ]}
                                />
                                <p className="mt-1 text-xs text-muted">
                                    {(st.pos.refillAsk || 'regular') === 'regular'
                                        ? L('প্রেশার, সুগার, থাইরয়েড, গর্ভাবস্থার আয়রনের মতো নিয়মিত ওষুধে — যতটুকুই কিনুক। কোনগুলো নিয়মিত, তা ক্যাটাগরি থেকে আসে (অ্যাডমিন)। বাকি বিক্রিতে রসিদে ছোট লিংক থাকে।', 'Regular medicines (by category); a small link on other receipts.')
                                        : (st.pos.refillAsk || 'regular') === 'all'
                                          ? L('প্রতিটা বিক্রির পর প্রশ্ন আসবে — কাউন্টারে ভিড় থাকলে ধীর হতে পারে।', 'After every sale — may slow a busy counter.')
                                          : L('প্রশ্ন নিজে আসবে না; দরকার হলে রসিদের "🔔 শেষ হওয়ার আগে জানাব" লিংক চাপুন।', 'Not asked; use the receipt link when needed.')}
                                </p>
                            </div>
                            <Toggle
                                label={L('রিফিল: অ্যাপ নেই এমন রোগীকে নিজে থেকে SMS', 'Refill: SMS patients without the app by itself')}
                                hint={st.pos.refillAutoSms ? L('চালু — ওষুধ শেষ হওয়ার ৩ দিন আগে নিজে থেকে একটা SMS যাবে (SMS ব্যালান্স থেকে)। অ্যাপে থাকলে সবসময় অ্যাপে, ফ্রি।', 'On — one SMS 3 days before (from your SMS balance). App users always get a free app notice.') : L('বন্ধ — অ্যাপে থাকলে নিজে থেকে অ্যাপে যায় (ফ্রি); অ্যাপ নেই হলে রিফিল লিস্ট থেকে "জানান" চাপুন।', 'Off — app users are told by themselves (free); others from the refill list.')}
                                checked={!!st.pos.refillAutoSms}
                                onChange={set('pos')('refillAutoSms')}
                            />
                            <div className="py-3">
                                <div className="mb-1.5 text-sm font-medium">{L('প্রেসক্রিপশন কখন জিজ্ঞেস করবে', 'When to ask for the prescription')}</div>
                                <Segmented
                                    value={st.pos.rxAsk || 'pay'}
                                    onChange={set('pos')('rxAsk')}
                                    options={[
                                        { value: 'pay', label: L('টাকা নেওয়ার সময়, একবারে', 'Once, at payment') },
                                        { value: 'add', label: L('প্রতিটা ওষুধ যোগের সময়', 'On every add') },
                                        { value: 'never', label: L('জিজ্ঞেস করবে না', 'Do not ask') },
                                    ]}
                                />
                                <p className="mt-1 text-xs text-muted">
                                    {(st.pos.rxAsk || 'pay') === 'never'
                                        ? L('রেজিস্টারে "প্রেসক্রিপশন জানানো হয়নি" লেখা থাকবে — সরকারি খাতা দুর্বল হয়। নিয়ন্ত্রিত ওষুধে সবসময় জিজ্ঞেস করবে।', 'Register shows "not given" — weak for DGDA. Controlled drugs are always asked.')
                                        : L('নিয়ন্ত্রিত ওষুধে (যেমন Rivotril) সবসময় যোগ করার সময়েই জিজ্ঞেস করবে।', 'Controlled drugs are always asked when added.')}
                                </p>
                            </div>
                            <div className="grid gap-3 py-3 sm:grid-cols-2">
                                <Field label={L('ছাড়ের সীমা — ম্যানেজার/ফার্মাসিস্ট (%)', 'Discount cap — Manager/Pharmacist %')}>
                                    <Input inputMode="decimal" value={st.pos.discountCapPct} onChange={(e) => set('pos')('discountCapPct')(parseFloat(e.target.value) || 0)} />
                                </Field>
                                <Field label={L('ছাড়ের সীমা — ক্যাশিয়ার (%)', 'Cashier discount cap %')} hint={L('এর বেশি দিলে মালিকের OTP লাগবে', 'Above this needs owner OTP')}>
                                    <Input inputMode="decimal" value={st.pos.cashierCapPct} onChange={(e) => set('pos')('cashierCapPct')(parseFloat(e.target.value) || 0)} />
                                </Field>
                                <Field label={L('সাধারণ কাস্টমার (ডিফল্ট)', 'Default customer')}>
                                    <Select value={st.pos.defaultCustomer} onChange={(e) => set('pos')('defaultCustomer')(e.target.value)}>
                                        {customers.map((c) => (
                                            <option key={c.id}>{c.name}</option>
                                        ))}
                                    </Select>
                                </Field>
                                <Field label={L('টাকা রাউন্ড', 'Rounding')}>
                                    <Select value={st.pos.roundTo} onChange={(e) => set('pos')('roundTo')(Number(e.target.value))}>
                                        <option value={0}>{L('রাউন্ড নয়', 'No rounding')}</option>
                                        <option value={1}>{taka(1)}</option>
                                        <option value={5}>{taka(5)}</option>
                                    </Select>
                                </Field>
                            </div>
                            <Toggle label={L('কিবোর্ড শর্টকাট', 'Keyboard shortcuts')} hint={L('F2 খুঁজুন · F4 হোল্ড · F8 টাকা নিন · Esc বাতিল', 'F2 search · F4 hold · F8 pay · Esc cancel')} checked={st.pos.shortcuts} onChange={set('pos')('shortcuts')} />
                        </div>
                    )}

                    {shown === 'invoice' && (
                        <div className="space-y-3">
                            <div>
                                <div className="mb-1.5 text-[13px] font-medium text-slate-700">{L('প্রিন্টার', 'Printer')}</div>
                                <Segmented
                                    value={st.invoice.printer}
                                    onChange={set('invoice')('printer')}
                                    className="[&>button]:h-11"
                                    options={[
                                        { value: '58mm', label: L('ছোট রোল ৫৮মিমি', 'Thermal 58mm') },
                                        { value: '80mm', label: L('বড় রোল ৮০মিমি', 'Thermal 80mm') },
                                        { value: 'A4', label: L('A4 কাগজ', 'A4') },
                                    ]}
                                />
                            </div>
                            <Field label={L('হেডার (রসিদের উপরে)', 'Header')}>
                                <Input value={st.invoice.header} onChange={(e) => set('invoice')('header')(e.target.value)} />
                            </Field>
                            <Field label={L('ফুটার (রসিদের নিচে)', 'Footer')}>
                                <Input value={st.invoice.footer} onChange={(e) => set('invoice')('footer')(e.target.value)} />
                            </Field>
                            <Toggle label={L('জেনেরিক নাম দেখান', 'Show generic name')} checked={st.invoice.showGeneric} onChange={set('invoice')('showGeneric')} />
                            <Toggle label={L('QR কোড (রসিদ যাচাই / প্রেসক্রিপশন কোড)', 'QR (invoice verify / Rx code)')} checked={st.invoice.qr} onChange={set('invoice')('qr')} />
                            <div className={cx('mx-auto rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 font-mono text-[11px] leading-5', st.invoice.printer === '58mm' ? 'max-w-[220px]' : st.invoice.printer === '80mm' ? 'max-w-[300px]' : 'max-w-md')}>
                                <div className="text-center font-bold">{st.invoice.header}</div>
                                <div className="text-center">{p.address}</div>
                                <div>INV-1046 · {fmtDate(new Date())}</div>
                                <div className="flex justify-between">
                                    <span>Napa 500 {st.invoice.showGeneric && '(Paracetamol)'} ×{digits(10)}</span>
                                    <span>{fmtNum(12, { decimals: 2 })}</span>
                                </div>
                                <div className="flex justify-between font-bold">
                                    <span>{L('মোট', 'Total')}</span>
                                    <span>{fmtNum(12, { decimals: 2 })}</span>
                                </div>
                                {st.tax.showOnInvoice && <div>{L('ভ্যাট', 'VAT')} {digits(st.tax.vatPct)}% {st.tax.inclusive ? L('দামে ধরা', 'incl.') : L('আলাদা', 'extra')}</div>}
                                <div className="mt-1 text-center">{st.invoice.footer}</div>
                            </div>
                            <Button variant="outline" className="w-full" onClick={() => notify(L(`${st.invoice.printer} প্রিন্টারে টেস্ট প্রিন্ট পাঠানো হয়েছে`, `Test print sent to ${st.invoice.printer}`))}>
                                <Printer className="h-4 w-4" /> {L('টেস্ট প্রিন্ট', 'Test print')}
                            </Button>
                        </div>
                    )}

                    {shown === 'tax' && (
                        <div className="divide-y divide-line">
                            <Toggle label={L('ভ্যাট চালু', 'VAT on')} checked={st.tax.vatEnabled} onChange={set('tax')('vatEnabled')} />
                            <div className="py-3">
                                <Field label={L('ভ্যাটের হার (%)', 'VAT %')}>
                                    <Input inputMode="decimal" value={st.tax.vatPct} onChange={(e) => set('tax')('vatPct')(parseFloat(e.target.value) || 0)} />
                                </Field>
                            </div>
                            <Toggle label={L('দামের মধ্যেই ভ্যাট ধরা', 'VAT inclusive')} hint={L('MRP-তে ভ্যাট ধরা থাকলে চালু রাখুন', 'Keep on if MRP includes VAT')} checked={st.tax.inclusive} onChange={set('tax')('inclusive')} />
                            <Toggle label={L('রসিদে ভ্যাট দেখান', 'Show VAT on invoice')} checked={st.tax.showOnInvoice} onChange={set('tax')('showOnInvoice')} />
                        </div>
                    )}

                    {shown === 'inventory' && (
                        <div className="divide-y divide-line">
                            <Toggle
                                label={L('আগে-মেয়াদ-আগে-বিক্রি', 'FEFO')}
                                hint={st.inventory.fefo ? L('যে ব্যাচের মেয়াদ আগে শেষ, বিক্রিতে সেটা আগে যাবে। কাউন্টারে ব্যাচ বেছে দিলে সেটাই আগে যাবে।', 'Earliest expiry first; a batch picked at the counter goes first') : L('বন্ধ — যে মাল আগে এসেছে সেটা আগে বিক্রি হবে (মেয়াদ দেখে নয়)। কাউন্টারে ব্যাচ বেছে দিলে সেটাই আগে।', 'Off — oldest received first')}
                                checked={st.inventory.fefo}
                                onChange={set('inventory')('fefo')}
                            />
                            {/* Step-by-step reminders: the bell (and owner card) remind again at each chosen day, and on expiry day. */}
                            <div className="py-3">
                                <div className="text-sm font-medium">{L('মেয়াদ শেষের কত দিন আগে জানাবে', 'Remind me before expiry')}</div>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {[90, 60, 30, 15, 7].map((d) => {
                                        const cur = st.inventory.expiryStages || [60, 30, 7];
                                        const on = cur.includes(d);
                                        return (
                                            <button
                                                key={d}
                                                type="button"
                                                onClick={() => set('inventory')('expiryStages')(on ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => b - a))}
                                                className={cx('inline-flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm', on ? 'border-brand-500 bg-brand-50 font-medium text-brand-800' : 'border-line text-slate-600 hover:bg-slate-50')}
                                            >
                                                {on && <Check className="h-3.5 w-3.5" />} {fmtNum(d)} {L('দিন আগে', 'days')}
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="mt-1 text-xs text-muted">{L('প্রতিটা বাছাই করা দিনে ঘণ্টার নোটিফিকেশনে আবার মনে করিয়ে দেবে — তখনই আগে বিক্রি বা ফেরত দেওয়ার সময়। মেয়াদ শেষের দিন সবসময় জানাবে, আর ৩০ দিনের বেশি ফেরত না দিলেও মনে করাবে।', 'Reminds at each chosen day, always on expiry day, and if expired stock waits over 30 days.')}</div>
                            </div>
                            <div className="grid gap-3 py-3 sm:grid-cols-2">
                                <Field label={L('কম মেয়াদের মাল কেনার সতর্কতা', 'Short-expiry warning (purchase)')} hint={L('এর চেয়ে কম মেয়াদের মাল নিলে কারণ লাগবে, মালিককে জানানো হবে', 'Needs a reason; owner is told')}>
                                    <Select value={st.inventory.shortExpiryMonths ?? 6} onChange={(e) => set('inventory')('shortExpiryMonths')(Number(e.target.value))}>
                                        {[3, 6, 9, 12].map((m) => (
                                            <option key={m} value={m}>
                                                {fmtNum(m)} {L('মাস', 'months')}
                                            </option>
                                        ))}
                                    </Select>
                                </Field>
                            </div>
                            <Toggle
                                label={L('ব্যাচ নম্বর বাধ্যতামূলক', 'Batch number mandatory')}
                                hint={L('মেয়াদ সবসময় লাগে। ব্যাচ লাগে কোম্পানি কোনো ব্যাচ ফেরত চাইলে (রিকল) — বড় দোকান বা যারা রিকল মানতে চান, চালু রাখুন। না দিলে অ্যাপ ভেতরে নিজের নম্বর রাখে।', 'Expiry is always required. Batch is for company recalls — keep on for large shops.')}
                                checked={batchRequiredOf(st)}
                                onChange={set('inventory')('batchMandatory')}
                            />
                            {/* Selling expired medicine is illegal — always blocked; not a switch. Expired batches go to quarantine by themselves. */}
                            <div className="flex min-h-14 items-start gap-3 py-3">
                                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                                <div className="text-sm">
                                    <div className="font-medium">{L('মেয়াদ শেষ ওষুধ বিক্রি — সবসময় বন্ধ', 'Expired sale — always blocked')}</div>
                                    <div className="text-xs text-muted">{L('মেয়াদ শেষের দিন ব্যাচটা নিজে থেকে কোয়ারেন্টাইনে যায় — বিক্রি বা স্টকে গোনা হয় না। সেখান থেকে কোম্পানি ক্লেইম বা নষ্ট করুন।', 'On expiry the batch moves to quarantine by itself.')}</div>
                                </div>
                            </div>
                            <Toggle label={L('কখন আবার কিনবেন — পরামর্শ দিন', 'Reorder suggestions')} checked={st.inventory.reorderAuto} onChange={set('inventory')('reorderAuto')} />
                        </div>
                    )}

                    {/* one list for the whole app — POS chips, every money picker, balances, the books */}
                    {shown === 'payments' && <MoneyAccounts addSignal={addAcc} showAdd={false} />}

                    {/* set once — moved here from the শর্ট লিস্ট page (owner 2026-11-24) */}
                    {shown === 'publicProfile' && <PharmacyProfileStudio initialAudience="public" />}
                    {shown === 'network' && <NetworkSettingsFields />}

                    {shown === 'notify' && (
                        <div className="divide-y divide-line">
                            {/* plan's SMS + bought packs (lib/smsWallet.js) — the owner sees and buys here */}
                            <SmsWalletCard payer={OUR_PH} className="mb-3 border-0 p-0 shadow-none" />
                            <Toggle label="SMS" hint={L('ওষুধের অনুরোধ এলে, বাকির রিমাইন্ডার', 'Medicine requests, due reminders')} checked={st.notify.sms} onChange={set('notify')('sms')} />
                            {/* the shop decides which SMS spend its balance (urgent chamber news is always on) */}
                            <Toggle label={L('রিফিলের SMS', 'Refill SMS')} hint={L('ওষুধ শেষ হওয়ার ২ দিন আগে কাস্টমারকে', 'To the customer 2 days before the medicine runs out')} checked={st.notify.refillSms !== false} onChange={set('notify')('refillSms')} />
                            <Toggle label={L('মাসিক প্যাকেটের SMS', 'Monthly packet SMS')} hint={L('প্যাকেটের ৩ দিন আগে ও রেডি হলে (অ্যাপে থাকলে অ্যাপে যায়, SMS লাগে না)', '3 days before the packet and when ready (goes in the app if they have it, no SMS needed)')} checked={st.notify.packetSms !== false} onChange={set('notify')('packetSms')} />
                            <Toggle label="WhatsApp" checked={st.notify.whatsapp} onChange={set('notify')('whatsapp')} />
                            <Toggle label={L('মালিককে দৈনিক সারাংশ', 'Owner daily summary')} hint={L('বিক্রি, লাভ, ক্যাশ, কম স্টক, বাকি', 'Sales, profit, cash, low stock, due')} checked={st.notify.ownerDaily} onChange={set('notify')('ownerDaily')} />
                            {st.notify.ownerDaily && (
                                <div className="py-3">
                                    <Field label={L('কখন পাঠাবে', 'Time')} hint={st.notify.ownerTime ? fmtTime(st.notify.ownerTime) : undefined}>
                                        <Input type="time" value={st.notify.ownerTime} onChange={(e) => set('notify')('ownerTime')(e.target.value)} />
                                    </Field>
                                </div>
                            )}
                            <Toggle label={L('কম স্টক অ্যালার্ট', 'Low stock alert')} checked={st.notify.lowStock} onChange={set('notify')('lowStock')} />
                            {/* the same switch as Customers → বাকির SMS নিজে থেকে (aw_dueAuto.on) — one switch, two places to reach it */}
                            <Toggle label={L('কাস্টমারকে বাকির রিমাইন্ডার', 'Customer due reminder')} checked={store.aw_dueAuto?.on !== false} onChange={(v) => store.aw_setDueAuto({ on: v })} />
                            <div className="pt-3">
                                <Button variant="outline" onClick={() => notify(L(`টেস্ট সারাংশ পাঠানো হয়েছে ${digits('01811-000111')} নম্বরে`, 'Test summary sent to 01811-000111'))}>
                                    {L('টেস্ট মেসেজ', 'Test message')}
                                </Button>
                            </div>
                        </div>
                    )}

                    {seatPick && <PlanDownPicker pick={seatPick} onClose={() => setSeatPick(null)} onDone={(k) => (stk_setPlan(seatPick.id, k), setSeatPick(null))} />}
                    {shown === 'subscription' && (
                        <div className="space-y-4">
                            <TrialEndCard />
                            <PlanCard
                                data-tour="ph-plan"
                                audience="pharmacy"
                                currentId={stk_plan.current}
                                extra={stk_plan.current === 'starter' && quotaOf(store, OUR).limit > 0 ? <FreeQuotaLine quota={quotaOf(store, OUR)} className="mt-2" /> : null}
                                savings={stk_plan.current === 'starter' ? (paidFees ? L(`এই মাসে ডাক্তার বুকিং ফি দিয়েছেন ${taka(paidFees)} — প্রো নিলে ${taka(0)}`, `Doctor booking fees paid this month ${taka(paidFees)} — with Pro ${taka(0)}`) : L('ফ্রি বুকিং শেষ হলে শুধু প্রো ডাক্তারের বুকিংয়ে ফি লাগে।', 'After the free bookings, a fee applies only to Pro doctor bookings.')) : L('অনলাইন ডাক্তার বুকিংয়ে কোনো প্ল্যাটফর্ম ফি নেই।', 'No platform fee on online doctor bookings.')}
                                onUpgrade={(pl) => changePlan(pl.id)}
                            />
                            {stk_plan.trial && (
                                <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                                    <Sparkles className="h-4 w-4 shrink-0" /> {L(`${planOf(store, 'pharmacy', stk_plan.current)?.name || 'প্রো'} ট্রায়াল — ${fmtNum(stk_plan.trialDaysLeft)} দিন বাকি। এরপর স্টার্টারে নামবে, যদি না প্ল্যান নেন — তখন ৭ দিন সব আগের মতো চলবে, তার মধ্যে বাছবেন।`, `Pro trial — ${stk_plan.trialDaysLeft} days left.`)}
                                    <button type="button" className="ml-auto shrink-0 text-xs font-medium underline" onClick={store.stk_endTrial}>
                                        {L('ডেমো: ট্রায়াল শেষ করে দেখুন', 'Demo: end trial')}
                                    </button>
                                </div>
                            )}
                            {/* the plans side by side — same cards in every portal (ui/PlanCards.jsx; text from Admin) */}
                            <PlanCards
                                plans={planCardsFor(store, 'pharmacy', { menu: pharmacyMenu })}
                                currentId={stk_plan.current}
                                trialId={stk_plan.trial ? stk_plan.current : null}
                                everyPlan={L('দিনে অল্প করে AI ফ্রি, AI অ্যাড-অনে সীমাহীন', 'a little free AI daily, unlimited with AI add-ons')}
                                onChoose={(p, cycle) => changePlan(p.id, cycle)}
                            />
                            <div>
                                <h3 className="mb-1 font-semibold">{L('অ্যাড-অন', 'Add-ons')}</h3>
                                <div className="divide-y divide-line">
                                    {ADDONS.map((a) => (
                                        <Toggle key={a.key} label={`${a.name} — ${taka(a.price)}/${L('মাস', 'mo')}`} hint={a.desc} checked={stk_addons[a.key]} onChange={() => stk_toggleAddon(a.key)} />
                                    ))}
                                </div>
                                <div className="mt-2 text-sm">
                                    {L('মাসিক মোট:', 'Monthly total:')}{' '}
                                    <b>{taka(planPrice(store, `pharmacy_${stk_plan.current}`) + ADDONS.filter((a) => stk_addons[a.key]).reduce((s, a) => s + a.price, 0))}</b>
                                </div>
                            </div>
                        </div>
                    )}

                    {shown === 'backup' && (
                        <div className="space-y-3">
                            <Toggle label={L('প্রতিদিন রাত ৩টায় অটো ব্যাকআপ', 'Auto backup daily at 3 AM')} checked={st.backup.auto} onChange={set('backup')('auto')} />
                            <p className="text-sm text-muted">
                                {L('শেষ ব্যাকআপ:', 'Last backup:')} {fmtDate(st.backup.lastAt)} {fmtTime(st.backup.lastAt)}
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                                <Button
                                    onClick={() => {
                                        set('backup')('lastAt')(new Date().toISOString());
                                        notify(L('ব্যাকআপ হয়ে গেছে — ক্লাউডে তালাবদ্ধ কপি রাখা হয়েছে', 'Backup done — encrypted copy saved'));
                                    }}
                                >
                                    <RefreshCw className="h-4 w-4" /> {L('এখন ব্যাকআপ', 'Back up now')}
                                </Button>
                                <Button variant="outline" onClick={() => notify(L('ওষুধ + স্টকের Excel তৈরি শুরু (আসল অ্যাপে ডাউনলোড হবে)', 'Medicines + stock export started'))}>
                                    <Download className="h-4 w-4" /> {L('স্টক ডাউনলোড', 'Stock export')}
                                </Button>
                                <Button variant="outline" onClick={() => notify(L('বিক্রি + কেনা + খাতার Excel তৈরি শুরু', 'Sales + purchase + ledger export started'))}>
                                    <Download className="h-4 w-4" /> {L('হিসাব ডাউনলোড', 'Accounts export')}
                                </Button>
                                <Button variant="outline" onClick={() => notify(L('কাস্টমার লিস্ট ডাউনলোড শুরু', 'Customers export started'))}>
                                    <Download className="h-4 w-4" /> {L('কাস্টমার লিস্ট ডাউনলোড করুন', 'Customers export')}
                                </Button>
                            </div>
                            <div className="rounded-xl bg-rose-50 p-3 ring-1 ring-rose-200">
                                <div className="text-sm font-medium text-rose-800">{L('ডেমো ডেটা রিসেট', 'Reset demo data')}</div>
                                <p className="text-xs text-rose-700">{L('এই প্রোটোটাইপে যা যা বদলেছেন সব মুছে শুরুর অবস্থায় ফিরবে।', 'Erases all prototype changes.')}</p>
                                <Button variant="danger" className="mt-2" onClick={resetDemo}>
                                    <RotateCcw className="h-4 w-4" /> {L('ডেমো রিসেট', 'Reset demo')}
                                </Button>
                            </div>
                        </div>
                    )}

                    {shown === 'offline' && (
                        <div className="space-y-3">
                            <div className={cx('flex items-center gap-3 rounded-2xl p-4', online ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900')}>
                                {online ? <Wifi className="h-6 w-6" /> : <WifiOff className="h-6 w-6" />}
                                <div className="flex-1">
                                    <div className="font-semibold">{online ? L('নেট আছে — সব মিলিয়ে নেওয়া হয়েছে', 'Online — all synced') : L('নেট নেই — বিক্রি এই ডিভাইসে জমা হচ্ছে', 'Offline — sales saved on this device')}</div>
                                    <div className="text-xs">
                                        {L('অপেক্ষমাণ বিক্রি:', 'Pending sales:')} {fmtNum(0)} · {L('শেষ মিলানো:', 'Last sync:')} {fmtTime(new Date())}
                                    </div>
                                </div>
                            </div>
                            <ul className="space-y-1 text-sm text-muted">
                                <li>• {L('নেট চলে গেলেও বিক্রি চলবে — ওষুধের লিস্ট ও স্টক ডিভাইসে রাখা আছে।', 'POS works offline — catalog and stock cached.')}</li>
                                <li>• {L('নেট ছাড়া বাকিতে বিক্রি শুধু চেনা কাস্টমারকে, এক বিলে ৳৫০০ পর্যন্ত; ছাড়ের সীমা ভাঙা (ম্যানেজার অনুমতি) বন্ধ থাকে।', 'Offline: due only for known customers up to ৳500; discount override off.')}</li>
                                <li>• {L('নেট ফিরলে নিজে থেকে মিলিয়ে নেবে; একই ব্যাচে গরমিল হলে ম্যানেজারকে জানাবে।', 'Auto-sync when back online; conflicts go to the manager.')}</li>
                            </ul>
                            <Button variant="outline" onClick={() => notify(L(`মিলানো হয়েছে — ${fmtNum(0)}টি অপেক্ষমাণ`, 'Sync done — 0 pending'))}>
                                <RefreshCw className="h-4 w-4" /> {L('এখন মিলিয়ে নিন', 'Sync now')}
                            </Button>
                        </div>
                    )}
                </Card>
            </div>
        </div>
    );
}

