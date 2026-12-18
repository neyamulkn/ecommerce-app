// Safety centre — fake / substandard medicine reports, how to check a real medicine, emergency numbers. Owner: Agent Q.
// Reports come from com_posts type 'fake_med' (Agent P) when that exists, plus cp_fakeMeds. A pharmacy is never
// named publicly until a moderator confirms the report.

import { useState } from 'react';
import { ShieldCheck, Siren, Phone, HeartPulse, Brain, AlertTriangle, MessageSquareText, Camera, CheckCircle2, XCircle, PackageSearch, MapPin, Users, Plus } from 'lucide-react';
import { Badge, Button, Field, FormDrawer, Input, Select } from '../../ui/kit';
import { cx } from '../../lib/format';
import { FAKE_STATUS, fakeGroups, areaBn, areaOf } from '../../mock/slices/communityPlus';
import { AREAS, POST_TYPES, ago, bn } from './lib';
import { useCom, useComposer, Chips, EmptyHint } from './ui';

const EMERGENCY = [
    { tel: '999', label: 'জরুরি সেবা', sub: 'অ্যাম্বুলেন্স · পুলিশ · ফায়ার', icon: Siren, tone: 'bg-rose-600 text-white' },
    { tel: '16263', label: 'স্বাস্থ্য বাতায়ন', sub: 'ডাক্তারের পরামর্শ, ২৪ ঘণ্টা', icon: HeartPulse, tone: 'bg-brand-700 text-white' },
    { tel: '09612119911', show: '09612-119911', label: 'মানসিক স্বাস্থ্য সহায়তা', sub: 'ডেমো নম্বর — আসল নম্বর যাচাই হবে', icon: Brain, tone: 'bg-violet-600 text-white' },
];

const PROBLEMS = ['রং বা আকার আলাদা', 'প্যাকেটের লেখা ঝাপসা/ভুল বানান', 'মেয়াদের তারিখ ঘষা', 'MRP স্টিকার বদলানো', 'খেয়ে কোনো কাজ হয়নি', 'সিল খোলা ছিল'];

const CHECK_STEPS = [
    'প্যাকেটের লেখা পরিষ্কার কিনা, বানান ঠিক আছে কিনা দেখুন।',
    'ব্যাচ নম্বর, উৎপাদন ও মেয়াদের তারিখ ছাপা আছে কিনা — ঘষা বা স্টিকার নয়।',
    'MRP ছাপা দামের বেশি নিলে সন্দেহ করুন।',
    'প্যাকেটে QR/কোড থাকলে নিচের SMS দিয়ে মিলিয়ে দেখুন।',
    'সন্দেহ হলে ওষুধ খাবেন না — রসিদসহ রেখে দিন ও রিপোর্ট করুন।',
];

