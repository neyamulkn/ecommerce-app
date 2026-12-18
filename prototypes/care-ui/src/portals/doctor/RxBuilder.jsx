// Prescription Builder (structured dose → calculated qty with override, safety checks, follow-up block, templates).
// Provider (পল্লী চিকিৎসক) gets "Clinical Recommendation" + "Ask Specialist" instead of Issue Prescription.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, Trash2, ShieldAlert, AlertTriangle, Info, Save, CheckCircle2, Network, LayoutTemplate, UserRound, Plus, BookmarkPlus, Star, History, Wand2, Repeat, ChevronDown, ChevronUp, Mic, MicOff, Sparkles, X, Pencil } from 'lucide-react';
import { openAi } from '../../ui/ai/openAi';
import PadAi from './PadAi';
import { doseLineBn } from '../../mock/slices/patient';
import DentalChart from './DentalChart';
import { dentalTotal, needsConsent } from './DentalChart';
import FollowUpBrief, { briefFor } from './FollowUpBrief';
import ComboSelect from '../../ui/ComboSelect';
import { rxListOf } from '../../lib/rxLists';
import { pickLabel, pickListOf } from '../../lib/pickLists';
import { Badge, Button, Card, DetailDrawer, EmptyState, Field, FormPopover, Input, Modal, PageHeader, Segmented, Select, SectionTitle, StickyBar, confirmAsk } from '../../ui/kit';
import { dayPlan, isOnline } from '../../lib/booking';
import { cx, digits, fmtDate, fmtQty, getFormatLang, lx, unitName } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { childSyrupDose } from '../../lib/careEngine';
import { D, useDoc, PER_DAY, TIMINGS, ROUTES, COMMON_TESTS, FU_METHODS, ASK_OPTIONS, ESCALATE_OPTIONS, calcQty, toRxItem, fromRxItem, safetyChecks, isLiquid, baseUnitOf, ageSex, aiAnalysis, patternOf, DOSE_PATTERNS, perDayOf, patWithDose, parseQuick, parseMedLines, aiRxDraft, FREQUENCIES, freqBn } from './lib';
import { AiPanel, CheckGroup, PatientPicker, Toggle } from './common';
import { meter } from '../../lib/usage';
import { FreeLine, canRun, useAllowance } from '../../ui/FreeAllowance';
import { CoachMark, attnClass } from '../../ui/Motion';
import { appHolderOf } from '../../lib/contact';
import { walletOf } from '../../lib/smsWallet';

const strip = (v) => (v == null ? '' : String(v).replace(/[^\d./]/g, ''));
const withUnits = (v) => ({
    bp: v.bp || '',
    pulse: v.pulse || '',
    temp: v.temp ? `${v.temp}°F` : '',
    spo2: v.spo2 ? `${v.spo2}%` : '',
    weight: v.weight ? `${v.weight} kg` : '',
    sugar: v.glucose ? `${v.glucose} mmol/L` : '',
});

/** Bangla field label with the clinical abbreviation small beside it: <Lbl bn="কী সমস্যা" abbr="C/C" />. */
const Lbl = ({ bn, abbr }) => (
    <>
        {bn}
        {abbr && <span className="ml-1.5 text-[11px] font-normal text-muted">{abbr}</span>}
    </>
);
const CHIP = 'inline-flex min-h-11 items-center rounded-full text-sm ring-1';
const isQuestion = (t) => /[?？]$/.test(t) || /^(কী|কি|কেন|কীভাবে|কিভাবে|কোন|কোনটা|কতদিন|কতটুকু)\s/.test(t) || /^(what|why|how|which|can|is|does|should)\b/i.test(t);

const splitParts = (kind, text) =>
    String(text || '')
        .split(kind === 'complaint' ? /[,;،]/ : kind === 'oe' ? /\n/ : /[।\n]/)
        .map((x) => x.trim())
        .filter(Boolean);

/** Favourites (★, saved per doctor) + Recent (from this doctor's own prescriptions) quick-pick chips. */
// On the pad the chips are small and few (owner: "complex mone hosse") — 5 favourites + 4 recent, the rest by typing.
const QCHIP = 'inline-flex min-h-10 items-center rounded-full text-[13px] ring-1';
function QuickChips({ kind, favs: favs0, recent, onPick, current, onFav, isSelected }) {
    const favs = favs0.slice(0, 5);
    const recentOnly = recent.filter((r) => !favs0.includes(r)).slice(0, 4);
    const canStar = current && current.trim() && !favs.includes(current.trim());
    if (!favs.length && !recentOnly.length && !canStar) return null;
    return (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {favs.map((t) => (
                <span key={`f-${t}`} className={cx(QCHIP, isSelected?.(t) ? 'bg-amber-500 text-white ring-amber-500' : 'bg-amber-50 text-amber-900 ring-amber-200')}>
                    <button type="button" className="h-10 max-w-48 truncate pl-3 pr-1" onClick={() => onPick(t)}>
                        ★ {t}
                    </button>
                    <button type="button" className="h-10 w-7 opacity-50" aria-label={lx(`${t} প্রিয় থেকে সরান`, `Remove ${t} from favourites`)} onClick={() => onFav(t)}>
                        ×
                    </button>
                </span>
            ))}
            {recentOnly.map((t) => (
                <button
                    key={`r-${t}`}
                    type="button"
                    onClick={() => onPick(t)}
                    className={cx(QCHIP, 'max-w-48 truncate px-3', isSelected?.(t) ? 'bg-ink text-white ring-ink' : 'bg-slate-50 text-slate-700 ring-line')}
                    title={lx('সম্প্রতি ব্যবহার', 'Recently used')}
                >
                    <History className="mr-1 inline h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{t}</span>
                </button>
            ))}
            {canStar && kind !== 'tests' && (
                <button type="button" onClick={() => onFav(current.trim())} className="inline-flex min-h-10 items-center gap-1 rounded-full px-2.5 text-[13px] text-amber-700 hover:bg-amber-50">
                    <Star className="h-4 w-4" /> {lx('প্রিয়তে রাখুন', 'Add to favourites')}
                </button>
            )}
        </div>
    );
}

/** One row of tap-chips (instead of a dropdown) — the everyday choices a doctor makes many times a day. */
// allowNone: tapping the chosen chip again clears it (owner: "akbar select korle remove kora jasse na") — e.g. "খাবারের
// আগে / পরে" when it does not apply (an eye drop, a cream).
// top (owner 2026-11-18, "barbag lagse"): only the few this doctor uses most stay on the row (in their usual order; the
// chosen one is always shown); the rest + a "write your own" box sit behind "+ আরও", like a tag picker.
//   uses: Map value → how often this doctor chose it · valueLabel(v): label for a chosen value not in options (custom)
function Pick({ options, value, onChange, allowNone = false, top, uses, valueLabel, custom, moreLabel = lx('আরও', 'More') }) {
    const [pop, setPop] = useState(false);
    const box = useRef(null);
    useEffect(() => {
        if (!pop) return undefined;
        const off = (e) => !box.current?.contains(e.target) && setPop(false);
        document.addEventListener('mousedown', off);
        return () => document.removeEventListener('mousedown', off);
    }, [pop]);
    const has = value !== '' && value != null;
    let shown = options;
    let hidden = [];
    if (top) {
        const n = (v) => uses?.get(v) || 0;
        // sort is stable → with no history the usual order wins; the row itself keeps the usual order
        const keep = new Set([...options].sort((a, b) => n(b.value) - n(a.value)).slice(0, top).map((o) => o.value));
        if (has) keep.add(value);
        shown = options.filter((o) => keep.has(o.value));
        hidden = options.filter((o) => !keep.has(o.value));
        if (has && !options.some((o) => o.value === value) && valueLabel) shown = [...shown, { value, label: valueLabel(value) }];
    }
    const on = (o) => value === o.value;
    return (
        <div ref={box} className="relative mt-1 flex flex-wrap gap-1.5">
            {shown.map((o) => (
                <button key={o.value} type="button" aria-pressed={on(o)} title={allowNone && on(o) ? lx('আবার চাপলে বাদ', 'Tap again to clear') : undefined} onClick={() => onChange(allowNone && on(o) ? '' : o.value)} className={cx(CHIP, 'min-w-11 justify-center px-3', on(o) ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>
                    {o.label}
                </button>
            ))}
            {top && (hidden.length > 0 || custom) && (
                <button type="button" aria-expanded={pop} aria-label={moreLabel ? undefined : lx('আরও', 'More')} title={moreLabel ? undefined : lx('আরও', 'More')} onClick={() => setPop((o) => !o)} className={cx(CHIP, moreLabel ? 'gap-1 px-3' : 'w-11 justify-center', 'text-brand-700 ring-brand-300', pop ? 'bg-brand-50' : 'bg-white')}>
                    <Plus className="h-4 w-4" /> {moreLabel || null}
                </button>
            )}
            {pop && (
                <div className="absolute left-0 top-full z-30 mt-1 w-max min-w-[12rem] max-w-[min(20rem,calc(100vw-2rem))] rounded-xl border border-line bg-white p-2 shadow-xl">
                    {hidden.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {hidden.map((o) => (
                                <button
                                    key={o.value}
                                    type="button"
                                    onClick={() => {
                                        onChange(o.value);
                                        setPop(false);
                                    }}
                                    className={cx(CHIP, 'min-w-11 justify-center bg-white px-3 ring-line hover:bg-slate-50')}
                                >
                                    {o.label}
                                </button>
                            ))}
                        </div>
                    )}
                    {custom && <div className={cx(hidden.length > 0 && 'mt-2 border-t border-line pt-2')}>{custom(() => setPop(false))}</div>}
                </div>
            )}
        </div>
    );
}

/** Behind "+ আরও": write your own number — "প্রতি [ ৩ ] দিনে ১ দিন", "[ ২১ ] দিন". Enter or ✓ sets it. */
function NumAdd({ before, after, onSet, done, placeholder = '' }) {
    const [v, setV] = useState('');
    const go = () => {
        const n = Number(v);
        if (n > 0) {
            onSet(n);
            done?.();
        }
    };
    return (
        <div className="flex min-h-11 items-center gap-1.5 text-sm text-slate-600">
            {before}
            <input
                autoFocus
                inputMode="numeric"
                aria-label={[before, after].filter(Boolean).join(' … ')}
                value={v}
                onChange={(e) => setV(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        go();
                    }
                }}
                placeholder={placeholder}
                className="h-10 w-14 rounded-lg border border-line px-2 text-center outline-none focus:border-brand-500"
            />
            {after}
            <button type="button" onClick={go} aria-label={lx('বসান', 'Set')} className="ml-auto h-10 rounded-lg bg-ink px-3 text-sm font-medium text-white">
                {lx('বসান', 'Set')}
            </button>
        </div>
    );
}

/** Rarely-needed fields stay folded: "আরও লিখুন ▾". Opens by itself when it already holds something. */
function More({ label, defaultOpen, children, className }) {
    const [open, setOpen] = useState(!!defaultOpen);
    return (
        <div className={className}>
            <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="inline-flex min-h-11 items-center gap-1 text-left text-sm font-medium text-brand-700">
                {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />} {open ? lx('কম দেখান', 'Show less') : label}
            </button>
            {open && <div className="mt-1">{children}</div>}
        </div>
    );
}

/** One section of the paper pad: "C/C অভিযোগ" — the clinical short form big, the Bangla small (as doctors write it). */
function PadSection({ title, bn, children, className, action, id }) {
    return (
        <section id={id} className={cx(className, 'scroll-mt-28')}>
            <h3 className="flex items-baseline gap-1.5 border-b border-line/80 pb-0.5">
                <span className="font-display text-[15px] font-semibold text-brand-800">{title}</span>
                <span className="text-xs text-muted">{bn}</span>
                {action && <span className="ml-auto">{action}</span>}
            </h3>
            <div className="mt-1.5">{children}</div>
        </section>
    );
}

// What a busy chamber writes most (shown until the doctor's own favourites / recent take over) — নমুনা, Admin-editable later.
const COMMON_CC = ['জ্বর', 'কাশি', 'মাথাব্যথা', 'গলা ব্যথা', 'পেটে ব্যথা', 'বমি', 'পাতলা পায়খানা', 'শ্বাসকষ্ট', 'বুকে ব্যথা', 'দুর্বলতা', 'চুলকানি', 'কোমর ব্যথা'];
const DURATIONS = ['১ দিন', '২ দিন', '৩ দিন', '৫ দিন', '৭ দিন', '২ সপ্তাহ', '১ মাস'];
const COMMON_DX = ['Viral fever', 'URTI', 'Acute gastritis', 'Hypertension', 'Type 2 DM', 'Migraine', 'Allergic rhinitis', 'UTI'];
/**
 * রেডিমেড টেমপ্লেট (owner 2026-11-18: "ready made … daily kaj aro easy"; BD products like ChamberBD ship condition
 * templates). A new doctor has no templates / recent yet — these fill the gap. নমুনা: the doctor checks every line;
 * a child's syrup still goes through the weight check; "টেমপ্লেট রাখুন" saves the edited version as their own.
 * Real build: `rx_starter_templates` (Admin + clinical lead edit, per specialty), never auto-applied.
 */
const STARTER_TPL = [
    // dentist (owner: "complete solution") — medicines from the catalog (Moxacil = Amoxicillin); the dentist checks
    { id: 'ST-tooth', dental: true, name: 'দাঁত ব্যথা / ইনফেকশন', diagnosis: 'Pulpitis / dental abscess', complaint: 'দাঁত ব্যথা', items: [{ medicineId: 201, doseQty: 1, perDay: 3, pattern: '1+1+1', timing: 'খাবারের পরে', days: 5, route: 'Oral', instruction: '' }, { medicineId: 1, doseQty: 1, perDay: 3, pattern: '1+1+1', timing: 'খাবারের পরে', days: 3, route: 'Oral', instruction: 'ব্যথা হলে' }], tests: ['X-ray (IOPA)'], advice: 'নরম খাবার খাবেন। ব্যথার দিকে চিবাবেন না। কুসুম গরম লবণ-পানিতে কুলি করুন।', followUpDays: 5 },
    { id: 'ST-extract', dental: true, name: 'দাঁত তোলার পর', diagnosis: 'Post extraction', complaint: 'দাঁত তোলা', items: [{ medicineId: 201, doseQty: 1, perDay: 3, pattern: '1+1+1', timing: 'খাবারের পরে', days: 5, route: 'Oral', instruction: '' }, { medicineId: 1, doseQty: 1, perDay: 3, pattern: '1+1+1', timing: 'খাবারের পরে', days: 3, route: 'Oral', instruction: 'ব্যথা হলে' }], tests: [], advice: 'দাঁত তোলার পর ২৪ ঘণ্টা থুথু ফেলবেন না, গরম খাবার-পানীয় খাবেন না। তুলা ৩০–৪৫ মিনিট কামড়ে রাখুন। রক্ত বন্ধ না হলে বা মুখ ফুলে গেলে সাথে সাথে আসবেন।', followUpDays: 7 },
    { id: 'ST-scaling', dental: true, name: 'স্কেলিং / মাড়ির যত্ন', diagnosis: 'Gingivitis', complaint: 'মাড়ি দিয়ে রক্ত', items: [], tests: [], advice: 'দিনে ২ বার ব্রাশ করুন, রাতে ব্রাশ করে ঘুমাবেন। ধূমপান ও পান-জর্দা বন্ধ রাখুন।', followUpDays: 180 },
    { id: 'ST-fever-a', name: 'জ্বর (বড়)', diagnosis: 'Viral fever', complaint: 'জ্বর', items: [{ medicineId: 1, doseQty: 1, perDay: 3, pattern: '1+1+1', timing: 'খাবারের পরে', days: 5, route: 'Oral', instruction: 'জ্বর ১০০°F-এর বেশি হলে' }, { medicineId: 6, doseQty: 1, perDay: 1, pattern: '0+0+1', timing: 'খাবারের পরে', days: 5, route: 'Oral', instruction: '' }], tests: [], advice: 'প্রচুর পানি পান করুন। বিশ্রাম নিন। জ্বর ৩ দিনের বেশি থাকলে CBC করাবেন।', followUpDays: 3 },
    { id: 'ST-fever-c', name: 'জ্বর (শিশু)', diagnosis: 'Viral fever', complaint: 'জ্বর', items: [{ medicineId: 12, doseQty: 5, perDay: 3, pattern: '1+1+1', timing: 'খাবারের পরে', days: 3, route: 'Oral', instruction: 'ওজন অনুযায়ী ডোজ মিলিয়ে নিন' }, { medicineId: 13, doseQty: 1, perDay: 3, pattern: '1+1+1', timing: 'খাবারের পরে', days: 3, route: 'Oral', instruction: '' }], tests: [], advice: 'বুকের দুধ / তরল খাবার চালিয়ে যান। কুসুম গরম পানিতে গা মুছে দিন।', followUpDays: 3 },
    { id: 'ST-gastritis', name: 'গ্যাস্ট্রিক', diagnosis: 'Acute gastritis', complaint: 'পেটে ব্যথা', items: [{ medicineId: 3, doseQty: 1, perDay: 2, pattern: '1+0+1', timing: 'খাবারের আগে', days: 14, route: 'Oral', instruction: '' }], tests: [], advice: 'তেল-মশলা কম খাবেন। রাতে দেরিতে খাবেন না।', followUpDays: 14 },
    { id: 'ST-diarrhoea', name: 'পাতলা পায়খানা', diagnosis: 'Acute diarrhoea', complaint: 'পাতলা পায়খানা', items: [{ medicineId: 13, doseQty: 1, perDay: 'SOS', pattern: 'SOS', timing: 'প্রতিবার পায়খানার পরে', days: null, route: 'Oral', instruction: 'প্রতিবার পাতলা পায়খানার পরে ১ প্যাকেট', qty: 10 }], tests: [], advice: 'স্বাভাবিক খাবার চালিয়ে যান। পানিশূন্যতার লক্ষণ হলে সাথে সাথে আসবেন।', followUpDays: 3 },
    { id: 'ST-allergy', name: 'সর্দি / অ্যালার্জি', diagnosis: 'Allergic rhinitis', complaint: 'হাঁচি, সর্দি', items: [{ medicineId: 6, doseQty: 1, perDay: 1, pattern: '0+0+1', timing: 'খাবারের পরে', days: 7, route: 'Oral', instruction: '' }], tests: [], advice: 'ধুলো-ধোঁয়া থেকে দূরে থাকুন।', followUpDays: 7 },
    { id: 'ST-htn', name: 'প্রেশার (ফলো-আপ)', diagnosis: 'Hypertension', complaint: 'নিয়মিত চেকআপ — প্রেশার', items: [{ medicineId: 10, doseQty: 1, perDay: 1, pattern: '1+0+0', timing: 'খাবারের পরে', days: 30, route: 'Oral', instruction: '' }], tests: [], advice: 'লবণ কম খাবেন। প্রতিদিন ৩০ মিনিট হাঁটবেন। বাসায় প্রেশার মেপে লিখে রাখবেন।', followUpDays: 30 },
    { id: 'ST-dm', name: 'ডায়াবেটিস (ফলো-আপ)', diagnosis: 'Type 2 DM', complaint: 'নিয়মিত চেকআপ — ডায়াবেটিস', items: [{ medicineId: 9, doseQty: 1, perDay: 2, pattern: '1+0+1', timing: 'খাবারের পরে', days: 30, route: 'Oral', instruction: '' }], tests: ['HbA1c'], advice: 'মিষ্টি এড়িয়ে চলুন। প্রতিদিন ৩০ মিনিট হাঁটবেন।', followUpDays: 30 },
];

