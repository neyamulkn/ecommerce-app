// Supplier Settings — company profile, licence, notifications.

import { useState } from 'react';
import { Pencil, Upload, BadgeCheck } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Modal, PageHeader, SectionTitle, StatusBadge } from '../../ui/kit';
import { fmtDate as shortDate, taka, fmtTime, fmtNum, cx } from '../../lib/format';
import { etaText, featureLabel, planRow, supplierPlanIds } from '../../mock/slices/supplierOps';
import { supplierMenu } from './menu';
import { FormSheet, KV, Toggle } from '../admin/common';
import { MarketPrefsButton } from './MarketPrefs';
import PlanCards from '../../ui/PlanCards';
import { usePlanBack } from '../../ui/planBack';
import { planCardsFor } from '../../ui/planCardData';

const NOTIFY = { newRequest: 'নতুন চাহিদা', urgent: 'জরুরি চাহিদা (সাথে সাথে)', orderAccepted: 'অফার নিলে / নতুন অর্ডার', payment: 'টাকা পাওয়া / স্টেটমেন্ট নিশ্চিত', whatsapp: 'WhatsApp-এও পাঠান', dailySummary: 'দিনশেষে সারাংশ' };
const NOTIFY_EN = { newRequest: 'New demand', urgent: 'Urgent demand (right away)', orderAccepted: 'Offer taken / new order', payment: 'Money received / statement confirmed', whatsapp: 'Also send on WhatsApp', dailySummary: 'End-of-day summary' };

/** The company's plan (3): স্টার্টার = one person (short menu) · বিজনেস = team · প্রো = several districts.
 *  Changing the plan changes only what is open — data never moves. Adding the first staff on স্টার্টার → বিজনেস trial. */
