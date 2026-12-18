import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Pencil, Users, HeartPulse, Stethoscope, Package, LogOut, ShieldCheck, Crown, Check, Receipt, Languages, Bell, Eye, Gift, FlaskConical, CalendarDays, MessagesSquare } from 'lucide-react';
import InviteFriend from './InviteFriend';
import { PATIENT_REWARD } from '../../mock/slices/growth';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, SectionTitle, Segmented } from '../../ui/kit';
import ThemePicker from '../../ui/ThemePicker';
import { cx, fmtDate, lx, taka } from '../../lib/format';
import { Avatar, FakeQR, PaySheet, PtFormDrawer, PtModal, RowLink, Toggle, bnDigits, usePatient, ME } from './common';
import AccountPortals from '../../ui/AccountPortals';
import PlanCard from '../../ui/PlanCard';
import { plansFor } from '../../mock/slices/fees';
import PlanCards from '../../ui/PlanCards';
import { planCardsFor } from '../../ui/planCardData';

// Name, price and the fee line come from Admin → "ফি ও প্ল্যান" (plansFor); the rest are fixed perks.
// a function, so the perk words follow the language switch
const PERKS = () => ({
    free: [lx('ডিজিটাল Rx ও রিমাইন্ডার', 'Digital Rx and reminders'), lx('ওষুধ খোঁজা ও অর্ডার', 'Find and order medicine')],
    plus: [lx('আনলিমিটেড AI Health Assistant', 'Unlimited AI Health Assistant'), lx('রিপোর্টের AI ব্যাখ্যা', 'AI explains your reports'), lx('SMS/WhatsApp রিমাইন্ডার', 'SMS/WhatsApp reminders')],
    care: [lx('সুবিধা ফি নেই', 'No service fee'), lx('Caregiver alert ও ফলো-আপ', 'Caregiver alert and follow-up')], // owner 2026-11-17: no free GP consult / delivery discount (nobody pays for them)
});
const patientPlans = (st) => plansFor(st, 'patient').map((p) => ({ ...p, perks: [p.line, ...(PERKS()[p.id] || [])] }));

// [key, label, text, label EN, text EN]
const CONSENT = [
    ['doctorsWithAppointment', 'যে ডাক্তারের সিরিয়াল নিয়েছি', 'তিনি আমার আগের প্রেসক্রিপশন ও রিপোর্ট দেখতে পারবেন', 'Doctor I booked', 'They can see my past prescriptions and reports'],
    ['pharmacyByCode', 'ফার্মেসি — Rx কোড/QR দিয়ে', 'কোড দেখালে ফার্মেসি শুধু সেই প্রেসক্রিপশন দেখবে (বন্ধ করলে প্রতিবার অনুমতি দিতে হবে)', 'Pharmacy — by Rx code/QR', 'When you show the code, the pharmacy sees only that prescription (if off, you must allow each time)'],
    ['caregiverFamily', 'পরিবারের দেখাশোনাকারী', 'আমার যুক্ত পরিবারের সদস্যরা রিমাইন্ডার দেখবেন', 'Family caregiver', 'My linked family members will see reminders'],
    ['aiSummary', 'AI সারাংশ', 'ডাক্তারকে পাঠানোর আগে AI আমার উত্তর সংক্ষেপ করবে', 'AI summary', 'AI shortens my answers before sending to the doctor'],
    ['anonResearch', 'গবেষণা (নাম ছাড়া)', 'পরিচয় গোপন রেখে স্বাস্থ্য গবেষণায় ডেটা ব্যবহার', 'Research (no name)', 'Use my data for health research without my identity'],
];

