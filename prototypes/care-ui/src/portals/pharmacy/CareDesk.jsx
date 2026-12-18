// Care Desk (ai_care add-on) — counter consultation, one Care Case end to end:
//   ১ কে → ২ কী সমস্যা (adaptive questions, one at a time) → ৩ ফলাফল (fixed red-flag rules → 4 levels)
//   🟢/🟡 OTC options (pharmacist decides) → POS (sale linked to the case) → advice slip → follow-up SMS
//   🟠 online doctor (specialty route, connected doctors first, published fee, payer chosen) → Rx comes back → POS
//   🔴 no medicine · 999 / 16263 · nearest hospitals · referral slip
// The AI only writes summaries — "AI সহায়তা — সিদ্ধান্ত আপনার". Never a diagnosis, never a sale.
// Overlays: new case = Modal (must finish), case detail = DetailDrawer, doctor booking = Modal (opened after the
// drawer closes — overlays never stack), service-fee setting = FormPopover, irreversible = confirmAsk.

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    Plus, Stethoscope, Search, UserPlus, Sparkles, ShieldAlert, ShieldCheck, Phone, Ambulance, Hospital, Printer, Video, ChevronRight, Clock,
    BadgeCheck, Mic, Lock, Settings2, FileText, MessageSquare, HeartPulse, ShoppingCart, CheckCircle2, Smartphone, Store, Headphones, ClipboardList, Wallet, ChevronDown,
} from 'lucide-react';
import { useStore } from '../../mock/store';
import { accessOf } from '../../mock/slices/session';
import { openAi } from '../../ui/ai/openAi';
import { OUR, pharmacyCases, followupDue, findSharedCase } from '../../mock/slices/pharmacyCare';
import { shopOf } from '../../lib/shop';
import { useOutOfStock } from './flows/OutOfStock';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, PageHeader, Select, Stat, Modal, DetailDrawer, FormPopover, QtyStepper, confirmAsk } from '../../ui/kit';
import { taka, fmtTime as timeOf, fmtDate as shortDate, fmtNum, fmtKm, isToday, packText, cx } from '../../lib/format';
import { AreaName, PlaceName } from '../../ui/Names';
import {
    LEVEL, STATUS, isOpenCase, COMPLAINTS, CHRONIC, detectComplaints, complaintLabel, questionsFor, completeness, triage, WHY, dangerSigns,
    suggestSpecialty, SPECIALTY_BN, specialtyName, SPECIALTY_ROUTES, inSpecialty, counselFor, childSyrupDose, suggestOtc, slotIso, aiSummaryOf,
} from './care/rules';
import { AdviceSlip, ReferralSlip } from './care/Slips';
import { vitalsForCase } from '../../lib/vitals';
import { ServiceFeeFields, careFeeFor, careFeeService, CareFeeLine, FEE_NOTE } from './care/ServiceFee';
import { CareChip as Chip, QuestionCard, fmtAnswer } from '../../ui/CareQuestion';
import { bookingFeeFor, bookingTerms, partnerAccount, partnerFee } from '../../mock/slices/doctor';
import { changeRules } from '../../mock/slices/fees';
import { FreeQuotaLine } from '../../ui/PlanCard';
import FeeBreakdown, { bookingFeeLine } from '../../ui/FeeBreakdown';
import PatientHistory from './care/PatientHistory';
import { MODE, whenText } from './care/booking';
import { whenTextBn } from '../../lib/booking';
import ChangeBooking from '../../ui/ChangeBooking';
import WhenPicker, { useWhen, stillFree } from '../../ui/WhenPicker';
import { onlineChamber, firstOnline, firstChamber, chamberFee } from '../../lib/booking';
import { canRun, useAllowance } from '../../ui/FreeAllowance';
import { tasteAddons } from '../../lib/allowance';
import { meter } from '../../lib/usage';

const SHORT_MODE = { video: 'ভিডিও', audio: 'অডিও', review: 'লিখিত', chamber: 'চেম্বারে' };
// Why the pharmacist changed the AI/rules OTC suggestion — one tap; counted in রোগী সেবা রিপোর্ট ("AI প্রস্তাব কতটা ঠিক").
export const OVERRIDE_WHY = ['রোগী আগেই খাচ্ছেন', 'রোগী অন্যটা চাইলেন', 'ডোজ/পরিমাণ বদলালাম', 'অন্য ব্র্যান্ড দিলাম', 'নিরাপত্তার জন্য বাদ', 'অন্য কারণ'];

const digits = (s) => (s || '').replace(/\D/g, '');
const URG_ORDER = { red: 0, yellow: 1, review: 2, green: 3 };
const MGMT = ['owner', 'co_owner', 'general_manager', 'branch_manager', 'manager'];

/* ---------------- page ---------------- */

export default function CareDesk() {
    const st = useStore();
    const { patients, L, sendToPos, pc_careSettings = {}, pcSetCareSettings } = st;
    const navigate = useNavigate();
    const acc = accessOf(st);
    const [sp, setSp] = useSearchParams();
    const [tab, setTabRaw] = useState('open');
    const [lvl, setLvl] = useState(null); // "আজ" card filter
    const setTab = (t) => (setLvl(null), setTabRaw(t));
    const [creating, setCreating] = useState(false);
    const [openId, setOpenId] = useState(null);
    const [bookId, setBookId] = useState(null);

    // Deep links: ?new=1 (POS "রোগীর সমস্যা? (AI)"), ?case=ID (notification), ?tab=rx|fu.
    useEffect(() => {
        const n = sp.get('new');
        const c = sp.get('case');
        const t = sp.get('tab');
        if (!n && !c && !t) return;
        // ?new=1&patient=pt5&vitals=VT-… (from স্বাস্থ্য মাপা) opens the case with that patient and readings.
        if (n) setCreating(sp.get('patient') ? { patientId: sp.get('patient'), vitalsId: sp.get('vitals') } : true);
        if (c) setOpenId(c);
        if (t) setTab(t);
        setSp({}, { replace: true });
    }, [sp, setSp]);

    // no add-on but a free daily allowance → the desk opens (AI checks counted; cases, follow-ups, referrals as usual)
    const locked = !acc.addons.includes('ai_care') && !tasteAddons(st).includes('ai_care');
    // Without the AI add-on the page is locked, but "নতুন রোগী" still works (direct doctor path) and ends on ডাক্তার বুকিং.
    const flow = creating && (
        <CareFlow
            key={creating.k || 'new'}
            initial={typeof creating === 'object' ? creating : null}
            onClose={() => setCreating(false)}
            onBooked={locked ? () => navigate('/pharmacy/doctor-booking') : undefined}
            noDrawer={locked}
        />
    );
    if (locked)
        return (
            <>
                <Locked />
                {flow}
            </>
        );

    const cases = pharmacyCases(st);
    const isFu = (c) => c.status === 'follow_up' || followupDue(c);
    const lists = {
        open: cases.filter(isOpenCase),
        rx: cases.filter((c) => c.status === 'rx_ready'),
        fu: cases.filter(isFu),
        // রেফারেল = sent on: to a doctor (booked through us) or to hospital (🔴). Open or closed — the counter checks they went.
        ref: cases.filter((c) => c.doctorId || c.urgency === 'red'),
        closed: cases.filter((c) => !isOpenCase(c)),
    };
    const sorted = (arr) =>
        [...arr].sort(
            (a, b) =>
                Number(b.status === 'rx_ready') - Number(a.status === 'rx_ready') ||
                Number(followupDue(b)) - Number(followupDue(a)) ||
                (tab === 'closed' ? 0 : URG_ORDER[a.urgency] - URG_ORDER[b.urgency]) ||
                String(b.openedAt).localeCompare(String(a.openedAt)),
        );
    const today = cases.filter((c) => isToday(c.openedAt) && c.status !== 'draft');
    // a tapped "আজ" card replaces the tab list with today's cases of that level
    const list = lvl ? sorted(today.filter((c) => c.urgency === lvl)) : sorted(lists[tab] || lists.open);
    const fuDueNow = lists.fu.filter(followupDue).length;
    // A draft opens the same new-patient screen with its answers; everything else opens the case drawer.
    const openCase = (c) => (c.status === 'draft' ? setCreating({ draftId: c.id, k: Date.now() }) : setOpenId(c.id));

    return (
        <div>
            <PageHeader
                title="রোগী সেবা"
                en="Care Desk"
                subtitle={L('কাউন্টারের রোগী — বিপদচিহ্ন দেখে OTC, ডাক্তার বা রেফার', 'Counter care: red flags, then OTC / doctor / referral')}
                actions={
                    <>
                        {MGMT.includes(acc.role) && <ServiceFeeSetting value={pc_careSettings} onSave={pcSetCareSettings} />}
                        {/* chat way: the shared AI (ui/ai) — find the patient by phone, continue an earlier talk or start new */}
                        <Button variant="soft" onClick={() => openAi({})}>
                            <Sparkles className="h-4 w-4" /> {L('AI-র সঙ্গে কথা', 'Talk to AI')}
                        </Button>
                        <Button data-tour="care-new" onClick={() => setCreating({ k: Date.now() })}>
                            <Plus className="h-4 w-4" /> {L('নতুন রোগী', 'New patient')}
                        </Button>
                    </>
                }
            />
            {/* owner 2026-11-23: keep the 4 "আজ" cards, and make them linkable — a tap shows only today's cases of that level */}
            <div className="mb-4 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
                {['green', 'review', 'yellow', 'red'].map((u) => (
                    <button key={u} type="button" onClick={() => setLvl(lvl === u ? null : u)} aria-pressed={lvl === u} className={cx('press rounded-2xl text-left', lvl === u && 'ring-2 ring-brand-500')}>
                        <Stat className="lift h-full" label={`আজ ${LEVEL[u].emoji} ${LEVEL[u].bn}`} value={fmtNum(today.filter((c) => c.urgency === u).length)} hint={lvl === u ? 'দেখানো হচ্ছে · আবার চাপলে সব' : 'দেখুন'} tone={LEVEL[u].stat} />
                    </button>
                ))}
            </div>
            <div className="mb-3">
                <SharedCaseLookup onOpen={setOpenId} />
            </div>
            <ChipTabs
                className="mb-4"
                aria-label={L('কেসের লিস্ট', 'Case lists')}
                items={[
                    { value: 'open', label: 'চলমান', count: lists.open.length },
                    { value: 'rx', label: 'প্রেসক্রিপশন এসেছে', count: lists.rx.length },
                    { value: 'fu', label: fuDueNow ? `ফলো-আপ · আজ ${fmtNum(fuDueNow)}` : 'ফলো-আপ', count: lists.fu.length },
                    { value: 'ref', label: 'রেফারেল', count: lists.ref.length },
                    { value: 'closed', label: 'বন্ধ', count: lists.closed.length },
                ]}
                value={lvl ? null : tab}
                onChange={setTab}
            />
            {lvl && (
                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                    <Badge tone={LEVEL[lvl].tone}>
                        আজ {LEVEL[lvl].emoji} {LEVEL[lvl].bn} · {fmtNum(list.length)}টা কেস
                    </Badge>
                    <button type="button" onClick={() => setLvl(null)} className="inline-flex min-h-9 items-center gap-1 font-medium text-brand-700">
                        ✕ সব দেখুন
                    </button>
                </div>
            )}
            {!list.length && (
                <EmptyState
                    icon={tab === 'fu' ? HeartPulse : tab === 'rx' ? FileText : Stethoscope}
                    tone={tab === 'open' ? 'brand' : 'slate'}
                    title={tab === 'rx' ? 'অপেক্ষায় কোনো প্রেসক্রিপশন নেই' : tab === 'fu' ? 'আজ কোনো ফলো-আপ নেই' : tab === 'ref' ? 'কাউকে ডাক্তার/হাসপাতালে পাঠানো হয়নি' : 'কোনো কেস নেই'}
                    text={tab === 'rx' ? 'অনলাইন ডাক্তার প্রেসক্রিপশন দিলে এখানে আসবে — এক চাপে বিক্রির পাতায়।' : tab === 'open' ? 'কাউন্টারে রোগী এলে "নতুন রোগী" চাপুন — প্রশ্নগুলো ধাপে ধাপে আসবে।' : undefined}
                    actionLabel={tab === 'open' ? L('নতুন রোগী', 'New patient') : undefined}
                    onAction={() => setCreating({ k: Date.now() })}
                />
            )}
            <div data-tour="care-list" className="grid gap-2 md:grid-cols-2">
                {list.map((c) => (
                    <CaseCard key={c.id} c={c} p={patients.find((x) => x.id === c.patientId)} onOpen={() => openCase(c)} />
                ))}
            </div>
            <p className="mt-4 text-center text-xs text-muted">শুধু এই ফার্মেসির খোলা বা শেয়ার করা কেস দেখায়। রোগীর নিজের AI চেক বা প্রোভাইডারের কেস এখানে আসে না।</p>

            {flow}
            <CaseDrawer
                id={openId}
                onClose={() => setOpenId(null)}
                onBook={(id) => {
                    setOpenId(null);
                    setBookId(id);
                }}
            />
            {bookId && <BookingModal caseId={bookId} onClose={() => (setBookId(null), setOpenId(bookId))} onBooked={(caseId) => (setBookId(null), setOpenId(caseId))} />}
        </div>
    );
}

/**
 * The one counter flow (নতুন রোগী → AI or direct doctor → result / booking → বুক হয়েছে), used by the Care Desk page,
 * ON TOP of the POS (the sale stays), and by ডাক্তার বুকিং. Money for a booking is taken inside the booking screen
 * (ডাক্তার ফি খাতা), so nothing is pushed to the POS cart.
 * noDrawer: no Care Desk drawer (add-on off / booking page) — "drawer" results close the flow instead.
 * onBooked(caseId): parent decides where to go after "বুক হয়েছে" (default: open the case drawer).
 */
export function CareFlow({ initial = null, onClose, onBooked, noDrawer = false }) {
    const [creating, setCreating] = useState(initial || true);
    const [openId, setOpenId] = useState(null);
    const [bookId, setBookId] = useState(null);
    // Close the whole flow once nothing is open any more.
    useEffect(() => {
        if (!creating && !openId && !bookId) onClose();
    }, [creating, openId, bookId]); // eslint-disable-line react-hooks/exhaustive-deps
    const onDone = (id, next) => {
        if (next === 'resume') return setCreating({ draftId: id, k: Date.now() }); // continue the unfinished case on the same screen
        setCreating(false);
        if (next === 'book') setBookId(id);
        else if (next === 'drawer' && !noDrawer) setOpenId(id);
    };
    return (
        <>
            {creating && <NewCase key={creating.k || 'n'} initial={typeof creating === 'object' ? creating : null} onClose={() => setCreating(false)} onDone={onDone} />}
            {!noDrawer && <CaseDrawer id={openId} onClose={() => setOpenId(null)} onBook={(id) => (setOpenId(null), setBookId(id))} />}
            {bookId && (
                <BookingModal
                    caseId={bookId}
                    onClose={() => (setBookId(null), !noDrawer && setOpenId(bookId))}
                    onBooked={(caseId) => {
                        setBookId(null);
                        if (onBooked) onBooked(caseId);
                        else if (!noDrawer) setOpenId(caseId);
                    }}
                />
            )}
        </>
    );
}