function PlanCard() {
    const st = useStore();
    const { sup_package = 'business', sup_setPackage, sup_planFeatures = {}, org_members } = st;
    const [want, setWant] = useState(null); // plan key to confirm
    const goBack = usePlanBack(); // came from a locked page → back there after upgrading
    const staff = (org_members?.supplier || []).filter((m) => m.active && m.role !== 'owner').length;
    // what each plan opens on top of the one before (from sup_planFeatures — the owner edits it later in Admin)
    const opens = (k) => Object.keys(sup_planFeatures).filter((f) => sup_planFeatures[f] === k).map((f) => featureLabel(f, supplierMenu));
    const order = supplierPlanIds(st); // Admin's list (any number of plans)
    const rank = (k) => order.indexOf(k);
    const up = want && rank(want) > rank(sup_package);
    // going down: everything opened by the plans above `want`, up to the current one, closes
    const gains = up ? order.slice(rank(sup_package) + 1, rank(want) + 1).flatMap(opens) : [];
    const closes = want && !up ? order.slice(rank(want) + 1, rank(sup_package) + 1).flatMap(opens) : [];
    const { L } = st;
    const limitText = (r) => (r.connectPerMonth ? L(`মাসে ${fmtNum(r.connectPerMonth)}টা নতুন দোকানে অনুরোধ`, `${fmtNum(r.connectPerMonth)} new shop requests a month`) : L('নতুন দোকানে অনুরোধ সীমাহীন', 'Unlimited new shop requests'));
    return (
        <Card className="p-4">
            <SectionTitle>{L('প্ল্যান', 'Plan')}</SectionTitle>
            {/* same cards in every portal (ui/PlanCards.jsx; text from Admin) — choosing opens the confirm below */}
            <PlanCards plans={planCardsFor(st, 'supplier', { menu: supplierMenu })} currentId={sup_package} onChoose={(p) => p.id !== sup_package && setWant(p.id)} />
            <Modal open={!!want} onClose={() => setWant(null)} title={want ? (up ? L(`${planRow(st, want).name} প্ল্যান নিন`, `Take the ${planRow(st, want).name} plan`) : L(`${planRow(st, want).name} প্ল্যান-এ যান`, `Move to the ${planRow(st, want).name} plan`)) : ''}>
                {want && (
                    <div className="space-y-3 text-sm">
                        {up ? (
                            <>
                                <p>
                                    {L('মাসে', 'Per month')} <b>{taka(planRow(st, want).price)}</b>{L('। পেমেন্ট হলেই সাথে সাথে খুলবে: ', '. Opens right after payment: ')}{gains.join(', ') || L('বেশি জন ও সীমা', 'more people and limits')}{L('।', '.')}
                                </p>
                                <p className="rounded-xl bg-slate-50 p-2.5 text-xs text-muted">{L('bKash / Nagad / কার্ড দিয়ে পেমেন্ট — আসল অ্যাপে এখানে পেমেন্টের ধাপ আসবে।', 'Pay by bKash / Nagad / card — the real app will show the payment steps here.')}</p>
                                <Button className="w-full" onClick={() => (sup_setPackage(want), setWant(null), goBack?.())}>
                                    {L('পেমেন্ট করে চালু করুন (ডেমো)', 'Pay and turn on (demo)')}
                                </Button>
                            </>
                        ) : (
                            <>
                                <p>{L('বন্ধ হবে: ', 'Will close: ')}{closes.join(', ') || L('কিছু বাড়তি সীমা', 'some extra limits')}{L('।', '.')}</p>
                                {planRow(st, want).users === 1 && staff > 0 && <p className="text-amber-800">{L(`এই প্ল্যানে শুধু মালিক ঢোকেন — ${fmtNum(staff)} জন স্টাফের লগইন আপাতত বন্ধ থাকবে।`, `Only the owner enters on this plan — login for ${fmtNum(staff)} staff will be off for now.`)}</p>}
                                <p className="rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900">{L('রোজের কাজ চলবে, কোনো হিসাব মুছবে না। আবার বড় প্ল্যান নিলে সব যেমন ছিল তেমন ফিরে আসবে। ফার্মেসিগুলো আপনার সাথে আগের মতোই কাজ করবে।', 'Daily work goes on, no record is deleted. Take a bigger plan again and everything comes back as it was. Pharmacies keep working with you as before.')}</p>
                                <Button variant="outline" className="w-full" onClick={() => (sup_setPackage(want), setWant(null))}>
                                    {L(`${planRow(st, want).name}-এ যান`, `Move to ${planRow(st, want).name}`)}
                                </Button>
                            </>
                        )}
                    </div>
                )}
            </Modal>
            {planRow(st, sup_package).users === 1 && staff > 0 && <p className="mt-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">{L(`এই প্ল্যানে শুধু মালিক ঢোকেন — ${fmtNum(staff)} জন স্টাফের লগইন আপাতত বন্ধ। তাঁদের হিসাব সব আছে; বিজনেসে ফিরলে আবার খুলবে।`, `Only the owner enters on this plan — login for ${fmtNum(staff)} staff is off for now. Their records are all kept; back on Business they open again.`)}</p>}
            <p className="mt-2 text-xs text-muted">{L('প্ল্যান বদলালে শুধু বাড়তি জিনিস খোলে / বন্ধ হয় — রোজের কাজ সব প্ল্যানে চলে, হিসাব কখনো হারায় না। কোন প্ল্যানে কী থাকবে আর দাম — নমুনা, পরে Admin থেকে ঠিক হবে।', 'Changing the plan only opens / closes extras — daily work runs on every plan, records are never lost. What each plan has and its price are a sample; Admin will set them later.')}</p>
        </Card>
    );
}

const DAYS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const DAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// saved value stays Bangla (etaText reads it); English only for the option text
const SAME_DAY = [['বিকেল ৪টার', '4 pm'], ['বিকেল ৫টার', '5 pm'], ['সন্ধ্যা ৭টার', '7 pm'], ['রাত ৯টার', '9 pm']];