export default function Me() {
    const st = useStore();
    const { pat_membership, pat_setMembership, pat_addPayment, pat_payments, pat_consent, pat_setConsent, pat_notif, pat_setNotif, pat_updateProfile, lang, setLang, notify, prescriptions, L } = st;
    const { me, members, ids } = usePatient();
    const navigate = useNavigate();
    const [buy, setBuy] = useState(null);
    const [qr, setQr] = useState(false);
    const [edit, setEdit] = useState(null);
    const [invite, setInvite] = useState(false);
    const [params, setParams] = useSearchParams();
    const tab = ['me', 'plan', 'settings'].includes(params.get('tab')) ? params.get('tab') : 'me';
    const PLANS = patientPlans(st);
    const plan = PLANS.find((p) => p.id === pat_membership) || PLANS[0];
    // What the patient paid in সুবিধা ফি in 30 days — shown as the saving on the plan card.
    const since = Date.now() - 30 * 864e5;
    const feesPaid = (st.appointments || [])
        .filter((a) => a.bookingFee?.payer === 'patient' && ids.includes(a.patientId) && !a.bookingFee.refunded && new Date(a.at).getTime() >= since)
        .reduce((x, a) => x + (a.bookingFee.amount || 0), 0);
    const accessCount = prescriptions.filter((r) => ids.includes(r.patientId)).reduce((a, r) => a + (r.access?.length || 0), 0);

    return (
        <div className="space-y-4">
            {/* three short tabs (ux-audit 2026-11-19 — was one 5.4-screen page): আমি · প্ল্যান ও টাকা · সেটিংস. `?tab=` */}
            <ChipTabs
                value={tab}
                onChange={(t) => setParams({ tab: t }, { replace: true })}
                items={[
                    { value: 'me', label: L('আমি', 'Me') },
                    { value: 'plan', label: L('প্ল্যান ও টাকা', 'Plan & payments') },
                    { value: 'settings', label: L('সেটিংস ও গোপনীয়তা', 'Settings & privacy') },
                ]}
            />

            {tab === 'me' && (
                <>
                    {/* Profile */}
                    <Card className="p-4">
                        <div className="flex items-center gap-3">
                            <Avatar person={me} size="lg" />
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                                    {me.name} <Badge tone={pat_membership === 'free' ? 'slate' : 'amber'}>{plan.name}</Badge>
                                </div>
                                <div className="text-sm text-muted">
                                    {bnDigits(me.phone)} · {L(`${bnDigits(me.age)} বছর`, `${bnDigits(me.age)} years`)} · {L(`${bnDigits(me.weight)} কেজি`, `${bnDigits(me.weight)} kg`)}
                                </div>
                            </div>
                            <button
                                onClick={() =>
                                    setEdit({
                                        name: me.name,
                                        weight: String(me.weight || ''),
                                        allergies: (me.allergies || []).join(', '),
                                    })
                                }
                                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                                aria-label={L('প্রোফাইল বদলান', 'Edit profile')}
                            >
                                <Pencil className="h-4 w-4" />
                            </button>
                        </div>
                        <button onClick={() => setQr(true)} className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-3 text-left">
                            <FakeQR value={me.memberCode} size={64} />
                            <div>
                                <div className="text-xs text-muted">{L('সদস্য কোড', 'Member code')}</div>
                                <div className="font-mono text-lg font-bold tracking-widest">{me.memberCode}</div>
                                <div className="text-xs text-brand-700">{L('ফার্মেসি/ডাক্তারকে দেখান — বড় করে দেখতে চাপুন', 'Show to pharmacy/doctor — tap to see it big')}</div>
                            </div>
                        </button>
                    </Card>

                    {/* Shortcuts */}
                    <Card className="divide-y divide-line overflow-hidden">
                        <RowLink to="/patient/family" icon={Users} title={L('পরিবার', 'Family')} text={L(`${bnDigits(members.length)} জন সদস্য`, `${bnDigits(members.length)} members`)} />
                        <RowLink to="/patient/records" icon={HeartPulse} title={L('হেলথ রেকর্ড', 'Health records')} text={L('রিপোর্ট, প্রেশার/সুগার, টিকা', 'Reports, BP/sugar, vaccines')} tone="rose" />
                        <RowLink to="/patient/doctors?tab=appts" icon={Stethoscope} title={L('ডাক্তারের সিরিয়াল', 'Doctor serials')} tone="violet" />
                        <RowLink to="/patient/orders" icon={Package} title={L('আমার অর্ডার', 'My orders')} text={L('স্টকের অপেক্ষায় থাকা ওষুধও', 'Also medicines waiting for stock')} tone="sky" />
                        {/* moved here from the home page (it repeated the menu there) */}
                        <RowLink to="/patient/lab" icon={FlaskConical} title={L('ল্যাব টেস্ট', 'Lab tests')} text={L('বাসা থেকে স্যাম্পল, রিপোর্ট', 'Sample from home, reports')} tone="violet" />
                        <RowLink to="/patient/today" icon={CalendarDays} title={L('আজ ও সামনের দিন', 'Day by day')} text={L('ওষুধ, ডাক্তার, ল্যাব, রিফিল', 'Medicine, doctor, lab, refills')} />
                        <RowLink to="/community?as=pt" icon={MessagesSquare} title={L('হেলথ কমিউনিটি', 'Health community')} text={L('প্রশ্ন করুন · রক্ত সাহায্য', 'Ask questions · blood help')} tone="slate" />
                        <RowLink to="/patient/rx?tab=access" icon={Eye} title={L('কে আমার প্রেসক্রিপশন দেখেছে', 'Who saw my prescriptions')} text={L(`${bnDigits(accessCount)} বার দেখা হয়েছে`, `Seen ${bnDigits(accessCount)} times`)} tone="slate" />
                        <RowLink onClick={() => setInvite(true)} icon={Gift} title={L('বন্ধুকে আনুন', 'Invite a friend')} text={L(`বন্ধুর প্রথম বুকিংয়ে দুজনেই ${taka(PATIENT_REWARD)} ক্রেডিট`, `${taka(PATIENT_REWARD)} credit for both on your friend's first booking`)} tone="amber" />
                    </Card>
                    {invite && <InviteFriend me={me} onClose={() => setInvite(false)} />}
                </>
            )}

            {tab === 'plan' && (
                <>
                    {/* Membership — one small card first, every plan below */}
                    <PlanCard
                        data-tour="pt-plan"
                        audience="patient"
                        currentId={pat_membership}
                        savings={
                            plan.paid
                                ? L('ডাক্তার বুকিংয়ে আপনার কোনো সুবিধা ফি নেই।', 'You pay no service fee on doctor bookings.')
                                : feesPaid
                                  ? L(`গত ৩০ দিনে সুবিধা ফি দিয়েছেন ${taka(feesPaid)} — Plus নিলে ৳০`, `You paid ${taka(feesPaid)} service fee in the last 30 days — ৳0 with Plus`)
                                  : L('যে ডাক্তার প্রো প্ল্যানে আছেন, শুধু তাঁর বুকিংয়ে ছোট সুবিধা ফি।', 'A small service fee only when booking a doctor on the Pro plan.')
                        }
                        onUpgrade={(p) => setBuy(PLANS.find((x) => x.id === p.id))}
                    />
                    <section>
                        <SectionTitle>{L('সব প্ল্যান', 'All plans')}</SectionTitle>
                        {/* same cards in every portal (ui/PlanCards.jsx; text from Admin) */}
                        <PlanCards
                            plans={planCardsFor(st, 'patient')}
                            currentId={pat_membership}
                            everyPlan={L('জরুরি লক্ষণ যাচাই, ডিজিটাল Rx, ওষুধ খোঁজা', 'Emergency sign check, digital Rx, find medicine')}
                            onChoose={(p) => {
                                if (p.id === 'free') {
                                    pat_setMembership('free');
                                    notify(L('ফ্রি প্ল্যানে ফিরেছেন — মেয়াদ শেষে কার্যকর', 'Back to the free plan — starts when the current one ends'));
                                } else setBuy(PLANS.find((x) => x.id === p.id));
                            }}
                        />
                    </section>

                    {/* Payments */}
                    <section>
                        <SectionTitle>{L('টাকা দেওয়ার হিসাব', 'Payment history')}</SectionTitle>
                        <Card className="divide-y divide-line">
                            {pat_payments.slice(0, 8).map((p) => (
                                <div key={p.id} className="flex min-h-14 items-center gap-3 px-3 py-2.5">
                                    <Receipt className="h-5 w-5 shrink-0 text-slate-400" />
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate text-sm">{p.for}</div>
                                        <div className="text-xs text-muted">
                                            {fmtDate(p.at)} · {p.method === 'Card' ? L('কার্ড', 'Card') : p.method === 'COD' || p.method === 'Cash' ? L('নগদ', 'Cash') : p.method}
                                        </div>
                                    </div>
                                    <div className="text-sm font-semibold tabular-nums">{taka(p.amount)}</div>
                                </div>
                            ))}
                            {!pat_payments.length && <EmptyState compact icon={Receipt} tone="slate" title={L('এখনো কিছু দেননি', 'No payments yet')} text={L('ডাক্তার বা ওষুধের টাকা দিলে এখানে দেখাবে।', 'When you pay for a doctor or medicine, it shows here.')} />}
                        </Card>
                        <p className="mt-1 text-xs text-muted">{L('টাকা দেওয়া যায়: bKash / কার্ড / নগদ — আলাদা ওয়ালেট নেই।', 'You can pay by bKash / Card / Cash — there is no separate wallet.')}</p>
                    </section>
                </>
            )}

            {tab === 'settings' && (
                <>
                    {/* Consent */}
                    <section>
                        <SectionTitle>
                            <span className="flex items-center gap-1.5">
                                <ShieldCheck className="h-4 w-4 text-emerald-600" /> {L('অনুমতি ও গোপনীয়তা', 'Permissions & privacy')}
                            </span>
                        </SectionTitle>
                        <Card className="divide-y divide-line">
                            {CONSENT.map(([k, lBn, tBn, lEn, tEn]) => { const l = L(lBn, lEn); const t = L(tBn, tEn); return (
                                <div key={k} className="flex min-h-14 items-center gap-3 px-4 py-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[15px] font-medium">{l}</div>
                                        <div className="text-xs text-muted">{t}</div>
                                    </div>
                                    <Toggle
                                        checked={!!pat_consent[k]}
                                        onChange={(v) => {
                                            pat_setConsent({ [k]: v });
                                            notify(`${l}: ${v ? L('অনুমতি দেওয়া', 'allowed') : L('অনুমতি বন্ধ', 'not allowed')}`);
                                        }}
                                        label={l}
                                    />
                                </div>
                            ); })}
                        </Card>
                        <p className="mt-1 text-xs text-muted">{L('নাম দিয়ে কেউ আপনার প্রেসক্রিপশন খুঁজতে পারে না — শুধু Rx কোড/QR বা আপনার OTP অনুমতিতে।', 'No one can find your prescription by name — only with the Rx code/QR or your OTP permission.')}</p>
                    </section>

                    {/* Language & notifications */}
                    <Card className="space-y-4 p-4">
                        <div>
                            <div className="mb-2 flex items-center gap-2 text-[15px] font-medium">
                                <Languages className="h-4 w-4" /> {L('ভাষা', 'Language')}
                            </div>
                            <Segmented
                                value={lang}
                                onChange={(v) => {
                                    setLang(v);
                                    notify(v === 'en' ? 'Language: English' : 'ভাষা: বাংলা');
                                }}
                                options={[
                                    { value: 'bn', label: 'বাংলা' },
                                    { value: 'en', label: 'English' },
                                ]}
                            />
                        </div>
                        <div>
                            <div className="mb-1 flex items-center gap-2 text-[15px] font-medium">
                                <Bell className="h-4 w-4" /> {L('নোটিফিকেশন', 'Notifications')}
                            </div>
                            {[
                                ['dose', L('ডোজ রিমাইন্ডার', 'Dose reminders')],
                                ['followup', L('ফলো-আপ প্রশ্ন', 'Follow-up questions')],
                                ['orders', L('অর্ডার আপডেট ও স্টকে এলে', 'Order updates and back in stock')],
                                ['offers', L('অফার ও স্বাস্থ্য টিপস', 'Offers and health tips')],
                            ].map(([k, l]) => (
                                <div key={k} className="flex h-12 items-center justify-between text-sm">
                                    {l}
                                    <Toggle checked={!!pat_notif[k]} onChange={(v) => pat_setNotif({ [k]: v })} label={l} />
                                </div>
                            ))}
                        </div>
                    </Card>

                    <ThemePicker className="bg-white" />

                    <Button
                        variant="outline"
                        className="w-full text-rose-600"
                        size="lg"
                        onClick={() => {
                            notify(L('লগআউট হয়েছে (ডেমো)', 'Logged out (demo)'));
                            navigate('/portals');
                        }}
                    >
                        <LogOut className="h-5 w-5" /> {L('লগআউট', 'Log out')}
                    </Button>

                    {/* One NK account: doctor / pharmacy / supplier … turn on here for free, no second signup */}
                    <AccountPortals forKey={`pt:${ME}`} />
                </>
            )}

            <PtModal open={qr} onClose={() => setQr(false)} title={L('আমার সদস্য QR', 'My member QR')} closeOnOutside>
                <div className="flex flex-col items-center gap-3 py-2 text-center">
                    <FakeQR value={me.memberCode} size={220} />
                    <div className="font-mono text-2xl font-bold tracking-[0.25em]">{me.memberCode}</div>
                    <p className="text-sm text-muted">{L('ফার্মেসি স্ক্যান করলে আপনার ফোনে একবারের অনুমতি চাইবে।', 'When a pharmacy scans it, your phone asks for one-time permission.')}</p>
                </div>
            </PtModal>

            <PtFormDrawer
                open={!!edit}
                onClose={() => setEdit(null)}
                title={L('প্রোফাইল', 'Profile')}
                saveText={L('সেভ করুন', 'Save')}
                onSave={() => {
                    pat_updateProfile(me.id, {
                        name: edit.name.trim() || me.name,
                        weight: Number(edit.weight) || me.weight,
                        allergies: edit.allergies
                            .split(',')
                            .map((x) => x.trim())
                            .filter(Boolean),
                    });
                }}
            >
                {edit && (
                    <div className="space-y-3">
                        <Field label={L('নাম', 'Name')}>
                            <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
                        </Field>
                        <Field label={L('ফোন', 'Phone')} hint={L('ফোন নম্বর বদলাতে OTP যাচাই লাগবে', 'Changing the phone number needs OTP check')}>
                            <Input value={me.phone} disabled />
                        </Field>
                        <Field label={L('ওজন (কেজি)', 'Weight (kg)')}>
                            <Input
                                inputMode="decimal"
                                value={edit.weight}
                                onChange={(e) =>
                                    setEdit({
                                        ...edit,
                                        weight: e.target.value.replace(/[^\d.]/g, ''),
                                    })
                                }
                            />
                        </Field>
                        <Field label={L('অ্যালার্জি (কমা দিয়ে)', 'Allergies (with commas)')}>
                            <Input value={edit.allergies} onChange={(e) => setEdit({ ...edit, allergies: e.target.value })} />
                        </Field>
                    </div>
                )}
            </PtFormDrawer>

            {buy && (
                <PaySheet
                    open
                    onClose={() => setBuy(null)}
                    amount={buy.price}
                    title={L(`${buy.name} মেম্বারশিপ`, `${buy.name} membership`)}
                    membership
                    onPaid={(m) => {
                        pat_setMembership(buy.id);
                        pat_addPayment({
                            for: `${buy.name} মেম্বারশিপ — ১ মাস`,
                            amount: buy.price,
                            method: m,
                        });
                        notify(L(`${buy.name} চালু হয়েছে`, `${buy.name} is on`));
                        setBuy(null);
                    }}
                />
            )}
        </div>
    );
}
