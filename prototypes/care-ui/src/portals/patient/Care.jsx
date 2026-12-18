// Patient medicine-care building blocks: Skip dose, As-needed (SOS/PRN), manual medicine/reminder,
// monthly refill subscription. Used by Home and Reminders.

import { useState } from 'react';
import { Plus, Pill, Clock, PauseCircle, PlayCircle, XCircle, RefreshCw, Zap, Trash2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { masterOf } from '../../lib/master';
import { Badge, Button, Card, CheckRow, EmptyState, Field, Input, Segmented, Select, SectionTitle, confirmAsk } from '../../ui/kit';
import { cx, fmtDate, fmtQty, fmtTime, isToday, doseText } from '../../lib/format';
import { searchMeds } from '../../lib/search';
import { GenericName, MedName } from '../../ui/Names';
import { MedPhotoEdit } from '../../ui/MedPack';
import { masterById } from '../../lib/master';
import { ME, MemberPicker, PtFormDrawer, PtModal, bnDigits, time12, usePatient, medLabel } from './common';

/* ---------------- Skip dose ---------------- */

const SKIP_REASONS = ['ডাক্তার বন্ধ রাখতে বলেছেন', 'পার্শ্বপ্রতিক্রিয়া হচ্ছে', 'খালি পেটে খাওয়া যাচ্ছে না (রোজা/উপবাস)', 'ওষুধ শেষ — কেনা হয়নি', 'অন্য কারণ'];
// shown in English only; the saved reason stays the Bangla line
const SKIP_REASONS_EN = ['Doctor said to pause it', 'Having side effects', 'Cannot take it on an empty stomach (fasting)', 'Medicine finished — not bought', 'Other reason'];

export function SkipSheet({ dose, onClose }) {
    const { pat_skipDose, L } = useStore();
    const [reason, setReason] = useState(SKIP_REASONS[0]);
    if (!dose) return null;
    return (
        <PtModal
            open
            onClose={onClose}
            closeOnOutside
            title={L(`এবার বাদ — ${dose.name}`, `Skip this time — ${dose.name}`)}
            footer={
                <Button
                    className="w-full"
                    size="lg"
                    onClick={() => {
                        pat_skipDose(dose.key, reason);
                        onClose();
                    }}
                >
                    {L('এই ডোজ বাদ দিন', 'Skip this dose')}
                </Button>
            }
        >
            <div className="space-y-2">
                {SKIP_REASONS.map((r, i) => (
                    <CheckRow key={r} radio name="skip-reason" value={r} checked={reason === r} onChange={() => setReason(r)} label={L(r, SKIP_REASONS_EN[i])} className="min-h-12 ring-1 ring-line" />
                ))}
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">{L('বাদ দেওয়া মানে ইচ্ছা করে না খাওয়া — “খাননি” ধরা হবে না। পরের ডোজ দ্বিগুণ খাবেন না। বারবার বাদ দিলে ডাক্তারকে জানান।', 'Skipping means not taking it on purpose — it is not counted as “missed”. Do not take a double dose next time. If you skip often, tell your doctor.')}</p>
                {reason === 'পার্শ্বপ্রতিক্রিয়া হচ্ছে' && <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{L('শ্বাসকষ্ট, মুখ/ঠোঁট ফুলে যাওয়া বা র‍্যাশ হলে এখনই ডাক্তার/হাসপাতালে যোগাযোগ করুন।', 'If you have trouble breathing, a swollen face/lips or a rash, contact a doctor/hospital now.')}</p>}
            </div>
        </PtModal>
    );
}

/* ---------------- As-needed (SOS / PRN) ---------------- */

export function PrnSection({ memberId, compact }) {
    const st = useStore();
    const { medicineById, pat_prnLog, pat_takePrn, notify, L } = st;
    const { prnList, memberName } = usePatient();
    const list = prnList.filter((p) => p.patientId === memberId);
    if (!list.length) return compact ? null : <Card><EmptyState compact icon={Zap} tone="slate" title={L('দরকার হলে খাওয়ার (SOS) কোনো ওষুধ নেই', 'No as-needed (SOS) medicine')} text={L('যেমন: জ্বর বা ব্যথা হলে খাওয়ার ওষুধ — নিজে যোগ করতে পারেন।', 'For example medicine for fever or pain — you can add it yourself.')} /></Card>;

    const logFor = (ref) => pat_prnLog.filter((l) => l.ref === ref && l.patientId === memberId);
    const take = async (p) => {
        const today = logFor(p.ref).filter((l) => isToday(l.at));
        const last = logFor(p.ref)[0];
        const gapH = last ? (Date.now() - new Date(last.at)) / 36e5 : Infinity;
        if (today.length >= p.maxPerDay) return notify(L(`আজ ${bnDigits(p.maxPerDay)} বার নেওয়া হয়ে গেছে — দিনের সর্বোচ্চ। ডাক্তার/ফার্মাসিস্টকে জিজ্ঞেস করুন।`, `Already taken ${bnDigits(p.maxPerDay)} times today — the daily limit. Ask a doctor/pharmacist.`), 'error');
        if (gapH < p.minGapH) {
            const ok = await confirmAsk({
                title: L('একটু আগেই নিয়েছেন', 'You took it a short while ago'),
                body: L(`শেষ ডোজের পর মাত্র ${bnDigits(gapH.toFixed(1))} ঘণ্টা হয়েছে। ${medLabel(p, medicineById)}-এর দুই ডোজের মাঝে কমপক্ষে ${bnDigits(p.minGapH)} ঘণ্টা রাখা উচিত।`, `Only ${bnDigits(gapH.toFixed(1))} hours since the last dose. Keep at least ${bnDigits(p.minGapH)} hours between two doses of ${medLabel(p, medicineById)}.`),
                confirmText: L('তবুও নিলাম', 'Took it anyway'),
                cancelText: L('অপেক্ষা করব', 'I will wait'),
                tone: 'danger',
            });
            if (!ok) return;
        }
        pat_takePrn({ patientId: memberId, ref: p.ref, name: medLabel(p, medicineById) });
    };

    return (
        <section>
            <SectionTitle>{L('দরকার হলে খাওয়ার (SOS) ওষুধ', 'As-needed (SOS) medicine')} {memberId !== ME && <span className="font-normal text-muted">— {memberName(memberId)}</span>}</SectionTitle>
            <div className="space-y-2">
                {list.map((p) => {
                    const logs = logFor(p.ref);
                    const today = logs.filter((l) => isToday(l.at)).length;
                    return (
                        <Card key={p.ref} className="flex items-center gap-3 p-3">
                            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-700">
                                <Zap className="h-5 w-5" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="truncate font-semibold">{medLabel(p, medicineById)}</div>
                                <div className="truncate text-xs text-muted">
                                    {doseText(p.dose)} · {p.note || L('প্রয়োজনে', 'When needed')} · {p.source}
                                </div>
                                <div className="text-[11px] text-muted">
                                    {L(`আজ ${bnDigits(today)}/${bnDigits(p.maxPerDay)} বার`, `Today ${bnDigits(today)}/${bnDigits(p.maxPerDay)} times`)}{logs[0] ? ` · ${L('শেষ', 'last')}: ${isToday(logs[0].at) ? L('আজ', 'today') : fmtDate(logs[0].at)} ${fmtTime(logs[0].at)}` : ''}
                                </div>
                            </div>
                            <Button variant="soft" className="shrink-0" onClick={() => take(p)}>
                                {L('এখন নিলাম', 'Took it now')}
                            </Button>
                        </Card>
                    );
                })}
            </div>
        </section>
    );
}

/* ---------------- Manual medicine / reminder ---------------- */

const TIME_CHIPS = ['07:00', '08:00', '09:00', '13:30', '14:00', '20:00', '21:00', '22:00'];

export function AddMedSheet({ open, onClose, initial }) {
    const st = useStore();
    const { pat_saveMyMed, pat_setMedPhoto, notify, L } = st;
    const medicines = masterOf(st); // the platform master
    const { active } = usePatient();
    const blank = { patientId: active.id, medicineId: '', name: '', dose: '1 Tablet', times: ['08:00'], days: '', prn: false, maxPerDay: 4, minGapH: 6, note: '' };
    const [f, setF] = useState(initial || blank);
    const [q, setQ] = useState('');
    const [custom, setCustom] = useState('');
    // own pack photo — same place as the home page's picture (one photo per medicine, kept under its name when typed)
    const picKey = (name) => f.medicineId || `name:${name}`;
    const [photo, setPhoto] = useState(() => (initial ? st.pat_medPhotos?.[initial.medicineId || `name:${initial.name}`] || '' : ''));
    const set = (patch) => setF((x) => ({ ...x, ...patch }));
    const hits = q.trim().length >= 2 ? searchMeds(medicines, q, { limit: 5 }) : [];

    const save = () => {
        const name = f.name.trim() || q.trim();
        if (!name) return (notify(L('ওষুধের নাম লিখুন', 'Write the medicine name'), 'error'), false);
        if (!f.prn && !f.times.length) return (notify(L('অন্তত একটি সময় বাছুন', 'Choose at least one time'), 'error'), false);
        const key = picKey(name);
        if (photo !== (st.pat_medPhotos?.[key] || '')) pat_setMedPhoto(key, photo, { quiet: true });
        pat_saveMyMed({ ...f, name, medicineId: f.medicineId || null, days: f.days ? Number(f.days) : null, maxPerDay: Number(f.maxPerDay) || 4, minGapH: Number(f.minGapH) || 0 });
        setF(blank);
        setQ('');
        setPhoto('');
    };
    const typed = f.name || q.trim();
    const g = f.medicineId && masterById(st, f.medicineId);
    const phOf = (cat) => (st.adm_categories || []).find((c) => c.name === cat)?.image;

    return (
        <PtFormDrawer open={open} onClose={onClose} title={L('ওষুধ / রিমাইন্ডার যোগ', 'Add medicine / reminder')} saveText={L('সেভ করুন', 'Save')} dirty={!!(f.name || q.trim() || f.note.trim())} onSave={save}>
            <div className="space-y-4">
                <MemberPicker value={f.patientId} onChange={(v) => set({ patientId: v })} />
                <Field label={L('ওষুধের নাম', 'Medicine name')} hint={L('লিস্টে না থাকলে নিজে লিখে দিন (যেমন: কাগজের প্রেসক্রিপশনের ওষুধ)', 'If not in the list, type it yourself (e.g. a medicine from a paper prescription)')}>
                    {f.name ? (
                        <div className="flex h-11 items-center justify-between rounded-xl bg-brand-50 pl-3 text-sm">
                            <span className="truncate font-medium">{f.name}</span>
                            <Button variant="link" onClick={() => set({ name: '', medicineId: '' })}>
                                {L('বদলান', 'Change')}
                            </Button>
                        </div>
                    ) : (
                        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Napa, Calbo-D…" />
                    )}
                </Field>
                {!f.name && hits.length > 0 && (
                    <div className="-mt-2 divide-y divide-line rounded-xl border border-line">
                        {hits.map((m) => (
                            <button key={m.id} type="button" className="block min-h-11 w-full px-3 py-2 text-left text-sm" onClick={() => set({ medicineId: m.id, name: m.brand, dose: `1 ${m.pack[m.pack.length - 1].unit}` })}>
                                <MedName med={m} bn mainClassName="font-medium" />
                                <GenericName med={m} bn className="text-xs text-muted" />
                            </button>
                        ))}
                    </div>
                )}
                {typed && (
                    // the picture like a profile photo: tap it (camera badge) to use your own pack's photo
                    <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 ring-1 ring-line">
                        <MedPhotoEdit
                            med={{ ...(g || {}), brand: g?.brand || typed, photo: photo || undefined }}
                            placeholder={phOf(g?.category)}
                            size={64}
                            onChange={setPhoto}
                            onReset={() => setPhoto('')}
                            resetText={g?.imageUrl ? L('Admin-এর ছবি', 'Admin’s photo') : L('ছবি মুছুন', 'Remove photo')}
                        />
                        <div className="min-w-0 text-sm">
                            <div className="truncate font-semibold">{typed}</div>
                            <div className="text-slate-600">{photo ? L('আপনার তোলা ছবি — শুধু আপনি দেখবেন', 'Your photo — only you will see it') : g?.imageUrl ? L('প্যাকেট অন্যরকম হলে ছবিতে চেপে নিজেরটা তুলুন', 'If your pack looks different, tap the photo and take your own') : L('ছবিতে চেপে প্যাকেটের ছবি তুলুন — দেখে চিনতে সুবিধা', 'Tap the photo to take a picture of the pack — easier to recognise')}</div>
                        </div>
                    </div>
                )}
                <Field label={L('ডোজ', 'Dose')}>
                    <Input value={f.dose} onChange={(e) => set({ dose: e.target.value })} placeholder="1 Tablet / 5 ml / 2 puff" />
                </Field>
                <Segmented
                    value={f.prn ? 'prn' : 'daily'}
                    onChange={(v) => set({ prn: v === 'prn' })}
                    options={[
                        { value: 'daily', label: L('নিয়মিত (সময় ধরে)', 'Regular (at set times)') },
                        { value: 'prn', label: L('দরকার হলে (SOS)', 'When needed (SOS)') },
                    ]}
                />
                {!f.prn ? (
                    <>
                        <div>
                            <div className="mb-1 text-[13px] font-medium text-slate-700">{L('কখন মনে করাবে', 'When to remind')}</div>
                            <div className="flex flex-wrap gap-1.5">
                                {[...new Set([...TIME_CHIPS, ...f.times])].sort().map((t) => (
                                    <button
                                        key={t}
                                        type="button"
                                        onClick={() => set({ times: f.times.includes(t) ? f.times.filter((x) => x !== t) : [...f.times, t] })}
                                        aria-pressed={f.times.includes(t)}
                                        className={cx('h-11 rounded-full px-3 text-sm ring-1', f.times.includes(t) ? 'bg-brand-700 text-white ring-brand-700' : 'ring-line')}
                                    >
                                        {time12(t)}
                                    </button>
                                ))}
                            </div>
                            <div className="mt-2 flex gap-2">
                                <Input type="time" value={custom} onChange={(e) => setCustom(e.target.value)} />
                                <Button type="button" variant="outline" size="icon" className="shrink-0" aria-label={L('সময় যোগ', 'Add time')} onClick={() => custom && !f.times.includes(custom) && set({ times: [...f.times, custom] })}>
                                    <Plus className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                        <Field label={L('কত দিন', 'How many days')} hint={L('খালি রাখলে নিয়মিত চলবে (যেমন: প্রেসার/ডায়াবেটিসের ওষুধ)', 'Leave empty to keep it going (e.g. BP/diabetes medicine)')}>
                            <Input inputMode="numeric" value={f.days} onChange={(e) => set({ days: e.target.value.replace(/\D/g, '') })} placeholder={L('চলমান', 'Ongoing')} />
                        </Field>
                    </>
                ) : (
                    <div className="grid grid-cols-2 gap-2">
                        <Field label={L('দিনে সর্বোচ্চ (বার)', 'Most times a day')}>
                            <Input inputMode="numeric" value={f.maxPerDay} onChange={(e) => set({ maxPerDay: e.target.value.replace(/\D/g, '') })} />
                        </Field>
                        <Field label={L('দুই ডোজের মাঝে (ঘণ্টা)', 'Hours between doses')}>
                            <Input inputMode="decimal" value={f.minGapH} onChange={(e) => set({ minGapH: e.target.value.replace(/[^\d.]/g, '') })} />
                        </Field>
                    </div>
                )}
                <Field label={L('নোট', 'Note')}>
                    <Input value={f.note} onChange={(e) => set({ note: e.target.value })} placeholder={f.prn ? L('যেমন: মাথা ব্যথা হলে', 'e.g. for headache') : L('যেমন: খাবারের পরে', 'e.g. after food')} />
                </Field>
                <p className="text-xs text-muted">{L('নিজে যোগ করা ওষুধ শুধু রিমাইন্ডারের জন্য — এটি প্রেসক্রিপশন নয়, ফার্মেসি এটা দেখে প্রেসক্রিপশন লাগে এমন ওষুধ বিক্রি করবে না।', 'A medicine you add is only for reminders — it is not a prescription; a pharmacy will not sell prescription-only medicine from it.')}</p>
            </div>
        </PtFormDrawer>
    );
}

export function MyMedsList({ memberId }) {
    const { medicineById, pat_removeMyMed, L } = useStore();
    const { myMeds } = usePatient();
    const list = myMeds.filter((m) => m.patientId === memberId);
    if (!list.length) return null;
    return (
        <section>
            <SectionTitle>{L('নিজে যোগ করা ওষুধ', 'Medicines I added')}</SectionTitle>
            <div className="space-y-2">
                {list.map((m) => (
                    <Card key={m.id} className="flex items-center gap-3 p-3">
                        <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl', m.prn ? 'bg-violet-50 text-violet-700' : 'bg-brand-50 text-brand-700')}>{m.prn ? <Zap className="h-5 w-5" /> : <Pill className="h-5 w-5" />}</span>
                        <div className="min-w-0 flex-1">
                            <div className="truncate font-medium">{medLabel(m, medicineById)}</div>
                            <div className="truncate text-xs text-muted">
                                {doseText(m.dose)} · {m.prn ? L(`দরকার হলে · দিনে সর্বোচ্চ ${bnDigits(m.maxPerDay)}`, `When needed · at most ${bnDigits(m.maxPerDay)} a day`) : m.times.map(time12).join(', ')} · {m.days ? L(`${bnDigits(m.days)} দিন`, `${bnDigits(m.days)} days`) : L('চলমান', 'Ongoing')}
                            </div>
                        </div>
                        <Button size="icon" variant="ghost" onClick={() => pat_removeMyMed(m.id)} aria-label={L(`${medLabel(m, medicineById)} সরান`, `Remove ${medLabel(m, medicineById)}`)}>
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    </Card>
                ))}
            </div>
        </section>
    );
}