function ReportSheet({ open, onClose, preset }) {
    const { st, me } = useCom();
    const [f, setF] = useState({
        medicineId: preset?.medicineId != null ? String(preset.medicineId) : '', other: preset?.medicineId == null ? preset?.medicine || '' : '',
        batch: preset?.batch || '', area: me.area && me.area !== 'Online' ? me.area : 'Mirpur 10', phName: '', problems: [],
    });
    const set = (p) => setF((x) => ({ ...x, ...p }));
    const toggle = (p) => set({ problems: f.problems.includes(p) ? f.problems.filter((x) => x !== p) : [...f.problems, p] });
    const submit = () => {
        const med = f.medicineId && f.medicineId !== 'other' ? st.medicineById(Number(f.medicineId)) : null;
        const medicine = med?.brand || f.other.trim();
        // returns false → FormDrawer stays open
        if (!medicine) return (st.notify('কোন ওষুধ, বাছুন', 'error'), false);
        if (f.batch.trim().length < 3) return (st.notify('প্যাকেটের ব্যাচ নম্বর লিখুন', 'error'), false);
        if (!f.problems.length) return (st.notify('কী সমস্যা — অন্তত একটি বাছুন', 'error'), false);
        st.cp_reportFake({ medicine, medicineId: med?.id ?? null, batch: f.batch.trim().toUpperCase(), area: f.area, phName: f.phName.trim(), problem: f.problems.join(', ') });
    };
    return (
        <FormDrawer open={open} onClose={onClose} title="নকল/ভেজাল ওষুধ রিপোর্ট" saveText="যাচাইয়ের জন্য পাঠান" dirty={!!(f.batch.trim() || f.phName.trim() || f.problems.length)} onSave={submit}>
            <div className="space-y-4">
                <Field label="কোন ওষুধ">
                    <Select value={f.medicineId} onChange={(e) => set({ medicineId: e.target.value })}>
                        <option value="">— বাছুন —</option>
                        {st.medicines.map((m) => <option key={m.id} value={m.id}>{m.brand} ({m.company})</option>)}
                        <option value="other">লিস্টে নেই</option>
                    </Select>
                </Field>
                {(f.medicineId === 'other' || (!f.medicineId && f.other)) && <Input value={f.other} onChange={(e) => set({ other: e.target.value })} placeholder="ওষুধের নাম" />}
                <Field label="ব্যাচ নম্বর" hint="প্যাকেটের পাশে 'Batch' বা 'B. No.' লেখা থাকে"><Input value={f.batch} onChange={(e) => set({ batch: e.target.value })} placeholder="যেমন: SQ-2309" /></Field>
                <Field label="কোন এলাকা থেকে কিনেছেন"><Select value={f.area} onChange={(e) => set({ area: e.target.value })}>{[...new Set([f.area, ...AREAS])].map((a) => <option key={a}>{a}</option>)}</Select></Field>
                <Field label="ফার্মেসির নাম (ঐচ্ছিক)" hint="শুধু মডারেটর দেখবেন। যাচাইয়ের আগে কেউ জানবে না।"><Input value={f.phName} onChange={(e) => set({ phName: e.target.value })} placeholder="যেমন: অমুক ফার্মেসি, মিরপুর ১১" /></Field>
                <div>
                    <div className="mb-1.5 text-[13px] font-medium text-slate-700">কী সমস্যা দেখেছেন</div>
                    <div className="flex flex-wrap gap-2">
                        {PROBLEMS.map((p) => (
                            <button key={p} type="button" onClick={() => toggle(p)} className={cx('min-h-11 rounded-full px-4 text-sm ring-1', f.problems.includes(p) ? 'bg-rose-50 font-medium text-rose-700 ring-rose-300' : 'bg-white ring-line')}>{p}</button>
                        ))}
                    </div>
                </div>
                <button type="button" onClick={() => st.notify('ক্যামেরা খুলবে — প্যাকেট ও ব্যাচ নম্বরের ছবি তুলুন (ডেমো)')} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 text-sm font-medium text-slate-600">
                    <Camera className="h-5 w-5" /> প্যাকেটের ছবি যোগ করুন
                </button>
            </div>
        </FormDrawer>
    );
}