/** "২টার আগে অর্ডার = আজ বিকেলে" — set once; every pharmacy sees the promised time when it orders or chats. */
function CutoffCard() {
    const { sup_cutoff: c, sup_setCutoff, L } = useStore();
    if (!c) return null;
    return (
        <Card className="p-4">
            <SectionTitle>{L('অর্ডারের শেষ সময় ও ডেলিভারি', 'Order cut-off & delivery')}</SectionTitle>
            <div className="grid grid-cols-2 gap-2">
                <label className="text-sm">
                    <span className="mb-1 block text-[13px] font-medium">{L('এর আগে অর্ডার = আজই', 'Order before this = today')}</span>
                    <select value={c.time} onChange={(e) => sup_setCutoff({ time: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-white px-3">
                        {['11:00', '12:00', '13:00', '14:00', '15:00', '16:00'].map((t) => <option key={t} value={t}>{fmtTime(t)}</option>)}
                    </select>
                </label>
                <label className="text-sm">
                    <span className="mb-1 block text-[13px] font-medium">{L('আজকের মাল পৌঁছাবে', "Today's goods arrive")}</span>
                    <select value={c.sameDay} onChange={(e) => sup_setCutoff({ sameDay: e.target.value })} className="h-11 w-full rounded-xl border border-line bg-white px-3">
                        {SAME_DAY.map(([t, en]) => <option key={t} value={t}>{L(`${t} মধ্যে`, `by ${en}`)}</option>)}
                    </select>
                </label>
            </div>
            <div className="mt-3 text-[13px] font-medium">{L('বন্ধের দিন', 'Days off')}</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
                {DAYS.map((d, i) => {
                    const on = c.offDays.includes(i);
                    return (
                        <button key={d} type="button" aria-pressed={on} onClick={() => sup_setCutoff({ offDays: on ? c.offDays.filter((x) => x !== i) : [...c.offDays, i] })} className={cx('min-h-11 min-w-11 rounded-full px-3 text-xs ring-1', on ? 'bg-rose-600 text-white ring-rose-600' : 'ring-line')}>{L(d, DAYS_EN[i])}</button>
                    );
                })}
            </div>
            <p className="mt-3 rounded-xl bg-slate-50 p-2.5 text-xs text-muted">{L('ফার্মেসি এখন অর্ডার দিলে দেখবে: ', 'A pharmacy ordering now will see: ')}<b className="text-ink">{etaText(c)}</b>{L(' — "কখন আসবে?" ফোন কমবে।', ' — fewer "when will it come?" calls.')}</p>
        </Card>
    );
}

export default function SupplierSettings() {
    const { sup_profile: p, bizSet, adm_verifications, notify, L } = useStore();
    const [edit, setEdit] = useState(false);
    const kyc = adm_verifications.find((v) => v.kind === 'supplier' && v.name === p.name);

    return (
        <div>
            <PageHeader title="সেটিংস" en="Settings" subtitle={L('ব্যবসার তথ্য, লাইসেন্স ও নোটিফিকেশন', 'Business info, licence and notifications')} />
            <div className="grid gap-4 lg:grid-cols-2">
                <Card className="p-4">
                    <SectionTitle action={<Button variant="link" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" /> {L('বদলান', 'Edit')}</Button>}>{L('ব্যবসার তথ্য', 'Business info')}</SectionTitle>
                    <dl>
                        <KV k={L('নাম', 'Name')} v={p.name} />
                        <KV k={L('সাপ্লায়ার ID', 'Supplier ID')} v={p.code} />
                        <KV k={L('মালিক', 'Owner')} v={p.owner} />
                        <KV k={L('মোবাইল', 'Mobile')} v={p.phone} />
                        <KV k={L('ঠিকানা', 'Address')} v={p.address} />
                        <KV k={L('কোম্পানি', 'Companies')} v={p.companies.join(', ')} />
                        <KV k={L('সর্বনিম্ন অর্ডার', 'Minimum order')} v={taka(p.minOrder)} />
                        <KV k={L('ডেলিভারি', 'Delivery')} v={p.deliveryDays} />
                        <KV k={L('বাকিতে দেন', 'Give on credit')} v={p.credit ? L('হ্যাঁ', 'Yes') : L('না', 'No')} />
                    </dl>
                </Card>
                <div className="space-y-4">
                    <PlanCard />
                    <CutoffCard />
                    <Card className="p-4">
                        <SectionTitle>{L('আমার প্রোফাইল — কে কী দেখে', 'My profile — who sees what')}</SectionTitle>
                        <p className="mb-2 text-sm text-muted">{L('ফার্মেসি আপনার কী দেখে, ফোন / ঠিকানা লুকানো, দাম কে দেখবে, আর আপনার সার্ভিস — পাশে ছবিতে দেখে ঠিক করুন।', 'What pharmacies see of you, hiding phone / address, who sees prices, and your services — set it while watching the preview.')}</p>
                        <MarketPrefsButton full label={L('খুলুন ও ঠিক করুন', 'Open and set')} />
                    </Card>
                    <Card className="p-4">
                        <SectionTitle action={kyc?.status === 'approved' ? <Badge tone="green"><BadgeCheck className="h-3 w-3" /> {L('যাচাই করা', 'Verified')}</Badge> : <StatusBadge status={kyc?.status === 'rejected' ? 'rejected' : 'pending'} label={kyc?.status === 'rejected' ? undefined : L('যাচাই চলছে', 'Being checked')} />}>{L('লাইসেন্স / KYC', 'Licence / KYC')}</SectionTitle>
                        <dl>
                            <KV k={L('পাইকারি ড্রাগ লাইসেন্স', 'Wholesale drug licence')} v={p.licence} />
                            <KV k={L('ট্রেড লাইসেন্স', 'Trade licence')} v={p.tradeLicence} />
                            <KV k={L('মেয়াদ', 'Valid till')} v={shortDate(p.licenceExpiry)} />
                        </dl>
                        {kyc?.reason && <div className="mt-2 text-sm text-rose-600">{L('কারণ: ', 'Reason: ')}{kyc.reason}</div>}
                        <Button variant="outline" className="mt-3 w-full" onClick={() => notify(L('ক্যামেরা/গ্যালারি খুলবে — নতুন কাগজ অ্যাডমিনের যাচাইয়ে যাবে', 'Camera/gallery will open — the new paper goes to Admin for checking'))}><Upload className="h-4 w-4" /> {L('কাগজ আপলোড', 'Upload paper')}</Button>
                    </Card>
                    <Card className="p-4">
                        <SectionTitle>{L('নোটিফিকেশন', 'Notifications')}</SectionTitle>
                        {Object.entries(NOTIFY).map(([k, bnLabel]) => { const label = L(bnLabel, NOTIFY_EN[k]); return (
                            <div key={k} className="flex items-center justify-between border-t border-line first:border-0">
                                <span className="text-sm">{label}</span>
                                <Toggle on={!!p.notify[k]} onChange={(v) => bizSet('sup_profile', (x) => ({ ...x, notify: { ...x.notify, [k]: v } }), L('সেভ হয়েছে', 'Saved'))} label={label} />
                            </div>
                        ); })}
                    </Card>
                </div>
            </div>

            <FormSheet
                open={edit}
                onClose={() => setEdit(false)}
                title={L('ব্যবসার তথ্য', 'Business info')}
                initial={p}
                fields={[
                    { key: 'name', label: L('ব্যবসার নাম', 'Business name'), required: true },
                    { key: 'owner', label: L('মালিক', 'Owner'), required: true },
                    { key: 'address', label: L('ঠিকানা', 'Address'), required: true },
                    { key: 'minOrder', label: L('সর্বনিম্ন অর্ডার (৳)', 'Minimum order (৳)'), type: 'number' },
                    { key: 'deliveryDays', label: L('ডেলিভারির দিন/সময়', 'Delivery days/time') },
                ]}
                onSave={(v) => { bizSet('sup_profile', (x) => ({ ...x, ...v }), L('প্রোফাইল আপডেট', 'Profile updated')); setEdit(false); }}
            />
        </div>
    );
}
