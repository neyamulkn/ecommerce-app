// Post composer: step 1 = big icon type picker, step 2 = only the fields that type needs.
// Defaults: my area + my local group. AI screening runs while typing (spam / misinformation / dose / emergency).

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, EyeOff, Facebook, ShieldAlert, Siren, Lightbulb, Check, X, Plus, Trash2, Camera, Lock, Stethoscope } from 'lucide-react';
import { Button, Modal, Select, QtyStepper } from '../../ui/kit';
import { cx } from '../../lib/format';
import { areaText, placeLabel } from '../../lib/names';
import { searchMeds } from '../../lib/search';
import { GenericName, MedName } from '../../ui/Names';
import { aiScreen, STRIKE_LIMIT } from '../../mock/slices/community';
import {
    C, POST_TYPES, TONE, typeOf, AREAS, similarPosts, bn, reputation, ANON_TYPES, JOURNEY_STEPS, SUPPORT_KINDS, HELPLINES, FAKE_PROBLEMS, NEED_BY,
    VOICE_SAMPLE, privacyOf,
} from './lib';
import { useCom, Stars, Switch, VoiceRecorder } from './ui';

const inputCls = 'h-12 w-full rounded-2xl border border-line bg-white px-4 text-[15px] outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100';
const Label = ({ children }) => <div className="mb-1 text-[13px] font-medium text-slate-700">{children}</div>;