function DgdaCheck() {
    const { st } = useCom();
    const [code, setCode] = useState('');
    const [state, setState] = useState(null); // null | 'sending' | { kind, code }
    const groups = fakeGroups(st);
    const check = () => {
        const c = code.trim().toUpperCase();
        if (c.length < 4) return st.notify('প্যাকেটের কোড/ব্যাচ নম্বর লিখুন', 'error');
        setState('sending');
        setTimeout(() => {
            const fake = groups.find((g) => g.status === 'confirmed' && g.batch.toUpperCase() === c);
            const real = (st.cp_dgdaGenuine || []).includes(c);
            setState({ kind: fake ? 'fake' : real ? 'real' : 'unknown', code: c });
        }, 900);
    };
    const R = state && state !== 'sending' ? state : null;
    return (
        <section className="rounded-3xl bg-white p-4 ring-1 ring-line">
            <h2 className="flex items-center gap-2 text-[16px] font-semibold"><PackageSearch className="h-5 w-5 text-brand-700" /> আসল ওষুধ চিনবেন কীভাবে</h2>
            <ol className="mt-2 space-y-1.5 text-[15px] text-slate-700">
                {CHECK_STEPS.map((s, i) => <li key={i} className="flex gap-2"><span className="font-semibold text-brand-700">{bn(i + 1)}.</span>{s}</li>)}
            </ol>
            <div className="mt-4 rounded-2xl bg-slate-50 p-3">
                <div className="flex items-center gap-1.5 text-sm font-semibold"><MessageSquareText className="h-4 w-4" /> SMS দিয়ে যাচাই (ডেমো)</div>
                <p className="mt-0.5 text-xs text-muted">লিখুন: <b>DGDA &lt;কোড&gt;</b> পাঠান ২৬৯৬৯ নম্বরে। নম্বর ও ফরম্যাট ডেমো — আসল সেবা DGDA ঠিক করবে।</p>
                <div className="mt-2 flex gap-2">
                    <Input value={code} onChange={(e) => { setCode(e.target.value); setState(null); }} onKeyDown={(e) => e.key === 'Enter' && check()} placeholder="যেমন: SQ-2401" className="h-12 uppercase" />
                    <Button className="h-12 shrink-0" onClick={check} disabled={state === 'sending'}>{state === 'sending' ? 'পাঠানো হচ্ছে…' : 'যাচাই'}</Button>
                </div>
                {R && (
                    <div className={cx('mt-2 flex items-start gap-2 rounded-xl p-3 text-sm', R.kind === 'real' ? 'bg-emerald-50 text-emerald-900' : R.kind === 'fake' ? 'bg-rose-50 text-rose-900' : 'bg-amber-50 text-amber-900')}>
                        {R.kind === 'real' ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : R.kind === 'fake' ? <XCircle className="h-5 w-5 shrink-0" /> : <AlertTriangle className="h-5 w-5 shrink-0" />}
                        <span>
                            {R.kind === 'real' && <><b>{R.code}</b> — DGDA লিস্টে আছে, আসল ওষুধ বলে মনে হচ্ছে।</>}
                            {R.kind === 'fake' && <><b>{R.code}</b> — এই ব্যাচ নকল হিসেবে নিশ্চিত হয়েছে। খাবেন না, ফার্মেসিতে ফেরত দিন।</>}
                            {R.kind === 'unknown' && <><b>{R.code}</b> — মিলেনি। কোডটি আবার দেখুন; সন্দেহ থাকলে খাবেন না ও রিপোর্ট করুন।</>}
                        </span>
                    </div>
                )}
            </div>
        </section>
    );
}