// conditions doctors write in "কখন" + plain-Bangla routes (the list is a help — any text is accepted)
const COMMON_WHEN = ['ব্যথা হলে', 'জ্বর ১০০°F-এর বেশি হলে', 'বমি হলে', 'পাতলা পায়খানার পরে', 'কাশি বেশি হলে', 'ঘুম না এলে', 'শ্বাসকষ্ট হলে', 'দিনে একবার, একই সময়ে'];
const COMMON_ROUTE = ['মুখে', 'চামড়ায় লাগাবেন', 'চোখে', 'কানে', 'নাকে', 'জিভের নিচে', 'ইনহেলার / নেবুলাইজার', 'পায়ুপথে'];

const FORM_ABBR = { Tablet: 'Tab.', Capsule: 'Cap.', Syrup: 'Syp.', Suspension: 'Susp.', Injection: 'Inj.', Drops: 'Drop', Cream: 'Cream', Ointment: 'Oint.', Inhaler: 'Inh.', Sachet: 'Sach.' };

const addSentence = (cur, t) => {
    const parts = splitParts('advice', cur);
    return parts.includes(t) ? cur : `${[...parts, t].join('। ')}।`;
};

const append = (sep) => (cur, t) => {
    const parts = String(cur || '').split(sep === ', ' ? /,\s*/ : sep).map((x) => x.trim()).filter(Boolean);
    return parts.includes(t) ? cur : [...parts, t].join(sep);
};