/** Big (44px) single-choice buttons — Segmented is too small for thumbs here. */
function ChoiceRow({ value, onChange, options }) {
    return (
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
            {options.map((o) => (
                <button key={o.value} type="button" onClick={() => onChange(o.value)} className={cx('min-h-11 rounded-xl px-2 text-sm font-medium ring-1 transition', value === o.value ? 'bg-ink text-white ring-ink' : 'bg-white text-slate-700 ring-line')}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

const PLACEHOLDER = {
    question: ['আপনার প্রশ্নটি লিখুন', 'যেমন: মিরপুরে ভালো শিশু বিশেষজ্ঞ কে?'],
    doctor_rec: ['এক লাইনে কেন ভালো লেগেছে', 'যেমন: ধৈর্য নিয়ে শোনেন, অপ্রয়োজনীয় টেস্ট দেন না'],
    pharmacy_rec: ['এক লাইনে কেন ভালো লেগেছে', 'যেমন: রাতেও ডেলিভারি দেয়'],
    med_avail: ['শিরোনাম (নিজে থেকেই বসবে)', ''],
    med_discussion: ['ওষুধ নিয়ে কী জানতে চান', 'যেমন: Seclo আর Sergel কি একই?'],
    experience: ['আপনার অভিজ্ঞতার শিরোনাম', 'যেমন: ডায়াবেটিস নিয়ন্ত্রণে যা করেছি'],
    hospital_review: ['রিভিউর শিরোনাম', 'যেমন: ইমার্জেন্সিতে দ্রুত সেবা পেয়েছি'],
    awareness: ['সবার জন্য কী জানাতে চান', 'যেমন: ডেঙ্গু মৌসুমে ৫টি সতর্কতা'],
    doctor_answer: ['বিষয়', 'যেমন: শিশুর জ্বরের সিরাপের ডোজ ওজন অনুযায়ী'],
    poll: ['আপনার প্রশ্ন', 'যেমন: আপনি সুগার কত দিন পরপর মাপেন?'],
    journey: ['আপনার যাত্রার শিরোনাম', 'যেমন: থাইরয়েড ধরা পড়া থেকে ভালো থাকা'],
    need_support: ['এক লাইনে কী সাহায্য দরকার', 'যেমন: কয়েকদিন ধরে খুব দুশ্চিন্তা হচ্ছে'],
    fake_med: ['শিরোনাম (নিজে থেকেই বসবে)', ''],
};

const blankPoll = () => [{ id: 'o1', text: '' }, { id: 'o2', text: '' }];

/** "ডাক্তার খুঁজি" = a question post that asks the community for a good doctor (most people want to find, not recommend). */
export const FIND_DOCTOR_PRESET = { type: 'question', title: 'ভালো ডাক্তার খুঁজছি — ', findDoctor: true };

export const localGroupFor = (area = '') =>
    area.includes('Rangpur') ? 'l_rangpur' : area.includes('Pallabi') ? 'l_pallabi' : area.includes('Chattogram') ? 'l_ctg' : /Mirpur|Kazipara/.test(area) ? 'l_mirpur' : 'l_dhaka';

export default function Composer({ open, preset, onClose }) {
    const { st, me, key } = useCom();
    const navigate = useNavigate();
    const [type, setType] = useState(null);
    const [f, setF] = useState({});
    const [medQ, setMedQ] = useState('');
    const rep = reputation(key, st);
    const suspended = rep.strikes >= STRIKE_LIMIT;
    const fbPage = st.com_fbPages?.[key];
    const anonDefault = privacyOf(key, st).show === 'anon';
    const defaultAnonFor = (t) => t === 'need_support' || (anonDefault && ANON_TYPES.includes(t));

    useEffect(() => {
        if (!open) return;
        setType(preset?.type || null);
        setMedQ('');
        const area = me.area && me.area !== 'Online' ? me.area : 'Mirpur 10';
        setF({
            title: '', body: '', anon: defaultAnonFor(preset?.type), fb: false, qty: 1, rating: 0, area,
            groupId: preset?.groupId || localGroupFor(me.area),
            needBy: 'today',
            options: blankPoll(), days: 3, show: 'after_vote',
            steps: {}, meds: [], medName: '', medDose: '',
            support: 'mental',
            fakeMed: '', batch: '', phArea: area, phName: '', problem: '', photo: false,
            ...preset,
        });
    }, [open, preset, me.area]); // eslint-disable-line react-hooks/exhaustive-deps -- reset only when the sheet opens

    const set = (patch) => setF((x) => ({ ...x, ...patch }));
    const pick = (t) => {
        setType(t);
        set({ anon: defaultAnonFor(t), ...(t === 'need_support' ? { groupId: 'g_mind' } : {}) });
    };
    const setStep = (k, text) => setF((x) => ({ ...x, steps: { ...x.steps, [k]: text } }));
    const addOption = () => {
        const id = `o${Date.now()}`;
        setF((x) => (x.options.length >= 5 ? x : { ...x, options: [...x.options, { id, text: '' }] }));
    };
    const voiceText = (text) => {
        if (type === 'journey') {
            const empty = JOURNEY_STEPS.find((s) => !(f.steps?.[s.k] || '').trim());
            return setStep(empty?.k || 'start', text);
        }
        set({ body: f.body ? `${f.body} ${text}` : text });
    };
    const med = f.medicineId ? st.medicineById(f.medicineId) : null;
    const medMatches = useMemo(() => {
        const q = medQ.trim();
        if (q.length < 2) return [];
        return searchMeds(st.medicines, q, { limit: 6 });
    }, [medQ, st.medicines]);

    const stepsText = Object.values(f.steps || {}).join(' ');
    const flags = aiScreen(`${f.title || ''} ${f.body || ''} ${stepsText} ${(f.options || []).map((o) => o.text).join(' ')}`, key, st);
    const similar = type === 'question' || type === 'med_discussion' ? similarPosts(f.title || '', st.com_posts) : [];
    const types = POST_TYPES.filter((t) => !t.doctorOnly || me.kind === 'doctor');
    const canAnon = ANON_TYPES.includes(type) && ['patient', 'member'].includes(me.kind);
    const hospital = (st.com_hospitals || []).find((h) => h.id === f.hospitalId);
    const fakeMatches = useMemo(() => {
        const q = (f.fakeMed || '').trim().toLowerCase();
        if (q.length < 2) return [];
        return searchMeds(st.medicines.filter((m) => m.brand.toLowerCase() !== q), q, { limit: 4 });
    }, [f.fakeMed, st.medicines]);
    const pollOpts = (f.options || []).map((o) => ({ ...o, text: o.text.trim() })).filter((o) => o.text);
    const stepsFilled = JOURNEY_STEPS.filter((s) => (f.steps?.[s.k] || '').trim()).length;
    const noTitle = ['med_avail', 'doctor_rec', 'pharmacy_rec', 'fake_med'];

    const autoTitle = () => {
        if (type === 'fake_med') return (f.title || '').trim() || `${f.fakeMed.trim()} — ${f.problem || 'নকল/ভেজাল সন্দেহ'}`;
        if (type === 'med_avail' && med) return `${med.brand} কোথায় পাওয়া যাবে?`;
        if (type === 'doctor_rec' && !f.title) return `${st.doctors.find((d) => d.id === f.doctorId)?.name} — সুপারিশ করছি`;
        if (type === 'pharmacy_rec' && !f.title) return `${st.networkPharmacies.find((p) => p.id === f.pharmacyId)?.name} — সুপারিশ করছি`;
        return f.title;
    };

    const missing =
        (type === 'med_avail' && !med && 'ওষুধ বাছুন') ||
        (type === 'doctor_rec' && !f.doctorId && 'ডাক্তার বাছুন') ||
        (type === 'pharmacy_rec' && !f.pharmacyId && 'ফার্মেসি বাছুন') ||
        (type === 'hospital_review' && (!f.hospitalId || !f.rating) && 'হাসপাতাল ও রেটিং দিন') ||
        (type === 'fake_med' && (f.fakeMed || '').trim().length < 2 && 'ওষুধের নাম লিখুন') ||
        (type === 'fake_med' && !(f.batch || '').trim() && 'ব্যাচ নম্বর লিখুন (মোড়কে "Batch" বা "B.No")') ||
        (type === 'poll' && pollOpts.length < 2 && 'অন্তত ২টি উত্তর লিখুন') ||
        (type === 'journey' && stepsFilled < 2 && 'অন্তত ২টি ধাপ লিখুন') ||
        (!noTitle.includes(type) && (f.title || '').trim().length < 5 && 'শিরোনাম লিখুন');

    const submit = () => {
        if (missing) return st.notify(missing, 'error');
        const data = {
            type, title: autoTitle().trim(), body: (f.body || '').trim(), area: f.area, groupId: f.groupId, anon: canAnon && f.anon, fb: f.fb,
            tags: [typeOf(type).bn],
        };
        if (type === 'med_avail') Object.assign(data, { medicineId: med.id, qty: f.qty, unit: f.unit, strength: f.strength ?? med.strength, form: f.form ?? med.form, needBy: f.needBy });
        if (type === 'poll') data.poll = { options: pollOpts.map((o) => ({ id: o.id, text: o.text, votes: [] })), endsAt: new Date(Date.now() + f.days * 864e5).toISOString(), show: f.show };
        if (type === 'journey') {
            data.journey = {
                steps: JOURNEY_STEPS.map((s) => ({ k: s.k, text: (f.steps?.[s.k] || '').trim() })).filter((s) => s.text),
                meds: f.meds, updates: [],
            };
        }
        if (type === 'need_support') {
            data.support = f.support;
            data.tags = [typeOf(type).bn, 'Support'];
        }
        if (type === 'fake_med') {
            const known = st.medicines.find((m) => m.brand.toLowerCase() === f.fakeMed.trim().toLowerCase());
            data.fake = {
                medicine: known?.brand || f.fakeMed.trim(), medicineId: known?.id, batch: f.batch.trim().toUpperCase(), phArea: f.phArea,
                phName: f.phName.trim(), photo: f.photo, problem: f.problem, status: 'checking',
            };
            data.area = f.phArea;
            data.tags = ['Fake Medicine'];
        }
        if (type === 'doctor_rec') data.doctorId = f.doctorId;
        if (type === 'pharmacy_rec') data.pharmacyId = f.pharmacyId;
        if (type === 'hospital_review') Object.assign(data, { hospitalId: f.hospitalId, rating: f.rating, dept: f.dept });
        const res = st.com_post(data);
        if (!res) return;
        // A doctor/pharmacy recommendation also counts in the directory (one per person).
        if (type === 'doctor_rec' && !st.com_recs.some((r) => r.target === `doc:${f.doctorId}` && r.by === key)) st.com_recommend(`doc:${f.doctorId}`, { text: data.title, area: f.area });
        if (type === 'pharmacy_rec' && !st.com_recs.some((r) => r.target === `ph:${f.pharmacyId}` && r.by === key)) st.com_recommend(`ph:${f.pharmacyId}`, { text: data.title, area: f.area });
        onClose();
        navigate(`${C}/post/${res.id}`);
    };

    const t = type && typeOf(type);
    return (
        // new post = must-finish, multi-part → Modal (phone: full screen; no outside-click close so a draft isn't lost)
        <Modal
            open={open}
            onClose={onClose}
            wide
            title={
                type ? (
                    <span className="flex items-center gap-2">
                        {!preset?.type && (
                            <button type="button" onClick={() => setType(null)} className="-ml-2 grid h-11 w-11 place-items-center rounded-full hover:bg-slate-100" aria-label="ফিরে যান">
                                <ArrowLeft className="h-5 w-5" />
                            </button>
                        )}
                        <span className={cx('grid h-8 w-8 place-items-center rounded-lg', TONE[t.tone].icon)}><t.icon className="h-4 w-4" /></span>
                        {t.bn}
                    </span>
                ) : (
                    'কী পোস্ট করবেন?'
                )
            }
            footer={
                type && (
                    <div className="space-y-2">
                        {flags.some((x) => x.hold) && <p className="text-center text-xs text-amber-700">এই লেখা প্রকাশের আগে মডারেটর যাচাই করবেন</p>}
                        <Button className="w-full" size="lg" onClick={submit} disabled={suspended}>
                            {{ question: 'প্রশ্ন পোস্ট করুন', med_avail: 'স্টক খুঁজুন ও পোস্ট করুন', poll: 'ভোট শুরু করুন', need_support: 'সাহায্য চান', fake_med: 'রিপোর্ট পাঠান' }[type] || 'পোস্ট করুন'}
                        </Button>
                    </div>
                )
            }
        >
            {suspended && (
                <div className="mb-3 rounded-2xl bg-rose-50 p-3 text-sm text-rose-800 ring-1 ring-rose-200">
                    {bn(STRIKE_LIMIT)}টি Strike হয়েছে — আপাতত পোস্ট করা বন্ধ। "আমি" ট্যাব থেকে Appeal করতে পারেন।
                </div>
            )}

            {!type ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <button
                        type="button"
                        onClick={() => { pick('question'); set({ title: FIND_DOCTOR_PRESET.title, findDoctor: true }); }}
                        className="col-span-2 flex min-h-16 items-center gap-3 rounded-2xl bg-violet-50 p-3.5 text-left ring-1 ring-violet-200 transition active:scale-[0.98] hover:ring-violet-400 sm:col-span-3"
                    >
                        <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', TONE.violet.icon)}><Stethoscope className="h-5 w-5" /></span>
                        <span>
                            <span className="block text-[15px] font-semibold leading-tight">ডাক্তার খুঁজি</span>
                            <span className="mt-0.5 block text-xs text-muted">এলাকার মানুষের কাছে ভালো ডাক্তারের খোঁজ নিন</span>
                        </span>
                    </button>
                    {types.map((x) => (
                        <button key={x.id} type="button" onClick={() => pick(x.id)} className="flex min-h-[104px] flex-col items-start gap-2 rounded-2xl bg-white p-3.5 text-left ring-1 ring-line transition active:scale-[0.98] hover:ring-brand-300">
                            <span className={cx('grid h-11 w-11 place-items-center rounded-xl', TONE[x.tone].icon)}><x.icon className="h-5 w-5" /></span>
                            <span>
                                <span className="block text-[15px] font-semibold leading-tight">{x.bn}</span>
                                <span className="mt-0.5 block text-xs text-muted">{x.hint}</span>
                            </span>
                        </button>
                    ))}
                </div>
            ) : (
                <div className="space-y-4">
                    {/* type-specific pickers first: what the post is about */}
                    {type === 'med_avail' && (
                        <div className="space-y-3">
                            {med ? (
                                <div className="flex items-center gap-3 rounded-2xl bg-teal-50 p-3 ring-1 ring-teal-200">
                                    <span className="text-2xl">💊</span>
                                    <div className="min-w-0 flex-1">
                                        <MedName med={med} bn />
                                        <div className="text-xs text-muted"><GenericName med={med} bn /> · {med.company}{med.rx ? ' · Rx লাগবে' : ''}</div>
                                    </div>
                                    <button type="button" onClick={() => set({ medicineId: null })} className="grid h-11 w-11 place-items-center rounded-full hover:bg-white" aria-label="ওষুধ বদলান"><X className="h-5 w-5" /></button>
                                </div>
                            ) : (
                                <div>
                                    <div className="relative">
                                        <Search className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                                        <input autoFocus value={medQ} onChange={(e) => setMedQ(e.target.value)} placeholder="ওষুধের নাম লিখুন — যেমন নাপা / Napa" className="h-12 w-full rounded-2xl border border-line bg-white pl-10 pr-3 text-[16px] outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" />
                                    </div>
                                    <div className="mt-2 space-y-1.5">
                                        {medMatches.map((m) => (
                                            <button key={m.id} onClick={() => set({ medicineId: m.id, unit: m.sell.includes('Strip') ? 'Strip' : m.sell[m.sell.length - 1], strength: undefined, form: undefined })} className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-white px-3 text-left ring-1 ring-line active:bg-slate-50">
                                                <span className="min-w-0 flex-1 py-1.5"><MedName med={m} bn /><GenericName med={m} bn className="block truncate text-xs text-muted" /></span>
                                                {m.rx && <span className="text-[11px] text-amber-700">Rx</span>}
                                            </button>
                                        ))}
                                        {medQ.length >= 2 && !medMatches.length && <p className="px-1 text-sm text-muted">মিলছে না — বানান দেখুন বা জেনেরিক নাম লিখুন</p>}
                                    </div>
                                </div>
                            )}
                            {med && (
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <Label>শক্তি (Strength)</Label>
                                        <input value={f.strength ?? med.strength ?? ''} onChange={(e) => set({ strength: e.target.value })} className={inputCls} />
                                    </div>
                                    <div>
                                        <Label>ধরন</Label>
                                        <input value={f.form ?? med.form ?? ''} onChange={(e) => set({ form: e.target.value })} className={inputCls} />
                                    </div>
                                    <div>
                                        <Label>কতটুকু</Label>
                                        <QtyStepper value={f.qty} onChange={(v) => set({ qty: Math.max(1, v) })} />
                                    </div>
                                    <div>
                                        <Label>একক</Label>
                                        <Select className="h-12" value={f.unit} onChange={(e) => set({ unit: e.target.value })}>
                                            {med.sell.map((u) => <option key={u}>{u}</option>)}
                                        </Select>
                                    </div>
                                    <div className="col-span-2">
                                        <Label>কখন লাগবে</Label>
                                        <ChoiceRow value={f.needBy} onChange={(v) => set({ needBy: v })} options={NEED_BY.map((n) => ({ value: n.id, label: n.bn }))} />
                                    </div>
                                </div>
                            )}
                            <p className="rounded-xl bg-slate-50 p-3 text-xs text-muted">পোস্ট করার সাথে সাথেই কাছের ফার্মেসির স্টক দেখাবে — কারো কমেন্টের অপেক্ষা লাগবে না।</p>
                        </div>
                    )}

                    {type === 'doctor_rec' && (
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">কোন ডাক্তার?</div>
                            <div className="space-y-1.5">
                                {st.doctors.filter((d) => d.type !== 'provider').map((d) => (
                                    <button key={d.id} onClick={() => set({ doctorId: d.id })} className={cx('flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left ring-1', f.doctorId === d.id ? 'bg-violet-50 ring-violet-400' : 'bg-white ring-line')}>
                                        <span className="min-w-0 flex-1"><span className="block font-medium">{d.name}</span><span className="block truncate text-xs text-muted">{d.specialty} · {d.degrees}</span></span>
                                        {f.doctorId === d.id && <Check className="h-5 w-5 text-violet-700" />}
                                    </button>
                                ))}
                            </div>
                            <p className="mt-2 text-xs text-muted">লিস্টে নেই? নাম, বিশেষত্ব ও চেম্বার লিখে দিন — যাচাই করে ডিরেক্টরিতে যোগ হবে।</p>
                        </div>
                    )}

                    {type === 'pharmacy_rec' && (
                        <div>
                            <div className="mb-1.5 text-[13px] font-medium text-slate-700">কোন ফার্মেসি?</div>
                            <div className="space-y-1.5">
                                {st.networkPharmacies.map((p) => (
                                    <button key={p.id} onClick={() => set({ pharmacyId: p.id })} className={cx('flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left ring-1', f.pharmacyId === p.id ? 'bg-emerald-50 ring-emerald-400' : 'bg-white ring-line')}>
                                        <span className="min-w-0 flex-1"><span className="block font-medium">{p.name}</span><span className="block text-xs text-muted">{p.area}</span></span>
                                        {f.pharmacyId === p.id && <Check className="h-5 w-5 text-emerald-700" />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {type === 'hospital_review' && (
                        <div className="space-y-3">
                            <div>
                                <div className="mb-1 text-[13px] font-medium text-slate-700">হাসপাতাল / ক্লিনিক</div>
                                <Select className="h-12" value={f.hospitalId || ''} onChange={(e) => set({ hospitalId: e.target.value, dept: '' })}>
                                    <option value="">বাছুন</option>
                                    {(st.com_hospitals || []).map((h) => <option key={h.id} value={h.id}>{placeLabel(h, st.lang).main} — {areaText(h, st.lang)}</option>)}
                                </Select>
                            </div>
                            {hospital && (
                                <div>
                                    <div className="mb-1 text-[13px] font-medium text-slate-700">কোন বিভাগে সেবা নিয়েছেন?</div>
                                    <div className="flex flex-wrap gap-2">
                                        {hospital.depts.map((d) => (
                                            <button key={d} onClick={() => set({ dept: d })} className={cx('h-10 rounded-full px-3.5 text-sm ring-1', f.dept === d ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{d}</button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2">
                                <span className="text-sm font-medium">সার্বিক রেটিং</span>
                                <Stars value={f.rating} onChange={(n) => set({ rating: n })} size="h-7 w-7" />
                            </div>
                        </div>
                    )}

                    {type === 'need_support' && (
                        <div className="space-y-2">
                            <Label>কী ধরনের সাহায্য?</Label>
                            <div className="grid gap-2">
                                {SUPPORT_KINDS.map((k) => (
                                    <button key={k.id} type="button" onClick={() => set({ support: k.id })} className={cx('flex min-h-14 items-center gap-3 rounded-xl px-3 text-left ring-1', f.support === k.id ? 'bg-pink-50 ring-pink-400' : 'bg-white ring-line')}>
                                        <span className="text-2xl">{k.emoji}</span>
                                        <span className="min-w-0 flex-1"><span className="block font-medium">{k.bn}</span><span className="block text-xs text-muted">{k.hint}</span></span>
                                        {f.support === k.id && <Check className="h-5 w-5 text-pink-700" />}
                                    </button>
                                ))}
                            </div>
                            <div className="rounded-2xl bg-pink-50 p-3 text-xs text-pink-900">
                                এখনই কথা বলতে চাইলে: {[...(HELPLINES[f.support] || []), ...HELPLINES.all].map((h) => `${h.label} ${bn(h.number)}`).join(' · ')}
                            </div>
                        </div>
                    )}

                    {type === 'fake_med' && (
                        <div className="space-y-3">
                            <p className="rounded-2xl bg-red-50 p-3 text-xs text-red-900">সন্দেহ হলে ওষুধটি খাওয়া বন্ধ রাখুন ও মোড়ক রেখে দিন। দোকানের নাম মডারেটর যাচাই না করা পর্যন্ত কেউ দেখবে না।</p>
                            <div>
                                <Label>কোন ওষুধ?</Label>
                                <input value={f.fakeMed} onChange={(e) => set({ fakeMed: e.target.value })} placeholder="যেমন: Seclo 20" className={inputCls} />
                                {fakeMatches.length > 0 && (
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                        {fakeMatches.map((m) => <button key={m.id} type="button" onClick={() => set({ fakeMed: m.brand })} className="h-10 rounded-full bg-white px-3 text-sm ring-1 ring-line">{m.brand}</button>)}
                                    </div>
                                )}
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <Label>ব্যাচ নম্বর</Label>
                                    <input value={f.batch} onChange={(e) => set({ batch: e.target.value })} placeholder="মোড়কে B.No" className={cx(inputCls, 'uppercase')} />
                                </div>
                                <div>
                                    <Label>দোকানের এলাকা</Label>
                                    <Select className="h-12" value={f.phArea} onChange={(e) => set({ phArea: e.target.value, area: e.target.value, groupId: localGroupFor(e.target.value) })}>
                                        {[...new Set([f.phArea, ...AREAS])].map((a) => <option key={a}>{a}</option>)}
                                    </Select>
                                </div>
                            </div>
                            <div>
                                <Label>কী সমস্যা দেখলেন?</Label>
                                <div className="flex flex-wrap gap-2">
                                    {FAKE_PROBLEMS.map((p) => (
                                        <button key={p} type="button" onClick={() => set({ problem: p })} className={cx('min-h-11 rounded-full px-3.5 text-sm ring-1', f.problem === p ? 'bg-red-600 text-white ring-red-600' : 'bg-white ring-line')}>{p}</button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <Label>দোকানের নাম (ঐচ্ছিক — শুধু মডারেটর দেখবেন)</Label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-3.5 h-5 w-5 text-slate-400" />
                                    <input value={f.phName} onChange={(e) => set({ phName: e.target.value })} placeholder="দোকানের নাম" className={cx(inputCls, 'pl-10')} />
                                </div>
                            </div>
                            <button type="button" onClick={() => set({ photo: !f.photo })} className={cx('flex min-h-14 w-full items-center gap-3 rounded-2xl border border-dashed px-3 text-left', f.photo ? 'border-emerald-300 bg-emerald-50' : 'border-slate-300 bg-white')}>
                                <Camera className={cx('h-6 w-6 shrink-0', f.photo ? 'text-emerald-700' : 'text-slate-400')} />
                                <span className="flex-1 text-sm">{f.photo ? <b className="text-emerald-800">মোড়কের ছবি যোগ হয়েছে (ডেমো)</b> : <><b>মোড়কের ছবি দিন</b><span className="block text-xs text-muted">ব্যাচ ও মেয়াদ যেন পড়া যায়</span></>}</span>
                                {f.photo && <Check className="h-5 w-5 text-emerald-700" />}
                            </button>
                        </div>
                    )}

                    {/* title + body */}
                    {!['med_avail', 'fake_med'].includes(type) && (
                        <div>
                            <input
                                value={f.title}
                                onChange={(e) => set({ title: e.target.value })}
                                placeholder={PLACEHOLDER[type]?.[0] || 'শিরোনাম'}
                                className="h-13 w-full rounded-2xl border border-line bg-white px-4 text-[17px] font-medium outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                            />
                            {PLACEHOLDER[type]?.[1] && <div className="mt-1 px-1 text-xs text-muted">{PLACEHOLDER[type][1]}</div>}
                        </div>
                    )}

                    {type === 'poll' && (
                        <div className="space-y-3">
                            <div className="space-y-2">
                                <Label>উত্তরগুলো (২–৫টি)</Label>
                                {f.options.map((o, i) => (
                                    <div key={o.id} className="flex items-center gap-2">
                                        <span className="w-6 text-center text-sm font-semibold text-muted">{bn(i + 1)}</span>
                                        <input value={o.text} onChange={(e) => setF((x) => ({ ...x, options: x.options.map((y) => (y.id === o.id ? { ...y, text: e.target.value } : y)) }))} placeholder={`উত্তর ${bn(i + 1)}`} className={inputCls} />
                                        {f.options.length > 2 && (
                                            <button type="button" onClick={() => setF((x) => ({ ...x, options: x.options.filter((y) => y.id !== o.id) }))} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-100" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
                                        )}
                                    </div>
                                ))}
                                {f.options.length < 5 && (
                                    <button type="button" onClick={addOption} className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-fuchsia-700 hover:bg-fuchsia-50"><Plus className="h-4 w-4" /> আরেকটি উত্তর</button>
                                )}
                            </div>
                            <div>
                                <Label>কত দিন চলবে</Label>
                                <ChoiceRow value={f.days} onChange={(v) => set({ days: v })} options={[1, 3, 7].map((d) => ({ value: d, label: `${bn(d)} দিন` }))} />
                            </div>
                            <div>
                                <Label>ফলাফল কে দেখবে</Label>
                                <ChoiceRow value={f.show} onChange={(v) => set({ show: v })} options={[{ value: 'always', label: 'সবার জন্য' }, { value: 'after_vote', label: 'শুধু ভোটের পরে' }]} />
                            </div>
                            <p className="text-xs text-muted">একজন একবারই ভোট দিতে পারবেন।</p>
                        </div>
                    )}

                    {type === 'journey' && (
                        <div className="space-y-3">
                            {JOURNEY_STEPS.map((s, i) => (
                                <div key={s.k}>
                                    <Label><span className="mr-1 inline-grid h-5 w-5 place-items-center rounded-full bg-cyan-500 text-[11px] font-bold text-white">{bn(i + 1)}</span> {s.bn}</Label>
                                    <textarea value={f.steps?.[s.k] || ''} onChange={(e) => setStep(s.k, e.target.value)} placeholder={s.hint} className="min-h-20 w-full rounded-2xl border border-line bg-white p-3 text-[15px] leading-relaxed outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100" />
                                </div>
                            ))}
                            <div>
                                <Label>কোন ওষুধ খেয়েছেন (ঐচ্ছিক)</Label>
                                <div className="flex gap-2">
                                    <input value={f.medName} onChange={(e) => set({ medName: e.target.value })} placeholder="ওষুধের নাম" className={inputCls} />
                                    <Button type="button" variant="soft" className="h-12 shrink-0" onClick={() => f.medName.trim() && set({ meds: [...f.meds, { name: f.medName.trim(), dose: f.medDose.trim() }], medName: '', medDose: '' })}>
                                        <Plus className="h-4 w-4" /> যোগ
                                    </Button>
                                </div>
                                {f.meds.length > 0 && (
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        {f.meds.map((m) => (
                                            <button key={m.name} type="button" onClick={() => set({ meds: f.meds.filter((x) => x.name !== m.name) })} className="inline-flex h-10 items-center gap-1 rounded-full bg-slate-100 px-3 text-sm">💊 {m.name} <X className="h-3.5 w-3.5" /></button>
                                        ))}
                                    </div>
                                )}
                                <p className="mt-1 px-1 text-xs text-muted">ওষুধের নাম দেখাবে, ডোজ কখনো দেখাবে না — লেখায় ডোজ থাকলেও ঢেকে দেওয়া হবে।</p>
                            </div>
                            <p className="rounded-xl bg-cyan-50 px-3 py-2 text-xs text-cyan-900">ব্যক্তিগত অভিজ্ঞতা, চিকিৎসার প্রমাণ নয় — পোস্টে এই লেখা থাকবে। পরে "আপডেট যোগ করুন" দিয়ে নতুন ধাপ লিখতে পারবেন।</p>
                        </div>
                    )}

                    {type !== 'journey' && (
                        <textarea
                            value={f.body}
                            onChange={(e) => set({ body: e.target.value })}
                            placeholder={type === 'med_avail' ? 'কিছু বলতে চাইলে লিখুন (ঐচ্ছিক)' : type === 'fake_med' ? 'কী দেখে সন্দেহ হলো লিখুন (ঐচ্ছিক)' : 'বিস্তারিত লিখুন (ঐচ্ছিক)'}
                            className="min-h-28 w-full rounded-2xl border border-line bg-white p-4 text-[15px] leading-relaxed outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100"
                        />
                    )}
                    {!['med_avail', 'poll'].includes(type) && <VoiceRecorder sample={VOICE_SAMPLE[type] || VOICE_SAMPLE.default} onText={voiceText} />}

                    {/* AI screening, live */}
                    {flags.some((x) => x.rule === 'emergency') && (
                        <a href="tel:999" className="flex items-center gap-3 rounded-2xl bg-rose-600 p-3 text-sm text-white">
                            <Siren className="h-6 w-6 shrink-0" /> জরুরি লক্ষণ মনে হচ্ছে — পোস্টের অপেক্ষা না করে ৯৯৯-এ কল করুন বা হাসপাতালে যান।
                        </a>
                    )}
                    {flags.filter((x) => x.rule !== 'emergency').map((x) => (
                        <div key={x.rule} className="flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
                            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> AI যাচাই: {x.label}{x.hold ? ' — মডারেটর দেখার পর প্রকাশ হবে' : ''}
                        </div>
                    ))}

                    {similar.length > 0 && (
                        <div className="rounded-2xl bg-sky-50 p-3 ring-1 ring-sky-100">
                            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-sky-800"><Lightbulb className="h-4 w-4" /> আগে এমন আলোচনা হয়েছে</div>
                            {similar.map((p) => (
                                <Link key={p.id} to={`${C}/post/${p.id}`} onClick={onClose} className="block truncate py-1.5 text-sm text-sky-900 underline-offset-2 hover:underline">
                                    {p.title} · {bn(p.replies.length)}টি উত্তর
                                </Link>
                            ))}
                        </div>
                    )}

                    {/* where */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <div className="mb-1 text-[13px] font-medium text-slate-700">এলাকা</div>
                            <Select value={f.area} onChange={(e) => set({ area: e.target.value, groupId: localGroupFor(e.target.value) })}>
                                {[...new Set([f.area, ...AREAS])].map((a) => <option key={a}>{a}</option>)}
                            </Select>
                        </div>
                        <div>
                            <div className="mb-1 text-[13px] font-medium text-slate-700">গ্রুপ</div>
                            <Select value={f.groupId} onChange={(e) => set({ groupId: e.target.value })}>
                                {(st.com_groups || []).map((g) => <option key={g.id} value={g.id}>{g.emoji} {g.name}</option>)}
                            </Select>
                        </div>
                    </div>

                    {canAnon && (
                        <div className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-1">
                            <EyeOff className="h-5 w-5 shrink-0 text-slate-500" />
                            <span className="flex-1 text-sm"><b>নাম গোপন রাখুন</b><span className="block text-xs text-muted">সবাই শুধু এলাকা দেখবে। নিরাপত্তার জন্য শুধু অ্যাডমিন জানবেন কে লিখেছেন।</span></span>
                            <Switch checked={f.anon} onChange={(v) => set({ anon: v })} label="Anonymous" />
                        </div>
                    )}
                    {['experience', 'journey', 'need_support', 'question'].includes(type) && (
                        <p className="px-1 text-[11px] leading-relaxed text-muted">
                            পোস্ট করে আপনি রাজি হচ্ছেন যে এই স্বাস্থ্য-তথ্য কমিউনিটিতে দেখা যাবে। ফোন নম্বর, বাসার ঠিকানা বা রিপোর্টের ছবি দেবেন না — আমরা শুধু এলাকা দেখাই, কখনো সঠিক ঠিকানা নয়।
                        </p>
                    )}
                    {fbPage && (
                        <div className="flex items-center gap-3 rounded-2xl bg-sky-50 px-3 py-1">
                            <Facebook className="h-5 w-5 shrink-0 text-sky-700" />
                            <span className="flex-1 text-sm"><b>Facebook Page-এও পোস্ট</b><span className="block text-xs text-muted">{fbPage} · কমেন্ট এখানেও আসবে</span></span>
                            <Switch checked={f.fb} onChange={(v) => set({ fb: v })} label="Facebook" />
                        </div>
                    )}
                    {me.kind === 'doctor' && <p className="text-xs text-muted">Verified Doctor হিসেবে পোস্ট হবে — সাধারণ তথ্য দিন, কারো জন্য প্রেসক্রিপশন নয়।</p>}
                </div>
            )}
        </Modal>
    );
}
