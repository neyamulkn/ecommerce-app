// "পুরো প্রোফাইল" — after signing up the doctor fills the rest at their own pace: one row per part with ✓, each opens a
// short form (rules: lib/doctorProfile.js). Degrees are rows (degree chips + subject + institute + year) and the short
// line is built from them; a degree change is checked again. Patients see all of it on the public page.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Button, Card, Field, FormDrawer, Input, SectionTitle } from '../../ui/kit';
import { cx, digits } from '../../lib/format';
import { shrinkImage } from '../../lib/image';
import { D, useDoc } from './lib';
import { useStore } from '../../mock/store';
import { DEGREES, POSTS, TREATS, degreesLine, profileParts } from '../../lib/doctorProfile';
import { specsOf } from '../../lib/careEngine';

const chip = (on) => cx('min-h-9 rounded-full px-3 text-sm ring-1', on ? 'bg-brand-50 text-brand-800 ring-brand-400' : 'bg-white text-slate-700 ring-line');
const Del = ({ onClick }) => {
    const { L } = useStore();
    return (
        <button type="button" onClick={onClick} aria-label={L('বাদ দিন', 'Remove')} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-slate-100">
            <Trash2 className="h-4 w-4" />
        </button>
    );
};

export default function ProfileParts({ onAbout }) {
    const { me, doc_updateDoctor, L } = useDoc();
    const parts = profileParts(me);
    const done = parts.filter((p) => p.done).length;
    const [open, setOpen] = useState(null);
    const fileRef = useRef(null);
    const onPhoto = async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        const img = await shrinkImage(f);
        if (img) doc_updateDoctor(me.id, { photo: img }, L('ছবি সেভ হয়েছে', 'Photo saved'));
    };
    const go = (k) => (k === 'photo' ? fileRef.current?.click() : k === 'about' ? onAbout() : setOpen(k));
    return (
        <Card className="p-4">
            <SectionTitle>{L('পুরো প্রোফাইল', 'Full profile')} · {digits(done)}/{digits(parts.length)}</SectionTitle>
            <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${Math.round((done / parts.length) * 100)}%` }} />
            </div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPhoto} />
            <div className="divide-y divide-line">
                {parts.map((p) =>
                    p.k === 'chambers' ? (
                        <Link key={p.k} to={`${D}/schedule`} className="flex min-h-12 items-center gap-2 text-sm">
                            <Status done={p.done} /> <span className="flex-1">{p.label}</span> <ChevronRight className="h-4 w-4 text-muted" />
                        </Link>
                    ) : (
                        <button key={p.k} type="button" onClick={() => go(p.k)} className="flex min-h-12 w-full items-center gap-2 text-left text-sm">
                            <Status done={p.done} />
                            <span className="flex-1">
                                {p.label}
                                {p.optional && <span className="text-xs text-muted">{L(' (ইচ্ছে হলে)', ' (optional)')}</span>}
                                {!p.done && p.why && <span className="block text-xs text-muted">{p.why}</span>}
                            </span>
                            {p.k === 'photo' && me.photo ? <img src={me.photo} alt="" className="h-9 w-9 rounded-full object-cover" /> : p.k === 'photo' ? <Camera className="h-4 w-4 text-muted" /> : <ChevronRight className="h-4 w-4 text-muted" />}
                        </button>
                    ),
                )}
            </div>
            {open === 'education' && <EducationForm onClose={() => setOpen(null)} />}
            {open === 'jobs' && <JobsForm onClose={() => setOpen(null)} />}
            {open === 'expertise' && <ExpertiseForm onClose={() => setOpen(null)} />}
            {open === 'trainings' && <ListForm title={L('প্রশিক্ষণ, সদস্যপদ ও পুরস্কার', 'Training, memberships & awards')} field="trainings" ph={L('যেমন: BMA সদস্য, আল্ট্রাসনোগ্রাফি প্রশিক্ষণ (BSMMU)', 'e.g. BMA member, ultrasonography training (BSMMU)')} onClose={() => setOpen(null)} />}
            {done < parts.length && <p className="mt-2 text-xs text-muted">{L('যত পূর্ণ, রোগী তত সহজে ভরসা করেন — একবারে সব না, সময়মতো একটা একটা করে দিন।', 'The fuller it is, the more patients trust you — no need for all at once; add one at a time.')}</p>}
        </Card>
    );
}

const Status = ({ done }) => (done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" /> : <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 ring-slate-300" />);

function EducationForm({ onClose }) {
    const { me, doc_updateDoctor, adm_verifyRules, L } = useDoc();
    const strict = !!adm_verifyRules?.doctorDegreeCheck;
    const [rows, setRows] = useState(() => (me.education?.length ? me.education : [{ degree: 'MBBS', subject: '', institute: '', year: '' }]));
    const set = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    const save = () => {
        const clean = rows.filter((r) => r.degree?.trim());
        const line = degreesLine(clean) || me.degrees;
        const changed = line !== me.degrees;
        // a new degree is a credential → checked again (the specialist title depends on it)
        doc_updateDoctor(me.id, { education: clean, degrees: line, ...(changed ? { _credential: true } : {}) }, changed && strict ? L('ডিগ্রি বদলেছে — কাগজ মিলিয়ে আবার যাচাই হবে', 'Degree changed — it will be verified again against papers') : L('সেভ হয়েছে — প্রোফাইলে দেখাচ্ছে', 'Saved — showing on profile'));
        onClose();
    };
    return (
        <FormDrawer open onClose={onClose} title={L('শিক্ষা ও ডিগ্রি', 'Education & degrees')} saveText={L('সেভ', 'Save')} onSave={save}>
            <div className="space-y-4">
                {rows.map((r, i) => (
                    <div key={i} className="space-y-2 rounded-2xl bg-slate-50 p-3 ring-1 ring-line">
                        <div className="flex flex-wrap gap-1.5">
                            {DEGREES.map((d) => (
                                <button key={d} type="button" aria-pressed={r.degree === d} onClick={() => set(i, { degree: d })} className={chip(r.degree === d)}>
                                    {d}
                                </button>
                            ))}
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                            <Input value={r.degree} onChange={(e) => set(i, { degree: e.target.value })} placeholder={L('ডিগ্রি (অন্য হলে লিখুন)', 'Degree (type if other)')} />
                            <Input value={r.subject || ''} onChange={(e) => set(i, { subject: e.target.value })} placeholder={L('বিষয় — যেমন Medicine (না থাকলে খালি)', 'Subject — e.g. Medicine (blank if none)')} />
                            <Input value={r.institute || ''} onChange={(e) => set(i, { institute: e.target.value })} placeholder={L('প্রতিষ্ঠান — যেমন ঢাকা মেডিকেল কলেজ', 'Institute — e.g. Dhaka Medical College')} />
                            <div className="flex gap-2">
                                <Input inputMode="numeric" value={r.year || ''} onChange={(e) => set(i, { year: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder={L('সাল', 'Year')} />
                                {rows.length > 1 && <Del onClick={() => setRows((x) => x.filter((_, j) => j !== i))} />}
                            </div>
                        </div>
                    </div>
                ))}
                <Button variant="soft" className="w-full" onClick={() => setRows((r) => [...r, { degree: '', subject: '', institute: '', year: '' }])}>
                    <Plus className="h-4 w-4" /> {L('আরেকটা ডিগ্রি', 'Another degree')}
                </Button>
                <p className="text-xs text-muted">{L('কার্ডে যা দেখাবে', 'Card shows')}: <b>{degreesLine(rows) || '—'}</b>{L('।', '.')} {strict ? L('ডিগ্রি বদলালে কাগজ মিলিয়ে আবার যাচাই হয় (যাচাই → ডকুমেন্ট আপলোড)।', 'Changing a degree means it is verified again against papers (Verification → upload documents).') : L('সেভ করলেই প্রোফাইলে দেখাবে। ভুল ডিগ্রি দেখালে যাচাই চিহ্ন উঠে যায়।', 'Shows on the profile once saved. A wrong degree removes the verified mark.')}</p>
            </div>
        </FormDrawer>
    );
}

function JobsForm({ onClose }) {
    const { me, doc_updateDoctor, L } = useDoc();
    const [rows, setRows] = useState(() => (me.jobs?.length ? me.jobs : [{ post: '', place: '', from: '', current: true }]));
    const set = (i, patch) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    const save = () => {
        doc_updateDoctor(me.id, { jobs: rows.filter((r) => r.place?.trim()) }, L('সেভ হয়েছে', 'Saved'));
        onClose();
    };
    return (
        <FormDrawer open onClose={onClose} title={L('কর্মস্থল ও পদ', 'Workplaces & posts')} saveText={L('সেভ', 'Save')} onSave={save}>
            <div className="space-y-4">
                {rows.map((r, i) => (
                    <div key={i} className="space-y-2 rounded-2xl bg-slate-50 p-3 ring-1 ring-line">
                        <div className="flex flex-wrap gap-1.5">
                            {POSTS.map((p) => (
                                <button key={p} type="button" aria-pressed={r.post === p} onClick={() => set(i, { post: p })} className={chip(r.post === p)}>
                                    {p}
                                </button>
                            ))}
                        </div>
                        <Input value={r.post} onChange={(e) => set(i, { post: e.target.value })} placeholder={L('পদ (অন্য হলে লিখুন)', 'Post (type if other)')} />
                        <Input value={r.place} onChange={(e) => set(i, { place: e.target.value })} placeholder={L('কোথায় — হাসপাতাল / মেডিকেল কলেজ / ক্লিনিক', 'Where — hospital / medical college / clinic')} />
                        <div className="flex items-center gap-2">
                            <Input inputMode="numeric" value={r.from || ''} onChange={(e) => set(i, { from: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder={L('কোন সাল থেকে', 'From year')} />
                            <button type="button" aria-pressed={!!r.current} onClick={() => set(i, { current: !r.current })} className={cx(chip(!!r.current), 'shrink-0')}>
                                {r.current ? L('✓ এখন এখানে', '✓ Here now') : L('আগে ছিলাম', 'Was here before')}
                            </button>
                            {rows.length > 1 && <Del onClick={() => setRows((x) => x.filter((_, j) => j !== i))} />}
                        </div>
                        {!r.current && <Input inputMode="numeric" value={r.to || ''} onChange={(e) => set(i, { to: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder={L('কোন সাল পর্যন্ত (ঐচ্ছিক)', 'To year (optional)')} />}
                    </div>
                ))}
                <Button variant="soft" className="w-full" onClick={() => setRows((r) => [...r, { post: '', place: '', from: '', current: false }])}>
                    <Plus className="h-4 w-4" /> {L('আরেকটা কর্মস্থল', 'Another workplace')}
                </Button>
                <p className="text-xs text-muted">{L('"এখন এখানে" যেগুলো, কার্ডে দেখায় "বর্তমানে: পদ, প্রতিষ্ঠান"। আগের কর্মস্থল প্রোফাইল পাতায় থাকে।', 'Those marked "Here now" show on the card as "Currently: post, institute". Past workplaces stay on the profile page.')}</p>
            </div>
        </FormDrawer>
    );
}

function ExpertiseForm({ onClose }) {
    const { me, doc_updateDoctor, L } = useDoc();
    const suggest = [...new Set(specsOf(me).flatMap((k) => TREATS[k] || []))];
    const [list, setList] = useState(() => (me.expertise?.length ? me.expertise : suggest.slice(0, 6)));
    const [txt, setTxt] = useState('');
    const toggle = (t) => setList((l) => (l.includes(t) ? l.filter((x) => x !== t) : [...l, t]));
    const add = () => {
        const t = txt.trim();
        if (t && !list.includes(t)) setList((l) => [...l, t]);
        setTxt('');
    };
    const save = () => {
        doc_updateDoctor(me.id, { expertise: list }, L('সেভ হয়েছে — রোগী এসব লিখে খুঁজলেও আপনাকে পাবেন', 'Saved — patients searching these words will find you'));
        onClose();
    };
    return (
        <FormDrawer open onClose={onClose} title={L('যা যা দেখেন', 'What you treat')} saveText={L('সেভ', 'Save')} onSave={save}>
            <div className="space-y-3">
                <p className="text-sm text-muted">{L('রোগী যে কথায় খোঁজেন সেটাই লিখুন — "হাঁটু ব্যথা", "থাইরয়েড"। চাপ দিলে যোগ / বাদ।', 'Write the words patients search with — "knee pain", "thyroid". Tap to add / remove.')}</p>
                <div className="flex flex-wrap gap-1.5">
                    {[...new Set([...list, ...suggest])].map((t) => (
                        <button key={t} type="button" aria-pressed={list.includes(t)} onClick={() => toggle(t)} className={chip(list.includes(t))}>
                            {list.includes(t) ? '✓ ' : '+ '}
                            {t}
                        </button>
                    ))}
                </div>
                <div className="flex gap-2">
                    <Input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} placeholder={L('নিজে লিখুন — যেমন বন্ধ্যাত্ব', 'Type your own — e.g. infertility')} />
                    <Button variant="outline" onClick={add}>{L('যোগ', 'Add')}</Button>
                </div>
            </div>
        </FormDrawer>
    );
}

function ListForm({ title, field, ph, onClose }) {
    const { me, doc_updateDoctor, L } = useDoc();
    const [list, setList] = useState(() => me[field] || []);
    const [txt, setTxt] = useState('');
    const add = () => {
        if (txt.trim()) setList((l) => [...l, txt.trim()]);
        setTxt('');
    };
    return (
        <FormDrawer open onClose={onClose} title={title} saveText={L('সেভ', 'Save')} onSave={() => (doc_updateDoctor(me.id, { [field]: list }, L('সেভ হয়েছে', 'Saved')), onClose())}>
            <div className="space-y-2">
                {list.map((x, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 text-sm ring-1 ring-line">
                        <span className="flex-1 py-2">{x}</span>
                        <Del onClick={() => setList((l) => l.filter((_, j) => j !== i))} />
                    </div>
                ))}
                <div className="flex gap-2">
                    <Input value={txt} onChange={(e) => setTxt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), add())} placeholder={ph} />
                    <Button variant="outline" onClick={add}>{L('যোগ', 'Add')}</Button>
                </div>
            </div>
        </FormDrawer>
    );
}