export default function Safety() {
    const { st, key, me } = useCom();
    const { compose } = useComposer();
    const [filter, setFilter] = useState('all');
    const [sheet, setSheet] = useState(null); // preset object when open
    const hasPostType = POST_TYPES.some((t) => t.id === 'fake_med');
    const groups = fakeGroups(st).sort((a, b) => b.latest.localeCompare(a.latest));
    const list = groups.filter((g) => filter === 'all' || g.status === filter);
    const count = (s) => groups.filter((g) => g.status === s).length;
    // Prefer Agent P's post type (com_posts 'fake_med'); our own sheet is only a fallback.
    const report = (preset = {}) => (hasPostType ? compose({ type: 'fake_med', ...(preset.medicine ? { fakeMed: preset.medicine, batch: preset.batch } : {}) }) : setSheet(preset));

    return (
        <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-3xl bg-emerald-50 p-4 text-sm text-emerald-950 ring-1 ring-emerald-100">
                <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
                <p>নকল ওষুধ থেকে বাঁচতে সবাই মিলে নজর রাখার জায়গা — সন্দেহ হলে জানান, জরুরি হলে নিচের নম্বরে ফোন করুন।</p>
            </div>

            <div className="grid gap-2">
                {EMERGENCY.map((e) => (
                    <a key={e.tel} href={`tel:${e.tel}`} onClick={() => st.notify(`${e.show || bn(e.tel)}-এ কল হচ্ছে`)} className={cx('flex min-h-16 items-center gap-3 rounded-2xl px-4 active:scale-[0.99]', e.tone)}>
                        <e.icon className="h-7 w-7 shrink-0" />
                        <span className="min-w-0 flex-1">
                            <span className="block text-[16px] font-semibold">{e.label}</span>
                            <span className="block truncate text-xs opacity-85">{e.sub}</span>
                        </span>
                        <span className="flex items-center gap-1 text-lg font-bold tabular-nums"><Phone className="h-4 w-4" />{bn(e.show || e.tel)}</span>
                    </a>
                ))}
            </div>

            <Button className="w-full" size="lg" variant="danger" onClick={() => report()}><AlertTriangle className="h-5 w-5" /> নকল/ভেজাল ওষুধ রিপোর্ট করুন</Button>

            <DgdaCheck />

            <h2 className="px-1 pt-1 text-[16px] font-semibold">সদস্যদের রিপোর্ট</h2>
            <Chips
                value={filter}
                onChange={setFilter}
                items={[
                    { value: 'all', label: 'সব', count: groups.length },
                    { value: 'checking', label: 'যাচাই হচ্ছে', count: count('checking') },
                    { value: 'confirmed', label: 'নিশ্চিত', count: count('confirmed') },
                    { value: 'wrong', label: 'ভুল রিপোর্ট', count: count('wrong') },
                ]}
            />
            {list.length === 0 && <EmptyHint icon={ShieldCheck} title="এই লিস্টে কিছু নেই" />}
            {list.map((g) => {
                const S = FAKE_STATUS[g.status];
                const mine = g.reports.some((r) => r.by === key);
                const phName = g.status === 'confirmed' ? g.reports.find((r) => r.phName)?.phName : null;
                const problems = [...new Set(g.reports.flatMap((r) => String(r.problem || '').split(/,\s*/)).filter(Boolean))].slice(0, 3);
                return (
                    <article key={g.key} className={cx('rounded-3xl bg-white p-4 ring-1', g.status === 'confirmed' ? 'ring-rose-300' : 'ring-line')}>
                        <div className="flex items-start gap-3">
                            <span className={cx('grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-xl', g.status === 'confirmed' ? 'bg-rose-600 text-white' : 'bg-slate-100')}>💊</span>
                            <div className="min-w-0 flex-1">
                                <div className="text-[16px] font-semibold leading-snug">{g.medicine}</div>
                                <div className="text-xs text-muted">ব্যাচ {g.batch} · {ago(g.latest)}</div>
                                <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    <Badge tone={S.tone}>{S.label}</Badge>
                                    <Badge tone="slate"><Users className="h-3 w-3" /> {bn(g.reports.length)} জন জানিয়েছেন</Badge>
                                    {g.areas.map((a) => <Badge key={a} tone="slate"><MapPin className="h-3 w-3" /> {areaBn(a)}</Badge>)}
                                </div>
                            </div>
                        </div>
                        {problems.length > 0 && <p className="mt-2 text-sm text-slate-700">{problems.join(' · ')}</p>}
                        {g.status === 'confirmed' ? (
                            <div className="mt-2 rounded-2xl bg-rose-50 p-3 text-sm text-rose-900">
                                <b>মডারেটর নিশ্চিত করেছেন।</b> এই ব্যাচ খাবেন না, কেনা থাকলে ফার্মেসিতে ফেরত দিন।{phName && <> বিক্রি হয়েছে: <b>{phName}</b></>}
                            </div>
                        ) : g.status === 'checking' ? (
                            <p className="mt-2 text-xs text-muted">ফার্মেসির নাম যাচাইয়ের পর জানানো হবে — ভুল অভিযোগে কারো ক্ষতি যেন না হয়।</p>
                        ) : (
                            <p className="mt-2 text-xs text-muted">যাচাই করে ওষুধটি আসল পাওয়া গেছে।</p>
                        )}
                        {g.status === 'checking' && (
                            <Button
                                variant={mine ? 'soft' : 'outline'}
                                className="mt-3 w-full"
                                disabled={mine}
                                onClick={() => report({ medicine: g.medicine, medicineId: g.reports[0].medicineId ?? null, batch: g.batch })}
                            >
                                {mine ? '✓ আপনি রিপোর্ট করেছেন' : <><Plus className="h-4 w-4" /> আমার কাছেও এই ব্যাচ আছে</>}
                            </Button>
                        )}
                    </article>
                );
            })}
            <p className="px-2 text-[11px] leading-relaxed text-muted">একই ওষুধ ও ব্যাচ নিয়ে ৩ জন বা তার বেশি জানালে মডারেটর অগ্রাধিকার দিয়ে দেখেন। নিশ্চিত হলে {areaBn(areaOf(me.area))} সহ সংশ্লিষ্ট এলাকায় সতর্কতা যায়।</p>
            {sheet && <ReportSheet open onClose={() => setSheet(null)} preset={sheet} />}
        </div>
    );
}