export function RxBuilder({ patientId: pid0, apptId, caseId, draftId, assistedBy, visit, embedded, onDone, header, reportFu }) {
    const nav = useNavigate();
    const st = useDoc();
    const { me, canPrescribe, isProvider, catalog, medOf, patientOf, prescriptions, doc_templates, saveRx, issueRx, doc_afterIssue, doc_saveTemplate, doc_deleteTemplate, upsertCase, notify, doctorOf, careCases, doc_favs, doc_toggleFav } = st;
    const L = st.L;

    const draft = useMemo(
        () => prescriptions.find((r) => (draftId ? r.id === draftId : caseId ? r.caseId === caseId && r.doctorId === me.id && r.status === 'draft' : apptId && r.apptId === apptId && r.status === 'draft')),
        // load once per identity
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [draftId, caseId, apptId, me.id],
    );
    const cc = careCases.find((c) => c.id === (caseId || draft?.caseId));

    const [rxId, setRxId] = useState(draft?.id || null);
    // Opened without a patient (the top "নতুন প্রেসক্রিপশন"): the one inside the room right now is the patient — the
    // doctor taps nothing; nobody inside → the picker opens (today's serial on top). Owner 2026-11-18: serial first.
    const [inside] = useState(() => (pid0 || draft || cc ? null : (st.appointments || []).find((a) => a.doctorId === me.id && a.status === 'in' && new Date(a.at).toDateString() === new Date().toDateString()) || null));
    const [apptLink, setApptLink] = useState(apptId || draft?.apptId || inside?.id || null);
    const [patientId, setPatientId] = useState(pid0 || draft?.patientId || cc?.patientId || inside?.patientId || '');
    const [complaint, setComplaint] = useState(draft?.complaint || visit?.complaint || cc?.complaint || '');
    const [diagnosis, setDiagnosis] = useState(draft?.diagnosis || '');
    // phone (owner 2026-11-18: most doctors / rural providers use a phone, often at the patient's home): the left
    // column (C/C · O/E · Dx · Ix) folds into one summary line; a tap opens it as a bottom sheet — ℞ stays in view
    const [notesOpen, setNotesOpen] = useState(false);
    const openNotes = (id) => {
        setNotesOpen(true);
        if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    };
    const [vitals, setVitals] = useState(() => {
        const v = visit?.vitals || draft?.vitals || cc?.vitals || {};
        return { bp: v.bp || '', pulse: strip(v.pulse), temp: strip(v.temp), spo2: strip(v.spo2), weight: strip(v.weight), glucose: strip(v.glucose || v.sugar) };
    });
    const [items, setItems] = useState(() => (draft?.items || []).map(fromRxItem));
    const [tests, setTests] = useState(draft?.tests || []);
    // dentist: the same pad + a দাঁত part (tooth chart → treatment rows)
    const isDental = me.dtype === 'dental' || /dental|দন্ত/i.test(me.specialty || '');
    const [dental, setDental] = useState(draft?.dental || []);
    const [dentalFiles, setDentalFiles] = useState(draft?.dentalFiles || []);
    const [dentalPaid, setDentalPaid] = useState(draft?.dentalPaid || 0);
    const [dentalConsent, setDentalConsent] = useState(!!draft?.dentalConsent);
    // no internet (village chambers — owner decision, নমুনা: yes): write and give as usual; it is kept on the phone and
    // goes to the patient / pharmacy when the net is back. Real build: IndexedDB queue + background sync.
    const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
    useEffect(() => {
        const on = () => {
            setOffline(false);
            const waiting = (st.prescriptions || []).filter((r) => r.pendingSync && r.doctorId === me.id);
            waiting.forEach((r) => saveRx({ ...r, pendingSync: false }));
            if (waiting.length) notify(L(`নেট ফিরেছে — ${digits(waiting.length)}টা প্রেসক্রিপশন রোগী ও ফার্মেসির কাছে পাঠানো হলো`, `Back online — ${digits(waiting.length)} prescription(s) sent to the patient and pharmacy`));
        };
        const off = () => setOffline(true);
        // the net came back while the doctor was on another page → send when the pad opens next
        if (!offline && navigator.onLine !== false && (st.prescriptions || []).some((r) => r.pendingSync && r.doctorId === me.id)) on();
        window.addEventListener('online', on);
        window.addEventListener('offline', off);
        return () => {
            window.removeEventListener('online', on);
            window.removeEventListener('offline', off);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [st.prescriptions, me.id, offline]);
    const [customTest, setCustomTest] = useState('');
    const [advice, setAdvice] = useState(draft?.advice || '');
    const [fuDays, setFuDays] = useState(draft?.followUpDays ?? 5);
    const [fu, setFu] = useState(draft?.followUp || { method: 'ai', reminder: true, ask: ['Symptoms', 'Medicine adherence', 'Side effects'], escalate: ['Symptoms worsening', 'New warning symptoms', 'Possible adverse reaction'] });
    const [doseReminder, setDoseReminder] = useState(draft?.reminders?.on ?? true);
    const [q, setQ] = useState('');
    const [newMed, setNewMed] = useState(null); // not in the list → the doctor writes it (Admin reviews later)
    const [sheet, setSheet] = useState(() => (!pid0 && !draft?.patientId && !cc && !inside ? 'patient' : null));
    const [tplName, setTplName] = useState('');
    const [hardStop, setHardStop] = useState(null);
    const [openKey, setOpenKey] = useState(null); // the ℞ line being edited (a new medicine opens by itself)
    const [ccText, setCcText] = useState('');
    const p0 = patientOf(pid0 || draft?.patientId || cc?.patientId);
    const [hpi, setHpi] = useState(draft?.hpi || '');
    const [hx, setHx] = useState(() => draft?.history || { past: visit?.history || (p0?.chronic || []).join(', '), drug: '', family: '' });
    const [oe, setOe] = useState(draft?.oe || '');
    const [diet, setDiet] = useState(draft?.diet || '');
    const [ref, setRef] = useState(draft?.referral || { on: false, to: '', reason: '', urgency: 'routine' });
    const assisted = assistedBy || draft?.assistedBy || (cc && cc.openedBy !== me.id && doctorOf(cc.openedBy) ? cc.openedBy : null);

    const patient = patientOf(patientId);
    // the patient's teeth so far: every dental row of earlier prescriptions (any dentist), oldest first
    const dentalHistory = useMemo(
        () =>
            !isDental || !patient
                ? []
                : (prescriptions || [])
                      .filter((r) => r.patientId === patient.id && ['issued', 'dispensed'].includes(r.status) && r.dental?.length && r.id !== rxId)
                      .sort((a, b) => String(a.issuedAt || '').localeCompare(String(b.issuedAt || '')))
                      .flatMap((r) => r.dental.map((d) => ({ ...d, status: d.status || 'done', at: r.issuedAt, by: doctorOf?.(r.doctorId)?.name }))),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [isDental, patient?.id, prescriptions, rxId],
    );
    // money still owed to THIS dentist: the balance written on their last dental prescription for this patient
    const dentalPrevDue = useMemo(() => {
        if (!isDental || !patient) return 0;
        const last = (prescriptions || []).filter((r) => r.patientId === patient.id && r.doctorId === me.id && ['issued', 'dispensed'].includes(r.status) && (r.dental?.length || r.dentalDueAfter != null) && r.id !== rxId).sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')))[0];
        if (!last) return 0;
        return last.dentalDueAfter ?? Math.max(0, dentalTotal(last.dental || []) - (Number(last.dentalPaid) || 0));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDental, patient?.id, prescriptions, rxId, me.id]);
    // before any dental work: what in this patient's record matters (from the record — no AI). Blood thinner → bleeding
    // after extraction; diabetes → slow healing / infection; BP / heart → adrenaline in the local anaesthetic; pregnancy
    // → X-ray and some medicines; allergy to penicillin / local anaesthetic.
    const dentalRisks = useMemo(() => {
        if (!isDental || !patient) return [];
        const since = Date.now() - 120 * 864e5;
        const meds = (prescriptions || []).filter((r) => r.patientId === patient.id && ['issued', 'dispensed'].includes(r.status) && new Date(r.issuedAt || 0) > since).flatMap((r) => (r.items || []).map((i) => { const m = medOf(i.medicineId); return `${m?.brand || i.name || ''} ${m?.generic || ''}`; }));
        const chronic = (patient.chronic || []).join(' ');
        const out = [];
        const thin = meds.find((x) => /aspirin|ecosprin|clopidogrel|warfarin|rivaroxaban|apixaban|dabigatran/i.test(x));
        if (thin) out.push(L(`রক্ত পাতলা করার ওষুধ চলছে (${thin.trim().split(' ')[0]}) — দাঁত তোলার আগে রক্ত বন্ধের ব্যবস্থা রাখুন, দরকারে তাঁর ডাক্তারের সাথে কথা বলুন`, `On a blood thinner (${thin.trim().split(' ')[0]}) — plan bleeding control before extraction; talk to their doctor if needed`));
        if (/diabet/i.test(chronic) || meds.some((x) => /metformin|gliclazide|insulin/i.test(x))) out.push(L('ডায়াবেটিস — সুগার মেপে নিন; ঘা শুকাতে দেরি হয়, ইনফেকশনের ঝুঁকি বেশি', 'Diabetes — check sugar; slow healing, higher infection risk'));
        if (/hypertension|cardiac|heart|ihd/i.test(chronic) || meds.some((x) => /bisoprolol|amlodipine|losartan/i.test(x))) out.push(L('উচ্চ রক্তচাপ / হৃদরোগ — BP মেপে নিন; অবশ করার ওষুধে adrenaline সাবধানে', 'High BP / heart disease — check BP; careful with adrenaline in the local anaesthetic'));
        if (/asthma/i.test(chronic)) out.push(L('হাঁপানি — Ibuprofen জাতীয় ব্যথার ওষুধ এড়ান; ইনহেলার সাথে আনতে বলুন', 'Asthma — avoid Ibuprofen-type painkillers; ask them to bring the inhaler'));
        if (patient.sex === 'F' && patient.age >= 15 && patient.age <= 49) out.push(L('গর্ভবতী কিনা জিজ্ঞেস করুন — এক্স-রে আর কিছু ওষুধ এড়াতে হয়', 'Ask about pregnancy — X-ray and some medicines must be avoided'));
        (patient.allergies || []).filter((a) => /penicillin|amoxi|lidocaine|lignocaine|local/i.test(a)).forEach((a) => out.push(L(`অ্যালার্জি: ${a} — বিকল্প ব্যবহার করুন`, `Allergy: ${a} — use an alternative`)));
        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDental, patient?.id, prescriptions, L]);
    const results = q.trim().length >= 1 ? searchMeds(catalog, q, { limit: 8 }) : [];
    // + medicines the patient is ALREADY taking from another live prescription (same brand or same generic) — the
    // in-Rx check could not see them; a new Rx with the same medicine replaces the old one on the patient's phone
    // (patient/common.jsx keeps only the newest), the doctor is told so before issuing.
    const running = useMemo(() => {
        if (!patient) return [];
        const out = [];
        for (const r of st.prescriptions || []) {
            if (r.patientId !== patient.id || !['issued', 'dispensed'].includes(r.status) || r.id === draft?.id) continue;
            const days = (Date.now() - new Date(r.issuedAt || 0)) / 864e5;
            for (const it of r.items || []) {
                if (days > Number(it.days || 30) || it.stoppedAt) continue; // course over / stopped
                const m = medOf(it.medicineId);
                const hit = items.find((x) => x.medicineId === it.medicineId || (m?.generic && medOf(x.medicineId)?.generic === m.generic));
                if (hit) out.push({ level: 'warn', text: L(`রোগী আগে থেকেই ${m?.brand || 'এই ওষুধ'} খাচ্ছেন — ${doctorOf(r.doctorId)?.name || 'আরেক ডাক্তার'}, ${fmtDate(r.issuedAt)}। দিলে রোগীর ফোনে শুধু এই নতুনটা চলবে, আগেরটার রিমাইন্ডার বন্ধ হবে।`, `Patient is already taking ${m?.brand || 'this medicine'} — ${doctorOf(r.doctorId)?.name || 'another doctor'}, ${fmtDate(r.issuedAt)}. If given, only this new one runs on the patient's phone and the old reminder stops.`) });
            }
        }
        return out;
    }, [patient, items, st.prescriptions, draft?.id, L]); // eslint-disable-line react-hooks/exhaustive-deps
    // Earlier medicines still on the patient's phone (reminders + refill) that this Rx does not repeat — a changed BP /
    // sugar medicine must not keep reminding (field review 2026-11-23). One tap "বন্ধ"; stopped today stays for undo.
    const ongoing = useMemo(() => {
        if (!patient) return [];
        const out = [];
        for (const r of st.prescriptions || []) {
            if (r.patientId !== patient.id || !['issued', 'dispensed'].includes(r.status) || r.id === draft?.id) continue;
            const days = (Date.now() - new Date(r.issuedAt || 0)) / 864e5;
            (r.items || []).forEach((it, idx) => {
                if (!it.medicineId || it.perDay === 'SOS' || days > Number(it.days || 30)) return;
                if (it.stoppedAt && Date.now() - new Date(it.stoppedAt) > 864e5) return;
                if (items.some((x) => x.medicineId === it.medicineId)) return; // repeated here → the new line replaces it anyway
                out.push({ rxId: r.id, idx, name: it.name || medOf(it.medicineId)?.brand || L('ওষুধ', 'Medicine'), by: r.doctorId === me.id ? L('আপনার', 'Yours') : doctorOf(r.doctorId)?.name || L('অন্য ডাক্তার', 'Another doctor'), stopped: !!it.stoppedAt });
            });
        }
        return out;
    }, [patient, items, st.prescriptions, draft?.id, L]); // eslint-disable-line react-hooks/exhaustive-deps
    const checks = [...safetyChecks(items, patient, medOf), ...running];
    const critical = checks.filter((c) => c.level === 'critical');

    // Favourites + recent quick-picks (recent = this doctor's latest prescriptions, newest first).
    const favs = doc_favs?.[me.id] || {};
    const recent = useMemo(() => {
        const mineRx = prescriptions.filter((r) => r.doctorId === me.id).sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')));
        const pick = (kind, get) => [...new Set(mineRx.flatMap((r) => (kind === 'tests' ? r.tests || [] : splitParts(kind, get(r)))))].slice(0, 8);
        return {
            complaint: pick('complaint', (r) => r.complaint),
            oe: pick('oe', (r) => r.oe),
            advice: pick('advice', (r) => r.advice),
            diet: pick('diet', (r) => r.diet),
            tests: pick('tests'),
        };
    }, [prescriptions, me.id]);
    const fav = (kind) => (t) => doc_toggleFav(me.id, kind, t);

    // This doctor's latest prescriptions (newest first) → "আপনার আগের নিয়মে" dose for a medicine + "প্রায়ই দেন" chips.
    const myRx = useMemo(() => prescriptions.filter((r) => r.doctorId === me.id && r.status !== 'draft').sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || ''))), [prescriptions, me.id]);
    // what this doctor picks most (last 60 prescriptions) — the short chip rows show these first
    const usage = useMemo(() => {
        const u = { pattern: new Map(), every: new Map(), days: new Map() };
        const add = (m, k) => k != null && k !== '' && m.set(k, (m.get(k) || 0) + 1);
        myRx.slice(0, 60).forEach((r) =>
            (r.items || []).forEach((i) => {
                add(u.pattern, i.pattern || patternOf(i.perDay, i.timing));
                add(u.every, Number(i.everyDays) || 1);
                add(u.days, Number(i.days) || null);
            })
        );
        return u;
    }, [myRx]);
    const lastDoseOf = (medId) => myRx.flatMap((r) => r.items || []).find((i) => i.medicineId === medId);
    // Pick-lists from Admin (lib/rxLists.js) + this doctor's own additions; what is typed new is kept for them and sent to
    // Admin as a suggestion. "কখন" / "কীভাবে" also learn from this doctor's past prescriptions.
    const listOf = (k) => rxListOf(st, k, me.id);
    const keepNew = (k) => (t) => st.pick_addCustom(me.id, `rx.${k}`, t);
    // the chip rows of a medicine line: fixed lists (lib/pickLists.js STATIC_LISTS); a one-off number is typed in "+ আরও"
    const chips = (k) => pickListOf(st, `rx.${k}`, me.id);
    const timingOptions = [...new Set([...listOf('when'), ...myRx.flatMap((r) => (r.items || []).map((i) => i.timing))].filter(Boolean))];
    const routeOptions = [...new Set([...listOf('route'), ...myRx.flatMap((r) => (r.items || []).map((i) => i.route))].filter(Boolean))];
    const recentMeds = useMemo(() => {
        const n = {};
        myRx.flatMap((r) => r.items || []).forEach((i) => (n[i.medicineId] = (n[i.medicineId] || 0) + 1));
        return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => medOf(isNaN(id) ? id : Number(id))).filter(Boolean);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [myRx]);

    const newItem = (m) => {
        const liquid = isLiquid(m);
        const last = lastDoseOf(m.id);
        if (last) return { ...fromRxItem(last), override: false, qty: 0, fromLast: true };
        return { key: Math.random().toString(36).slice(2), medicineId: m.id, doseQty: liquid ? 5 : 1, perDay: liquid ? 3 : 2, pattern: liquid ? '1+1+1' : '1+0+1', timing: 'খাবারের পরে', days: 5, route: 'Oral', instruction: '', override: false, qty: 0, sosQty: 6 };
    };
    /** Allergy = hard stop: the medicine is NOT added; the doctor sees why and safer alternatives in the same category. */
    /** preset (from voice / one line): { pattern, days, timing } — the same allergy hard stop and provider rule apply. */
    const addMed = (m, preset) => {
        setQ('');
        // Rural provider (owner 2026-11-17: they see patients and write medicines in real life): any medicine may go on the
        // পরামর্শপত্র, with a warning only — prescription-only and controlled alike. The pharmacy sees it came from a rural
        // provider and its POS controlled gate (pharmacist check, qty limit, register) still runs — final call at the counter.
        if (isProvider && m.controlled) notify(L(`${m.brand} নিয়ন্ত্রিত ওষুধ — পরামর্শপত্রে যাবে, ফার্মেসিতে ফার্মাসিস্ট যাচাই করে দেবেন আর খাতায় উঠবে। সম্ভব হলে "বড় ডাক্তার দেখান"।`, `${m.brand} is a controlled drug — it goes on the recommendation; the pharmacist checks it and logs it in the register. If possible, use "Refer to doctor".`), 'info');
        else if (isProvider && m.rx) notify(L(`${m.brand} প্রেসক্রিপশনের ওষুধ — পরামর্শপত্রে যাবে, ফার্মাসিস্ট দেখে দেবেন। সন্দেহ হলে "বড় ডাক্তার দেখান"।`, `${m.brand} is a prescription drug — it goes on the recommendation; the pharmacist checks it. If unsure, use "Refer to doctor".`), 'info');
        const hit = safetyChecks([newItem(m)], patient, medOf).find((c) => c.level === 'critical');
        if (hit) {
            const alts = catalog
                .filter((x) => x.id !== m.id && x.category === m.category && !safetyChecks([newItem(x)], patient, medOf).some((c) => c.level === 'critical'))
                .slice(0, 4);
            setHardStop({ med: m, text: hit.text, alts });
            return false;
        }
        const it = newItem(m);
        if (preset?.pattern) Object.assign(it, { pattern: preset.pattern, perDay: perDayOf(preset.pattern) });
        if (preset?.days) it.days = preset.days;
        if (preset?.timing) it.timing = preset.timing;
        if (preset) it.fromLast = false;
        setItems((x) => [...x.filter((i) => i.medicineId !== m.id), it]);
        if (!preset) setOpenKey(it.key); // picked by hand → its dose chips open right there
        return true;
    };
    const upd = (key, changes) => setItems((x) => x.map((i) => (i.key === key ? { ...i, ...changes } : i)));

    const build = (status) => ({
        ...(rxId ? { id: rxId } : {}),
        patientId,
        doctorId: me.id,
        kind: canPrescribe ? 'prescription' : 'recommendation',
        status,
        complaint,
        hpi,
        history: hx,
        oe,
        diagnosis,
        vitals: withUnits(vitals),
        items: items.map((i) => toRxItem(medOf(i.medicineId), i)),
        tests,
        ...(dental.length ? { dental } : {}),
        ...(dentalFiles.length ? { dentalFiles } : {}),
        ...(dentalPaid ? { dentalPaid } : {}),
        ...(isDental && (dental.length || dentalPrevDue) ? { dentalPrevDue, dentalDueAfter: Math.max(0, dentalPrevDue + dentalTotal(dental) - (Number(dentalPaid) || 0)) } : {}),
        ...(dentalConsent && needsConsent(dental) ? { dentalConsent: true } : {}),
        ...(offline ? { pendingSync: true } : {}),
        advice,
        diet,
        referral: ref.on && ref.to ? ref : null,
        followUpDays: Number(fuDays) || null,
        followUp: fu,
        reminders: { on: doseReminder, channel: 'App/SMS' },
        caseId: caseId || draft?.caseId || null,
        apptId: apptLink || null,
        // seen without a serial (home / hospital / anywhere): no chamber on the header, the place in words instead
        chamberId: placeId === 'other' ? null : placeId,
        seenAt: placeId === 'other' ? { kind: 'other', note: placeNote.trim() } : null,
        assistedBy: assisted || null,
        assistedByName: assisted ? doctorOf(assisted)?.name : null,
        issuedAt: null,
    });

    const valid = () => {
        if (!patientId) return notify(L('আগে রোগী বাছুন', 'Pick a patient first'), 'error'), false;
        // a dentist's treatment-only visit (scaling, filling) needs no medicine
        if (!items.length && !dental.length) return notify(isDental ? L('অন্তত একটা ওষুধ বা দাঁতের চিকিৎসা যোগ করুন', 'Add at least one medicine or dental treatment') : L('অন্তত একটি ওষুধ যোগ করুন', 'Add at least one medicine'), 'error'), false;
        return true;
    };

    const saveDraft = () => {
        if (!patientId) return notify(L('আগে রোগী বাছুন', 'Pick a patient first'), 'error');
        const id = saveRx(build(canPrescribe ? 'draft' : 'recommendation'));
        setRxId(id);
        notify(canPrescribe ? L('খসড়া সেভ হয়েছে', 'Draft saved') : L('পরামর্শপত্র সেভ হয়েছে (প্রেসক্রিপশন নয়)', 'Recommendation saved (not a prescription)'));
        return id;
    };

    const finalize = async () => {
        if (!canPrescribe) return;
        if (!valid()) return;
        if (critical.length) return notify(L('অ্যালার্জির ওষুধ আছে — ওষুধটি সরান বা বদলান', 'An allergy medicine is on the list — remove or change it'), 'error');
        // One tap (owner 2026-11-18: 80 patients = 80 needless "are you sure?"). Ask only when something needs a look —
        // a warning on a line, or a referral; otherwise give at once with "ফিরিয়ে নিন" for a few seconds.
        if (checks.length || (ref.on && ref.to)) {
            const ok = await confirmAsk({
                title: L('প্রেসক্রিপশন দেবেন?', 'Give the prescription?'),
                body: L(`${patient?.name || 'রোগী'} · ${digits(items.length)}টি ওষুধ${ref.on && ref.to ? ` · রেফার: ${ref.to}` : ''}${checks.length ? ` · ${digits(checks.length)}টা সতর্কতা দেখে নিয়েছেন তো?` : '।'} দিলে Rx কোড ও QR তৈরি হবে এবং রোগী ফোনে দেখতে পাবেন।`, `${patient?.name || 'Patient'} · ${digits(items.length)} medicine(s)${ref.on && ref.to ? ` · referral: ${ref.to}` : ''}${checks.length ? ` · checked the ${digits(checks.length)} warning(s)?` : '.'} An Rx code and QR will be made and the patient can see it on the phone.`),
                confirmText: L('হ্যাঁ, দিন', 'Yes, give'),
            });
            if (!ok) return;
        }
        const id = saveRx(build('draft'));
        issueRx(id);
        doc_afterIssue(id);
        // say how it reached the patient (app notice is free; SMS only when they have no app) — doctor knows paper isn't the only copy
        const via =
            patient?.id && appHolderOf(st, patient.id)
                ? L('রোগীর অ্যাপে গেছে', 'Sent to the patient\'s app')
                : !patient?.phone
                  ? L('ফোন নম্বর নেই — কাগজটা দিন', 'No phone number — give the paper')
                  : walletOf(st, `doc:${me.id}`).empty
                    ? L('SMS শেষ, যায়নি — কাগজ দিন বা "আবার পাঠান" → WhatsApp', 'No SMS left, not sent — give paper or "Send again" → WhatsApp')
                    : L('কোড SMS-এ গেছে (১টা SMS)', 'Code sent by SMS (1 SMS)');
        setTimeout(() => notify(L(`প্রেসক্রিপশন দেওয়া হয়েছে — ${patient?.name || 'রোগী'} · ${via}`, `Prescription given — ${patient?.name || 'patient'} · ${via}`), { duration: 10000, action: { label: L('ফিরিয়ে নিন', 'Undo'), onClick: () => { st.doc_undoIssue(id); nav(`${D}/rx/new?draft=${id}`); } } }), 50);
        if (ref.on && ref.to)
            st.doc_addReferral({
                doctorId: me.id, patientId, caseId: caseId || draft?.caseId || undefined, rxId: id,
                type: ref.urgency === 'emergency' ? 'emergency' : 'hospital', to: ref.to, reason: ref.reason,
                summary: `${patient?.name}, ${patient?.age} · ${diagnosis || complaint} · ${Object.entries(withUnits(vitals)).filter(([, v]) => v).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(', ')}`,
            });
        // the patient inside the chamber got the prescription → the next one is called by itself (the doctor taps nothing;
        // the consult workspace (onDone) does its own "পরের জন")
        if (!onDone) {
            const inside = (st.appointments || []).find((a) => a.doctorId === me.id && a.patientId === patientId && a.status === 'in' && a.chamberId && new Date(a.at).toDateString() === new Date().toDateString());
            if (inside) st.ch_callNext(me.id, inside.chamberId, { by: 'প্রেসক্রিপশন দেওয়া', auto: true });
        }
        // written from a report the patient sent → the patient hears "নতুন প্রেসক্রিপশন দিয়েছেন" (no second trip)
        if (reportFu) st.doc_reviewReport(reportFu, 'rx', id);
        if (onDone) onDone(id);
        else nav(`${D}/rx/${id}`);
    };

    const askSpecialist = () => {
        if (!patientId) return notify(L('আগে রোগী বাছুন', 'Pick a patient first'), 'error');
        if (items.length) saveDraft();
        let id = caseId || draft?.caseId;
        if (!id) {
            const ai = aiAnalysis({ complaint, vitals, patient });
            id = upsertCase(
                {
                    patientId,
                    openedBy: me.id,
                    status: 'open',
                    urgency: ai.redFlags.length ? 'yellow' : 'green',
                    complaint,
                    vitals: Object.fromEntries(Object.entries(withUnits(vitals)).filter(([, v]) => v)),
                    notes: `${me.name}: ${diagnosis || ''} ${items.length ? `· প্রস্তাবিত: ${items.map((i) => medOf(i.medicineId)?.brand).join(', ')}` : ''}`.trim(),
                    aiSummary: `AI-generated: ${ai.considerations.slice(0, 2).join(', ')}. Missing: ${ai.missing.slice(0, 3).join(', ') || 'none'}. Red flags: ${ai.redFlags.join(', ') || 'none'}. ${ai.route}.`,
                    attachments: [],
                },
                `Case খোলা — ${me.name}`,
            );
        }
        nav(`${D}/specialists?case=${id}`);
    };

    const applyTpl = (t) => {
        setItems(t.items.map(fromRxItem));
        setTests(t.tests || []);
        setAdvice(t.advice || '');
        setFuDays(t.followUpDays || 5);
        if (t.diet) setDiet(t.diet);
        if (t.diagnosis && !diagnosis) setDiagnosis(t.diagnosis);
        if (t.complaint && !complaint) setComplaint(t.complaint);
        setSheet(null);
        notify(L(`“${t.name}” বসানো হয়েছে — রোগী অনুযায়ী মিলিয়ে নিন`, `“${t.name}” applied — adjust for this patient`));
    };

    const myTpl = doc_templates.filter((t) => t.doctorId === me.id);

    // Where the patient is seen: the booking's chamber, else where the doctor sits today, else the first place.
    const [placeId, setPlaceId] = useState(() => {
        const a = (apptId || inside?.id) && st.appointments.find((x) => x.id === (apptId || inside?.id));
        if (draft?.seenAt) return 'other';
        if (draft?.chamberId) return draft.chamberId;
        if (a?.chamberId) return a.chamberId;
        const today = me.chambers.find((c) => !isOnline(c) && dayPlan(me, c, new Date().toISOString(), st.appointments).sits);
        return (today || me.chambers[0])?.id || null;
    });
    const [placeNote, setPlaceNote] = useState(draft?.seenAt?.note || '');
    const [placeMenu, setPlaceMenu] = useState(false);

    /**
     * From the picker: a serial → linked (finishing calls the next one); a new patient "চেম্বারে" → added to today's
     * serial as a walk-in now inside; "সিরিয়াল ছাড়া" → seen anywhere, no serial (home visit, hospital, phone).
     */
    const pickPatient = (id, meta = {}) => {
        setPatientId(id);
        if (meta.apptId) {
            setApptLink(meta.apptId);
            const a = st.appointments.find((x) => x.id === meta.apptId);
            if (a?.chamberId) setPlaceId(a.chamberId);
        } else if (meta.place === 'chamber') {
            const ch = me.chambers.find((c) => c.id === placeId && !isOnline(c)) ? placeId : undefined;
            setApptLink(st.doc_addWalkIn({ doctorId: me.id, patientId: id, mode: 'chamber', status: 'in', chamberId: ch }));
        } else {
            setApptLink(null);
            if (meta.place === 'other') setPlaceId('other');
        }
    };

    // "এক লাইনে লিখুন" → complaint + vitals in their boxes (only fills what it found; never overwrites a filled box).
    const [quick, setQuick] = useState('');
    // Medicines in the same line ("নাপা ১+০+১ ৫ দিন") go to ℞; the rest → complaint + vitals.
    const applyQuick = (text = quick) => {
        const said = String(text).trim();
        if (!said) return;
        // the box looks like a chat (owner 2026-11-18: "chat ta hosse AI ar shate") — so a QUESTION goes to the AI chat
        // (opens beside the pad, this patient attached); everything else is filled by rules for free (AI cost rule)
        if (isQuestion(said)) {
            setQuick('');
            openAi({ topic: 'health', patientId: patientId || undefined, ask: said });
            return notify(L('প্রশ্ন — AI-এর কাছে গেল, পাশে উত্তর আসবে। প্যাড যেমন ছিল তেমনই।', 'A question — sent to AI, the answer comes on the side. The pad is unchanged.'));
        }
        const m = parseMedLines(text, catalog);
        const added = m.meds.filter((x) => addMed(x.med, x)).length;
        const r = parseQuick(m.rest);
        if (r.complaint) setComplaint((c) => (c ? append(', ')(c, r.complaint) : r.complaint));
        setVitals((v) => ({ ...v, ...Object.fromEntries(Object.entries(r.vitals).filter(([k]) => !v[k])) }));
        const n = Object.keys(r.vitals).length;
        notify(L(`বসানো হয়েছে${r.complaint ? ' — সমস্যা' : ''}${n ? ` · ${digits(n)}টা মাপ` : ''}${added ? ` · ${digits(added)}টা ওষুধ` : ''}। দেখে নিন।`, `Filled in${r.complaint ? ' — problem' : ''}${n ? ` · ${digits(n)} reading(s)` : ''}${added ? ` · ${digits(added)} medicine(s)` : ''}. Please check.`));
        setQuick('');
    };

    // No own 🎤 button (owner 2026-11-18): the phone keyboard's mic types Bangla into any pad box. applyQuick + the
    // parsers stay for a later paid "AI scribe" add-on (listens to the visit, fills the pad, doctor checks).

    // ✨ AI খসড়া — suggestions only; each line is a tap. Medicines only from the doctor's own templates / past Rx.
    const [ai, setAi] = useState(null);
    // free plan: a few AI drafts a day (lib/allowance.js); Pro = no limit
    const aiAllow = useAllowance(`doc:${me.id}`, 'ai:doctor_rx');
    const runAi = () => {
        if (!canRun(aiAllow)) return notify(L(`${aiAllow.titleBn} ${aiAllow.nBn}টা ফ্রি AI খসড়া শেষ — ${aiAllow.resetBn} আবার পাবেন। প্রো-তে সীমা নেই।`, `Free AI drafts used up — they come back later. No limit on Pro.`), 'info');
        meter(`doc:${me.id}`, 'ai:doctor_rx'); // one AI draft (lib/usage.js)
        if (quick.trim()) applyQuick();
        // complaint/vitals may have just been set — read them on the next render
        setTimeout(() => setAi('show'), 0);
    };
    const draftAi = ai ? aiRxDraft({ complaint, hpi, vitals, patient, myRx, templates: myTpl }) : null;
    const applyAiBasics = () => {
        if (!draftAi) return;
        setTests((x) => [...new Set([...x, ...draftAi.tests])]);
        setAdvice((c) => draftAi.advice.reduce((acc, t) => addSentence(acc, t), c));
        setFuDays(draftAi.followUpDays);
        notify(L('টেস্ট, উপদেশ আর ফলো-আপ বসানো হয়েছে — দেখে নিন', 'Tests, advice and follow-up filled in — please check'));
    };
    const applySimilar = (x) => {
        setItems(x.items.filter((i) => medOf(i.medicineId)).map((i) => ({ ...fromRxItem(i), override: false })));
        notify(L(`“${x.name}”-এর ওষুধ বসানো হয়েছে — এই রোগীর জন্য ডোজ আর দিন মিলিয়ে নিন`, `Medicines from “${x.name}” added — adjust dose and days for this patient`));
    };

    // "আগের মতো" (owner 2026-11-18): this patient's past prescriptions. The doctor's OWN ones can be placed whole; other
    // doctors' are only viewed and taken one medicine at a time (their reasons are not known here, and the new Rx carries
    // this doctor's name). Placing ADDS — never deletes what is on the pad, never the same medicine twice; safety checks
    // run again. One own Rx and nothing else → placed in one tap; more → a list to look at and pick.
    const pastAll = patient ? prescriptions.filter((r) => r.patientId === patient.id && ['issued', 'dispensed'].includes(r.status) && r.id !== rxId).sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || ''))) : [];
    const pastMine = pastAll.filter((r) => r.doctorId === me.id);
    const pastOther = pastAll.filter((r) => r.doctorId !== me.id);
    const lastRx = pastMine[0] || null;
    const lastAny = pastAll[0] || null;
    const [pastOpen, setPastOpen] = useState(false);
    const [pastView, setPastView] = useState(null);
    const brief = patientId ? briefFor(st, { patientId, doctorId: me.id, apptId: apptLink || undefined }) : null;
    const briefWarn = (brief?.checks || []).filter((c) => c.warn);
    const [tplMenu, setTplMenu] = useState(false);
    const openPadAi = () => (patient ? setSheet('ai') : complaint.trim() || quick.trim() ? runAi() : notify(L('আগে রোগী বাছুন বা অভিযোগ লিখুন', 'Pick a patient or write the complaint first'), 'info'));
    const applyPast = (rx) => {
        const usable = rx.items.filter((i) => medOf(i.medicineId));
        const add = usable.filter((i) => !items.some((x) => x.medicineId === i.medicineId)).map((i) => ({ ...fromRxItem(i), override: false }));
        setItems((x) => [...x, ...add]);
        if (!diagnosis && rx.diagnosis) setDiagnosis(rx.diagnosis);
        if (!tests.length && rx.tests?.length) setTests(rx.tests);
        if (!advice && rx.advice) setAdvice(rx.advice);
        if (rx.followUpDays) setFuDays(rx.followUpDays);
        setPastOpen(false);
        const had = usable.length - add.length;
        notify(L(`${rx.code}-এর ${digits(add.length)}টা ওষুধ বসানো হয়েছে${had ? ` (${digits(had)}টা আগেই ছিল)` : ''} — ডোজ আর দিন দেখে নিন`, `${digits(add.length)} medicine(s) from ${rx.code} added${had ? ` (${digits(had)} already there)` : ''} — check dose and days`));
    };
    const takeOne = (i) => {
        if (items.some((x) => x.medicineId === i.medicineId)) return;
        setItems((x) => [...x, { ...fromRxItem(i), override: false }]);
        notify(L(`${i.name || medOf(i.medicineId)?.brand} বসল — এই রোগীর জন্য ডোজ আর দিন দেখে নিন`, `${i.name || medOf(i.medicineId)?.brand} added — check dose and days for this patient`));
    };
    const repeatLast = () => lastRx && applyPast(lastRx);
    const openPast = () => (pastMine.length === 1 && !pastOther.length ? applyPast(pastMine[0]) : (setPastView(null), setPastOpen(true)));

    // ---------- the paper pad (owner 2026-11-18: "suru thake real pad a write korse mone hoy") ----------
    // Same state, safety and save as before — only the layout is the doctor's own pad: header (doctor + chamber), patient
    // line, left column C/C · O/E · Dx · Ix, right column ℞ lines, advice + follow-up, signature. Everything is a tap.
    const ccParts = splitParts('complaint', complaint);
    const lastCC = ccParts.slice(-1)[0] || '';
    const needDur = !!lastCC && !/[0-9০-৯]|দিন|সপ্তাহ|মাস|day|week/i.test(lastCC);
    const setDur = (d) => setComplaint([...ccParts.slice(0, -1), `${lastCC} — ${d}`].join(', '));
    const addCC = (t) => setComplaint((c) => append(', ')(c, t));
    const dxParts = splitParts('complaint', diagnosis);
    const recentDx = [...new Set(myRx.flatMap((r) => splitParts('complaint', r.diagnosis)))].slice(0, 6);
    const dxChips = [...new Set([...recentDx, ...rxListOf(st, 'dx', me.id)])].filter((d) => !dxParts.includes(d)).slice(0, 8);
    // a diagnosis the doctor has a template for → one tap fills ℞ + tests + advice + follow-up (doctor checks)
    const dxMatch = (t) => t.diagnosis && dxParts.some((d) => t.diagnosis.toLowerCase().includes(d.toLowerCase()) || d.toLowerCase().includes(t.diagnosis.toLowerCase()));
    // own template first; a new doctor (few templates) gets the ready-made one for that diagnosis
    // never offer an adult template for a child (or the other way): "adult / বড়" vs "child / শিশু" in the name
    const child = patient ? patient.age < 12 : null;
    const ageFit = (t) => child == null || (child ? !/adult|বড়/i.test(t.name) : !/child|শিশু/i.test(t.name));
    const starters = myTpl.length < 4 ? STARTER_TPL.filter((s) => (isDental ? s.dental : !s.dental) && ageFit(s) && !myTpl.some((t) => t.diagnosis === s.diagnosis && t.name === s.name)) : [];
    const tplForDx = !items.length && dxParts.length ? myTpl.find((t) => dxMatch(t) && ageFit(t)) || starters.find(dxMatch) : null;
    const place = me.chambers.find((c) => c.id === placeId);
    const lineChecks = (medId) => checks.filter((x) => x.medicineId === medId);
    const otherChecks = checks.filter((x) => !x.medicineId);
    const addedIds = new Set(items.map((i) => i.medicineId));
    const V = { bp: ['BP', 'text', 'mmHg'], temp: ['Temp', 'decimal', '°F'], pulse: ['Pulse', 'numeric', '/min'], weight: ['Wt', 'decimal', 'kg'], spo2: ['SpO₂', 'numeric', '%'], glucose: ['Sugar', 'decimal', 'mmol/L'] };

    // ↻ আগের মতো · রেডিমেড ▾ · ✨ AI (a typing box / own 🎤 were removed — the pad's boxes and the phone keyboard's mic do that)
    const quickButtons = (
                <div data-tour="rx-quick" className="flex flex-wrap items-center gap-2">
                    {pastAll.length > 0 && (
                        <button type="button" onClick={openPast} title={pastMine.length === 1 && !pastOther.length ? L(`আপনার আগের প্রেসক্রিপশন (${lastRx.code}) এক চাপে`, `Your last prescription (${lastRx.code}) in one tap`) : L('আগের প্রেসক্রিপশন — দেখে বেছে বসান', 'Past prescriptions — view and pick')} className="relative inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm ring-1 bg-emerald-50 text-emerald-900 ring-emerald-200">
                            <Repeat className="h-4 w-4" /> {L('আগের মতো', 'As before')}
                            {pastAll.length > 1 && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-emerald-600 px-1 text-[11px] font-semibold text-white">{digits(pastAll.length)}</span>}
                        </button>
                    )}
                    {(myTpl.length > 0 || starters.length > 0) && (
                        <div className="relative">
                            <button type="button" aria-expanded={!!tplMenu} onClick={(e) => {
                                const side = e.currentTarget.getBoundingClientRect().left + 300 > window.innerWidth ? 'right' : 'left'; // read now — React clears currentTarget later
                                setTplMenu((o) => (o ? false : side));
                            }} data-tip={L('টেমপ্লেট — এক চাপে ওষুধ, টেস্ট আর উপদেশ বসে', 'Templates — medicines, tests and advice in one tap')} className="relative inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm ring-1 bg-violet-50 text-violet-900 ring-violet-200">
                                <LayoutTemplate className="h-4 w-4" />
                                <span className="inline-flex items-center gap-0.5">{L('রেডিমেড', 'Ready-made')} <ChevronDown className="h-3.5 w-3.5" /></span>
                            </button>
                            {tplMenu && (
                                <>
                                    <button type="button" aria-label={L('বন্ধ', 'Close')} tabIndex={-1} className="fixed inset-0 z-30 cursor-default" onClick={() => setTplMenu(false)} />
                                    {/* opens toward the side with room — the button sits left on the consult pad, right on the Rx page */}
                                    <div className={`absolute ${tplMenu === 'right' ? 'right-0' : 'left-0'} top-full z-40 mt-1 max-h-80 w-72 overflow-y-auto rounded-xl border border-line bg-white py-1 shadow-xl max-sm:fixed max-sm:inset-x-4 max-sm:top-auto max-sm:mt-12 max-sm:w-auto`}>
                                        {[
                                            ...(myTpl.length ? [{ head: L('আপনার টেমপ্লেট', 'Your templates') }, ...myTpl] : []),
                                            ...(starters.length ? [{ head: L('রেডিমেড (নমুনা) — বসিয়ে মিলিয়ে নিন', 'Ready-made (sample) — apply and adjust') }, ...starters] : []),
                                        ].map((t) =>
                                            t.head ? (
                                                <div key={t.head} className="px-3 pb-0.5 pt-2 text-xs text-muted">{t.head}</div>
                                            ) : (
                                                <button key={t.id} type="button" onClick={() => (applyTpl(t), setTplMenu(false))} className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-violet-50">
                                                    <LayoutTemplate className="h-4 w-4 shrink-0 text-violet-700" />
                                                    <span className="min-w-0 flex-1 truncate">{t.name}</span>
                                                </button>
                                            ),
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                    <button data-tour="rx-ai-draft" type="button" onClick={openPadAi} title={L('AI — খসড়া, ওষুধে সমস্যা, টেস্ট, প্রশ্ন', 'AI — draft, drug problems, tests, questions')} className={cx('relative inline-flex min-h-11 items-center gap-1 rounded-xl px-3 text-sm ring-1 font-medium', ai ? 'bg-violet-700 text-white ring-violet-700' : 'bg-white text-violet-800 ring-violet-200')}>
                        <Sparkles className="h-4 w-4" /> AI
                    </button>
                </div>
    );

    return (
        <div className="space-y-3">
            {header && <PageHeader {...header} className="mb-1" actions={quickButtons} />}
            {offline && (
                <div role="status" className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                    <b>{L('নেট নেই', 'No internet')}</b> — {L('তবু লিখে দিতে পারবেন। প্রেসক্রিপশন এই ফোনে জমা থাকবে, নেট এলে নিজে থেকে রোগী আর ফার্মেসির কাছে যাবে। প্রিন্ট এখনই দিতে পারেন।', 'you can still write and give it. The prescription is kept on this phone and goes to the patient and pharmacy by itself when the net is back. You can print now.')}
                </div>
            )}
            {/* allergy hard stop banner */}
            {critical.length > 0 && (
                <div className="flex items-start gap-3 rounded-2xl border-2 border-rose-400 bg-rose-50 p-3 text-rose-800">
                    <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0" />
                    <div className="text-sm">
                        <div className="font-bold">{L('থামুন — অ্যালার্জির ওষুধ', 'Stop — allergy medicine')}</div>
                        {critical.map((c, i) => (
                            <div key={i}>{c.text}</div>
                        ))}
                        <div className="mt-1 text-xs">{L('ওষুধটি না সরানো পর্যন্ত প্রেসক্রিপশন দেওয়া যাবে না। এটি বন্ধ করা যায় না।', 'The prescription cannot be given until the medicine is removed. This cannot be turned off.')}</div>
                    </div>
                </div>
            )}

            {/* fast row — buttons only (owner 2026-11-18: a typing box / own 🎤 above the pad confused and added
                little — the pad's boxes and the phone keyboard's mic do that). ↻ আগের মতো · রেডিমেড ▾ · ✨ AI — phone: three tiles. */}
            {/* page: the buttons sit in the title row (owner 2026-11-18: "top right button"); inside a consultation (no title) here */}
            <div className={header && !draftAi ? 'hidden' : undefined}>
                {!header && quickButtons}
                {draftAi && (
                    <div data-tour="rx-ai-panel" className="mt-3 space-y-3 rounded-2xl bg-violet-50 p-3 ring-1 ring-violet-200">
                        <div className="flex items-start justify-between gap-2">
                            <div className="text-sm font-semibold text-violet-900">
                                <Sparkles className="mr-1 inline h-4 w-4" /> {L('AI খসড়া', 'AI draft')} <span className="font-normal">{L('— চাপলে প্যাডে বসবে, সিদ্ধান্ত আপনার', '— tap to put on the pad, the decision is yours')}</span>
                            </div>
                            <Button size="icon" variant="ghost" aria-label={L('AI খসড়া বন্ধ', 'Close AI draft')} onClick={() => setAi(null)}>
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                        {draftAi.redFlags.length > 0 && (
                            <div className="rounded-xl bg-rose-50 p-2.5 text-sm text-rose-800 ring-1 ring-rose-200">
                                <b>{L('বিপদচিহ্ন', 'Red flags')}:</b> {draftAi.redFlags.join(' · ')}
                                <div className="text-xs">{draftAi.route}</div>
                            </div>
                        )}
                        {draftAi.missing.length > 0 && (
                            <div className="text-sm">
                                <div className="text-[13px] font-medium text-slate-700">{L('জিজ্ঞেস করে নিন', 'Ask the patient')}</div>
                                <ul className="mt-0.5 list-inside list-disc text-slate-700">
                                    {draftAi.missing.slice(0, 4).map((x) => (
                                        <li key={x}>{x}</li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {draftAi.dx.length > 0 && (
                            <div>
                                <div className="text-[13px] font-medium text-slate-700">{L('সম্ভাব্য রোগনির্ণয় — চাপলে Dx-এ বসবে', 'Possible diagnoses — tap to add to Dx')}</div>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                    {draftAi.dx.map((d) => {
                                        const v = d.split(' — ')[0].split(' (')[0];
                                        const on = dxParts.includes(v);
                                        return (
                                            <button key={d} type="button" aria-pressed={on} onClick={() => setDiagnosis((c) => (on ? c : append(', ')(c, v)))} className={cx(CHIP, 'px-3 text-left', on ? 'bg-ink text-white ring-ink' : 'bg-white ring-violet-200')}>
                                                {on ? '✓ ' : '+ '}
                                                {d}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                        {(draftAi.tests.length > 0 || draftAi.advice.length > 0) && (
                            <div>
                                <div className="text-[13px] font-medium text-slate-700">{L('টেস্ট · উপদেশ · ফলো-আপ', 'Tests · advice · follow-up')}</div>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                    {draftAi.tests.map((t) => (
                                        <button key={t} type="button" aria-pressed={tests.includes(t)} onClick={() => setTests((x) => (x.includes(t) ? x : [...x, t]))} className={cx(CHIP, 'px-3', tests.includes(t) ? 'bg-ink text-white ring-ink' : 'bg-white ring-violet-200')}>
                                            {tests.includes(t) ? '✓' : '+'} {t}
                                        </button>
                                    ))}
                                    {draftAi.advice.map((t) => {
                                        const on = splitParts('advice', advice).includes(t);
                                        return (
                                            <button key={t} type="button" aria-pressed={on} onClick={() => setAdvice((c) => addSentence(c, t))} className={cx(CHIP, 'px-3 text-left', on ? 'bg-ink text-white ring-ink' : 'bg-white ring-violet-200')}>
                                                {on ? '✓' : '+'} {t}
                                            </button>
                                        );
                                    })}
                                    <button type="button" onClick={() => setFuDays(draftAi.followUpDays)} className={cx(CHIP, 'px-3', Number(fuDays) === draftAi.followUpDays ? 'bg-ink text-white ring-ink' : 'bg-white ring-violet-200')}>
                                        {L(`ফলো-আপ ${digits(draftAi.followUpDays)} দিন`, `Follow-up ${digits(draftAi.followUpDays)} days`)}
                                    </button>
                                </div>
                                <Button variant="soft" className="mt-2" onClick={applyAiBasics}>
                                    {L('টেস্ট, উপদেশ, ফলো-আপ সব বসান', 'Add all tests, advice, follow-up')}
                                </Button>
                            </div>
                        )}
                        <div>
                            <div className="text-[13px] font-medium text-slate-700">{L('ওষুধ — আপনার নিজের আগের মতো কেস থেকে', 'Medicines — from your own similar past cases')}</div>
                            {draftAi.similar.length ? (
                                <div className="mt-1 space-y-1.5">
                                    {draftAi.similar.map((x) => (
                                        <button key={`${x.kind}-${x.id}`} type="button" onClick={() => applySimilar(x)} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-white p-2.5 text-left text-sm ring-1 ring-violet-200">
                                            {x.kind === 'tpl' ? <LayoutTemplate className="h-4 w-4 shrink-0 text-violet-700" /> : <Repeat className="h-4 w-4 shrink-0 text-violet-700" />}
                                            <span className="min-w-0 flex-1">
                                                <span className="block font-medium">{x.kind === 'tpl' ? L(`টেমপ্লেট: ${x.name}`, `Template: ${x.name}`) : x.name}</span>
                                                <span className="block truncate text-xs text-muted">{x.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(' · ')}</span>
                                            </span>
                                            <span className="shrink-0 text-xs font-semibold text-violet-700">{L('বসান', 'Apply')}</span>
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <p className="mt-0.5 text-xs text-muted">{L('এমন কেসে আপনার আগের প্রেসক্রিপশন বা টেমপ্লেট নেই — ওষুধ নিজে বাছুন।', 'No past prescription or template of yours for such a case — pick medicines yourself.')}</p>
                            )}
                        </div>
                        <p className="text-xs text-muted">{L('AI নিজে ওষুধ বলে না, রোগনির্ণয়ও ঠিক করে না — শুধু খসড়া। দেওয়ার আগে নিরাপত্তা যাচাই আবার চলবে।', 'AI does not choose medicines or make the diagnosis — only a draft. Safety checks run again before giving.')}</p>
                    </div>
                )}
            </div>

            {/* ================= THE PAD ================= */}
            {/* plain white page (owner 2026-11-18: no ruled lines) — only the header carries the health colour, like a real pad.
                paper-light: stays white in dark mode too — it is the doctor's paper (and prints white) */}
            {/* no overflow-hidden: the pick-lists (ComboSelect) must be able to open past the pad's edge */}
            <div className="paper-light rounded-[1.25rem] bg-white shadow-card ring-1 ring-line">
                {/* header — the doctor's printed pad top: name, degrees, BMDC · the chamber of today */}
                <header className="flex flex-wrap items-start justify-between gap-3 rounded-t-[1.25rem] border-b-2 border-brand-600 bg-brand-50/70 px-4 py-3 sm:px-6">
                    <div className="min-w-0">
                        <div className="font-display text-xl leading-tight text-brand-900">{me.name}</div>
                        {me.degrees && <div className="text-xs text-slate-600">{me.degrees}</div>}
                        <div className="text-xs text-slate-600">{[me.specialty, me.bmdc ? `BMDC ${me.bmdc}` : null].filter(Boolean).join(' · ')}</div>
                        {isProvider && <div className="text-xs font-medium text-amber-800">{L('পরামর্শপত্র — প্রেসক্রিপশন নয়', 'Recommendation — not a prescription')}</div>}
                    </div>
                    <div className="min-w-0 text-right text-xs text-slate-600">
                        {/* where: picked by itself (the serial's chamber → today's chamber → the only one). One line, as on a
                            printed pad. "বদলান" only when the doctor has 2+ places (owner: one chamber = no switch).
                            "অন্য জায়গা" (home visit) also comes from the patient picker / home-visit page. */}
                        <div data-tour="rx-place" className="relative">
                            {placeId === 'other' ? (
                                <div className="flex items-center justify-end gap-1">
                                    <span className="shrink-0 text-slate-500">📍</span>
                                    <input value={placeNote} onChange={(e) => setPlaceNote(e.target.value)} placeholder={L('কোথায়? যেমন রোগীর বাসা, মিরপুর', 'Where? e.g. patient\'s home, Mirpur')} aria-label={L('কোথায় দেখছেন', 'Where you are seeing')} className="h-9 w-56 max-w-full rounded-lg border border-line px-2 text-right text-xs outline-none focus:border-brand-500" />
                                </div>
                            ) : (
                                <>
                                    <div className="font-medium text-slate-800">📍 {place ? (isOnline(place) ? L('অনলাইন পরামর্শ', 'Online consultation') : place.name) : ''}</div>
                                    {place?.address && <div className="ml-auto max-w-72 truncate">{place.address}</div>}
                                </>
                            )}
                            {me.chambers.length > 1 && (
                                <button type="button" aria-expanded={placeMenu} onClick={() => setPlaceMenu((o) => !o)} className="mt-0.5 inline-flex min-h-8 items-center gap-0.5 text-xs font-medium text-brand-700">
                                    {L('বদলান', 'Change')} <ChevronDown className="h-3.5 w-3.5" />
                                </button>
                            )}
                            {placeMenu && (
                                <div className="absolute right-0 top-full z-30 mt-1 w-64 overflow-hidden rounded-xl border border-line bg-white text-left shadow-xl">
                                    {[...me.chambers.map((c) => ({ id: c.id, l: isOnline(c) ? L('অনলাইন', 'Online') : c.name, s: isOnline(c) ? '' : c.address })), { id: 'other', l: L('অন্য জায়গা', 'Other place'), s: L('রোগীর বাসা / হাসপাতাল — সিরিয়াল ছাড়া', 'Patient\'s home / hospital — no serial') }].map((o) => (
                                        <button key={o.id} type="button" aria-pressed={placeId === o.id} onClick={() => (setPlaceId(o.id), setPlaceMenu(false))} className={cx('flex min-h-11 w-full flex-col items-start justify-center px-3 py-1.5 text-sm hover:bg-slate-50', placeId === o.id && 'bg-brand-50')}>
                                            <span className="font-medium">{o.l}</span>
                                            {o.s && <span className="text-xs text-muted">{o.s}</span>}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* patient line — name, age/sex, weight, date (as on paper) */}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-dashed border-line px-4 py-2.5 text-sm sm:px-6">
                    {patient ? (
                        <>
                            <span><span className="text-muted">{L('নাম', 'Name')}:</span> <b>{patient.name}</b></span>
                            <span><span className="text-muted">{L('বয়স', 'Age')}:</span> {ageSex(patient)}</span>
                            <span><span className="text-muted">{L('ওজন', 'Weight')}:</span> {vitals.weight ? `${digits(vitals.weight)} ${L('কেজি', 'kg')}` : patient.weight ? `${digits(patient.weight)} ${L('কেজি', 'kg')}` : '—'}</span>
                            <span><span className="text-muted">{L('তারিখ', 'Date')}:</span> {fmtDate(new Date().toISOString())}</span>
                            {patient.allergies?.map((a) => <Badge key={a} tone="red">{L('অ্যালার্জি', 'Allergy')}: {a}</Badge>)}
                            {(() => {
                                const a = apptLink && st.appointments.find((x) => x.id === apptLink);
                                return a ? <Badge tone={a.status === 'in' ? 'green' : 'slate'}>{a.status === 'in' ? L('ভেতরে আছেন', 'Inside') : L('সিরিয়াল', 'Serial')}{a.serial ? ` · ${digits(a.serial)}` : ''}</Badge> : placeId === 'other' ? <Badge>{L('সিরিয়াল ছাড়া', 'No serial')}</Badge> : null;
                            })()}
                            <span className="ml-auto flex gap-1">
                                {/* আগেরবার — last visit, since then, check today + past prescriptions, in one drawer beside the pad */}
                                <Button size="sm" variant="ghost" onClick={() => setSheet('history')}>
                                    <History className="h-4 w-4" /> {brief?.last ? L(`আগেরবার · ${brief.ago ? `${digits(brief.ago)} দিন আগে` : 'আজ'}`, `Last visit · ${brief.ago ? `${digits(brief.ago)} days ago` : 'today'}`) : L('ইতিহাস', 'History')}
                                </Button>
                                {!pid0 && !cc && <Button size="sm" variant="outline" onClick={() => setSheet('patient')}>{inside && patientId === inside.patientId ? L('অন্য রোগী', 'Other patient') : L('বদলান', 'Change')}</Button>}
                            </span>
                        </>
                    ) : (
                        <>
                            <span className="text-muted">{L('রোগী বাছাই করা হয়নি', 'No patient picked')}</span>
                            <Button size="sm" data-tour="rx-pick-patient" onClick={() => setSheet('patient')}><UserRound className="h-4 w-4" /> {L('রোগী বাছুন', 'Pick patient')}</Button>
                        </>
                    )}
                    {assisted && <Badge tone="violet">{L('সাথে আছেন', 'With')}: {doctorOf(assisted)?.name}</Badge>}
                </div>
                {/* only what must not be missed stays in view (worse since last time, a report out of range) */}
                {briefWarn.length > 0 && (
                    <button type="button" onClick={() => setSheet('history')} className="flex w-full items-start gap-2 border-b border-dashed border-line bg-amber-50 px-4 py-2 text-left text-sm text-amber-900 sm:px-6">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span className="min-w-0 flex-1"><b>{L('আজ দেখবেন', 'Check today')}:</b> {briefWarn.map((c) => c.text).join(' · ')}</span>
                        <span className="shrink-0 text-xs font-medium">{L('সব দেখুন', 'See all')}</span>
                    </button>
                )}

                {/* dentist: the tooth chart gets the pad's full width (32 teeth do not fit a narrow column) */}
                {isDental && (
                    <div className="border-b border-line px-4 py-3 sm:px-6">
                        <PadSection title="Dental" bn={L('দাঁত — কোন দাঁতে কী', 'Teeth — what on which tooth')}>
                            <DentalChart history={dentalHistory} prevDue={dentalPrevDue} consent={dentalConsent} setConsent={setDentalConsent} risks={dentalRisks} advice={listOf('dentalAdvice')} adviceText={advice} onAdvice={(a) => setAdvice((c) => (c.includes(a) ? c : addSentence(c, a)))} files={dentalFiles} setFiles={setDentalFiles} paid={dentalPaid} setPaid={setDentalPaid} rows={dental} setRows={setDental} procs={listOf('dentalProc')} onNewProc={keepNew('dentalProc')} childAge={patient && patient.age < 12} prices={me.dentalPrices || {}} onPrice={(proc, unit) => (me.dentalPrices || {})[proc] !== unit && st.doc_updateDoctor(me.id, { dentalPrices: { ...(me.dentalPrices || {}), [proc]: unit } }, `${proc} — দাম মনে রাখা হলো`)} />
                        </PadSection>
                    </div>
                )}
                {/* ---------- phone: one summary line — tap opens the sheet (the same fields, nothing duplicated) ---------- */}
                {(() => {
                    const vit = [vitals.bp && `BP ${digits(vitals.bp)}`, vitals.temp && `${digits(vitals.temp)}°F`, vitals.weight && `${digits(vitals.weight)} ${L('কেজি', 'kg')}`, vitals.spo2 && `SpO₂ ${digits(vitals.spo2)}%`].filter(Boolean).join(' · ');
                    const parts = [
                        ['pad-cc', L('অভিযোগ', 'Complaint'), complaint],
                        ['pad-oe', L('মাপ', 'Exam'), vit || oe],
                        ['pad-dx', isProvider ? L('মূল্যায়ন', 'Assessment') : L('রোগ', 'Diagnosis'), diagnosis],
                        ['pad-ix', L('টেস্ট', 'Tests'), tests.join(', ')],
                    ];
                    return (
                        <div className="border-b border-line px-4 py-2 md:hidden">
                            {parts.some(([, , v]) => v) && (
                                <button type="button" onClick={() => openNotes()} className="flex w-full items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-left text-sm">
                                    <span className="min-w-0 flex-1 space-y-0.5">
                                        {parts.filter(([, , v]) => v).map(([k, l, v]) => (
                                            <span key={k} className="block truncate"><span className="text-xs text-muted">{l}:</span> {v}</span>
                                        ))}
                                    </span>
                                    <Pencil className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                                </button>
                            )}
                            {/* what is still empty — one tap opens the sheet at that part */}
                            {parts.some(([, , v]) => !v) && (
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {parts.filter(([, , v]) => !v).map(([k, l]) => (
                                        <button key={k} type="button" onClick={() => openNotes(k)} className="min-h-9 rounded-full bg-white px-3 text-xs text-brand-700 ring-1 ring-brand-200">
                                            + {l}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })()}
                {notesOpen && <div className="fixed inset-0 z-[55] bg-black/30 md:hidden" onClick={() => setNotesOpen(false)} aria-hidden="true" />}
                <div className="grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
                    {/* ---------- left column: C/C · O/E · Dx · Ix · history (phone: bottom sheet) ---------- */}
                    <div
                        role={notesOpen ? 'dialog' : undefined}
                        aria-label={notesOpen ? L('রোগীর বিবরণ', 'Patient notes') : undefined}
                        className={cx(
                            'space-y-4 border-b border-line px-4 py-4 sm:px-6 md:static md:z-auto md:block md:max-h-none md:overflow-visible md:rounded-none md:border-b-0 md:border-r md:pb-4 md:shadow-none',
                            notesOpen ? 'fixed inset-x-0 bottom-0 z-[60] max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white pb-8 shadow-2xl' : 'hidden md:block',
                        )}
                    >
                        {/* phone sheet header: jump to a part · done */}
                        <div className="sticky -top-4 z-10 -mx-4 -mt-4 border-b border-line bg-white px-4 pb-2 pt-3 md:hidden">
                            <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-300" aria-hidden="true" />
                            <div className="flex items-center gap-2">
                                <span className="flex-1 font-semibold">{L('রোগীর বিবরণ', 'Patient notes')}</span>
                                <Button size="sm" onClick={() => setNotesOpen(false)}>{L('হয়ে গেছে', 'Done')}</Button>
                            </div>
                            <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto">
                                {[['pad-cc', L('অভিযোগ', 'Complaint')], ['pad-oe', L('মাপ', 'Exam')], ['pad-dx', isProvider ? L('মূল্যায়ন', 'Assessment') : L('রোগ', 'Diagnosis')], ['pad-ix', L('টেস্ট', 'Tests')]].map(([k, l]) => (
                                    <button key={k} type="button" onClick={() => document.getElementById(k)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="min-h-9 shrink-0 rounded-full bg-slate-100 px-3 text-xs">
                                        {l}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <PadSection id="pad-cc" title="C/C" bn={L('অভিযোগ', 'Complaint')}>
                            {ccParts.length > 0 && (
                                <ul className="mb-1.5 space-y-0.5 text-[15px]">
                                    {ccParts.map((t) => (
                                        <li key={t} className="group flex items-center gap-1.5">
                                            <span aria-hidden="true">•</span> <span className="min-w-0 flex-1">{t}</span>
                                            <button type="button" aria-label={L(`${t} সরান`, `Remove ${t}`)} onClick={() => setComplaint(ccParts.filter((x) => x !== t).join(', '))} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-rose-600"><X className="h-3.5 w-3.5" /></button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {needDur && (
                                <div className="mb-1.5 flex flex-wrap items-center gap-1">
                                    <span className="text-xs text-muted">{lastCC} — {L('কত দিন?', 'how long?')}</span>
                                    {DURATIONS.map((d) => <button key={d} type="button" onClick={() => setDur(d)} className="min-h-9 rounded-full bg-sky-50 px-2.5 text-xs text-sky-900 ring-1 ring-sky-200">{d}</button>)}
                                </div>
                            )}
                            <ComboSelect multi options={listOf('cc')} selected={ccParts} onPick={addCC} onCustom={keepNew('cc')} addLabel={L('নতুন অভিযোগ যোগ করুন', 'Add new complaint')} placeholder={L('অভিযোগ খুঁজুন বা লিখুন', 'Search or type a complaint')} aria-label={L('অভিযোগ যোগ', 'Add complaint')} />
                            <QuickChips kind="complaint" favs={favs.complaint || []} recent={recent.complaint} current={lastCC} onFav={fav('complaint')} onPick={addCC} />
                            {/* Admin's common list only while the doctor has few favourites / recent of their own */}
                            <div className="mt-1.5 flex flex-wrap gap-1">
                                {((favs.complaint || []).length + recent.complaint.length < 6 ? listOf('cc') : []).filter((t) => !ccParts.some((x) => x.startsWith(t)) && !(favs.complaint || []).includes(t) && !recent.complaint.includes(t)).slice(0, 8).map((t) => (
                                    <button key={t} type="button" onClick={() => addCC(t)} className="min-h-9 rounded-full bg-white px-2.5 text-xs ring-1 ring-line hover:ring-brand-300">+ {t}</button>
                                ))}
                            </div>
                        </PadSection>

                        <PadSection id="pad-oe" title="O/E" bn={L('পরীক্ষা ও মাপ', 'Examination')}>
                            <div className="grid grid-cols-3 gap-1.5">
                                {Object.keys(V).map((k) => (
                                    <label key={k} className="block">
                                        <span className="block text-[11px] text-muted">{V[k][0]} <span className="opacity-70">{V[k][2]}</span></span>
                                        <input inputMode={V[k][1]} value={vitals[k]} onChange={(e) => setVitals({ ...vitals, [k]: e.target.value })} className="h-10 w-full rounded-lg border border-line bg-white/80 px-2 text-[15px] outline-none focus:border-brand-500" />
                                    </label>
                                ))}
                            </div>
                            <textarea className="mt-1.5 min-h-12 w-full rounded-lg border border-line bg-white/80 p-2 text-[15px] outline-none focus:border-brand-500" value={oe} onChange={(e) => setOe(e.target.value)} placeholder="Anaemia, Jaundice, Chest clear…" aria-label={L('পরীক্ষায় যা পেলেন', 'Examination findings')} />
                            <QuickChips kind="oe" favs={favs.oe || []} recent={recent.oe} current={splitParts('oe', oe).slice(-1)[0]} onFav={fav('oe')} onPick={(t) => setOe((c) => append('\n')(c, t))} />
                        </PadSection>

                        <PadSection id="pad-dx" title={isProvider ? 'Assessment' : 'Dx'} bn={isProvider ? L('মূল্যায়ন (আনুমানিক)', 'Assessment (provisional)') : L('রোগনির্ণয়', 'Diagnosis')}>
                            {dxParts.length > 0 && (
                                <div className="mb-1.5 flex flex-wrap gap-1">
                                    {dxParts.map((d) => (
                                        <span key={d} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-ink pl-3 text-sm text-white">
                                            {d}
                                            <button type="button" aria-label={L(`${d} সরান`, `Remove ${d}`)} onClick={() => setDiagnosis(dxParts.filter((x) => x !== d).join(', '))} className="grid h-9 w-8 place-items-center opacity-70"><X className="h-3 w-3" /></button>
                                        </span>
                                    ))}
                                </div>
                            )}
                            <ComboSelect multi options={[...new Set([...recentDx, ...listOf('dx')])]} selected={dxParts} onPick={(d) => setDiagnosis((c) => append(', ')(c, d))} onCustom={keepNew('dx')} addLabel={L('নতুন রোগনির্ণয় যোগ করুন', 'Add new diagnosis')} placeholder={L('রোগনির্ণয় খুঁজুন বা লিখুন', 'Search or type a diagnosis')} aria-label={L('রোগনির্ণয়', 'Diagnosis')} />
                            <div className="mt-1.5 flex flex-wrap gap-1">
                                {dxChips.map((d) => (
                                    <button key={d} type="button" onClick={() => setDiagnosis((c) => append(', ')(c, d))} className="min-h-9 rounded-full bg-white px-2.5 text-xs ring-1 ring-line hover:ring-brand-300">{recentDx.includes(d) && <History className="mr-0.5 inline h-3 w-3" />}+ {d}</button>
                                ))}
                            </div>
                            {tplForDx && (
                                <button type="button" onClick={() => applyTpl(tplForDx)} className="mt-2 flex min-h-11 w-full items-center gap-2 rounded-xl bg-violet-50 px-3 text-left text-sm text-violet-900 ring-1 ring-violet-200">
                                    <LayoutTemplate className="h-4 w-4 shrink-0" /> <span className="flex-1">{String(tplForDx.id).startsWith('ST-') ? L('রেডিমেড টেমপ্লেট (নমুনা)', 'Ready-made template (sample)') : L('এই রোগে আপনার টেমপ্লেট', 'Your template for this diagnosis')} "<b>{tplForDx.name}</b>" — {L('এক চাপে ℞, টেস্ট, উপদেশ বসান', 'add ℞, tests, advice in one tap')}</span>
                                </button>
                            )}
                        </PadSection>

                        <PadSection id="pad-ix" title="Ix" bn={L('পরীক্ষা করাবেন', 'Investigations')}>
                            {tests.length > 0 && (
                                <div className="mb-1.5 flex flex-wrap gap-1">
                                    {tests.map((t) => (
                                        <span key={t} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-ink pl-3 text-xs text-white">
                                            {t}
                                            <button type="button" aria-label={L(`${t} সরান`, `Remove ${t}`)} onClick={() => setTests((x) => x.filter((y) => y !== t))} className="grid h-9 w-8 place-items-center opacity-70"><X className="h-3 w-3" /></button>
                                        </span>
                                    ))}
                                </div>
                            )}
                            <QuickChips kind="tests" favs={favs.tests || []} recent={recent.tests} onFav={fav('tests')} isSelected={(t) => tests.includes(t)} onPick={(t) => setTests((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))} />
                            <ComboSelect multi className="mt-1.5" options={listOf('tests')} selected={tests} onPick={(t) => setTests((x) => (x.includes(t) ? x : [...x, t]))} onCustom={keepNew('tests')} addLabel={L('নতুন টেস্ট যোগ করুন', 'Add new test')} placeholder={L('টেস্ট খুঁজুন বা লিখুন', 'Search or type a test')} aria-label={L('টেস্ট যোগ', 'Add test')} />
                        </PadSection>

                        <More label={L('ইতিহাস — P/H, D/H, F/H, কবে থেকে', 'History — P/H, D/H, F/H, HPI')} defaultOpen={!!(hpi || hx.drug || hx.family)}>
                            <div className="space-y-2">
                                <Field label={<Lbl bn={L('আগের রোগ', 'Past illness')} abbr="P/H" />}><Input value={hx.past} onChange={(e) => setHx({ ...hx, past: e.target.value })} placeholder="DM, HTN, Asthma…" /></Field>
                                <Field label={<Lbl bn={L('চলমান ওষুধ', 'Current medicines')} abbr="D/H" />}><Input value={hx.drug} onChange={(e) => setHx({ ...hx, drug: e.target.value })} placeholder={L('এখন যে ওষুধ খাচ্ছেন', 'Medicines being taken now')} /></Field>
                                {lastAny && (
                                    <button type="button" className={cx(CHIP, 'bg-slate-50 px-3 ring-line')} onClick={() => setHx({ ...hx, drug: append(', ')(hx.drug, lastAny.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(', ')) })}>
                                        {L('+ আগের প্রেসক্রিপশনের ওষুধ', '+ Medicines from last prescription')} ({lastAny.code})
                                    </button>
                                )}
                                <Field label={<Lbl bn={L('পরিবারে রোগ', 'Family history')} abbr="F/H" />}><Input value={hx.family} onChange={(e) => setHx({ ...hx, family: e.target.value })} placeholder={L('বাবা-মা: DM, HTN…', 'Parents: DM, HTN…')} /></Field>
                                <Field label={<Lbl bn={L('কবে থেকে, কীভাবে', 'Since when, how')} abbr="HPI" />}>
                                    <textarea className="min-h-14 w-full rounded-xl border border-line bg-white p-2.5 text-[15px] outline-none focus:border-brand-500" value={hpi} onChange={(e) => setHpi(e.target.value)} placeholder={L('কবে থেকে, কী করলে বাড়ে/কমে, সাথে অন্য লক্ষণ…', 'Since when, what makes it better/worse, other symptoms…')} />
                                </Field>
                            </div>
                        </More>
                    </div>

                    {/* ---------- right column: ℞ ---------- */}
                    <div className="px-4 py-4 sm:px-6">
                        <div className="flex items-center justify-between gap-2">
                            <span aria-hidden="true" className="font-display text-4xl leading-none text-brand-700">℞</span>
                            <FormPopover
                                title={L('টেমপ্লেট হিসেবে সেভ', 'Save as template')}
                                placement="bottom-end"
                                saveText={L('সেভ', 'Save')}
                                saveDisabled={!tplName.trim()}
                                onOpenChange={(o) => !o && setTplName('')}
                                onSave={() => {
                                    doc_saveTemplate({ doctorId: me.id, name: tplName, diagnosis, complaint, items: items.map(({ key, ...i }) => i), tests, advice, diet, followUpDays: Number(fuDays) || null });
                                    setTplName('');
                                }}
                                trigger={({ ref: r, props }) => (
                                    <Button ref={r} {...props} size="sm" variant="ghost" disabled={!items.length}>
                                        <BookmarkPlus className="h-4 w-4" /> {L('টেমপ্লেট রাখুন', 'Save template')}
                                    </Button>
                                )}
                            >
                                <Field label={L('টেমপ্লেটের নাম', 'Template name')} hint={L('রোগনির্ণয় লিখলে পরের বার নিজে থেকে প্রস্তাব দেবে — রোগী অনুযায়ী মিলিয়ে নেবেন', 'With a diagnosis it is suggested next time by itself — adjust per patient')}>
                                    <Input autoFocus value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder={diagnosis || L('যেমন: Viral fever (child)', 'e.g. Viral fever (child)')} />
                                </Field>
                            </FormPopover>
                        </div>

                        <ol className="mt-2 space-y-1.5">
                            {items.map((it, n) => {
                                const m = medOf(it.medicineId);
                                const c = calcQty(m, it);
                                const pat = it.pattern || patternOf(it.perDay, it.timing);
                                const lc = lineChecks(it.medicineId);
                                const flagged = lc.some((x) => x.level === 'critical');
                                const open = openKey === it.key;
                                // "একবারে কত" shows inside the pattern, as the doctor writes it (owner): ২টা করে → ০+০+২, ½ করে → ½+০+½
                                const showPat = patWithDose(pat, it.doseQty, isLiquid(m));
                                const total = c.sos ? `${digits(it.sosQty || 0)} ${unitName(c.unit, getFormatLang())}` : fmtQty(it.override ? Number(it.qty) || c.qty : c.qty, c.unit);
                                return (
                                    <li key={it.key} className={cx('rounded-xl px-2 py-1.5', flagged ? 'bg-rose-50 ring-1 ring-rose-300' : open ? 'bg-white ring-1 ring-brand-200' : 'hover:bg-white/70')}>
                                        <div className="flex items-start gap-1">
                                            <button type="button" onClick={() => setOpenKey(open ? null : it.key)} aria-expanded={open} className="min-w-0 flex-1 text-left">
                                                <span className="block text-[15px]">
                                                    <span className="text-muted">{digits(n + 1)}.</span> <span className="text-xs text-slate-500">{FORM_ABBR[String(m?.form || '').split(' ')[0]] || m?.form}</span> <b>{m?.brand}</b> {m?.strength && !String(m.brand).includes(String(m.strength).split(' ')[0]) && <span className="text-sm text-muted">{m.strength}</span>}
                                                </span>
                                                <span className="block pl-5 text-sm text-slate-700">
                                                    {c.sos ? ['দরকার হলে', it.timing].filter(Boolean).join(' — ') : [Number(it.everyDays) > 1 ? freqBn(it.everyDays) : null, digits(showPat), it.timing, `${digits(it.days)} দিন`].filter(Boolean).join(' — ')}{isLiquid(m) && !c.sos ? ` (${digits(it.doseQty)} ml করে)` : ''} <span className="text-xs text-muted">(মোট {total})</span>
                                                    {it.instruction ? ` · ${it.instruction}` : ''}
                                                </span>
                                                {lc.map((x, i) => (
                                                    <span key={i} className={cx('mt-0.5 flex gap-1 pl-5 text-xs', x.level === 'critical' ? 'text-rose-700' : x.level === 'warn' ? 'text-amber-800' : 'text-sky-700')}>
                                                        {x.level === 'critical' ? <ShieldAlert className="h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="h-3.5 w-3.5 shrink-0" />} {x.text}
                                                    </span>
                                                ))}
                                            </button>
                                            <Button size="icon" variant="ghost" onClick={() => setItems((x) => x.filter((i) => i.key !== it.key))} aria-label={L(`${m?.brand || 'ওষুধ'} সরান`, `Remove ${m?.brand || 'medicine'}`)}>
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                        {open && (
                                            <div className="mt-1 space-y-1.5 pl-5">
                                                <Pick options={[...chips('pattern'), 'SOS'].map((p) => ({ value: p, label: p === 'SOS' ? L('দরকারে', 'SOS') : digits(patWithDose(p, it.doseQty, isLiquid(m))) }))} value={pat} onChange={(p) => upd(it.key, { pattern: p, perDay: perDayOf(p) })} top={4} uses={usage.pattern} valueLabel={(p) => digits(patWithDose(p, it.doseQty, isLiquid(m)))} />
                                                {/* row 2: how much each time (½ for children / elderly; ml for syrups) + before / after food */}
                                                <div className="flex flex-wrap gap-x-4">
                                                    <Pick
                                                        options={chips(isLiquid(m) ? 'doseMl' : 'doseTab').map((v) => ({ value: v, label: isLiquid(m) ? `${digits(v)} ml` : pickLabel('rx.doseTab', v) }))}
                                                        value={Number(it.doseQty)}
                                                        onChange={(v) => upd(it.key, { doseQty: v })}
                                                    />
                                                    <Pick allowNone options={chips('food').map((t) => ({ value: t, label: t }))} value={it.timing} onChange={(t) => upd(it.key, { timing: t })} />
                                                </div>
                                                {/* row 3: how often (daily on the row; weekly / every N days behind "+ সপ্তাহে / পরপর") + how many days (rest behind a bare +) */}
                                                {it.perDay !== 'SOS' && (
                                                    <div className="flex flex-wrap gap-x-4">
                                                        <Pick
                                                            options={chips('every').map((v) => ({ value: v, label: freqBn(v) }))}
                                                            value={Number(it.everyDays) || 1}
                                                            onChange={(v) => upd(it.key, { everyDays: v, ...(v >= 7 && Number(it.days) < v * 2 ? { days: v * 4 } : {}) })}
                                                            top={1}
                                                            uses={usage.every}
                                                            valueLabel={freqBn}
                                                            moreLabel={L('সপ্তাহে / পরপর', 'Weekly / alternate')}
                                                            custom={(done) => <NumAdd before={L('প্রতি', 'Every')} after={L('দিনে ১ দিন', 'days')} placeholder={L('৩', '3')} done={done} onSet={(n) => { upd(it.key, { everyDays: n, ...(n >= 7 && Number(it.days) < n * 2 ? { days: n * 4 } : {}) }); }} />}
                                                        />
                                                        {Number(it.everyDays) >= 7 ? (
                                                            <Pick options={chips('weeks').map((d) => ({ value: d, label: pickLabel('rx.weeks', d) }))} value={Number(it.days)} onChange={(d) => upd(it.key, { days: d })} top={2} uses={usage.days} valueLabel={(d) => L(`${digits(d)} দিন`, `${digits(d)} days`)} moreLabel="" custom={(done) => <NumAdd after={L('দিন', 'days')} placeholder={L('৪২', '42')} done={done} onSet={(d) => { upd(it.key, { days: d }); }} />} />
                                                        ) : (
                                                            <Pick options={chips('days').map((d) => ({ value: d, label: L(`${digits(d)} দিন`, `${digits(d)} days`) }))} value={Number(it.days)} onChange={(d) => upd(it.key, { days: d })} top={3} uses={usage.days} valueLabel={(d) => L(`${digits(d)} দিন`, `${digits(d)} days`)} moreLabel="" custom={(done) => <NumAdd after={L('দিন', 'days')} placeholder={L('২১', '21')} done={done} onSet={(d) => { upd(it.key, { days: d }); }} />} />
                                                        )}
                                                    </div>
                                                )}
                                                <More label={L('একবারে কত, অন্য সময়, নির্দেশ, মোট বদলান', 'Dose, other time, instruction, change total')} defaultOpen={!!it.instruction || it.override}>
                                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                                        <Field label={<Lbl bn={L('একবারে কত', 'Per dose')} abbr={isLiquid(m) ? 'ml' : baseUnitOf(m)} />}>
                                                            <Input inputMode="decimal" value={it.doseQty} onChange={(e) => upd(it.key, { doseQty: e.target.value })} />
                                                        </Field>
                                                        {it.perDay !== 'SOS' && (
                                                            <Field label={L('কত দিন (নিজে)', 'Days (custom)')}>
                                                                <Input inputMode="numeric" value={it.days} onChange={(e) => upd(it.key, { days: e.target.value.replace(/\D/g, '') })} />
                                                            </Field>
                                                        )}
                                                        {/* type anything ("ব্যথা হলে", "জ্বর ১০০°F-এর বেশি হলে") or pick — the doctor's own words come back next time */}
                                                        <Field label={L('কখন (অন্য)', 'When (other)')} className="col-span-2">
                                                            <ComboSelect value={it.timing} options={timingOptions} onPick={(t) => upd(it.key, { timing: t })} onCustom={keepNew('when')} addLabel={L('নতুন সময় / অবস্থা যোগ করুন', 'Add new time / condition')} placeholder={L('খুঁজুন বা লিখুন', 'Search or type')} aria-label={L('কখন খাবেন', 'When to take')} />
                                                        </Field>
                                                        <Field label={<Lbl bn={L('কীভাবে নেবেন', 'How to take')} abbr="Route" />} className="col-span-2">
                                                            <ComboSelect value={it.route} options={routeOptions} onPick={(t) => upd(it.key, { route: t })} onCustom={keepNew('route')} addLabel={L('নতুন পথ যোগ করুন', 'Add new route')} placeholder={L('খুঁজুন বা লিখুন', 'Search or type')} aria-label={L('কীভাবে নেবেন', 'How to take')} />
                                                        </Field>
                                                    </div>
                                                    <Field label={L('বিশেষ নির্দেশ', 'Special instruction')} className="mt-2">
                                                        <Input value={it.instruction} onChange={(e) => upd(it.key, { instruction: e.target.value })} placeholder={L('যেমন: জ্বর ১০০°F-এর বেশি হলে', 'e.g. if fever above 100°F')} />
                                                    </Field>
                                                    {c.sos ? (
                                                        <label className="mt-1 flex min-h-11 items-center gap-2 text-sm">{L('দরকার হলে — মোট', 'SOS — total')} <Input inputMode="numeric" className="w-20" value={it.sosQty} onChange={(e) => upd(it.key, { sosQty: e.target.value.replace(/\D/g, '') })} /> {unitName(c.unit, getFormatLang())}</label>
                                                    ) : (
                                                        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                                                            <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={it.override} onChange={(e) => upd(it.key, { override: e.target.checked, qty: it.qty || c.qty })} /> {L('মোট পরিমাণ নিজে দেব', 'Set total quantity myself')}
                                                            {it.override && <Input inputMode="numeric" aria-label={L('মোট পরিমাণ', 'Total quantity')} className="w-20" value={it.qty} onChange={(e) => upd(it.key, { qty: e.target.value.replace(/\D/g, '') })} />}
                                                        </label>
                                                    )}
                                                </More>
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>

                        {/* write the next medicine — on the pad itself */}
                        <div className="relative mt-2">
                            <Search className="absolute left-2 top-3 h-4 w-4 text-slate-400" />
                            <CoachMark id="doc-rx-med" block text={L('এখানে ওষুধের নাম লিখে বাছুন। কতবার আর কত দিন চাপলে মোট কত লাগবে, নিজে হিসাব হবে।', 'Type and pick the medicine here. Tap how often and how many days — the total is calculated by itself.')}>
                                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={items.length ? L('+ আরেকটা ওষুধ লিখুন…', '+ Type another medicine…') : L('+ ওষুধ লিখুন — নাম বা জেনেরিক (Napa, Omeprazole…)', '+ Type a medicine — brand or generic (Napa, Omeprazole…)')} aria-label={L('ওষুধ খুঁজুন', 'Search medicine')} className="h-11 w-full border-b-2 border-dashed border-brand-300 bg-transparent pl-8 pr-2 text-[15px] outline-none focus:border-brand-600" />
                            </CoachMark>
                            {(results.length > 0 || q.trim().length >= 2) && (
                                <div className="absolute inset-x-0 top-12 z-20 max-h-72 overflow-y-auto rounded-xl border border-line bg-white shadow-xl">
                                    {results.map((m) => (
                                        <button key={m.id} onClick={() => addMed(m)} className="flex min-h-12 w-full items-center justify-between gap-2 border-b border-line px-3 py-2.5 text-left last:border-0 hover:bg-slate-50">
                                            <div className="min-w-0">
                                                <div className="font-medium">{m.brand} <span className="text-xs text-muted">{m.strength}</span></div>
                                                <div className="truncate text-xs text-muted">{m.generic} · {m.form} · {m.company}</div>
                                            </div>
                                            {m.custom ? <Badge tone="violet">{L('আপনার লেখা', 'Added by you')}</Badge> : m.catalogOnly ? <Badge>{L('সব ওষুধের লিস্ট', 'Full medicine list')}</Badge> : m.rx ? <Badge tone="blue">Rx</Badge> : <Badge>OTC</Badge>}
                                        </button>
                                    ))}
                                    {q.trim().length >= 2 && (
                                        <button type="button" onClick={() => setNewMed({ brand: q.trim(), generic: '', strength: '', form: 'Tablet', company: '' })} className="flex min-h-12 w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-brand-700 hover:bg-slate-50">
                                            <Plus className="h-4 w-4 shrink-0" /> {L(`“${q.trim()}” লিস্টে নেই — নতুন ওষুধ হিসেবে লিখুন`, `“${q.trim()}” is not in the list — add as a new medicine`)}
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                        {recentMeds.filter((m) => !addedIds.has(m.id)).length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center gap-1">
                                <span className="text-xs text-muted">{L('প্রায়ই দেন', 'You often give')}:</span>
                                {recentMeds.filter((m) => !addedIds.has(m.id)).map((m) => (
                                    <button key={m.id} type="button" onClick={() => addMed(m)} className="min-h-9 rounded-full bg-white px-2.5 text-xs ring-1 ring-line hover:ring-brand-300">+ {m.brand}</button>
                                ))}
                            </div>
                        )}
                        <button type="button" onClick={() => openAi({ topic: 'medicine' })} className="mt-1 inline-flex min-h-9 items-center gap-1 text-xs font-medium text-violet-700">
                            <Sparkles className="h-3.5 w-3.5" /> {L('কোনো ওষুধ নিয়ে প্রশ্ন? AI-কে জিজ্ঞেস করুন', 'A question about a medicine? Ask AI')}
                        </button>
                        <Modal open={!!newMed} onClose={() => setNewMed(null)} title={L('লিস্টের বাইরের ওষুধ', 'Medicine not in the list')}>
                            {newMed && (
                                <div className="space-y-3">
                                    <p className="rounded-xl bg-violet-50 p-2.5 text-xs text-violet-900 ring-1 ring-violet-200">{L('এখনই প্রেসক্রিপশনে লেখা যাবে। শুধু আপনি দেখবেন, ফার্মেসি নাম দেখে নিজের লিস্টে খুঁজে নেবে। Admin দেখে সবার লিস্টে তুললে সবাই পাবেন।', 'You can write it on the prescription now. Only you see it; the pharmacy finds it in its own list by name. Once Admin adds it to the main list, everyone gets it.')}</p>
                                    <Field label={L('ব্র্যান্ড নাম *', 'Brand name *')}><Input autoFocus value={newMed.brand} onChange={(e) => setNewMed({ ...newMed, brand: e.target.value })} /></Field>
                                    <div className="grid grid-cols-2 gap-3">
                                        <Field label={L('জেনেরিক *', 'Generic *')}><Input value={newMed.generic} onChange={(e) => setNewMed({ ...newMed, generic: e.target.value })} placeholder="Ketotifen" /></Field>
                                        <Field label={L('শক্তি', 'Strength')}><Input value={newMed.strength} onChange={(e) => setNewMed({ ...newMed, strength: e.target.value })} placeholder="1 mg" /></Field>
                                        <Field label={L('রূপ', 'Form')}>
                                            <Select value={newMed.form} onChange={(e) => setNewMed({ ...newMed, form: e.target.value })}>
                                                {['Tablet', 'Capsule', 'Syrup', 'Suspension', 'Drops', 'Injection', 'Cream', 'Ointment', 'Inhaler', 'Sachet'].map((x) => <option key={x}>{x}</option>)}
                                            </Select>
                                        </Field>
                                        <Field label={L('কোম্পানি (ঐচ্ছিক)', 'Company (optional)')}><Input value={newMed.company} onChange={(e) => setNewMed({ ...newMed, company: e.target.value })} /></Field>
                                    </div>
                                    <Button
                                        className="w-full"
                                        disabled={!newMed.brand.trim() || !newMed.generic.trim()}
                                        onClick={() => {
                                            const id = st.master_addCustom({ owner: { kind: 'doctor', id: me.id, name: me.name }, med: newMed });
                                            addMed({ id, ...newMed, brand: newMed.brand.trim(), generic: newMed.generic.trim(), pack: [{ unit: newMed.form === 'Capsule' ? 'Capsule' : /syrup|susp|drop/i.test(newMed.form) ? 'Bottle' : 'Tablet', base: 1 }], custom: true });
                                            setNewMed(null);
                                        }}
                                    >
                                        <Plus className="h-4 w-4" /> {L('প্রেসক্রিপশনে যোগ করুন', 'Add to prescription')}
                                    </Button>
                                </div>
                            )}
                        </Modal>

                        {/* checks that belong to no single line (same medicine already running from another doctor …) */}
                        {otherChecks.length > 0 && (
                            <ul className="mt-2 space-y-1 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900 ring-1 ring-amber-200">
                                {otherChecks.map((x, i) => <li key={i} className="flex gap-1.5"><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {x.text}</li>)}
                            </ul>
                        )}
                        {ongoing.length > 0 && (
                            <div className="mt-2 rounded-xl bg-slate-50 p-2.5 text-xs ring-1 ring-line">
                                <div className="mb-1 font-medium text-slate-700">{L('আগের ওষুধ — এখনো চলছে (রোগীর ফোনে রিমাইন্ডার যাচ্ছে)', 'Earlier medicines — still running (reminders going to the patient\'s phone)')}</div>
                                <ul className="space-y-1">
                                    {ongoing.map((o) => (
                                        <li key={`${o.rxId}|${o.idx}`} className="flex items-center gap-2">
                                            <span className={cx('min-w-0 flex-1 truncate', o.stopped && 'text-muted line-through')}>{o.name} <span className="text-muted">· {o.by}</span></span>
                                            {o.stopped ? (
                                                <button type="button" onClick={() => st.rx_resumeLine(o.rxId, o.idx)} className="min-h-9 shrink-0 px-2 font-medium text-brand-700">{L('বন্ধ · ফিরিয়ে নিন', 'Stopped · undo')}</button>
                                            ) : (
                                                <button type="button" onClick={() => st.rx_stopLine(o.rxId, o.idx, 'doctor', me.name)} className="min-h-9 shrink-0 rounded-lg px-2.5 font-medium text-rose-700 ring-1 ring-rose-200">{L('বন্ধ', 'Stop')}</button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {items.length > 0 && !checks.length && <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> {L('অ্যালার্জি, একই ওষুধ দুবার, ওষুধে-ওষুধে বিক্রিয়া — সমস্যা নেই', 'Allergy, duplicate drug, drug interaction — no problem')}</p>}
                        {/* a child's syrup: the label dose by weight, one tap to use it (the doctor still decides) */}
                        {patient?.age < 12 &&
                            items
                                .map((it) => ({ it, d: childSyrupDose(medOf(it.medicineId), vitals.weight || patient.weight) }))
                                .filter((x) => x.d)
                                .map(({ it, d }) => (
                                    <div key={d.text} className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-sky-50 p-2 text-xs text-sky-900 ring-1 ring-sky-200">
                                        <span className="min-w-0 flex-1">⚖️ {L('লেবেল অনুযায়ী হিসাব', 'Per-label dose')} — {d.text}</span>
                                        {Number(it.doseQty) !== d.ml && (
                                            <button type="button" onClick={() => upd(it.key, { doseQty: d.ml })} className="min-h-9 shrink-0 rounded-full bg-white px-3 font-medium text-sky-900 ring-1 ring-sky-300">
                                                {L(`${digits(d.ml)} ml বসান`, `Set ${digits(d.ml)} ml`)}
                                            </button>
                                        )}
                                    </div>
                                ))}

                        {/* advice + follow-up — bottom of the pad */}
                        <div className="mt-5 space-y-3 border-t border-dashed border-line pt-3">
                            <PadSection title="Advice" bn={L('উপদেশ', 'Advice')}>
                                <textarea className="min-h-12 w-full rounded-lg border border-line bg-white/80 p-2 text-[15px] outline-none focus:border-brand-500" value={advice} onChange={(e) => setAdvice(e.target.value)} placeholder={L('প্রচুর পানি পান করুন…', 'Drink plenty of water…')} aria-label={L('উপদেশ', 'Advice')} />
                                <QuickChips kind="advice" favs={favs.advice || []} recent={recent.advice} current={splitParts('advice', advice).slice(-1)[0]} onFav={fav('advice')} onPick={(t) => setAdvice((c) => addSentence(c, t))} />
                                <ComboSelect multi className="mt-1.5" options={listOf('advice')} selected={splitParts('advice', advice)} onPick={(t) => setAdvice((c) => addSentence(c, t))} onCustom={keepNew('advice')} addLabel={L('নতুন উপদেশ যোগ করুন', 'Add new advice')} placeholder={L('উপদেশ খুঁজুন বা লিখুন', 'Search or type advice')} aria-label={L('উপদেশ যোগ', 'Add advice')} />
                                <More className="mt-1" label={L('খাবারের নিয়ম, রেফার', 'Diet, referral')} defaultOpen={!!diet || ref.on}>
                                    <Field label={L('খাবারের নিয়ম', 'Diet')}>
                                        <textarea className="min-h-14 w-full rounded-xl border border-line bg-white p-2.5 text-[15px] outline-none focus:border-brand-500" value={diet} onChange={(e) => setDiet(e.target.value)} placeholder={L('তেল-মশলা কম, চিনি এড়িয়ে চলুন…', 'Less oil and spice, avoid sugar…')} />
                                    </Field>
                                    <QuickChips kind="diet" favs={favs.diet || []} recent={recent.diet} current={splitParts('diet', diet).slice(-1)[0]} onFav={fav('diet')} onPick={(t) => setDiet((c) => addSentence(c, t))} />
                                    <div className="mt-3">
                                        <Toggle checked={ref.on} onChange={(v) => setRef({ ...ref, on: v })} label={L('অন্য জায়গায় পাঠান (রেফার)', 'Refer elsewhere')} hint={L('বিশেষজ্ঞ / হাসপাতালে পাঠাতে — প্রেসক্রিপশনে ছাপা হবে', 'To a specialist / hospital — printed on the prescription')} />
                                        {ref.on && (
                                            <div className="mt-2 space-y-3">
                                                <Field label={L('কোথায় / কার কাছে', 'Where / to whom')}><Input value={ref.to} onChange={(e) => setRef({ ...ref, to: e.target.value })} placeholder={L('যেমন: Cardiologist, NICVD', 'e.g. Cardiologist, NICVD')} /></Field>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {['Cardiologist — NICVD, Sher-e-Bangla Nagar', 'Endocrinologist — BIRDEM', 'Pulmonologist — NIDCH, Mohakhali', 'Paediatrician — Dhaka Shishu Hospital', 'DMCH Emergency'].map((x) => (
                                                        <button key={x} type="button" className={cx(CHIP, 'px-3 text-left', ref.to === x ? 'bg-ink text-white ring-ink' : 'ring-line')} onClick={() => setRef({ ...ref, to: x })}>{x}</button>
                                                    ))}
                                                </div>
                                                <Field label={L('কারণ', 'Reason')}><Input value={ref.reason} onChange={(e) => setRef({ ...ref, reason: e.target.value })} placeholder={L('যেমন: Chest pain — ECG-তে ST change', 'e.g. Chest pain — ST change on ECG')} /></Field>
                                                <Segmented options={[{ value: 'routine', label: L('সাধারণ', 'Routine') }, { value: 'urgent', label: L('তাড়াতাড়ি', 'Urgent') }, { value: 'emergency', label: L('জরুরি', 'Emergency') }]} value={ref.urgency} onChange={(v) => setRef({ ...ref, urgency: v })} />
                                                {ref.urgency === 'emergency' && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{L('জরুরি হলে রোগীকে এখনই হাসপাতালে পাঠান — প্রেসক্রিপশনের অপেক্ষা করবেন না।', 'In an emergency send the patient to hospital now — do not wait for the prescription.')}</p>}
                                            </div>
                                        )}
                                    </div>
                                </More>
                            </PadSection>
                            <div className="flex flex-wrap items-center gap-1.5 text-sm">
                                <span className="font-semibold">{L('আবার আসবেন', 'Come back')}:</span>
                                {(isDental ? [3, 7, 14, 30, 180] : [3, 5, 7, 14, 30]).map((d) => (
                                    <button key={d} type="button" aria-pressed={Number(fuDays) === d} onClick={() => setFuDays(d)} className={cx('min-h-9 min-w-9 rounded-full px-2.5 text-sm ring-1', Number(fuDays) === d ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{d === 180 ? L('৬ মাস (চেকআপ)', '6 months (check-up)') : digits(d)}</button>
                                ))}
                                <input inputMode="numeric" aria-label={L('কত দিন পর', 'After how many days')} className="h-9 w-14 rounded-lg border border-line px-2" value={fuDays ?? ''} onChange={(e) => setFuDays(e.target.value.replace(/\D/g, ''))} />
                                <span>{L('দিন পর', 'days later')}</span>
                            </div>
                            <p className="text-xs text-sky-900">
                                {L('নিজে থেকে', 'Automatic')}: {L({ notification: 'অ্যাপে খোঁজ নেবে', message: 'SMS-এ খোঁজ নেবে', ai: 'AI খোঁজ নেবে', doctor: 'আপনি নিজে খোঁজ নেবেন' }[fu.method], { notification: 'checks in on the app', message: 'checks in by SMS', ai: 'AI checks in', doctor: 'you check in yourself' }[fu.method])}
                                {fu.reminder ? L(' · ১ দিন আগে মনে করানো', ' · reminder 1 day before') : ''}
                                {doseReminder ? L(' · ওষুধের রিমাইন্ডার', ' · medicine reminders') : ''}
                            </p>
                            <More label={L('খোঁজ নেওয়ার নিয়ম বদলান', 'Change follow-up check rule')}>
                                <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('কীভাবে খোঁজ নেবেন', 'How to check in')}</span>
                                <Segmented options={FU_METHODS} value={fu.method} onChange={(v) => setFu({ ...fu, method: v })} />
                                {fu.method === 'ai' && <p className="mt-1 text-xs text-muted">{L('AI শুধু আপনার ঠিক করা প্রশ্ন করবে; নতুন ওষুধ বলবে না, বিপদ দেখলে আপনাকে জানাবে।', 'AI asks only your set questions; it never suggests new medicines and tells you if it sees danger.')}</p>}
                                <div className="mt-3">
                                    <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('কী জিজ্ঞেস করবে', 'What to ask')}</span>
                                    <CheckGroup options={ASK_OPTIONS} value={fu.ask} onChange={(v) => setFu({ ...fu, ask: v })} />
                                </div>
                                <div className="mt-3">
                                    <span className="mb-1 block text-[13px] font-medium text-slate-700">{L('কখন আপনাকে জানাবে', 'When to alert you')}</span>
                                    <CheckGroup options={ESCALATE_OPTIONS} value={fu.escalate} onChange={(v) => setFu({ ...fu, escalate: v })} />
                                </div>
                                <div className="mt-2 divide-y divide-line">
                                    <Toggle checked={fu.reminder} onChange={(v) => setFu({ ...fu, reminder: v })} label={L('রোগীকে ১ দিন আগে মনে করানো', 'Remind the patient 1 day before')} />
                                    <Toggle checked={doseReminder} onChange={setDoseReminder} label={L('ওষুধ খাওয়ার রিমাইন্ডার', 'Medicine reminders')} hint={L('অ্যাপে প্রতি ডোজে · অ্যাপে না থাকলে একবার SMS', 'Each dose in the app · one SMS if not on the app')} />
                                </div>
                            </More>
                        </div>
                    </div>
                </div>

                {/* signature line — as on paper */}
                <footer className="flex flex-wrap items-end justify-between gap-3 border-t border-line px-4 py-3 text-xs text-muted sm:px-6">
                    <span>{L('দেওয়ার পরে Rx কোড ও QR তৈরি হবে — যেকোনো ফার্মেসিতে কোড বললেই ওষুধ।', 'After giving, an Rx code and QR are made — any pharmacy gives the medicines with the code.')}</span>
                    <span className="text-right">
                        <span className="block font-display text-base text-slate-700">{me.name}</span>
                        {L('স্বাক্ষর', 'Signature')}
                    </span>
                </footer>
            </div>

            {/* Provider: same AI engine as the pharmacy Care Desk — decision support for the recommendation or the escalation. */}
            {isProvider && <AiPanel input={{ complaint, history: [hpi, hx.past, hx.drug].filter(Boolean).join('. '), vitals, patient }} compact />}

            {/* actions — StickyBar on the page (above the bottom nav, FAB flattens); inline when embedded in a consultation */}
            {(() => {
                const buttons = (
                    <>
                        <Button variant="outline" className="flex-1 sm:flex-none" onClick={saveDraft}>
                            <Save className="h-4 w-4" /> {L('সেভ', 'Save')}
                        </Button>
                        {canPrescribe ? (
                            // the Rx is ready (patient + a medicine/treatment, no allergy stop) → the one next step glows once
                            <Button className={cx('flex-[2] sm:flex-none', attnClass(!!patientId && (items.length > 0 || dental.length > 0) && !critical.length))} variant={critical.length ? 'danger' : 'primary'} onClick={finalize}>
                                {critical.length ? <ShieldAlert className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />} {critical.length ? L('অ্যালার্জি — বন্ধ', 'Allergy — blocked') : L('প্রেসক্রিপশন দিন', 'Give prescription')}
                            </Button>
                        ) : (
                            <Button data-tour="prov-escalate" className="flex-[2] sm:flex-none" onClick={askSpecialist}>
                                <Network className="h-4 w-4" /> {L('বড় ডাক্তার দেখান', 'Refer to doctor')}
                            </Button>
                        )}
                        {canPrescribe && me.type !== 'specialist' && (
                            <Button variant="ghost" className="shrink-0 px-3" onClick={askSpecialist} aria-label={L('বিশেষজ্ঞকে জিজ্ঞেস করুন', 'Ask a specialist')} title={L('বিশেষজ্ঞকে জিজ্ঞেস করুন', 'Ask a specialist')}>
                                <Network className="h-4 w-4" /> <span className="hidden sm:inline">{L('বিশেষজ্ঞকে জিজ্ঞেস করুন', 'Ask a specialist')}</span>
                            </Button>
                        )}
                    </>
                );
                return embedded ? (
                    <div data-tour="rx-actions" className="flex flex-wrap gap-2">
                        {buttons}
                    </div>
                ) : (
                    <StickyBar data-tour="rx-actions">{buttons}</StickyBar>
                );
            })()}

            {/* আগের প্রেসক্রিপশন (owner 2026-11-18: "multi thakle list … view kore deka jabe") */}
            <Modal open={pastOpen} onClose={() => setPastOpen(false)} title={L('আগের প্রেসক্রিপশন', 'Past prescriptions')} subtitle={patient ? L(`${patient.name} — দেখে একটা বেছে বসান`, `${patient.name} — view and pick one`) : undefined} mobile="sheet" closeOnOutside>
                <div className="space-y-4">
                    {[
                        ['mine', L('আপনার লেখা — "বসান" চাপলে পুরোটা প্যাডে যোগ হয়', 'Yours — "Apply" adds it all to the pad'), pastMine],
                        ['other', L('অন্য ডাক্তারের — দেখে দরকারি ওষুধ একটা একটা নিন', 'Other doctors\' — take the needed medicines one by one'), pastOther],
                    ].map(([k, head, list]) =>
                        list.length ? (
                            <section key={k}>
                                <h3 className="mb-1.5 text-xs font-semibold text-slate-500">{head}</h3>
                                <div className="space-y-2">
                                    {list.slice(0, 12).map((rx, idx) => {
                                        const open = pastView === rx.id;
                                        const ago = rx.issuedAt ? Math.max(0, Math.round((Date.now() - new Date(rx.issuedAt)) / 864e5)) : null;
                                        const names = rx.items.map((i) => i.name || medOf(i.medicineId)?.brand).filter(Boolean);
                                        return (
                                            <div key={rx.id} className={cx('rounded-xl ring-1', k === 'mine' && idx === 0 ? 'ring-emerald-300' : 'ring-line')}>
                                                <div className="flex items-start gap-2 p-3">
                                                    <button type="button" aria-expanded={open} onClick={() => setPastView(open ? null : rx.id)} className="min-w-0 flex-1 text-left">
                                                        <span className="block text-sm font-medium">{rx.diagnosis || rx.complaint || L('প্রেসক্রিপশন', 'Prescription')}</span>
                                                        <span className="block text-xs text-muted">
                                                            {rx.issuedAt ? fmtDate(rx.issuedAt) : ''}
                                                            {ago != null ? ` · ${ago ? L(`${digits(ago)} দিন আগে`, `${digits(ago)} days ago`) : L('আজ', 'today')}` : ''}
                                                            {k === 'other' ? ` · ${doctorOf(rx.doctorId)?.name || L('অন্য ডাক্তার', 'another doctor')}` : ''} · {L(`${digits(names.length)}টা ওষুধ`, `${digits(names.length)} medicines`)}
                                                        </span>
                                                        {!open && <span className="mt-0.5 block truncate text-xs text-slate-600">{names.join(' · ')}</span>}
                                                        <span className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-medium text-brand-700">
                                                            {open ? L('বন্ধ করুন', 'Close') : L('দেখুন', 'View')} {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                                                        </span>
                                                    </button>
                                                    {k === 'mine' && (
                                                        <Button size="sm" variant={idx === 0 ? undefined : 'outline'} className="shrink-0" onClick={() => applyPast(rx)}>
                                                            {L('বসান', 'Apply')}
                                                        </Button>
                                                    )}
                                                </div>
                                                {open && (
                                                    <div className="space-y-1.5 border-t border-dashed border-line px-3 py-2 text-sm">
                                                        {rx.items.map((i, n) => {
                                                            const m = medOf(i.medicineId);
                                                            const on = items.some((x) => x.medicineId === i.medicineId);
                                                            return (
                                                                <div key={n} className="flex items-center gap-2">
                                                                    <span className="min-w-0 flex-1">
                                                                        <b>{i.name || m?.brand}</b> <span className="text-xs text-slate-600">— {doseLineBn(i)}</span>
                                                                    </span>
                                                                    {k === 'other' && m && (
                                                                        <Button size="sm" variant={on ? 'ghost' : 'soft'} disabled={on} className="shrink-0" onClick={() => takeOne(i)}>
                                                                            {on ? L('✓ আছে', '✓ Added') : L('+ নিন', '+ Take')}
                                                                        </Button>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                        {rx.tests?.length > 0 && <div className="text-xs text-slate-600">{L('টেস্ট', 'Tests')}: {rx.tests.join(', ')}</div>}
                                                        {rx.advice && <div className="text-xs text-slate-600">{L('উপদেশ', 'Advice')}: {rx.advice}</div>}
                                                        {rx.followUpDays ? <div className="text-xs text-slate-600">{L(`আবার আসতে বলেছিলেন: ${digits(rx.followUpDays)} দিন পর`, `Asked to come back: after ${digits(rx.followUpDays)} days`)}</div> : null}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        ) : null,
                    )}
                </div>
            </Modal>
            <PadAi onDraft={runAi} draftOk={!!(complaint.trim() || quick.trim())} draftFree={<FreeLine a={aiAllow} />} dentalHistory={isDental ? dentalHistory : null} dentalPrevDue={dentalPrevDue} open={sheet === 'ai'} onClose={() => setSheet(null)} patient={patient} complaint={complaint} hpi={hpi} vitals={vitals} items={items} medOf={medOf} checks={checks} tests={tests} onAddTests={(t) => setTests((x) => [...new Set([...x, ...t])])} notify={notify} />
            <PatientPicker open={sheet === 'patient'} onClose={() => setSheet(null)} onPick={pickPatient} showToday />
            {/* patient history beside the Rx — drawer keeps the prescription visible */}
            <DetailDrawer
                open={sheet === 'history' && !!patient}
                onClose={() => setSheet(null)}
                title={L('রোগীর ইতিহাস', 'Patient history')}
                subtitle={patient ? `${patient.name} · ${ageSex(patient)} · ${digits(patient.phone)}` : undefined}
                badges={patient ? [...(patient.allergies || []).map((a) => ({ tone: 'red', label: L(`অ্যালার্জি: ${a}`, `Allergy: ${a}`) })), ...(patient.chronic || []).map((a) => ({ tone: 'amber', label: a }))] : undefined}
                actions={patient ? [{ label: L('পুরো ইতিহাস', 'Full history'), icon: History, variant: 'outline', onClick: () => nav(`${D}/patients/${patient.id}`) }] : undefined}
                sections={
                    patient
                        ? [
                              ...(brief
                                  ? [
                                        {
                                            key: 'brief',
                                            title: L('আগেরবার থেকে এখন পর্যন্ত', 'Since the last visit'),
                                            content: <FollowUpBrief bare patientId={patient.id} doctorId={me.id} apptId={apptLink || undefined} onRx={lastRx ? () => (repeatLast(), setSheet(null)) : undefined} rxLabel={lastRx ? L(`আগের ওষুধ বসান (${lastRx.code})`, `Apply last medicines (${lastRx.code})`) : undefined} />,
                                        },
                                    ]
                                  : []),
                              {
                                  key: 'rx',
                                  title: L('আগের প্রেসক্রিপশন', 'Past prescriptions'),
                                  content: (() => {
                                      const past = prescriptions.filter((r) => r.patientId === patient.id && ['issued', 'dispensed'].includes(r.status) && r.id !== rxId).sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')));
                                      if (!past.length) return <p className="text-sm text-muted">{L('আগের প্রেসক্রিপশন নেই', 'No past prescriptions')}</p>;
                                      return (
                                          <div className="space-y-2">
                                              {past.slice(0, 8).map((r) => (
                                                  <div key={r.id} className="rounded-xl border border-line p-2.5 text-sm">
                                                      <div className="flex items-center justify-between gap-2">
                                                          <span className="font-medium">
                                                              <span className="font-mono text-xs">{r.code}</span> · {doctorOf(r.doctorId)?.name}
                                                          </span>
                                                          <span className="text-xs text-muted">{r.issuedAt ? fmtDate(r.issuedAt) : ''}</span>
                                                      </div>
                                                      {(r.diagnosis || r.complaint) && <div className="text-xs text-slate-600">{r.diagnosis || r.complaint}</div>}
                                                      <div className="text-xs text-muted">{r.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(', ')}</div>
                                                      <button
                                                          type="button"
                                                          className={cx(CHIP, 'mt-1 bg-slate-50 px-3 ring-line')}
                                                          onClick={() => {
                                                              setHx((h) => ({ ...h, drug: append(', ')(h.drug, r.items.map((i) => i.name || medOf(i.medicineId)?.brand).join(', ')) }));
                                                              notify(L('চলমান ওষুধে যোগ হয়েছে', 'Added to current medicines'));
                                                          }}
                                                      >
                                                          {L('+ চলমান ওষুধে যোগ', '+ Add to current medicines')}
                                                      </button>
                                                  </div>
                                              ))}
                                          </div>
                                      );
                                  })(),
                              },
                              {
                                  key: 'visits',
                                  title: L('ভিজিট ও রিপোর্ট', 'Visits & reports'),
                                  content: (() => {
                                      const visits = (st.doc_visits || []).filter((v) => v.patientId === patient.id).slice(0, 6);
                                      const reports = (st.doc_reports || []).filter((r) => r.patientId === patient.id).slice(0, 6);
                                      if (!visits.length && !reports.length) return <p className="text-sm text-muted">{L('রেকর্ড নেই', 'No records')}</p>;
                                      return (
                                          <ul className="space-y-1.5 text-sm">
                                              {visits.map((v) => (
                                                  <li key={v.id || v.at}>
                                                      <span className="text-xs text-muted">{fmtDate(v.at)}</span> — {v.complaint || L('দেখা হয়েছে', 'Seen')}
                                                  </li>
                                              ))}
                                              {reports.map((r) => (
                                                  <li key={r.id}>
                                                      📎 <b>{r.name}</b> — {r.result}
                                                  </li>
                                              ))}
                                          </ul>
                                      );
                                  })(),
                              },
                          ]
                        : []
                }
            />
            <Modal
                open={!!hardStop}
                onClose={() => setHardStop(null)}
                title={L('থামুন — অ্যালার্জি', 'Stop — allergy')}
                mobile="sheet"
                footer={
                    <Button variant="outline" className="w-full" onClick={() => setHardStop(null)}>
                        {L('ঠিক আছে, যোগ করব না', 'OK, I will not add it')}
                    </Button>
                }
            >
                {hardStop && (
                    <div className="space-y-3">
                        <div className="flex items-start gap-3 rounded-xl border-2 border-rose-400 bg-rose-50 p-3 text-rose-800">
                            <ShieldAlert className="h-7 w-7 shrink-0" />
                            <div>
                                <div className="font-bold">{L(`${hardStop.med.brand} যোগ করা যাবে না`, `${hardStop.med.brand} cannot be added`)}</div>
                                <div className="text-sm">{hardStop.text}</div>
                                <div className="mt-1 text-xs">{L('অ্যালার্জির ওষুধ জোর করে যোগ করা যায় না — রোগীর নিরাপত্তার জন্য বন্ধ থাকে।', 'An allergy medicine cannot be forced in — it stays blocked for patient safety.')}</div>
                            </div>
                        </div>
                        {hardStop.alts.length > 0 && (
                            <div>
                                <div className="mb-1 text-[13px] font-medium">{L('একই ধরনের নিরাপদ বিকল্প', 'Safe alternatives of the same kind')} ({hardStop.med.category})</div>
                                <div className="space-y-1.5">
                                    {hardStop.alts.map((m) => (
                                        <button
                                            key={m.id}
                                            onClick={() => {
                                                setItems((x) => [...x, newItem(m)]);
                                                setHardStop(null);
                                                notify(L(`${m.brand} যোগ হয়েছে — dose রিভিউ করুন`, `${m.brand} added — review the dose`));
                                            }}
                                            className="flex min-h-12 w-full items-center justify-between rounded-xl border border-line px-3 py-2.5 text-left hover:bg-slate-50"
                                        >
                                            <span>
                                                <span className="font-medium">{m.brand}</span> <span className="text-xs text-muted">{m.strength}</span>
                                                <span className="block text-xs text-muted">
                                                    {m.generic} · {m.company}
                                                </span>
                                            </span>
                                            <Plus className="h-4 w-4 text-brand-700" />
                                        </button>
                                    ))}
                                </div>
                                <p className="mt-1 text-xs text-muted">{L('শুধু সাহায্য — বিকল্প বাছাই ডাক্তারের সিদ্ধান্ত।', 'Only a help — choosing the alternative is the doctor\'s decision.')}</p>
                            </div>
                        )}
                    </div>
                )}
            </Modal>
        </div>
    );
}

/** Route page: /doctor/rx/new?patient=&appt=&case=&draft=&fu= (fu = a report follow-up this Rx answers) */
export default function RxBuilderPage() {
    const [sp] = useSearchParams();
    const { canPrescribe, L } = useDoc();
    const key = `${sp.get('patient')}-${sp.get('case')}-${sp.get('draft')}-${sp.get('appt')}`;
    return (
        <div>
            <RxBuilder
                header={{
                    title: canPrescribe ? 'প্রেসক্রিপশন লিখুন' : 'পরামর্শপত্র লিখুন',
                    en: canPrescribe ? 'Prescription' : 'Recommendation',
                    subtitle: canPrescribe ? L('ডোজ দিন — মোট কত লাগবে নিজে হিসাব হবে, দরকারে বদলাতে পারবেন', 'Set the dose — the total is calculated by itself, you can change it') : L('আপনি প্রেসক্রিপশন দিতে পারেন না — পরামর্শ লিখে বড় ডাক্তারের কাছে পাঠান', 'You cannot give prescriptions — write a recommendation and send to a doctor'),
                }}
                key={key} patientId={sp.get('patient') || undefined} caseId={sp.get('case') || undefined} draftId={sp.get('draft') || undefined} apptId={sp.get('appt') || undefined} assistedBy={sp.get('assisted') || undefined} reportFu={sp.get('fu') || undefined} />
        </div>
    );
}