function Locked() {
    const st = useStore();
    const { L, sessionToggleAddon } = st;
    const owner = ['owner', 'co_owner'].includes(accessOf(st).role);
    return (
        <div>
            <PageHeader title="রোগী সেবা" en="Care Desk" />
            <Card className="mx-auto max-w-md p-6 text-center">
                <Lock className="mx-auto h-8 w-8 text-slate-300" />
                <div className="mt-2 font-semibold">AI কেয়ার — বাড়তি সুবিধা ({taka(500)}/মাস)</div>
                <p className="mt-1 text-sm text-muted">কাউন্টারে রোগীর সমস্যা শুনে ঠিক প্রশ্ন, বিপদচিহ্ন যাচাই, নিরাপদ OTC প্রস্তাব আর দরকার হলে অনলাইন ডাক্তার — সিদ্ধান্ত ফার্মাসিস্টের।</p>
                {owner ? (
                    <Button className="mt-3" onClick={() => sessionToggleAddon('ai_care', true)}>
                        চালু করুন
                    </Button>
                ) : (
                    <p className="mt-3 text-sm text-amber-800">মালিককে সেটিং → প্ল্যান থেকে “AI কেয়ার” চালু করতে বলুন।</p>
                )}
            </Card>
        </div>
    );
}

/** Care Desk ⚙ "পরামর্শ সেবা ফি" — same fields as Settings → কেয়ার ডেস্ক (pc_careSettings). */
function ServiceFeeSetting({ value, onSave }) {
    const [draft, setDraft] = useState(value);
    return (
        <FormPopover
            title="পরামর্শ সেবা ফি"
            width={320}
            onOpenChange={(o) => o && setDraft(value)}
            trigger={({ ref, props }) => (
                // a setting, not a daily job → icon only; the state shows in the tooltip and inside the popover
                <Button ref={ref} {...props} variant="outline" aria-label={`সেবা ফি সেটিং — ${value.serviceFeeOn ? `৳${value.serviceFee}` : 'বন্ধ'}`} title={`সেবা ফি ${value.serviceFeeOn ? `৳${value.serviceFee}` : 'বন্ধ'}`}>
                    <Settings2 className="h-4 w-4" />
                </Button>
            )}
            onSave={() => onSave({ serviceFeeOn: !!draft.serviceFeeOn, serviceFee: Math.max(0, Number(draft.serviceFee) || 0), serviceFeeWhen: draft.serviceFeeWhen || 'doctor' })}
            footerNote={<p className="text-[11px] text-amber-800">{FEE_NOTE}</p>}
        >
            <ServiceFeeFields value={draft} onChange={setDraft} />
        </FormPopover>
    );
}

/** Patient's own AI case at the counter — case code, or phone + OTP (demo), so the answers come along. */
function SharedCaseLookup({ onOpen }) {
    const st = useStore();
    const { pcOpenSharedCase, notify, patients } = st;
    const [code, setCode] = useState('');
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState(null);
    const [typed, setTyped] = useState('');
    const open = (c, via) => {
        pcOpenSharedCase(c.id, via);
        onOpen(c.id);
    };
    const byCode = () => {
        const c = findSharedCase(st, { code });
        if (!c) return notify('এই কোডে খোলা AI কেস নেই — রোগীর অ্যাপে AI আলাপের ওপরে “দেখান” থেকে কোড দেখে নিন', 'error');
        open(c, `কেস কোড ${c.shareCode || c.id}`);
    };
    const sendOtp = () => {
        const c = findSharedCase(st, { phone });
        if (!c) return notify('এই নম্বরে রোগীর খোলা AI কেস নেই — নম্বরটা আবার দেখুন, বা কোড দিয়ে খুঁজুন', 'error');
        const n = String(1000 + Math.floor(Math.random() * 9000));
        setOtp({ n, c });
        notify(`OTP ${n} রোগীর ফোনে গেছে (ডেমো)`, 'info', { duration: 8000 });
    };
    return (
        <details className="rounded-xl border border-violet-200 bg-violet-50/50 p-3" data-tour="care-shared">
            <summary className="cursor-pointer text-sm font-semibold text-violet-900">রোগীর অ্যাপে AI চেক করা আছে? কেসটা আনুন</summary>
            <div className="mt-3 space-y-3">
                <div className="flex gap-2">
                    <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="কেস কোড (যেমন KN7Q2P)" aria-label="কেস কোড" onKeyDown={(e) => e.key === 'Enter' && byCode()} />
                    <Button variant="outline" onClick={byCode} disabled={code.trim().length < 4}>
                        খুলুন
                    </Button>
                </div>
                <div className="text-center text-[11px] text-muted">অথবা</div>
                {!otp ? (
                    <div className="flex gap-2">
                        <Input inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="রোগীর মোবাইল" aria-label="রোগীর মোবাইল" />
                        <Button variant="outline" onClick={sendOtp} disabled={digits(phone).length < 11}>
                            OTP পাঠান
                        </Button>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <div className="text-xs text-muted">{patients.find((p) => p.id === otp.c.patientId)?.name}-এর ফোনে OTP গেছে — রোগী বলবেন</div>
                        <div className="flex gap-2">
                            <Input inputMode="numeric" value={typed} onChange={(e) => setTyped(digits(e.target.value).slice(0, 4))} placeholder="৪ ঘরের OTP" aria-label="OTP" />
                            <Button disabled={typed !== otp.n} onClick={() => open(otp.c, 'ফোন + OTP')}>
                                যাচাই
                            </Button>
                        </div>
                    </div>
                )}
                <p className="text-[11px] text-muted">রোগীর অনুমতি ছাড়া কেস দেখা যায় না। খুললে আগের উত্তর, AI সারাংশ আর ফলাফল আসে — আবার প্রশ্ন লাগে না।</p>
            </div>
        </details>
    );
}

function CaseCard({ c, p, onOpen }) {
    const { rxToPos } = useStore();
    const navigate = useNavigate();
    const lv = c.status === 'draft' ? { ...LEVEL.green, bar: 'bg-slate-300' } : LEVEL[c.urgency] || LEVEL.green;
    const due = followupDue(c);
    return (
        <div
            role="button"
            tabIndex={0}
            onClick={onOpen}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
            className="relative cursor-pointer overflow-hidden rounded-2xl border border-line bg-white p-3.5 pl-5 text-left hover:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500"
        >
            <span className={cx('absolute inset-y-0 left-0 w-1.5', lv.bar)} />
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <div className="font-medium">
                        {p?.name ?? 'রোগী'} <span className="text-xs text-muted">· {p?.age} বছর</span>
                    </div>
                    <div className="line-clamp-1 text-sm text-slate-600">{c.complaint}</div>
                </div>
                {c.status === 'draft' ? (
                    <Badge tone="amber">⏸ অসমাপ্ত</Badge>
                ) : (
                    <Badge tone={lv.tone}>
                        {lv.emoji} {lv.bn}
                    </Badge>
                )}
            </div>
            {c.followUp?.status === 'answered' && c.followUp.replyText && (
                <div className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900">
                    <MessageSquare className="mr-1 inline h-3.5 w-3.5" />
                    রোগী: “{c.followUp.replyText}”
                </div>
            )}
            {c.status === 'rx_ready' && c.rxId && (
                <Button
                    size="sm"
                    data-tour="care-rx-pos"
                    className="mt-2 min-h-11 w-full"
                    onClick={(e) => {
                        e.stopPropagation();
                        rxToPos(c.rxId);
                        navigate('/pharmacy/pos');
                    }}
                >
                    <ShoppingCart className="h-4 w-4" /> প্রেসক্রিপশন বিক্রির পাতায় নিন
                </Button>
            )}
            <div className="mt-2 flex items-center justify-between text-xs text-muted">
                {/* case id lives in the drawer title; the card keeps only when */}
                <span>{isToday(c.openedAt) ? timeOf(c.openedAt) : shortDate(c.openedAt)}</span>
                <span className={cx('flex items-center gap-1', (c.status === 'rx_ready' || due) && 'font-semibold text-violet-700')}>
                    {due && c.status !== 'rx_ready' ? 'ফলো-আপ আজ' : STATUS[c.status] ?? c.status} <ChevronRight className="h-3.5 w-3.5" />
                </span>
            </div>
        </div>
    );
}

/* ---------------- shared bits ---------------- */

function PatientStrip({ p }) {
    return (
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 font-semibold text-brand-800">{p?.name?.[0] || '?'}</div>
            <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{p?.name}</div>
                <div className="text-xs text-muted">
                    {p?.age} বছর · {p?.sex === 'F' ? 'মহিলা' : 'পুরুষ'}
                    {p?.weight ? ` · ${p.weight} kg` : ''}
                    {p?.phone ? ` · ${p.phone}` : ''}
                </div>
            </div>
            {p?.allergies?.length > 0 && <Badge tone="red">Allergy: {p.allergies.join(', ')}</Badge>}
        </div>
    );
}

/** Information completeness (never an AI confidence score). */
function Completeness({ pct, missing = [] }) {
    return (
        <div>
            <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">তথ্য কতটা পূর্ণ</span>
                <b className="tabular-nums">{pct}%</b>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className={cx('h-full rounded-full', pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500')} style={{ width: `${pct}%` }} />
            </div>
            {missing.length > 0 && <div className="mt-1 text-[11px] text-muted">বাকি: {missing.join(', ')}</div>}
        </div>
    );
}

function AiNote({ text, off }) {
    return (
        <div className="rounded-xl bg-violet-50 p-3 text-xs text-violet-900">
            <div className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold">
                <Sparkles className="h-4 w-4" /> {off ? 'শুধু নিয়ম — AI পাওয়া যায়নি' : 'AI সহায়তা — সিদ্ধান্ত আপনার'}
            </div>
            {text}
            <div className="mt-1 text-[11px] opacity-80">রোগ নির্ণয় নয়। বিপদচিহ্ন নিয়মে আগে যাচাই হয়, AI শুধু সারাংশ লেখে।</div>
        </div>
    );
}

function LevelCard({ urgency, reasons, children }) {
    const lv = LEVEL[urgency] || LEVEL.green;
    return (
        <div data-tour="care-result" className={cx('rounded-2xl p-4 ring-1', lv.card)}>
            <div className="flex items-center gap-2 text-lg font-bold">
                <span className="text-2xl leading-none">{lv.emoji}</span> {lv.long}
            </div>
            <p className="mt-1 text-sm">{WHY[urgency]}</p>
            {reasons?.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-sm">
                    {reasons.map((r) => (
                        <li key={r}>• {r}</li>
                    ))}
                </ul>
            )}
            {children}
        </div>
    );
}

function DangerList({ complaints, p }) {
    return (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-4 w-4" /> রোগীকে জানান — এগুলো হলে সাথে সাথে হাসপাতালে
            </div>
            <ul className="grid gap-0.5 sm:grid-cols-2">
                {dangerSigns(complaints, p).map((x) => (
                    <li key={x}>• {x}</li>
                ))}
            </ul>
        </div>
    );
}

/* ---------------- new case: ১ কে · ২ কী সমস্যা · ৩ ফলাফল ---------------- */

// "সরাসরি ডাক্তার" path: one tap = reason + the doctor's department (the doctor list opens on it).
const DIRECT_REASONS = [
    { key: 'fever', label: 'জ্বর / সর্দি-কাশি', spec: 'Medicine', complaints: ['fever'] },
    { key: 'child', label: 'শিশুর সমস্যা', spec: 'Pediatrics', complaints: [] },
    { key: 'women', label: 'মহিলাদের / গর্ভকালীন', spec: 'Gynecology', complaints: [] },
    { key: 'chronic', label: 'ডায়াবেটিস / প্রেশার', spec: 'Medicine', complaints: [] },
    { key: 'report', label: 'রিপোর্ট দেখানো', spec: 'Medicine', complaints: [] },
    { key: 'other', label: 'অন্য সমস্যা', spec: 'Medicine', complaints: [] },
];
// Asked every time before an online booking — an emergency never goes into an online queue.
const DIRECT_DANGER = ['বুকে ব্যথা / চাপ', 'শ্বাসকষ্ট', 'অজ্ঞান / খিঁচুনি', 'অনেক রক্তপাত'];

/**
 * নতুন রোগী — ONE entry for every patient at the counter (GPT "New Patient Care", without its extra chooser screen):
 *   ১ কে (mobile / walk-in; an unfinished or today's case of this patient → "চালিয়ে যান", never a duplicate)
 *   ২ two big cards on the same screen: "সমস্যা দেখি (AI)" (default) | "সরাসরি ডাক্তার" (no AI, works without the add-on)
 *     AI → one question at a time · "পরে শেষ করব" saves a draft · ৩ ফলাফল → OTC / doctor / emergency
 *     direct → reason + 4 danger chips → booking
 * initial: { patientId, vitalsId } from স্বাস্থ্য মাপা · { draftId } resume · { direct: true } from ডাক্তার বুকিং.
 * onDone(id, 'drawer' | 'book' | 'saved' | 'resume').
 */
export function NewCase({ onClose, onDone, initial }) {
    const st = useStore();
    const { patients, careCases = [], pcAddPatient, upsertCase, notify, session, vitals: vitalRows = [] } = st;
    const aiOn = accessOf(st).addons.includes('ai_care');
    // without the add-on: a few free AI checks a day (lib/allowance.js), then only "সরাসরি ডাক্তার" until tomorrow
    const careAllow = useAllowance('ph:shifa', 'ai:care');
    const aiUsable = aiOn || canRun(careAllow);
    const draft = initial?.draftId ? careCases.find((c) => c.id === initial.draftId) : null;
    // From "স্বাস্থ্য মাপা": patient already known + today's readings travel with the case (no re-typing).
    const fromVitals = initial?.vitalsId ? vitalRows.find((v) => v.id === initial.vitalsId) : null;
    const [step, setStep] = useState(draft || initial?.patientId ? 2 : 1);
    const [pid, setPid] = useState(draft?.patientId || initial?.patientId || null);
    const [walk, setWalk] = useState(null); // { name, age, sex, weight, phone }
    const [path, setPath] = useState(initial?.direct || !aiUsable ? 'direct' : 'ai');
    const [picked, setPicked] = useState(draft?.complaints || []);
    const [text, setText] = useState(draft?.text || '');
    const [a, setA] = useState(draft?.answers || {});
    const [qi, setQi] = useState(0);
    const [listening, setListening] = useState(false);
    const [aiOff, setAiOff] = useState(false);
    const [reason, setReason] = useState(null);
    const [note, setNote] = useState('');
    const [danger, setDanger] = useState([]);

    const patient = pid ? patients.find((p) => p.id === pid) : walk && walk.name && walk.age !== '' ? { ...walk, age: Number(walk.age) || 0, weight: Number(walk.weight) || null, allergies: [] } : null;
    const keys = useMemo(() => [...new Set([...picked, ...detectComplaints(text)])], [picked, text]);
    const qs = patient ? questionsFor(keys, patient, a) : [];
    // Same problem again? Earlier cases of this patient in the last 30 days with an overlapping complaint.
    // 3rd time in 30 days → don't repeat self-care: the level goes up to 🟠 ডাক্তার দেখান (pharmacist can still see why).
    const since = Date.now() - 30 * 864e5;
    const keyOf = (k) => COMPLAINTS.find((x) => x.key === k || x.label === k)?.key || k; // old rows keep labels ("জ্বর")
    const prior = pid
        ? careCases
              .filter((c) => c.patientId === pid && c.id !== draft?.id && c.status !== 'draft' && new Date(c.openedAt).getTime() >= since && (c.complaints || []).some((k) => keys.includes(keyOf(k))))
              .sort((x, y) => String(y.openedAt).localeCompare(String(x.openedAt)))
        : [];
    const repeatHit = prior.length >= 2;
    const triage0 = patient ? triage(a, patient, keys) : null;
    const result =
        triage0 && repeatHit && ['green', 'review'].includes(triage0.urgency)
            ? { ...triage0, urgency: 'yellow', reasons: [...triage0.reasons, `৩০ দিনে ${fmtNum(prior.length + 1)} বার একই সমস্যা — বারবার শুধু ওষুধ নয়, ডাক্তার দেখানো দরকার`] }
            : triage0;
    const comp = patient ? completeness(keys, patient, a) : { pct: 0, missing: [] };
    const redHit = result?.urgency === 'red';
    const cur = qi < qs.length ? qs[qi] : null;
    const canResult = keys.length > 0 && (redHit || a.duration !== undefined || qi >= qs.length);
    const direct = path === 'direct';
    const r0 = DIRECT_REASONS.find((x) => x.key === reason);
    const dangerHit = danger.length > 0;
    // Same patient already has an unfinished / today's open case → continue it instead of starting a second one.
    const openOne = pid ? pharmacyCases(st).find((c) => c.patientId === pid && c.id !== draft?.id && isOpenCase(c) && (c.status === 'draft' || isToday(c.openedAt))) : null;

    const pickPatient = (p) => {
        setPid(p.id);
        setWalk(null);
        setA({ allergy: (p.allergies || []).join(', ') || undefined, chronic: p.chronic?.length ? p.chronic : undefined });
        setStep(2);
    };
    const answer = (k, v, next = true) => {
        setA((x) => ({ ...x, [k]: v }));
        if (next) setTimeout(() => setQi((i) => i + 1), 140);
    };
    const toggleComplaint = (k) => {
        setPicked((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]));
        if (k === 'chest') setA((x) => ({ ...x, chestPain: 'yes' }));
        setQi(0);
    };
    const listen = () => {
        setListening(true);
        setTimeout(() => {
            setListening(false);
            setText((t) => t || 'জ্বর আর গা ব্যথা ২ দিন');
            notify('ভয়েস থেকে লেখা হয়েছে (ডেমো) — মিলিয়ে নিন', 'info');
        }, 1400);
    };
    const patientIdNow = () => pid || pcAddPatient({ name: walk.name, age: Number(walk.age) || 0, sex: walk.sex, weight: Number(walk.weight) || null, phone: walk.phone || '', walkIn: true });

    const save = (next) => {
        const patientId = patientIdNow();
        const r = result; // includes the repeated-complaint step-up
        const status = r.urgency === 'red' ? 'referral' : r.urgency === 'yellow' ? 'awaiting_doctor' : 'pharmacist';
        const spec = suggestSpecialty(patient, keys, a);
        const vitals = Object.fromEntries(
            Object.entries({
                temp: a.temp && a.temp !== 'unmeasured' ? `${a.temp}°F` : '', weight: patient.weight ? `${patient.weight} kg` : '',
                ...(fromVitals ? vitalsForCase(fromVitals) : {}),
            }).filter(([, v]) => v),
        );
        if (path === 'ai') meter('ph:shifa', 'ai:care'); // one AI check (lib/usage.js)
        const id = upsertCase(
            {
                id: draft?.id, patientId, openedBy: OUR, status, urgency: r.urgency, complaint: text.trim() || complaintLabel(keys), complaints: keys, answers: a, text, reasons: r.reasons,
                completeness: comp.pct, missing: comp.missing, specialty: spec.key, vitals, aiOff, notes: '',
                aiSummary: aiSummaryOf({ p: patient, complaints: keys, text, a, result: r, aiOff }), openedByUser: session?.userName,
            },
            draft ? 'অসমাপ্ত কেস শেষ করা হলো' : `কাউন্টারে কেয়ার কেস — ${shopOf(st).name}`,
        );
        upsertCase({ id }, `নিয়মে যাচাই — ${LEVEL[r.urgency].emoji} ${LEVEL[r.urgency].bn} (${r.reasons.join(', ')})${r.urgency === 'red' ? ' — ওষুধ বিক্রি বন্ধ' : ''}`);
        onDone(id, next);
    };
    // "পরে শেষ করব" — patient stepped out / the counter got busy. Answers are kept; the case waits in চলমান as অসমাপ্ত.
    const saveDraft = () => {
        const id = upsertCase(
            { id: draft?.id, patientId: patientIdNow(), openedBy: OUR, status: 'draft', urgency: result?.urgency || 'green', complaint: text.trim() || complaintLabel(keys) || 'অসমাপ্ত', complaints: keys, answers: a, text, openedByUser: session?.userName },
            draft ? undefined : 'কেস শুরু — পরে শেষ করা হবে',
        );
        notify('কেস সেভ হলো — “চলমান” লিস্টে “শেষ করুন” চাপলে এখান থেকেই শুরু হবে', 'success');
        onDone(id, 'saved');
    };
    const saveDirect = () => {
        const why = [r0.label, note.trim()].filter(Boolean).join(' — ');
        const id = upsertCase(
            {
                id: draft?.id, patientId: patientIdNow(), openedBy: OUR, source: 'direct', status: 'awaiting_doctor', urgency: 'yellow', complaint: why, complaints: r0.complaints, answers: {},
                reasons: ['রোগী সরাসরি ডাক্তার দেখাতে চান'], specialty: r0.spec, aiOff: true, notes: note.trim(), openedByUser: session?.userName,
                aiSummary: `রোগী সরাসরি ডাক্তার দেখাতে চেয়েছেন (AI প্রশ্ন হয়নি)। কারণ: ${why}। বিপদচিহ্ন জিজ্ঞেস করা হয়েছে — নেই।`,
            },
            `ডাক্তার বুকিং (সরাসরি) — ${shopOf(st).name}`,
        );
        onDone(id, 'book');
    };

    const steps = ['কে', direct ? 'কেন' : 'কী সমস্যা', direct ? 'ডাক্তার' : 'ফলাফল'];
    const progress = (
        <div className="mb-4" aria-label={`ধাপ ${step}/৩`}>
            <div className="grid grid-cols-3 gap-1.5">
                {steps.map((s, i) => (
                    <div key={s}>
                        <div className={cx('h-1.5 rounded-full', i < step ? 'bg-brand-600' : 'bg-slate-200')} />
                        <div className={cx('mt-1 text-xs', i + 1 === step ? 'font-semibold text-ink' : 'text-muted')}>
                            {['১', '২', '৩'][i]} · {s}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );

    const footer =
        step === 1 ? null : step === 2 && direct ? (
            <div className="grid grid-cols-[auto_1fr] gap-2">
                <Button variant="outline" size="lg" onClick={() => setStep(1)}>
                    পিছনে
                </Button>
                <Button data-tour="care-direct-next" size="lg" disabled={!r0 || dangerHit} onClick={saveDirect}>
                    <Video className="h-5 w-5" /> {r0 ? 'ডাক্তার বাছুন' : 'কেন দেখাবেন — একটা বাছুন'}
                </Button>
            </div>
        ) : step === 2 ? (
            <div className="grid grid-cols-[auto_1fr] gap-2">
                <Button variant="outline" size="lg" onClick={() => setStep(1)}>
                    পিছনে
                </Button>
                <Button data-tour="care-to-result" size="lg" variant={redHit ? 'danger' : 'primary'} disabled={!canResult} onClick={() => setStep(3)}>
                    {redHit ? <ShieldAlert className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />} ফলাফল দেখুন
                </Button>
            </div>
        ) : (
            <div className="grid grid-cols-[auto_1fr] gap-2">
                <Button variant="outline" size="lg" onClick={() => setStep(2)}>
                    পিছনে
                </Button>
                <Button variant="ghost" size="lg" onClick={() => save('drawer')}>
                    শুধু কেস সেভ করুন
                </Button>
            </div>
        );

    const PathCard = ({ value, icon: I, title, sub, locked }) => (
        <button
            type="button"
            aria-pressed={path === value}
            disabled={locked}
            onClick={() => setPath(value)}
            className={cx(
                'flex min-h-16 items-center gap-3 rounded-2xl border p-3 text-left transition',
                path === value ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600' : 'border-line bg-white hover:border-brand-500',
                locked && 'cursor-not-allowed opacity-60',
            )}
        >
            <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', path === value ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600')}>
                {locked ? <Lock className="h-5 w-5" /> : <I className="h-5 w-5" />}
            </span>
            <span className="min-w-0">
                <span className="block font-semibold leading-tight">{title}</span>
                <span className="block text-xs text-muted">{sub}</span>
            </span>
        </button>
    );

    return (
        <Modal
            open
            onClose={onClose}
            title={direct && step > 1 ? 'ডাক্তার বুকিং' : 'নতুন রোগী'}
            subtitle={`ধাপ ${['১', '২', '৩'][step - 1]}/৩ · ${steps[step - 1]}${draft ? ' · অসমাপ্ত কেস' : ''}`}
            footer={footer}
            wide
            dirty={!!text.trim() || picked.length > 0 || !!pid || !!walk || !!reason}
        >
            {progress}

            {step === 1 && (
                <PatientStep
                    onPick={pickPatient}
                    onWalk={(w) => (setWalk(w), setPid(null), setA({}), setStep(2))}
                    shared={aiOn && !initial?.direct ? <SharedCaseLookup onOpen={(id) => onDone(id, 'drawer')} /> : null}
                />
            )}
            {step === 2 && patient && (
                <div className="space-y-4">
                    <PatientStrip p={patient} />
                    {openOne && (
                        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                            <Clock className="h-4 w-4 shrink-0" />
                            <span className="min-w-0 flex-1">
                                {openOne.status === 'draft' ? 'এই রোগীর একটা অসমাপ্ত কেস আছে' : 'আজ এই রোগীর কেস চলছে'} — {openOne.complaint} · {timeOf(openOne.openedAt)}
                            </span>
                            <Button size="sm" onClick={() => onDone(openOne.id, openOne.status === 'draft' ? 'resume' : 'drawer')}>
                                চালিয়ে যান
                            </Button>
                        </div>
                    )}
                    {/* Two roads, one screen: no extra chooser before the patient (GPT idea, one tap less). */}
                    <div data-tour="care-path" className="grid grid-cols-2 gap-2">
                        <PathCard value="ai" icon={Sparkles} title="সমস্যা দেখি" sub={aiOn ? 'AI প্রশ্ন করবে' : careAllow?.left ? `AI প্রশ্ন করবে · ${careAllow.perBn} ফ্রি বাকি ${careAllow.leftBn}/${careAllow.nBn}` : `${careAllow?.titleBn || 'আজকের'} ফ্রি শেষ — ${careAllow?.resetBn || 'কাল'} আবার`} locked={!aiUsable} />
                        <PathCard value="direct" icon={Stethoscope} title="সরাসরি ডাক্তার" sub="AI ছাড়া বুকিং" />
                    </div>

                    {direct ? (
                        <div data-tour="care-direct" className="space-y-4">
                            <div>
                                <div className="mb-2 text-[13px] font-medium text-slate-700">কেন ডাক্তার দেখাবেন? (এক চাপ)</div>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                    {DIRECT_REASONS.map((x) => (
                                        <Chip key={x.key} on={reason === x.key} onClick={() => setReason(x.key)} className="min-h-12 px-2 text-sm">
                                            {x.label}
                                        </Chip>
                                    ))}
                                </div>
                            </div>
                            <Field label="ডাক্তারের জন্য ছোট নোট (ঐচ্ছিক)">
                                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="যেমন: ৫ দিন ধরে কাশি, আগে Napa খেয়েছেন" />
                            </Field>
                            <div className={cx('rounded-xl p-3', dangerHit ? 'bg-rose-50 ring-1 ring-rose-200' : 'bg-slate-50')}>
                                <div className="mb-2 text-[13px] font-medium text-slate-700">রোগীর এখন কি এগুলোর কোনোটা আছে?</div>
                                <div className="grid grid-cols-2 gap-2">
                                    {DIRECT_DANGER.map((x) => (
                                        <Chip key={x} tone="red" on={danger.includes(x)} onClick={() => setDanger((d) => (d.includes(x) ? d.filter((y) => y !== x) : [...d, x]))} className="min-h-11 px-2 text-sm">
                                            {x}
                                        </Chip>
                                    ))}
                                </div>
                                {dangerHit ? (
                                    <div className="mt-3 space-y-2">
                                        <div className="flex items-start gap-2 text-sm font-semibold text-rose-800">
                                            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" /> জরুরি — অনলাইন ডাক্তার নয়। এখনই হাসপাতালে পাঠান।
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            <a href="tel:999" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-rose-600 font-semibold text-white">
                                                <Phone className="h-5 w-5" /> ৯৯৯
                                            </a>
                                            <a href="tel:16263" className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-rose-700 ring-1 ring-rose-300">
                                                <Phone className="h-5 w-5" /> ১৬২৬৩
                                            </a>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="mt-2 text-[11px] text-muted">কোনোটা না থাকলে কিছু চাপবেন না — সোজা “ডাক্তার বাছুন”।</p>
                                )}
                            </div>
                            <PatientHistory patientId={patient.id} compact />
                        </div>
                    ) : (
                        <>
                            {/* Came before? Last cases, prescriptions, BP/sugar, purchases — before asking anything. */}
                            <PatientHistory patientId={patient.id} compact />
                            <div data-tour="care-complaints">
                                <div className="mb-2 text-[13px] font-medium text-slate-700">কী সমস্যা? (একাধিক বাছতে পারেন)</div>
                                <div className="flex flex-wrap gap-2">
                                    {COMPLAINTS.map((c) => (
                                        <Chip key={c.key} on={keys.includes(c.key)} tone={c.key === 'chest' ? 'red' : undefined} onClick={() => toggleComplaint(c.key)} className="min-h-11 px-3.5 text-sm">
                                            {c.label}
                                        </Chip>
                                    ))}
                                </div>
                                <div className="mt-2 flex gap-2">
                                    <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="রোগীর ভাষায় লিখুন — যেমন: জ্বর আর গা ব্যথা ২ দিন" aria-label="রোগীর সমস্যা" />
                                    <Button variant={listening ? 'danger' : 'outline'} size="icon" onClick={listen} aria-label="ভয়েস ইনপুট (ডেমো)" className="shrink-0">
                                        <Mic className={cx('h-5 w-5', listening && 'animate-pulse')} />
                                    </Button>
                                </div>
                                {listening && <div className="mt-1 text-xs text-rose-600">শুনছি… (ডেমো)</div>}
                            </div>

                            {prior.length > 0 && (
                                <div data-tour="care-repeat" className={cx('flex items-start gap-2 rounded-xl p-3 text-sm ring-1', repeatHit ? 'bg-orange-50 text-orange-900 ring-orange-200' : 'bg-amber-50 text-amber-900 ring-amber-200')}>
                                    <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span>
                                        <b>আগেও এই সমস্যায় এসেছেন:</b> {prior.slice(0, 3).map((c) => `${shortDate(c.openedAt)} — ${c.complaint}`).join(' · ')}
                                        <span className="mt-0.5 block text-xs">{repeatHit ? `৩০ দিনে এটা ${fmtNum(prior.length + 1)} বার — ফলাফলে “🟠 ডাক্তার দেখান” আসবে। বারবার একই ওষুধে না সারলে কারণ খোঁজা দরকার।` : 'আগের ওষুধে কাজ হয়েছিল কিনা জিজ্ঞেস করুন।'}</span>
                                    </span>
                                </div>
                            )}

                            {aiOff ? (
                                <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                                    <ClipboardList className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span className="flex-1">AI পাওয়া যাচ্ছে না — গাইডেড প্রশ্নে চালিয়ে যান। নিয়ম একই থাকে, শুধু সারাংশ AI লিখবে না।</span>
                                    <button className="font-semibold underline" onClick={() => setAiOff(false)}>
                                        AI চালু
                                    </button>
                                </div>
                            ) : (
                                <div className="flex items-start gap-2 rounded-xl bg-violet-50 p-3 text-xs text-violet-900">
                                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
                                    <span className="flex-1">AI সহায়তা — সিদ্ধান্ত আপনার। প্রশ্নগুলো সমস্যা অনুযায়ী বদলায়; বিপদচিহ্ন নিয়মে আগে যাচাই হয়।</span>
                                    <button className="shrink-0 underline opacity-70" onClick={() => setAiOff(true)}>
                                        AI বন্ধ (ডেমো)
                                    </button>
                                </div>
                            )}

                            {keys.length > 0 && (
                                <div data-tour="care-question" className="space-y-3">
                                    <div className="flex items-center justify-between text-xs text-muted">
                                        <span>
                                            প্রশ্ন {Math.min(qi + 1, qs.length)}/{qs.length}
                                        </span>
                                        <Completeness pct={comp.pct} />
                                    </div>
                                    {redHit && (
                                        <div className="flex items-start gap-2 rounded-xl bg-rose-600 p-3 text-sm font-semibold text-white">
                                            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                                            বিপদচিহ্ন পাওয়া গেছে ({result.red.join(', ')}) — আর প্রশ্ন লাগবে না। “ফলাফল দেখুন” চাপুন।
                                        </div>
                                    )}
                                    {cur && !redHit ? (
                                        <QuestionCard q={cur} value={a[cur.key]} onAnswer={answer} onSkip={() => setQi((i) => i + 1)} onBack={qi > 0 ? () => setQi((i) => i - 1) : null} />
                                    ) : (
                                        !redHit && (
                                            <Card className="p-4 text-center text-sm">
                                                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
                                                <div className="mt-1 font-medium">সব প্রশ্ন শেষ — “ফলাফল দেখুন”</div>
                                                <button className="mt-1 text-xs text-brand-700 underline" onClick={() => setQi(0)}>
                                                    উত্তর বদলান
                                                </button>
                                            </Card>
                                        )
                                    )}
                                    {Object.keys(a).length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {qs
                                                .filter((q) => a[q.key] !== undefined && q.type !== 'chronic')
                                                .map((q) => (
                                                    <button key={q.key} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px]" onClick={() => setQi(qs.indexOf(q))}>
                                                        {q.short}: {fmtAnswer(q, a[q.key])}
                                                    </button>
                                                ))}
                                        </div>
                                    )}
                                    {!redHit && (
                                        <button type="button" data-tour="care-draft" onClick={saveDraft} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-slate-600 hover:bg-slate-50">
                                            <Clock className="h-4 w-4" /> পরে শেষ করব — উত্তরগুলো সেভ থাকবে
                                        </button>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}

            {step === 3 && patient && result && (
                <div className="space-y-3">
                    <PatientStrip p={patient} />
                    <LevelCard urgency={result.urgency} reasons={result.reasons}>
                        <div className="mt-3 rounded-xl bg-white/70 p-2.5">
                            <Completeness pct={comp.pct} missing={comp.missing} />
                        </div>
                    </LevelCard>
                    <div>
                        <div className="mb-2 text-[13px] font-semibold text-slate-700">যা করবেন</div>
                        <div className="grid gap-2 sm:grid-cols-2">
                            {result.urgency === 'red' ? (
                                <Button data-tour="care-next" size="lg" variant="danger" className="sm:col-span-2" onClick={() => save('drawer')}>
                                    <Ambulance className="h-5 w-5" /> জরুরি — হাসপাতালে পাঠান (৯৯৯)
                                </Button>
                            ) : result.urgency === 'yellow' ? (
                                <>
                                    <Button data-tour="care-next" size="lg" onClick={() => save('book')}>
                                        <Video className="h-5 w-5" /> ডাক্তার দেখান
                                    </Button>
                                    <Button size="lg" variant="outline" onClick={() => save('drawer')}>
                                        <Clock className="h-5 w-5" /> পরে বুক করব — কেস রাখুন
                                    </Button>
                                </>
                            ) : (
                                <>
                                    <Button data-tour="care-next" size="lg" onClick={() => save('drawer')}>
                                        <ShieldCheck className="h-5 w-5" /> OTC বাছুন
                                    </Button>
                                    <Button size="lg" variant="outline" onClick={() => save('book')}>
                                        <Video className="h-5 w-5" /> তবুও ডাক্তার দেখাতে চান
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>
                    <DangerList complaints={keys} p={patient} />
                    <AiNote text={aiSummaryOf({ p: patient, complaints: keys, text, a, result, aiOff })} off={aiOff} />
                </div>
            )}
        </Modal>
    );
}

/**
 * "কে" step — find the patient by mobile, or take a walk-in in 4 fields. Shared by নতুন সমস্যা (AI) and ডাক্তার বুকিং,
 * so the counter learns one screen. onPick(existing patient) · onWalk({ name, age, sex, weight, phone }).
 */
export function PatientStep({ onPick, onWalk, shared = null }) {
    const { patients } = useStore();
    const [phone, setPhone] = useState('');
    const [walk, setWalk] = useState(null);
    const matches = digits(phone).length >= 4 ? patients.filter((p) => digits(p.phone).includes(digits(phone))).slice(0, 6) : [];
    const recent = patients.filter((p) => p.walkIn).slice(-3).reverse();
    return (
        <div data-tour="care-step1" className="space-y-4">
            <Field label="রোগীর মোবাইল দিয়ে খুঁজুন">
                <div className="flex h-12 items-center gap-2 rounded-xl border border-line bg-white px-3">
                    <Search className="h-4 w-4 text-slate-400" />
                    <input className="h-full w-full bg-transparent text-base outline-none" inputMode="tel" placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
            </Field>
            <div className="space-y-2">
                {(matches.length ? matches : recent).map((p) => (
                    <button key={p.id} onClick={() => onPick(p)} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-line bg-white p-3 text-left hover:border-brand-500">
                        <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-50 font-semibold text-brand-800">{p.name[0]}</div>
                        <div className="min-w-0 flex-1">
                            <div className="font-medium">
                                {p.name} {p.relation && <span className="text-xs text-muted">({p.relation})</span>}
                            </div>
                            <div className="text-xs text-muted">
                                {p.age} বছর · {p.sex === 'F' ? 'মহিলা' : 'পুরুষ'} · {p.phone}
                            </div>
                        </div>
                        {p.allergies?.length > 0 && <Badge tone="red">Allergy</Badge>}
                    </button>
                ))}
                {!matches.length && digits(phone).length >= 11 && <div className="text-sm text-muted">এই নম্বরে রোগী নেই — নতুন রোগী হিসেবে নিন</div>}
                {!matches.length && digits(phone).length < 4 && recent.length > 0 && <div className="text-[11px] text-muted">সাম্প্রতিক রোগী — অথবা নিচে নতুন রোগী</div>}
            </div>
            {shared}
            {!walk ? (
                <Button data-tour="care-walkin" variant="outline" size="lg" className="w-full" onClick={() => setWalk({ name: '', age: '', sex: 'M', weight: '', phone: digits(phone).length >= 11 ? phone : '' })}>
                    <UserPlus className="h-5 w-5" /> নতুন রোগী (Walk-in)
                </Button>
            ) : (
                <Card data-tour="care-walkin" className="space-y-3 p-3">
                    <div className="text-sm font-semibold">নতুন রোগী</div>
                    <Field label="নাম">
                        <Input value={walk.name} onChange={(e) => setWalk({ ...walk, name: e.target.value })} placeholder="রোগীর নাম" />
                    </Field>
                    <Field label="বয়স (বছর)">
                        <div className="grid grid-cols-[1fr_auto] gap-2">
                            <QtyStepper value={Number(walk.age) || 0} min={0} onChange={(v) => setWalk({ ...walk, age: String(v) })} />
                            <div className="flex gap-1">
                                {[4, 30, 65].map((n) => (
                                    <button key={n} type="button" className="h-12 rounded-xl px-3 text-sm ring-1 ring-line" onClick={() => setWalk({ ...walk, age: String(n) })}>
                                        {n}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                        <Field label="লিঙ্গ">
                            <div className="grid grid-cols-2 gap-1.5">
                                <Chip on={walk.sex === 'M'} onClick={() => setWalk({ ...walk, sex: 'M' })} className="min-h-11 px-2 text-sm">
                                    পুরুষ
                                </Chip>
                                <Chip on={walk.sex === 'F'} onClick={() => setWalk({ ...walk, sex: 'F' })} className="min-h-11 px-2 text-sm">
                                    মহিলা
                                </Chip>
                            </div>
                        </Field>
                        <Field label="ওজন (kg)">
                            <Input inputMode="decimal" value={walk.weight} onChange={(e) => setWalk({ ...walk, weight: e.target.value })} placeholder="ঐচ্ছিক" />
                        </Field>
                    </div>
                    <Field label="মোবাইল (SMS যাবে)">
                        <Input inputMode="tel" value={walk.phone} onChange={(e) => setWalk({ ...walk, phone: e.target.value })} placeholder="01XXXXXXXXX" />
                    </Field>
                    <Button size="lg" className="w-full" disabled={!walk.name.trim() || walk.age === ''} onClick={() => onWalk(walk)}>
                        এগিয়ে যান
                    </Button>
                </Card>
            )}
        </div>
    );
}

/* ---------------- case detail (DetailDrawer) ---------------- */

function CaseDrawer({ id, onClose, onBook }) {
    const { careCases, patients, doctors, appointments } = useStore();
    const [more, setMore] = useState(false);
    const c = id ? careCases.find((x) => x.id === id) : null;
    if (!c) return null;
    const p = patients.find((x) => x.id === c.patientId) || {};
    const appt = [...appointments].reverse().find((x) => x.caseId === c.id && x.bookedBy === OUR) || appointments.find((x) => x.caseId === c.id);
    const doc = appt && doctors.find((d) => d.id === appt.doctorId);
    const complaints = c.complaints || detectComplaints(c.complaint);
    const panel = {
        ai: <SharedAiPanel c={c} />,
        pharmacist: <OtcPanel c={c} p={p} onEscalate={() => onBook(c.id)} />,
        otc_pending: <OtcPendingPanel c={c} />,
        awaiting_doctor: <DoctorNeededPanel c={c} p={p} onBook={() => onBook(c.id)} />,
        payment_pending: <PaymentPendingPanel c={c} p={p} appt={appt} doc={doc} />,
        doctor: <WaitingDoctorPanel c={c} appt={appt} doc={doc} />,
        rx_ready: <RxReadyPanel c={c} />,
        follow_up: <FollowupPanel c={c} p={p} onBook={() => onBook(c.id)} />,
        referral: <RedPanel c={c} p={p} />,
        referred: <RedPanel c={c} p={p} done />,
    }[c.status];

    return (
        <DetailDrawer
            open
            onClose={onClose}
            title={`${c.id} · ${p.name ?? ''}`}
            subtitle={`${p.age ?? ''} বছর · ${whenText(c.openedAt)}`}
            wide
            badges={[
                { tone: LEVEL[c.urgency]?.tone, label: `${LEVEL[c.urgency]?.emoji} ${LEVEL[c.urgency]?.bn}` },
                { label: STATUS[c.status] ?? c.status },
                ...(c.openedBy === 'patient-ai' ? [{ tone: 'violet', label: 'রোগীর অ্যাপ থেকে' }] : []),
            ]}
        >
            <div className="space-y-4">
                <PatientStrip p={p} />
                <LevelCard urgency={c.urgency} reasons={c.reasons} />

                {panel}
                {c.status === 'follow_up' || !panel ? null : followupDue(c) && <FollowupPanel c={c} p={p} onBook={() => onBook(c.id)} />}
                {/* safety stays open: what to tell the patient */}
                {!['referral', 'referred', 'closed'].includes(c.status) && <DangerList complaints={complaints} p={p} />}
                {/* AI help on THIS case — its answers and the patient's history go along, nothing typed again (ai-agent.md §১০.৩) */}
                <button type="button" onClick={() => (onClose(), openAi({ topic: 'health', patientId: c.patientId, caseId: c.id }))} className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-violet-700 hover:text-violet-900">
                    <Sparkles className="h-4 w-4" /> এই কেস নিয়ে AI-কে জিজ্ঞেস করুন
                </button>

                {appt && doc && (
                    <Card className="flex items-center gap-3 p-3">
                        {appt.mode === 'audio' ? <Headphones className="h-5 w-5 text-brand-700" /> : appt.mode === 'review' ? <FileText className="h-5 w-5 text-brand-700" /> : <Video className="h-5 w-5 text-brand-700" />}
                        <div className="min-w-0 flex-1 text-sm">
                            <div className="font-medium">{doc.name}</div>
                            <div className="text-xs text-muted">
                                {appt.id} · {whenText(appt.at)} · {taka(appt.fee)} · {appt.paid ? (appt.paidBy === 'pharmacy' ? 'ফার্মেসি দিয়েছে' : 'পেইড') : 'ফি বাকি'}
                            </div>
                        </div>
                        <Badge tone={appt.paid ? 'green' : 'amber'}>{appt.status === 'done' ? 'শেষ' : appt.paid ? 'নিশ্চিত' : 'ফি বাকি'}</Badge>
                    </Card>
                )}

                {/* the record behind the decision — one tap away (progressive-detail.md) */}
                <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 text-left hover:bg-slate-50">
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold">কেসের বিস্তারিত</span>
                        <span className="block truncate text-xs text-muted">সমস্যা, চলমান ওষুধ, মাপ{c.aiSummary ? ', AI সারাংশ' : ''}, টাইমলাইন ({fmtNum((c.timeline || []).length)})</span>
                    </span>
                    <ChevronDown className={cx('h-5 w-5 shrink-0 text-slate-400 transition', more && 'rotate-180')} />
                </button>
                {more && (
                <>
                {c.completeness != null && (
                    <div className="rounded-xl bg-slate-50 p-2.5">
                        <Completeness pct={c.completeness} missing={c.missing} />
                    </div>
                )}
                <div className="space-y-2 text-sm">
                    <div>
                        <span className="text-muted">সমস্যা:</span> {c.complaint}
                    </div>
                    {c.answers?.meds && (
                        <div>
                            <span className="text-muted">চলমান ওষুধ:</span> {c.answers.meds}
                        </div>
                    )}
                    {c.vitals && Object.keys(c.vitals).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {Object.entries(c.vitals).map(([k, v]) => (
                                <Badge key={k}>
                                    {k}: {v}
                                </Badge>
                            ))}
                        </div>
                    )}
                </div>
                {c.aiSummary && <AiNote text={c.aiSummary} off={c.aiOff} />}

                <div>
                    <div className="mb-2 text-[15px] font-semibold">টাইমলাইন</div>
                    <ol className="relative space-y-3 border-l-2 border-slate-200 pl-4">
                        {(c.timeline || []).map((t, i) => (
                            <li key={i} className="relative text-sm">
                                <span className="absolute -left-[22px] top-1 h-3 w-3 rounded-full border-2 border-white bg-brand-600" />
                                <div>{t.text}</div>
                                <div className="text-xs text-muted">{whenText(t.at)}</div>
                            </li>
                        ))}
                    </ol>
                </div>
                </>
                )}
            </div>
        </DetailDrawer>
    );
}

/** A patient shared their own AI check with this pharmacy — open it at the counter (answers come along). */
function SharedAiPanel({ c }) {
    const { pcOpenSharedCase } = useStore();
    return (
        <Card className="border-violet-200 p-4">
            <div className="flex items-center gap-2 font-semibold text-violet-800">
                <Smartphone className="h-5 w-5" /> রোগী নিজের অ্যাপ থেকে AI কেস শেয়ার করেছেন
            </div>
            <p className="mt-1 text-sm text-muted">উত্তরগুলো আগেই আছে — আবার জিজ্ঞেস করতে হবে না। রোগী কাউন্টারে এলে খুলুন।</p>
            <Button size="lg" className="mt-3 w-full" onClick={() => pcOpenSharedCase(c.id, 'রোগী শেয়ার করেছেন')}>
                কাউন্টারে কেস খুলুন
            </Button>
        </Card>
    );
}

/* ---------------- 🟢 / 🟡 OTC ---------------- */

const FU_OPTIONS = [
    { value: 0, label: 'দরকার নেই' },
    { value: 24, label: '২৪ ঘণ্টা' },
    { value: 48, label: '৪৮ ঘণ্টা' },
    { value: 72, label: '৩ দিন' },
];

function OtcPanel({ c, p, onEscalate }) {
    const { medicines, stockOf, sendToPos, upsertCase, notify, pc_careSettings = {}, session, pcWaiveCareFee } = useStore();
    const navigate = useNavigate();
    const [openOos, oosSheet] = useOutOfStock();
    const options = useMemo(() => suggestOtc(c, p, medicines), [c, p, medicines]);
    // What the AI/rules pre-ticked — kept so a change by the pharmacist can be noticed (and a reason asked once).
    const [suggested] = useState(() => Object.fromEntries(options.map(({ med: m }, i) => [m.id, { on: i < 2 && stockOf(m.id) > 0, qty: m.id === 1 ? 1 : m.id === 13 ? 4 : 1, unit: m.id === 13 ? 'Sachet' : m.sell.includes('Strip') ? 'Strip' : m.sell[0] }])));
    const [pick, setPick] = useState(suggested);
    const [why, setWhy] = useState('');
    const [verified, setVerified] = useState(false);
    const [fu, setFu] = useState(48);
    const [asked, setAsked] = useState('');
    const isReview = c.urgency === 'review';
    const a = c.answers || {};
    const chosen = options.filter(({ med }) => pick[med.id]?.on).map((x) => x.med);
    const rxOnly = medicines.filter((m) => m.rx);
    const askedMed = medicines.find((m) => m.id === Number(asked));
    // Child's weight for syrup dose math: from the case answers or the profile; typed here if neither has it.
    const [kg, setKg] = useState(() => a.weight || p.weight || '');
    const kid = { ...p, weight: Number(kg) || null };
    const slipLines = chosen.map((m) => ({ name: m.brand, qty: pick[m.id].qty, unit: pick[m.id].unit, counsel: counselFor(m, kid) }));
    // Pharmacist changed the suggestion (ticked/unticked, qty or unit)? → one-tap reason, saved on the case (GPT "override audit").
    const changed = options.some(({ med: m }) => {
        const x = pick[m.id] || {};
        const s0 = suggested[m.id] || {};
        return !!x.on !== !!s0.on || (x.on && (x.qty !== s0.qty || x.unit !== s0.unit));
    });

    // Safety checks shown, not hidden: allergy, age, pregnancy, duplicate active ingredient.
    const allergyList = [...new Set([...String(a.allergy || '').split(','), ...(p.allergies || [])].map((x) => x.trim()).filter(Boolean))];
    const checks = [
        { ok: true, text: `অ্যালার্জি (${allergyList.join(', ') || 'নেই'}) মিলিয়ে বাদ দেওয়া হয়েছে` },
        { ok: true, text: p.age < 12 ? 'শিশু — সিরাপ/শিশুর ডোজ বাছাই করা হয়েছে' : 'বড়দের ডোজ' },
        { ok: true, text: 'শুধু প্রেসক্রিপশন ছাড়া বিক্রি করা যায় এমন (OTC) ওষুধ — এন্টিবায়োটিক/স্টেরয়েড নয়' },
        ...(a.pregnant === 'yes' || a.pregnant === 'unknown' ? [{ ok: false, text: 'গর্ভাবস্থা — শুধু Paracetamol-জাতীয় নিরাপদ ওষুধ, ডোজ নিশ্চিত করুন' }] : []),
        ...chosen.filter((m) => String(a.meds || '').toLowerCase().includes(m.generic.toLowerCase().split(' ')[0])).map((m) => ({ ok: false, text: `${m.brand}: রোগী আগেই ${m.generic} খাচ্ছেন — একই ওষুধ দুবার` })),
    ];

    const printSlip = () => {
        upsertCase({ id: c.id }, `পরামর্শপত্র প্রিন্ট — ${chosen.map((m) => m.brand).join(', ') || 'শুধু পরামর্শ'}`);
        setTimeout(() => window.print(), 50);
    };
    const feeAmt = careFeeFor(pc_careSettings, 'case');
    const toPos = () => {
        const fee = careFeeService(pc_careSettings, 'case', c);
        const aiLines = options.filter(({ med }) => suggested[med.id]?.on).map(({ med }) => ({ medicineId: med.id, unit: suggested[med.id].unit, qty: suggested[med.id].qty }));
        upsertCase(
            {
                id: c.id, status: 'otc_pending', outcome: 'otc', otcLines: chosen.map((m) => ({ medicineId: m.id, unit: pick[m.id].unit, qty: pick[m.id].qty })), ...(fu ? { followUp: { hours: fu, status: 'planned' } } : {}),
                aiCheck: { accepted: !changed, ...(changed ? { reason: why, aiLines, by: session?.userName, at: new Date().toISOString() } : {}) },
            },
            `OTC — ${chosen.map((m) => `${m.brand} ${pick[m.id].qty} ${pick[m.id].unit}`).join(', ')} (ফার্মাসিস্টের সিদ্ধান্ত${isReview ? ', যাচাই করে' : ''}${changed ? `; AI প্রস্তাব বদলানো — ${why}` : ''}) · POS-এ পাঠানো`,
        );
        sendToPos(
            chosen.map((m) => ({ medicineId: m.id, unit: pick[m.id].unit, qty: pick[m.id].qty })),
            { caseId: c.id, customerName: p.name, title: `কেয়ার কেস ${c.id} — OTC (${session?.userName || 'ফার্মাসিস্ট'}-এর সিদ্ধান্ত)`, services: fee },
        );
        notify(fu ? `POS-এ গেছে · বিক্রির পর ${fu} ঘণ্টায় ফলো-আপ SMS` : 'OTC POS-এ গেছে');
        navigate('/pharmacy/pos');
    };

    return (
        <Card data-tour="care-otc" className={cx('p-4', isReview ? 'border-amber-200' : 'border-emerald-200')}>
            {oosSheet}
            <div className={cx('flex items-center gap-2 font-semibold', isReview ? 'text-amber-800' : 'text-emerald-800')}>
                <ShieldCheck className="h-5 w-5" /> {isReview ? 'ফার্মাসিস্ট যাচাই করে দিন' : 'OTC প্রস্তাব — দেবেন কি না আপনার সিদ্ধান্ত'}
            </div>
            <p className="mt-1 text-xs text-muted">প্রস্তাবের ক্রম: দরকার → জেনেরিক → নিরাপত্তা → স্টক। কখনো “স্টকে আছে বলে” নয়। টিক তুলে বা বদলে দিন।</p>

            <div className="mt-3 space-y-2">
                {options.map(({ med: m, why }) => {
                    const s = pick[m.id] || { on: false, qty: 1, unit: m.sell[0] };
                    const have = stockOf(m.id);
                    return (
                        <div key={m.id} className={cx('rounded-xl border p-3', s.on ? 'border-emerald-400 bg-emerald-50/50' : 'border-line')}>
                            <label className="flex items-center gap-3">
                                <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={s.on} disabled={!have} onChange={(e) => setPick({ ...pick, [m.id]: { ...s, on: e.target.checked } })} />
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">
                                        {m.brand} <span className="text-xs font-normal text-muted">· {m.generic}</span>
                                    </div>
                                    <div className="text-xs text-muted">
                                        {why} · {have ? `স্টক ${packText(have, m.pack)} · ${m.rack}` : 'স্টকে নেই'}
                                    </div>
                                </div>
                                {!have && (
                                    <Button size="sm" variant="amber" onClick={(e) => (e.preventDefault(), openOos({ med: m, customer: p.name, phone: p.phone }))}>
                                        খুঁজুন
                                    </Button>
                                )}
                            </label>
                            {s.on && (
                                <>
                                    <div className="mt-2 grid grid-cols-2 gap-2">
                                        <QtyStepper value={s.qty} onChange={(v) => setPick({ ...pick, [m.id]: { ...s, qty: v } })} />
                                        <Select value={s.unit} onChange={(e) => setPick({ ...pick, [m.id]: { ...s, unit: e.target.value } })} className="h-12">
                                            {m.sell.map((u) => (
                                                <option key={u}>{u}</option>
                                            ))}
                                        </Select>
                                    </div>
                                    {p.age < 12 && childSyrupDose(m, 1) && (
                                        <label className="mt-2 flex items-center gap-2 text-sm">
                                            <span className="shrink-0">শিশুর ওজন</span>
                                            <input type="number" inputMode="decimal" min="1" max="60" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="কেজি" className="h-10 w-20 rounded-lg border border-line px-2 text-center" />
                                            <span className="text-xs text-muted">কেজি — ডোজ নিজে হিসাব হবে</span>
                                        </label>
                                    )}
                                    {counselFor(m, kid) && <div className="mt-2 rounded-lg bg-white p-2 text-xs text-slate-700 ring-1 ring-line">📋 {counselFor(m, kid)}</div>}
                                </>
                            )}
                        </div>
                    );
                })}
            </div>

            <div className="mt-3 rounded-xl border border-line p-3">
                <div className="mb-1.5 text-xs font-semibold text-slate-700">নিরাপত্তা যাচাই</div>
                <ul className="space-y-1 text-xs">
                    {checks.map((x) => (
                        <li key={x.text} className={x.ok ? 'text-emerald-700' : 'text-amber-800'}>
                            {x.ok ? '✓' : '⚠'} {x.text}
                        </li>
                    ))}
                </ul>
            </div>

            <details className="mt-3 rounded-xl border border-line p-3">
                <summary className="cursor-pointer text-sm font-medium">রোগী এন্টিবায়োটিক / প্রেসক্রিপশনের ওষুধ চাইছেন?</summary>
                <Select className="mt-2" value={asked} onChange={(e) => setAsked(e.target.value)}>
                    <option value="">ওষুধ বাছুন</option>
                    {rxOnly.map((m) => (
                        <option key={m.id} value={m.id}>
                            {m.brand} ({m.generic})
                        </option>
                    ))}
                </Select>
                {askedMed && (
                    <div className="mt-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-900">
                        <div className="flex items-center gap-1.5 font-semibold">
                            <ShieldAlert className="h-4 w-4" /> Antibiotic Guard
                        </div>
                        <p className="mt-1 text-xs">{askedMed.brand} ডাক্তারের প্রেসক্রিপশন ছাড়া দেওয়া যাবে না। ভুল ব্যবহারে এন্টিবায়োটিক কাজ করা বন্ধ করে (AMR)।</p>
                        <div className="mt-2 grid grid-cols-2 gap-2">
                            <Button size="sm" variant="outline" onClick={() => navigate('/pharmacy/prescriptions')}>
                                প্রেসক্রিপশন আছে
                            </Button>
                            <Button size="sm" onClick={onEscalate}>
                                <Video className="h-4 w-4" /> ডাক্তার দেখান
                            </Button>
                        </div>
                    </div>
                )}
            </details>

            <div className="mt-3">
                <div className="mb-1.5 text-[13px] font-medium text-slate-700">ফলো-আপ SMS (বিক্রির পর)</div>
                <div className="grid grid-cols-4 gap-1.5">
                    {FU_OPTIONS.map((o) => (
                        <Chip key={o.value} on={fu === o.value} onClick={() => setFu(o.value)} className="min-h-11 px-1 text-xs">
                            {o.label}
                        </Chip>
                    ))}
                </div>
            </div>

            {chosen.length > 0 && (
                <div className="mt-3">
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">পরামর্শপত্র (প্রিন্টের আগে দেখে নিন)</div>
                    <div className="max-h-72 overflow-y-auto rounded-xl bg-slate-100 p-2">
                        <AdviceSlip c={c} p={p} lines={slipLines} followHours={fu} pharmacist={session?.userName} />
                    </div>
                </div>
            )}
            {isReview && chosen.length > 0 && (
                <label className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                    <input type="checkbox" className="h-5 w-5 accent-amber-600" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
                    আমি (ফার্মাসিস্ট) ডোজ ও অন্য ওষুধের সাথে মিল যাচাই করেছি
                </label>
            )}
            {changed && chosen.length > 0 && (
                <div data-tour="care-otc-why" className="mt-3 rounded-xl bg-violet-50 p-3 ring-1 ring-violet-200">
                    <div className="text-sm font-medium text-violet-900">AI-র প্রস্তাব বদলেছেন — কেন? (এক চাপ, মালিকের রিপোর্টে যাবে)</div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5">
                        {OVERRIDE_WHY.map((x) => (
                            <Chip key={x} on={why === x} onClick={() => setWhy(x)} className="min-h-11 px-2 text-xs">
                                {x}
                            </Chip>
                        ))}
                    </div>
                </div>
            )}
            <CareFeeLine className="mt-3" amount={feeAmt} waived={c.careFee?.waived} reason={c.careFee?.reason} onWaive={(w) => pcWaiveCareFee(c.id, w, feeAmt)} />
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button data-tour="care-otc-pos" size="lg" disabled={!chosen.length || (isReview && !verified) || (changed && !why)} onClick={toPos}>
                    <ShoppingCart className="h-5 w-5" /> ঠিক আছে — POS-এ পাঠান ({chosen.length})
                </Button>
                <Button size="lg" variant="outline" disabled={!chosen.length} onClick={printSlip}>
                    <Printer className="h-5 w-5" /> পরামর্শপত্র প্রিন্ট করুন
                </Button>
                <Button size="lg" variant="ghost" className="sm:col-span-2" onClick={onEscalate}>
                    <Video className="h-5 w-5" /> ডাক্তারে পাঠান
                </Button>
            </div>
        </Card>
    );
}

function OtcPendingPanel({ c }) {
    const { sendToPos, patients } = useStore();
    const navigate = useNavigate();
    const p = patients.find((x) => x.id === c.patientId);
    return (
        <Card className="border-sky-200 p-4">
            <div className="flex items-center gap-2 font-semibold text-sky-800">
                <ShoppingCart className="h-5 w-5" /> POS-এ পাঠানো — বিক্রি বাকি
            </div>
            <p className="mt-1 text-sm text-muted">বিক্রি হলে কেসে ইনভয়েস নম্বর বসবে{c.followUp?.hours ? `, আর ${c.followUp.hours} ঘণ্টা পর ফলো-আপ SMS যাবে` : ''}।</p>
            <Button
                size="lg"
                className="mt-3 w-full"
                onClick={() => {
                    sendToPos(c.otcLines || [], { caseId: c.id, customerName: p?.name, title: `Care Case ${c.id} — OTC` });
                    navigate('/pharmacy/pos');
                }}
            >
                POS খুলুন
            </Button>
        </Card>
    );
}

/* ---------------- 🟠 doctor ---------------- */

function DoctorNeededPanel({ c, p, onBook }) {
    const spec = c.specialty ? { key: c.specialty, bn: SPECIALTY_BN[c.specialty] || c.specialty } : suggestSpecialty(p, c.complaints || [], c.answers || {});
    const tb = (c.reasons || []).some((r) => /TB|যক্ষ্মা/.test(r));
    return (
        <Card className="border-orange-200 p-4">
            <div className="flex items-center gap-2 font-semibold text-orange-800">
                <Stethoscope className="h-5 w-5" /> ডাক্তার দেখানো দরকার
            </div>
            <p className="mt-1 text-sm">
                AI যে বিভাগ বলছে: <Badge tone="violet">{spec.bn}</Badge> <span className="text-xs text-muted">(নির্দিষ্ট “সেরা ডাক্তার” নয়)</span>
            </p>
            {tb && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">কফ পরীক্ষা (GeneXpert) সরকারি DOTS কর্নারে ফ্রি — রোগীকে জানান। কাশির সিরাপ/এন্টিবায়োটিক কাউন্টারে নয়।</p>}
            <p className="mt-2 text-xs text-muted">রোগীর তথ্য, উত্তর আর AI সারাংশ নিজে থেকেই ডাক্তারের কাছে যাবে — আবার লিখতে হবে না।</p>
            <Button data-tour="care-book-open" size="lg" className="mt-3 w-full" onClick={onBook}>
                <Video className="h-5 w-5" /> অনলাইনে ডাক্তার দেখান
            </Button>
        </Card>
    );
}

function PaymentPendingPanel({ c, p, appt, doc }) {
    const st = useStore();
    const { pcMarkApptPaid, pcSimulateBkashPay, pcDoctorFee, sales_sendSms, notify, session } = st;
    if (!appt) return null;
    // Patient came back to pay at the counter → straight into the ডাক্তার ফি খাতা (not the POS, not medicine sales).
    const took = (method) => {
        pcMarkApptPaid(appt.id, method === 'cash' ? 'নগদ (কাউন্টার)' : 'bKash/নগদ (দোকান)');
        pcDoctorFee({ apptId: appt.id, caseId: c.id, doctorId: appt.doctorId, patientId: c.patientId, docFee: appt.fee, fee: appt.fee, careFee: 0, method, settle: 'prepay', by: session?.userName });
        notify(`৳${appt.fee} নেওয়া হয়েছে — ডাক্তার ফি খাতায় উঠেছে`, 'success');
    };
    return (
        <Card className="border-amber-200 p-4">
            <div className="flex items-center gap-2 font-semibold text-amber-800">
                <Clock className="h-5 w-5" /> ভিজিট ফি বাকি — {taka(appt.fee)}
            </div>
            <p className="mt-1 text-sm text-muted">টাকা না দিলে কনসাল্টেশন শুরু হবে না। ডাক্তার: {doc?.name}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <Button size="lg" onClick={() => took('cash')}>
                    <Wallet className="h-5 w-5" /> ক্যাশ নিলাম
                </Button>
                <Button size="lg" variant="outline" onClick={() => took('bkash')}>
                    <Smartphone className="h-5 w-5" /> bKash/নগদ নিলাম
                </Button>
                <Button
                    size="lg"
                    variant="ghost"
                    className="col-span-2"
                    onClick={() => {
                        if (p.phone) sales_sendSms({ to: p.name, phone: p.phone, kind: 'care_pay', ref: appt.id, text: `${shopOf(st).name}: ${doc?.name}-এর ভিজিট ফি ৳${appt.fee} bKash-এ দিন — care.app/pay/${appt.id}` }, { silent: true });
                        notify(`bKash পে-লিংক SMS গেছে ${p.phone || ''} (ডেমো — একটু পরে টাকা আসবে)`, 'info');
                        pcSimulateBkashPay(appt.id);
                    }}
                >
                    রোগী এখানে নেই — bKash লিংক আবার পাঠান
                </Button>
            </div>
        </Card>
    );
}

function WaitingDoctorPanel({ c, appt, doc }) {
    const st = useStore();
    const [change, setChange] = useState(null);
    const rules = appt ? changeRules(st, appt) : null;
    return (
        <Card className="border-sky-200 p-4">
            {change && <ChangeBooking apptId={appt.id} start={change} onClose={() => setChange(null)} />}
            <div className="flex items-center gap-2 font-semibold text-sky-800">
                <Video className="h-5 w-5" /> ডাক্তারের কাছে
            </div>
            {appt && (
                <p className="mt-1 text-sm">
                    {doc?.name} · {whenText(appt.at)} · {appt.mode === 'review' ? 'কেস রিভিউ (লিখিত উত্তর)' : appt.mode === 'audio' ? 'শুধু অডিও' : appt.mode === 'chamber' ? 'চেম্বার' : 'ভিডিও'}
                    {appt.join && appt.mode !== 'review' && ` · ${appt.join === 'sms' ? 'রোগীর ফোনে লিংক' : 'এই দোকানের ডিভাইসে'}`}
                </p>
            )}
            <p className="mt-2 text-xs text-muted">ডাক্তার Rx দিলে এখানে “Rx এসেছে” আসবে আর নোটিফিকেশন যাবে{c.consent?.rxShare ? ' (রোগী রাজি — Rx সরাসরি এই ফার্মেসিতে আসবে)' : ' (রোগী শুধু নিজের ফোনে Rx চেয়েছেন — Rx কোড নিয়ে আসবেন)'}।</p>
            {appt && appt.join !== 'sms' && appt.mode !== 'chamber' && (
                <Link to={`/room/${appt.id}?as=pharmacy`} className="mt-3 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-700 text-sm font-medium text-white">
                    <Video className="h-4 w-4" /> {appt.mode === 'review' ? 'মেসেজ' : 'কল ও মেসেজ'} — ডাক্তার কিছু জানতে চাইলে এখানে
                </Link>
            )}
            {rules?.canCancel && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                    <Button size="sm" variant="outline" className="min-h-10" disabled={!rules.canMove} onClick={() => setChange('move')}>
                        <Clock className="h-4 w-4" /> সময় বদল
                    </Button>
                    <Button size="sm" variant="ghost" className="min-h-10 text-rose-700" onClick={() => setChange('cancel')}>
                        বাতিল
                    </Button>
                </div>
            )}
            <Link to="/doctor/queue" className="mt-2 inline-block text-xs text-brand-700 underline">
                ডেমো: ডাক্তার পোর্টালে দেখুন →
            </Link>
        </Card>
    );
}

function RxReadyPanel({ c }) {
    const { prescriptions, doctors, medicines, stockOf, rxToPos } = useStore();
    const navigate = useNavigate();
    const rx = prescriptions.find((r) => r.id === c.rxId);
    if (!rx) return null;
    const doc = doctors.find((d) => d.id === rx.doctorId);
    return (
        <Card className="border-violet-300 bg-violet-50/40 p-4">
            <div className="flex items-center gap-2 font-semibold text-violet-800">
                <FileText className="h-5 w-5" /> Rx এসেছে — {doc?.name}
            </div>
            <div className="mt-1 text-xs text-muted">
                Rx {rx.code} · {whenText(rx.issuedAt)} · রোগীর সম্মতিতে (বুকিংয়ের সময় নেওয়া)
                {rx.assistedByName ? ` · Assisted by ${rx.assistedByName}` : ''}
            </div>
            <ul className="mt-2 space-y-1 text-sm">
                {rx.items.map((i) => {
                    const m = medicines.find((x) => x.id === i.medicineId);
                    return (
                        <li key={i.medicineId} className="flex justify-between gap-2">
                            <span>
                                {i.name || m?.brand} — {i.qty} {i.unit}
                            </span>
                            <span className={cx('text-xs', m && stockOf(m.id) > 0 ? 'text-emerald-700' : 'text-rose-600')}>{m && stockOf(m.id) > 0 ? 'স্টকে আছে' : 'স্টকে নেই'}</span>
                        </li>
                    );
                })}
            </ul>
            {rx.advice && <p className="mt-2 text-xs text-slate-600">উপদেশ: {rx.advice}</p>}
            <Button
                data-tour="care-rx-pos"
                size="lg"
                className="mt-3 w-full"
                onClick={() => {
                    rxToPos(rx.id);
                    navigate('/pharmacy/pos');
                }}
            >
                <ShoppingCart className="h-5 w-5" /> Rx লোড করুন POS-এ
            </Button>
        </Card>
    );
}

/* ---------------- follow-up ---------------- */

function FollowupPanel({ c, p, onBook }) {
    const { pcFollowupReply, pcFollowupDueNow, pcCaseToDoctor } = useStore();
    const f = c.followUp;
    if (!f) return null;
    const due = followupDue(c);
    const needDoctor = f.status === 'answered' && ['same', 'worse'].includes(f.reply);
    return (
        <Card data-tour="care-fu" className="border-violet-200 p-4">
            <div className="flex items-center gap-2 font-semibold text-violet-800">
                <HeartPulse className="h-5 w-5" /> ফলো-আপ — {f.hours} ঘণ্টা
            </div>
            <p className="mt-1 text-xs text-muted">
                {due ? `আজ ${timeOf(f.due)} — SMS ${f.sms === 'queued' ? 'লাইনে আছে' : 'গেছে'} ${p.phone ? `(${p.phone})` : ''}` : `${whenText(f.due)} SMS যাবে (লাইনে আছে)`}
            </p>
            {f.status === 'answered' && f.replyText && (
                <div className={cx('mt-2 rounded-xl p-3 text-sm', f.reply === 'worse' ? 'bg-rose-50 text-rose-900' : 'bg-amber-50 text-amber-900')}>
                    <MessageSquare className="mr-1 inline h-4 w-4" /> রোগীর উত্তর: <b>{f.replyText}</b>
                    <div className="mt-1 text-xs">{f.reply === 'worse' ? 'খারাপ লাগছে — ডাক্তার দেখান।' : 'উন্নতি হয়নি — নিয়ম অনুযায়ী ডাক্তার দেখানোর পরামর্শ। নতুন ওষুধ AI প্রস্তাব করে না।'}</div>
                </div>
            )}
            {needDoctor ? (
                <Button
                    data-tour="care-fu-doctor"
                    size="lg"
                    className="mt-3 w-full"
                    onClick={() => {
                        pcCaseToDoctor(c.id, `ফলো-আপে “${f.replyText}”`);
                        onBook();
                    }}
                >
                    <Video className="h-5 w-5" /> ডাক্তার দেখান
                </Button>
            ) : f.status === 'scheduled' && due ? (
                <div className="mt-3">
                    <div className="mb-1.5 text-xs text-muted">রোগীর উত্তর (ডেমো — আসল অ্যাপে SMS-এর উত্তর থেকে আসবে)</div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <Chip onClick={() => pcFollowupReply(c.id, 'good')} className="text-sm">
                            ভালো
                        </Chip>
                        <Chip onClick={() => pcFollowupReply(c.id, 'same')} className="text-sm">
                            একই
                        </Chip>
                        <Chip onClick={() => pcFollowupReply(c.id, 'worse')} className="text-sm">
                            খারাপ
                        </Chip>
                        <Chip tone="red" onClick={() => pcFollowupReply(c.id, 'danger')} className="text-sm">
                            নতুন বিপদ
                        </Chip>
                    </div>
                </div>
            ) : f.status === 'scheduled' ? (
                <Button size="sm" variant="outline" className="mt-3" onClick={() => pcFollowupDueNow(c.id)}>
                    ডেমো: এখনই SMS পাঠান
                </Button>
            ) : null}
        </Card>
    );
}

/* ---------------- 🔴 urgent ---------------- */

function RedPanel({ c, p, done }) {
    const { pc_hospitals = [], upsertCase } = useStore();
    const [h, setH] = useState(0);
    const hospital = pc_hospitals[h];
    const print = () => {
        upsertCase({ id: c.id }, `রেফারেল স্লিপ প্রিন্ট — ${hospital?.name || 'নিকটস্থ হাসপাতাল'}`);
        setTimeout(() => window.print(), 50);
    };
    const refer = async () => {
        const ok = await confirmAsk({ title: 'রেফার হয়েছে বলে কেস বন্ধ করবেন?', body: `${p.name} — ${hospital?.name || 'হাসপাতাল'}। কোনো ওষুধ বিক্রি হয়নি।`, confirmText: 'হ্যাঁ, রেফার হয়েছে' });
        if (ok) upsertCase({ id: c.id, status: 'referred', outcome: 'referred', referredTo: hospital?.name }, `জরুরি রেফার — ${hospital?.name || 'হাসপাতাল'}। কোনো ওষুধ দেওয়া হয়নি।`);
    };
    return (
        <Card data-tour="care-red" className="border-rose-300 bg-rose-50 p-4">
            <div className="flex items-center gap-2 text-lg font-bold text-rose-800">
                <ShieldAlert className="h-6 w-6" /> {done ? 'রেফার করা হয়েছে' : 'জরুরি — এখনই হাসপাতালে'}
            </div>
            <p className="mt-1 text-sm font-medium text-rose-900">কাউন্টারে কোনো ওষুধ দেবেন না। অনলাইন ডাক্তারও নয় — জরুরি বিভাগ।</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
                <a href="tel:999" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-rose-600 font-semibold text-white">
                    <Phone className="h-5 w-5" /> 999 কল
                </a>
                <a href="tel:16263" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-rose-700 ring-1 ring-rose-300">
                    <Ambulance className="h-5 w-5" /> 16263
                </a>
            </div>
            <div className="mt-3 text-[13px] font-semibold text-rose-900">কাছের জরুরি বিভাগ</div>
            <div className="mt-1 space-y-2">
                {pc_hospitals.map((x, i) => (
                    <div key={x.name} className={cx('flex items-center gap-3 rounded-xl bg-white p-3 ring-1', i === h ? 'ring-rose-400' : 'ring-transparent')}>
                        <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setH(i)} aria-pressed={i === h}>
                            <Hospital className="h-5 w-5 shrink-0 text-rose-600" />
                            <div className="min-w-0 flex-1 text-sm">
                                <PlaceName place={x} mainClassName="font-medium" />
                                <div className="text-xs text-muted">
                                    <AreaName area={x} /> · {fmtKm(x.km)} · {x.er}
                                </div>
                            </div>
                        </button>
                        <a href={`tel:${x.phone}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-700" aria-label={`${x.name} কল`}>
                            <Phone className="h-4 w-4" />
                        </a>
                    </div>
                ))}
            </div>
            <div className="mt-3 max-h-72 overflow-y-auto rounded-xl bg-white/60 p-2">
                <ReferralSlip c={c} p={p} hospital={hospital} />
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button size="lg" variant="outline" onClick={print}>
                    <Printer className="h-5 w-5" /> রেফারেল স্লিপ প্রিন্ট করুন
                </Button>
                {!done && (
                    <Button size="lg" variant="danger" onClick={refer}>
                        রেফার করা হয়েছে
                    </Button>
                )}
            </div>
        </Card>
    );
}

/* ---------------- online doctor booking (Modal) ---------------- */


export function BookingModal({ caseId, onClose, onBooked }) {
    const st = useStore();
    const { careCases, patients, doctors, appointments = [], pc_doctorLinks = [], doc_connections = [], doc_bookSpecialist, bookAppointment, upsertCase, pcSimulateBkashPay, pcWaiveCareFee, pcDoctorFee, sales_sendSms, notify, session, pc_careSettings = {} } = st;
    const c = careCases.find((x) => x.id === caseId);
    const p = patients.find((x) => x.id === c?.patientId) || {};
    const spec0 = c?.specialty || suggestSpecialty(p, c?.complaints || [], c?.answers || {}).key;
    const direct = c?.source === 'direct'; // ডাক্তার বুকিং without AI questions
    const [specKey, setSpecKey] = useState(spec0);
    const preferred = new Set(doc_connections.filter((x) => x.pharmacyId === OUR && x.preferred).map((x) => x.doctorId));
    const connected = new Set(pc_doctorLinks.filter((l) => l.status === 'connected').map((l) => l.doctorId));
    const rank = (d) => (preferred.has(d.id) ? 0 : connected.has(d.id) ? 1 : 2);
    const byRank = (a, b) => rank(a) - rank(b) || Number(b.availableNow) - Number(a.availableNow);
    const inSpec = (d) => d.specialty === specKey || (specKey === 'Medicine' && d.specialty === 'General Physician');
    const pool = doctors.filter((d) => d.type !== 'provider' && d.verified);
    const main = pool.filter(inSpec).sort(byRank);
    const other = pool.filter((d) => !inSpec(d)).sort(byRank);
    const [step, setStep] = useState(1);
    const [docId, setDocId] = useState(main[0]?.id || other[0]?.id);
    const d = doctors.find((x) => x.id === docId);
    const chamber = d?.chambers.find((ch) => ch.pharmacyId === OUR);
    // A doctor who does not see patients online (doctor.onlineOff / no online chamber) → chamber only, never ৳0 video.
    const modes = [...(d && onlineChamber(d) ? ['video', 'audio', 'review'] : []), ...(chamber ? ['chamber'] : [])];
    const [mode, setMode] = useState('video');
    const m = modes.includes(mode) ? mode : modes[0] || 'video';
    const [join, setJoin] = useState('shop');
    const [rxTo, setRxTo] = useState('both');
    // How the counter takes the money from the patient: cash (default) | bkash (shop's merchant) | free (shop pays) | later (patient's bKash link).
    const [take, setTake] = useState('cash');
    const [done, setDone] = useState(null); // after confirm: the "বুক হয়েছে" screen ({ apId, collect, take })
    const [moreOpts, setMoreOpts] = useState(false); // join + Rx consent folded into one line (defaults fit 9 of 10 bookings)
    // কখন? — from the doctor's own chamber settings (lib/booking.js): our chamber for "আমাদের চেম্বারে", else the Online chamber.
    const pickCh = m === 'chamber' ? chamber : onlineChamber(d) || d?.chambers?.[0];
    const [w, setPick, days, nowOk] = useWhen(d, pickCh, st.appointments);
    if (!c) return null;
    const listed = m === 'chamber' ? (chamber ? chamberFee(d, chamber) : d?.fees?.chamber ?? 0) : m === 'review' ? d?.fees?.review ?? 0 : d?.fees?.video ?? 0;
    // Agreement in force with this doctor → partner rate (the discount goes to the patient's price).
    const pf = partnerFee(st, { doctorId: d?.id, bookerId: OUR, mode: m, fee: listed });
    const fee = pf.fee;
    const rateOf = (doc, k) => partnerFee(st, { doctorId: doc.id, bookerId: OUR, mode: k });
    // Real life: the pharmacy books → the patient pays the pharmacy → the pharmacy pays the doctor. No "who pays" question.
    // How the doctor gets paid is decided by the agreement made once in ডাক্তার নেটওয়ার্ক, never asked at the counter:
    //   chamber (doctor sits in our shop) → doctor's cash, handed over at day end
    //   account (agreement, within limit, nothing overdue) → on the statement, settled per cycle
    //   otherwise → prepay now from the shop's bKash / Nagad merchant (platform holds it until the consult; no-show = refund)
    //   later (patient not at the counter) → patient pays the platform by bKash link; not the shop's money.
    const terms = d ? bookingTerms(st, { doctorId: d.id, bookerType: 'pharmacy', bookerId: OUR, fee }) : { mode: 'prepay', reason: '' };
    const later = take === 'later';
    const free = take === 'free';
    const settle = m === 'chamber' ? 'chamber' : later ? 'patient' : terms.mode === 'account' ? 'account' : 'prepay';
    const feeAmt = careFeeFor(pc_careSettings, 'doctor');
    const feeWaived = !!c.careFee?.waived;
    const careTake = !free && !later && !feeWaived ? feeAmt : 0;
    const collect = free || later ? 0 : fee + careTake; // what the counter takes from the patient now
    // ONE platform fee per booking (Admin → ফি ও প্ল্যান): Free doctor → the doctor's commission; Pro doctor → the pharmacy's fee
    // (Starter after its monthly free bookings; Pro/Enterprise never).
    const bf = bookingFeeFor(st, { doctorId: d?.id, bookerType: 'pharmacy', bookerId: OUR, fee });
    // Written review has no time; everything else uses the picked / pre-selected time.
    const when = m === 'review' ? (d ? slotIso(d) : null) : w?.iso || null;
    const tag = (x) => (preferred.has(x.id) ? <Badge tone="brand">পছন্দের</Badge> : connected.has(x.id) ? <Badge tone="brand">কানেক্টেড</Badge> : null);

    const confirm = () => {
        // Two counters on the same time: the second one is told and gets the next free time — nothing to redo.
        if (m !== 'review' && !stillFree(d, pickCh, st.appointments, w)) {
            notify('এই সময়টা এইমাত্র বুক হয়ে গেছে — পরের খালি সময় বাছা হলো, দেখে নিন', 'error');
            setPick(null);
            setStep(2);
            return;
        }
        const paidNow = !later; // shop took the money (or gives it free) → the booking is paid; doctor side per `settle`
        const joinBn = m === 'review' || m === 'chamber' ? '' : join === 'sms' ? ' (রোগীর ফোনে লিংক)' : ' (এই দোকানের ডিভাইসে)';
        const takeBn = { cash: `রোগী ক্যাশে দিলেন ৳${collect}`, bkash: `রোগী bKash/নগদে দিলেন ৳${collect}`, free: 'ফ্রি — দোকান দিল', later: 'রোগীকে bKash লিংক' }[take];
        const settleBn = { account: 'ডাক্তারকে: চুক্তিতে বাকি', prepay: 'ডাক্তারকে: এখনই (ফার্মেসির bKash)', chamber: 'ডাক্তারকে: দিনশেষে চেম্বারের হিসাবে', patient: 'ডাক্তার পাবেন প্ল্যাটফর্ম থেকে' }[settle];
        const caseExtra = { consent: { rxShare: rxTo === 'both', at: new Date().toISOString(), by: 'রোগী (কাউন্টারে মৌখিক সম্মতি, ফার্মাসিস্ট লিখেছেন)' }, specialty: specKey };
        const log = `${d.name} বুক — ${MODE[m].label}${joinBn} · ${whenTextBn(when)} · ৳${fee} · ${takeBn} · ${settleBn}${rxTo === 'both' ? ' · Rx এই ফার্মেসিতে আসবে (রোগী রাজি)' : ''}`;
        let apId;
        if (m === 'chamber') {
            apId = bookAppointment({ doctorId: d.id, patientId: c.patientId, mode: 'chamber', chamberId: chamber.id, at: when, fee, paid: paidNow, paidBy: later ? 'patient' : 'pharmacy', caseId: c.id, bookedBy: OUR, status: 'waiting', bookingFee: bf, settle: 'chamber' });
            upsertCase({ id: c.id, ...caseExtra, bookedBy: OUR, doctorId: d.id, status: paidNow ? 'doctor' : 'payment_pending' }, log);
        } else {
            apId = doc_bookSpecialist({
                doctorId: d.id, patientId: c.patientId, caseId: c.id, mode: m, when, fee, paidBy: later ? 'patient' : 'pharmacy',
                method: settle === 'account' ? 'বাকি (হিসাবে)' : later ? 'bKash' : 'bKash (ফার্মেসি)',
                from: OUR, bookedBy: OUR, join: m === 'review' ? undefined : join, paid: paidNow, caseStatus: paidNow ? 'doctor' : 'payment_pending', caseExtra, log,
                bookerType: later ? 'patient' : 'pharmacy', bookerId: later ? c.patientId : OUR, settle: later ? undefined : settle, bookingFee: bf,
            });
        }
        // ডাক্তার ফি খাতা — separate from medicine sales; Day close counts the cash in the drawer as the doctor's money.
        if (!later) pcDoctorFee({ apptId: apId, caseId: c.id, doctorId: d.id, patientId: c.patientId, docFee: fee, fee: free ? 0 : fee, careFee: careTake, method: take, settle, by: session?.userName });
        // One SMS = booking proof + receipt (+ join link). Patients keep SMS; nobody keeps a paper slip.
        if (p.phone) {
            const link = m !== 'review' && m !== 'chamber' && join === 'sms' ? ` লিংক: care.app/v/${apId}` : '';
            const paid = later ? ` ভিজিট ফি ৳${fee} bKash-এ দিন — care.app/pay/${apId}` : collect ? ` ৳${collect} পেয়েছি।` : '';
            sales_sendSms({ to: p.name, phone: p.phone, kind: later ? 'care_pay' : 'care_link', ref: apId, text: `${shopOf(st).name}: ${d.name} — ${MODE[m].label} ${whenTextBn(when)} বুক হয়েছে।${paid}${link}` }, { silent: true });
        }
        if (later) {
            notify(`bKash পে-লিংক SMS গেছে ${p.phone || ''} — টাকা এলেই ডাক্তার শুরু করবেন (ডেমো)`, 'info');
            pcSimulateBkashPay(apId);
        } else notify(collect ? `বুক হয়েছে — ৳${collect} ${take === 'cash' ? 'ক্যাশ' : 'bKash/নগদ'} ডাক্তার ফি খাতায় উঠেছে` : 'বুক হয়েছে — ফ্রি (দোকান দিল)', 'success');
        setDone({ apId, collect, take });
    };

    // "বুক হয়েছে" — the counter sees exactly what to tell the patient (GPT step 5 "Booking Confirmed").
    if (done) {
        const appt = (st.appointments || []).find((x) => x.id === done.apId);
        const finish = () => onBooked(c.id, { apptId: done.apId, doctorName: d.name, patientName: p.name });
        const at = whenTextBn(appt?.at || when); // the booked time, not a recomputed slot
        const tell =
            m === 'chamber'
                ? `${at}-এ আমাদের চেম্বারে আসবেন${appt?.serial ? ` — সিরিয়াল ${fmtNum(appt.serial)}` : ''}।`
                : m === 'review'
                  ? 'ডাক্তার লিখে উত্তর দেবেন — প্রেসক্রিপশন এলে আমরা SMS দেব, তখন ওষুধ নিতে আসবেন।'
                  : join === 'sms'
                    ? `${at}-এ আপনার ফোনে লিংক আসবে — চাপলেই ডাক্তার দেখবেন।`
                    : `${at}-এ এই দোকানে আসবেন — আমাদের ফোনে ডাক্তার দেখবেন।`;
        const moneyLine = done.take === 'later' ? `bKash লিংক গেছে — ৳${fmtNum(fee)} দিলে বুকিং পাকা` : done.take === 'free' ? 'ফ্রি — ডাক্তারের টাকা দোকান দিল' : `৳${fmtNum(done.collect)} ${done.take === 'cash' ? 'ক্যাশ' : 'bKash/নগদ'} নেওয়া হয়েছে — ডাক্তার ফি খাতায়`;
        const Tick = ({ children }) => (
            <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{children}</span>
            </li>
        );
        return (
            <Modal
                open
                onClose={finish}
                title="বুক হয়েছে"
                subtitle={`${p.name} · ${done.apId}`}
                footer={
                    <Button data-tour="care-book-done" size="lg" className="w-full" onClick={finish}>
                        ঠিক আছে
                    </Button>
                }
            >
                <div className="space-y-4">
                    <div className="text-center">
                        <div className="anim-success mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100">
                            <CheckCircle2 className="h-9 w-9 text-emerald-600" />
                        </div>
                        <div className="mt-2 text-lg font-semibold">{d.name}</div>
                        <div className="text-sm text-muted">
                            {MODE[m].label}
                            {m !== 'review' ? ` · ${at}` : ''}
                            {appt?.serial ? ` · সিরিয়াল ${fmtNum(appt.serial)}` : ''}
                        </div>
                    </div>
                    <div className="rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-200">
                        <div className="text-xs font-semibold text-brand-800">রোগীকে বলুন</div>
                        <p className="mt-1 text-base font-medium text-ink">“{tell}”</p>
                    </div>
                    <ul className="space-y-2 text-sm">
                        <Tick>{moneyLine}</Tick>
                        {p.phone ? <Tick>SMS গেছে {p.phone} — বুকিং আর টাকার রসিদ</Tick> : <li className="text-xs text-amber-800">রোগীর মোবাইল নেই — সময়টা কাগজে লিখে দিন।</li>}
                        <Tick>ডাক্তারের কাছে রোগীর তথ্য আর সারাংশ গেছে</Tick>
                        <Tick>প্রেসক্রিপশন এলে “Rx এসেছে” দেখাবে — এক চাপে বিক্রির পাতায়</Tick>
                    </ul>
                </div>
            </Modal>
        );
    }

    const footer =
        step === 1 ? (
            <Button size="lg" className="w-full" disabled={!d} onClick={() => setStep(2)}>
                {d ? `${d.name} — পরের ধাপ` : 'ডাক্তার বাছুন'}
            </Button>
        ) : step === 2 ? (
            <div className="grid grid-cols-[auto_1fr] gap-2">
                <Button variant="outline" size="lg" onClick={() => setStep(1)}>
                    পিছনে
                </Button>
                <Button size="lg" disabled={!when} onClick={() => setStep(3)}>
                    {when ? 'পরের ধাপ — টাকা' : 'দিন ও সময় বাছুন'}
                </Button>
            </div>
        ) : (
            <div className="grid grid-cols-[auto_1fr] gap-2">
                <Button variant="outline" size="lg" onClick={() => setStep(2)}>
                    পিছনে
                </Button>
                <Button data-tour="care-book-confirm" size="lg" onClick={confirm}>
                    <CheckCircle2 className="h-5 w-5" />{' '}
                    {later ? 'লিংক পাঠান — বুক করুন' : free ? 'ফ্রি — বুক করুন' : `${taka(collect)} ${take === 'cash' ? 'ক্যাশ' : 'bKash'} নিলাম — বুক করুন`}
                </Button>
            </div>
        );

    const DocRow = ({ x }) => (
        <button onClick={() => (setDocId(x.id), setPick(null))} aria-pressed={docId === x.id} className={cx('flex w-full items-center gap-3 rounded-xl border p-3 text-left', docId === x.id ? 'border-brand-500 bg-brand-50/50 ring-1 ring-brand-500' : 'border-line bg-white')}>
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-50 text-sky-700">
                <Stethoscope className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1 font-medium">
                    {x.name} {x.verified && <BadgeCheck className="h-4 w-4 text-sky-600" />}
                </div>
                <div className="truncate text-xs text-muted">
                    {specialtyName(x.specialty)} · {x.degrees}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                    {tag(x)}
                    {x.availableNow ? (
                        <Badge tone="green">এখন পাওয়া যাবে</Badge>
                    ) : (
                        <Badge>
                            {/* Real next free time from the booking engine (same as the patient app), not a typed label. */}
                            <Clock className="h-3 w-3" /> {(() => { const n = firstOnline(x, appointments) || firstChamber(x, appointments); return n ? `খালি: ${whenText(n.iso)}${n.ch && !onlineChamber(x) ? ' · চেম্বারে' : ''}` : 'সামনে খালি নেই'; })()}
                        </Badge>
                    )}
                </div>
            </div>
            {onlineChamber(x) ? (
                <div className="text-right">
                    {rateOf(x, 'video').partnerRate && <s className="block text-[11px] text-muted tabular-nums">{taka(x.fees?.video)}</s>}
                    <div className="font-semibold tabular-nums">{taka(rateOf(x, 'video').fee)}</div>
                    <div className="text-[10px] text-muted">{rateOf(x, 'video').partnerRate ? 'পার্টনার রেট' : 'ভিডিও ফি'}</div>
                </div>
            ) : (
                <div className="text-right">
                    <div className="font-semibold tabular-nums">{taka(x.fees?.chamber || 0)}</div>
                    <div className="text-[10px] text-muted">শুধু চেম্বারে</div>
                </div>
            )}
        </button>
    );

    return (
        <Modal open onClose={onClose} title="ডাক্তার দেখান" subtitle={`${p.name} · ধাপ ${['১', '২', '৩'][step - 1]}/৩ · ${['ডাক্তার', 'কখন ও কীভাবে', 'টাকা'][step - 1]}`} footer={footer} wide>
            <div data-tour="care-book" className="space-y-4">
                {step === 1 && (
                    <>
                        <div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900">
                            <Sparkles className="mr-1 inline h-4 w-4" /> {direct ? 'রোগীর কারণ অনুযায়ী বিভাগ' : 'AI যে বিভাগ বলছে'}: <b>{SPECIALTY_BN[spec0] || spec0}</b> — বিভাগ বলে, “সেরা ডাক্তার” নয়। ক্রম: পছন্দের → কানেক্টেড → অন্যরা।
                        </div>
                        {/* 9 of 10 bookings: the ranked doctor, the earliest time, cash — so the whole booking is ONE tap here.
                            Changing doctor / time / money is still the normal "পরের ধাপ" path below. */}
                        {d && when && (
                            <div data-tour="care-book-quick" className="rounded-2xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
                                <div className="text-xs font-semibold text-emerald-800">সবচেয়ে সহজ — এক চাপে বুক</div>
                                <div className="mt-1 text-sm">
                                    <b>{d.name}</b> · {MODE[m].label}
                                    {m !== 'review' ? ` · ${whenText(when)}` : ''}
                                    {m === 'video' || m === 'audio' ? ' · এই দোকানের ফোনে' : ''}
                                </div>
                                <Button size="lg" className="mt-2 w-full" onClick={confirm}>
                                    <CheckCircle2 className="h-5 w-5" /> {collect ? `${taka(collect)} ক্যাশ নিলাম — বুক করুন` : 'বুক করুন'}
                                </Button>
                                <p className="mt-1 text-[11px] text-emerald-900/80">ডাক্তার, সময় বা টাকার ধরন বদলাতে নিচে অন্য ডাক্তার বাছুন বা “পরের ধাপ” চাপুন।</p>
                            </div>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                            {/* Departments that have a doctor on the app (+ the AI's one) — same route table as the patient app. */}
                            {SPECIALTY_ROUTES.map((r) => r.key).filter((k) => k === spec0 || pool.some((d) => inSpecialty(d, k))).map((k) => (
                                <Chip key={k} on={specKey === k} onClick={() => setSpecKey(k)} className="min-h-10 px-3 text-sm">
                                    {specialtyName(k)} {k === spec0 && !direct ? '· AI' : ''}
                                </Chip>
                            ))}
                        </div>
                        <div className="space-y-2">
                            {main.map((x) => (
                                <DocRow key={x.id} x={x} />
                            ))}
                            {!main.length && <p className="text-sm text-muted">এই বিভাগে এখন কেউ নেই — নিচের ডাক্তার দেখুন।</p>}
                        </div>
                        {other.length > 0 && (
                            <details className="rounded-xl border border-line p-3" open={!main.length}>
                                <summary className="cursor-pointer text-sm font-medium">অন্য বিভাগের ডাক্তার ({other.length})</summary>
                                <div className="mt-2 space-y-2">
                                    {other.map((x) => (
                                        <DocRow key={x.id} x={x} />
                                    ))}
                                </div>
                            </details>
                        )}
                        <p className="text-xs text-muted">ফি ডাক্তারের নির্ধারিত — দরকষাকষি বা নিলাম নেই। জরুরি রোগী এখানে নয়।</p>
                    </>
                )}

                {step === 2 && d && (
                    <>
                        {/* কীভাবে — one compact row (icon + name + fee), not four big cards. */}
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">কীভাবে দেখাবেন?</div>
                            <div className={cx('grid gap-1.5', modes.length > 3 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3')}>
                                {modes.map((k) => {
                                    const I = MODE[k].icon;
                                    const r = rateOf(d, k);
                                    return (
                                        <Chip key={k} on={m === k} onClick={() => (setMode(k), setPick(null))} className="flex min-h-14 flex-col items-center justify-center px-1.5 text-[13px] leading-tight">
                                            <span className="flex items-center gap-1">
                                                <I className="h-4 w-4 shrink-0" /> {SHORT_MODE[k]}
                                            </span>
                                            <span className="text-xs font-normal opacity-80">
                                                {r.partnerRate && <s className="mr-1">{taka(r.base)}</s>}
                                                {taka(r.fee)}
                                            </span>
                                        </Chip>
                                    );
                                })}
                            </div>
                        </div>
                        {m === 'review' ? (
                            <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700">লিখিত উত্তর — ডাক্তার রোগীর তথ্য পড়ে লিখে জানাবেন, সাধারণত কয়েক ঘণ্টার মধ্যে। দিন-সময় বাছতে হয় না।</p>
                        ) : (
                            <div>
                                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                                    <span className="text-[13px] font-medium text-slate-700">কবে, কখন?</span>
                                    {w && <span className="text-xs font-semibold text-brand-700">{w.kind === 'now' ? 'এখনই' : w.kind === 'serial' ? `${whenText(w.iso)} · সিরিয়াল ${fmtNum(w.serial)}` : whenText(w.iso)}</span>}
                                </div>
                                <WhenPicker days={days} when={w} onPick={setPick} nowOk={nowOk} />
                            </div>
                        )}
                        {/* Join + Rx consent: the usual answer is pre-set and shown as one line; "বদলান" opens the choices. */}
                        {!moreOpts ? (
                            <button type="button" onClick={() => setMoreOpts(true)} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-slate-50 px-3 text-left text-xs text-slate-700 ring-1 ring-line">
                                {m === 'video' || m === 'audio' ? join === 'sms' ? <Smartphone className="h-4 w-4 shrink-0" /> : <Store className="h-4 w-4 shrink-0" /> : <FileText className="h-4 w-4 shrink-0" />}
                                <span className="min-w-0 flex-1">
                                    {m === 'video' || m === 'audio' ? `${join === 'sms' ? 'রোগীর ফোনে লিংক' : 'এই দোকানের ফোনে'} · ` : ''}
                                    Rx {rxTo === 'both' ? 'এই ফার্মেসিতে + রোগীর ফোনে' : 'শুধু রোগীর ফোনে'} (রোগী রাজি)
                                </span>
                                <span className="font-semibold text-brand-700">বদলান</span>
                            </button>
                        ) : (
                            <div className="space-y-3 rounded-xl p-3 ring-1 ring-line">
                                {(m === 'video' || m === 'audio') && (
                                    <div>
                                        <div className="mb-1.5 text-[13px] font-medium text-slate-700">রোগী কোথা থেকে যোগ দেবেন?</div>
                                        <div className="grid gap-2 sm:grid-cols-2">
                                            <Chip on={join === 'shop'} onClick={() => setJoin('shop')} className="flex min-h-11 items-center gap-2 text-left text-sm">
                                                <Store className="h-5 w-5 shrink-0" /> এই দোকানের ফোন/ট্যাবে
                                            </Chip>
                                            <Chip on={join === 'sms'} onClick={() => setJoin('sms')} className="flex min-h-11 items-center gap-2 text-left text-sm">
                                                <Smartphone className="h-5 w-5 shrink-0" /> রোগীর ফোনে লিংক SMS
                                            </Chip>
                                        </div>
                                    </div>
                                )}
                                <div>
                                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">রোগীর সম্মতি — Rx কোথায় যাবে?</div>
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        <Chip on={rxTo === 'both'} onClick={() => setRxTo('both')} className="min-h-11 text-left text-sm">
                                            এই ফার্মেসিতে + রোগীর ফোনে
                                        </Chip>
                                        <Chip on={rxTo === 'patient'} onClick={() => setRxTo('patient')} className="min-h-11 text-left text-sm">
                                            শুধু রোগীর ফোনে
                                        </Chip>
                                    </div>
                                </div>
                                <button type="button" className="text-xs font-semibold text-brand-700 underline" onClick={() => setMoreOpts(false)}>
                                    ঠিক আছে
                                </button>
                            </div>
                        )}
                    </>
                )}

                {step === 3 && d && (
                    <>
                        <Card className="space-y-1 p-3 text-sm">
                            <div className="font-semibold">{d.name}</div>
                            <div className="text-xs text-muted">
                                {MODE[m].label} · {whenText(when)}
                                {m === 'video' || m === 'audio' ? ` · ${join === 'sms' ? 'রোগীর ফোনে লিংক' : 'এই দোকানের ডিভাইসে'}` : ''}
                            </div>
                            <div data-tour="care-book-partner-rate" className="flex justify-between pt-1">
                                <span>{pf.partnerRate ? `পার্টনার রেট (চুক্তি v${pf.agreement.version})` : 'নির্ধারিত ফি'}</span>
                                <b className="tabular-nums">
                                    {pf.partnerRate && <s className="mr-1.5 font-normal text-muted">{taka(pf.base)}</s>}
                                    {taka(fee)}
                                </b>
                            </div>
                            {pf.partnerRate && <p className="text-xs text-emerald-700">চুক্তির ছাড় {taka(pf.base - fee)} রোগীর দামে — কারো কমিশন নয়।</p>}
                        </Card>
                        {/* রোগীর কাছ থেকে — one default (ক্যাশ), so most bookings are a single tap on the green button. */}
                        <div data-tour="care-book-take" className={cx('rounded-2xl p-3 ring-1', later || free ? 'bg-slate-50 ring-line' : 'bg-emerald-50 ring-emerald-200')}>
                            <div className="flex items-baseline justify-between gap-2">
                                <span className="text-[13px] font-medium text-slate-700">{later ? 'রোগী পরে দেবেন' : free ? 'রোগীর কাছ থেকে নেবেন না' : 'রোগীর কাছ থেকে নিন'}</span>
                                <b className="text-2xl tabular-nums">{taka(collect)}</b>
                            </div>
                            {careTake > 0 && <div className="text-right text-[11px] text-muted">ডাক্তার {taka(fee)} + আপনার সেবা ফি {taka(careTake)}</div>}
                            {!later && !free && (
                                <div className="mt-2 grid grid-cols-2 gap-2">
                                    <Chip on={take === 'cash'} onClick={() => setTake('cash')} className="flex min-h-12 items-center justify-center gap-2 text-sm">
                                        <Wallet className="h-5 w-5" /> ক্যাশ
                                    </Chip>
                                    <Chip on={take === 'bkash'} onClick={() => setTake('bkash')} className="flex min-h-12 items-center justify-center gap-2 text-sm">
                                        <Smartphone className="h-5 w-5" /> bKash / নগদ
                                    </Chip>
                                </div>
                            )}
                            {free && <p className="mt-1 text-xs text-slate-700">ডাক্তার তাঁর {taka(fee)} পাবেন — দোকান দেবে (ডাক্তার ফি খাতায় “ফ্রি” লেখা থাকবে)।</p>}
                            {later && <p className="mt-1 text-xs text-slate-700">রোগীর ফোনে bKash লিংক যাবে — টাকা সরাসরি প্ল্যাটফর্মে, দোকানের হিসাবে আসবে না। টাকা এলে বুকিং পাকা।</p>}
                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                                {(later || free) && (
                                    <button type="button" className="min-h-9 font-semibold text-brand-700 underline" onClick={() => setTake('cash')}>
                                        ← রোগীর কাছ থেকে নিন
                                    </button>
                                )}
                                {!free && (
                                    <button type="button" className="min-h-9 text-slate-600 underline" onClick={() => setTake('free')}>
                                        ফ্রি দিন (দোকান দেবে)
                                    </button>
                                )}
                                {!later && m !== 'chamber' && p.phone && (
                                    <button type="button" className="min-h-9 text-slate-600 underline" onClick={() => setTake('later')}>
                                        রোগী এখানে নেই — ফোনে লিংক
                                    </button>
                                )}
                            </div>
                        </div>
                        {/* ডাক্তারকে — decided by the agreement, shown as one line (no choice at the counter). */}
                        <div data-tour="care-book-terms" className={cx('flex items-start gap-2 rounded-xl p-3 text-xs', terms.blocked && settle === 'prepay' ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'bg-slate-50 text-slate-700')}>
                            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                            <span>
                                <b>ডাক্তারকে: </b>
                                {settle === 'account'
                                    ? `চুক্তি আছে — বাকিতে লেখা হবে, ${terms.acc?.cycle === 'monthly' ? 'মাস' : 'সপ্তাহ'} শেষে একসাথে শোধ (এখন বাকি ${taka(terms.acc?.due || 0)}${terms.acc?.unlimited ? '' : ` / সীমা ${taka(terms.acc?.limit || 0)}`})।`
                                    : settle === 'chamber'
                                      ? 'ডাক্তার আমাদের চেম্বারে — এই টাকা ডাক্তারের, দিনশেষে হাতে দিন (দিনশেষের হিসাবে আলাদা দেখাবে)।'
                                      : settle === 'patient'
                                        ? 'রোগী টাকা দিলে প্ল্যাটফর্ম থেকে ডাক্তার পাবেন।'
                                        : `এখনই ${taka(fee)} যাবে দোকানের bKash/নগদ থেকে — রোগী দেখা হলে ডাক্তার পান, ডাক্তার না এলে টাকা ফেরত।`}
                                {terms.blocked && settle === 'prepay' && <span className="mt-1 block">⚠ {terms.reason}</span>}
                                {!terms.acc?.partner && settle === 'prepay' && (
                                    <Link to="/pharmacy/doctors" className="mt-1 block text-brand-700 underline">
                                        নিয়মিত ডাক্তার? একবার বাকির চুক্তি করে নিন — তখন প্রতিবার টাকা পাঠাতে হবে না
                                    </Link>
                                )}
                            </span>
                        </div>
                        <CareFeeLine amount={feeAmt} waived={feeWaived} reason={c.careFee?.reason} onWaive={(why) => pcWaiveCareFee(c.id, why, feeAmt)} />
                        <details className="rounded-xl border border-line p-3">
                            <summary className="cursor-pointer text-sm font-medium">ফির বিস্তারিত</summary>
                            <div className="mt-2 space-y-2">
                                <FeeBreakdown
                                    data-tour="care-fee-breakdown"
                                    onUpsell={onClose}
                                    lines={[
                                        { key: 'doctor', label: pf.partnerRate ? 'ডাক্তারের ফি (পার্টনার রেট)' : 'ডাক্তারের ফি', amount: fee, hint: `রোগী দোকানকে, দোকান ডাক্তারকে${pf.partnerRate ? ` · প্রকাশিত ${taka(pf.base)}` : ''}` },
                                        bookingFeeLine(bf, { payerNote: bf.amount ? 'ফার্মেসির প্ল্যাটফর্ম বিলে — রোগীর কাছ থেকে নয়' : null }),
                                        feeAmt > 0 ? { key: 'care', label: 'পরামর্শ সেবা ফি (ফার্মেসির)', amount: feeWaived ? 0 : feeAmt, hint: feeWaived ? `মওকুফ — ${c.careFee?.reason || ''}` : 'ফার্মেসির নিজের আয়' } : { key: 'care', label: 'পরামর্শ সেবা ফি', amount: 0, hint: 'বন্ধ — চালু করবেন কিনা আপনার সিদ্ধান্ত (সেটিংস)' },
                                    ]}
                                    note="প্রতিটা ফি এই বুকিংয়ে একবারই। ডাক্তার যোগ না দিলে টাকা ফেরত। ডাক্তার ওষুধ বিক্রি থেকে কিছু পান না।"
                                />
                                {bf.quota && <FreeQuotaLine quota={bf.quota} />}
                                <p className="text-xs text-muted">এই টাকা ওষুধ বিক্রির হিসাবে যায় না — আলাদা “ডাক্তার ফি খাতা”-য় থাকে (ডাক্তার বুকিং → টাকার হিসাব)। রোগীর ফোনে SMS-এ বুকিং আর টাকার রসিদ যায়।</p>
                            </div>
                        </details>
                    </>
                )}
            </div>
        </Modal>
    );
}
