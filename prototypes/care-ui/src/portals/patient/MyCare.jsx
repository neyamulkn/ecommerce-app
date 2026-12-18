// রোগীর দিক — চলমান চিকিৎসা (lib/journey.js). Home shows one card per ongoing treatment in the family; the page is the
// doctor's chat + the week of pregnancy + "কখন সাথে সাথে হাসপাতাল" (danger signs, always visible for pregnancy).
// The patient never has to learn anything new: the app asks by itself, one tap answers, and the doctor sees the file.
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ChevronRight, ClipboardList, MessageCircle } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Card, EmptyState } from '../../ui/kit';
import { cx, fmtDate } from '../../lib/format';
import ConsultChat from '../../ui/ConsultChat';
import { typeOf, pregnancyWeek } from '../../lib/journey';
import { openCheckin, nextVisitOf, unreadFor } from '../../mock/slices/journey';
import { bnDigits, usePatient } from './common';

const DANGER_PREG = ['রক্ত যাওয়া বা পানি ভাঙা', 'খুব মাথাব্যথা, চোখে ঝাপসা', 'বাচ্চার নড়াচড়া কমে যাওয়া', 'খিঁচুনি বা অজ্ঞান হওয়া', 'খুব পেটে ব্যথা বা জ্বর'];
const DANGER_PREG_EN = ['Bleeding or water breaking', 'Bad headache, blurred eyes', 'Baby moving less', 'Fits or fainting', 'Bad belly pain or fever'];
// English names for lib/journey.js types (that file has Bangla only); a doctor's own type name stays as written
const TYPE_EN = { general: 'General follow-up', pregnancy: 'Pregnancy', diabetes: 'Diabetes', bp: 'Blood pressure (BP)' };
const typeName = (j, t, L) => (j.typeName ? t.bn : L(t.bn, TYPE_EN[j.type] || t.bn));

function WeekBar({ lmp }) {
    const { L } = useStore();
    const w = pregnancyWeek(lmp);
    if (!w) return null;
    const pct = Math.min(100, Math.round((w.week / 40) * 100));
    return (
        <div className="mt-2">
            <div className="flex justify-between text-xs"><b>{L(`${bnDigits(w.week)} সপ্তাহ`, `Week ${bnDigits(w.week)}`)}</b><span className="text-muted">{L('সম্ভাব্য তারিখ', 'Due date')} {fmtDate(w.edd)}</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-pink-400" style={{ width: `${pct}%` }} /></div>
        </div>
    );
}

/** Home: one card per ongoing treatment in the family — what to do now is the button. */
export function MyCareCards({ compact = false }) {
    const st = useStore();
    const { ids, memberName } = usePatient();
    const list = (st.cj_journeys || []).filter((j) => j.status === 'active' && ids.includes(j.patientId));
    if (!list.length) return null;
    return (
        <div className="space-y-2">
            {list.map((j) => {
                const d = (st.doctors || []).find((x) => x.id === j.doctorId);
                const ask = openCheckin(st, j.id);
                const fresh = unreadFor(st, j.id, 'patient');
                const t = typeOf(j);
                // Home: one thin line — week + what to do; it only turns blue when the doctor asked something.
                if (compact) {
                    const w = j.type === 'pregnancy' && pregnancyWeek(j.lmp);
                    return (
                        <Link key={j.id} to={`/patient/care/${j.id}`} className={cx('press flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2 ring-1', ask ? 'bg-sky-600 text-white ring-sky-600' : 'bg-white ring-line')}>
                            <span className="text-xl" aria-hidden="true">{t.icon}</span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold">
                                    {memberName(j.patientId)} · {w ? st.L(`${bnDigits(w.week)} সপ্তাহ`, `Week ${bnDigits(w.week)}`) : j.postnatal ? st.L('প্রসবের পরে', 'After delivery') : typeName(j, t, st.L)}
                                </span>
                                <span className={cx('block truncate text-xs', ask ? 'text-sky-50' : 'text-muted')}>
                                    {ask ? st.L('ডাক্তার জানতে চান কেমন আছেন — উত্তর দিন', 'The doctor asks how you are — reply') : fresh ? st.L(`ডাক্তারের নতুন উত্তর (${bnDigits(fresh)})`, `New reply from doctor (${bnDigits(fresh)})`) : `${d?.name || st.L('ডাক্তার', 'Doctor')} · ${st.L('মেসেজ / রিপোর্ট', 'Message / report')}`}
                                </span>
                            </span>
                            <ChevronRight className={cx('h-5 w-5 shrink-0', ask ? 'text-white' : 'text-muted')} />
                        </Link>
                    );
                }
                return (
                    <Link key={j.id} to={`/patient/care/${j.id}`} className="block">
                        <Card className={cx('p-3.5', ask ? 'border-sky-200 bg-sky-50/60' : '')}>
                            <div className="flex items-center gap-3">
                                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-xl ring-1 ring-line">{t.icon}</span>
                                <div className="min-w-0 flex-1">
                                    <div className="text-xs text-muted">{memberName(j.patientId)} · {j.postnatal ? st.L('প্রসবের পরের ফলো-আপ', 'After-delivery follow-up') : typeName(j, t, st.L)}</div>
                                    <div className="truncate font-semibold">{d?.name || st.L('ডাক্তার', 'Doctor')}</div>
                                </div>
                                <ChevronRight className="h-5 w-5 text-muted" />
                            </div>
                            {j.type === 'pregnancy' && <WeekBar lmp={j.lmp} />}
                            <div className={cx('mt-2 flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium', ask ? 'bg-sky-600 text-white' : 'bg-white text-brand-800 ring-1 ring-line')}>
                                {ask ? <ClipboardList className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
                                {ask ? st.L('ডাক্তার জানতে চান কেমন আছেন — উত্তর দিন', 'The doctor asks how you are — reply') : fresh ? st.L(`ডাক্তারের দিক থেকে নতুন উত্তর (${bnDigits(fresh)}) — দেখুন`, `New reply from the doctor (${bnDigits(fresh)}) — see`) : st.L('ডাক্তারকে মেসেজ · রিপোর্ট পাঠান', 'Message the doctor · send report')}
                            </div>
                            {ask && fresh > 1 && <div className="mt-1 text-xs font-medium text-brand-700">{st.L('+ ডাক্তারের দিক থেকে নতুন উত্তরও আছে', '+ There is also a new reply from the doctor')}</div>}
                        </Card>
                    </Link>
                );
            })}
        </div>
    );
}

export default function MyCare() {
    const { id } = useParams();
    const st = useStore();
    const { ids, memberName } = usePatient();
    const j = (st.cj_journeys || []).find((x) => x.id === id && ids.includes(x.patientId));
    if (!j) return <EmptyState icon={MessageCircle} title={st.L('পাওয়া যায়নি', 'Not found')} text={st.L('এই চিকিৎসা আপনার পরিবারের নয়, বা লিংক ভুল।', 'This treatment is not for your family, or the link is wrong.')} actionLabel={st.L('হোম', 'Home')} to="/patient" />;
    return <CareView j={j} who={memberName(j.patientId)} />;
}

/** The ongoing treatment as the patient sees it — same in the app and on the SMS link page (pages/CareLink.jsx). */
export function CareView({ j, who }) {
    const st = useStore();
    const d = (st.doctors || []).find((x) => x.id === j.doctorId);
    const t = typeOf(j);
    const next = nextVisitOf(st, j);
    return (
        <div className="space-y-3">
            <Card className="p-4">
                <div className="text-xs text-muted">{who} · {j.postnatal ? st.L('প্রসবের পরের ফলো-আপ', 'After-delivery follow-up') : typeName(j, t, st.L)}</div>
                <div className="text-lg font-semibold">{d?.name || st.L('ডাক্তার', 'Doctor')}</div>
                <div className="text-sm text-muted">{next ? st.L(`পরের চেকআপ ${next}`, `Next checkup ${next}`) : st.L('পরের চেকআপের সিরিয়াল এখনো নেওয়া হয়নি', 'No serial taken yet for the next checkup')}{d?.replyHours ? st.L(` · উত্তর দেন ${d.replyHours}`, ` · replies ${d.replyHours}`) : ''}</div>
                {j.type === 'pregnancy' && <WeekBar lmp={j.lmp} />}
            </Card>
            {(j.type === 'pregnancy' || j.postnatal) && (
                <Card className="border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-900">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4" /> {st.L('এগুলো হলে মেসেজের অপেক্ষা নয় — এখনই হাসপাতালে', 'If any of these happen, do not wait for a message — go to hospital now')}</div>
                    <div className="text-[13px]">{st.L(DANGER_PREG.join(' · '), DANGER_PREG_EN.join(' · '))}</div>
                </Card>
            )}
            <ConsultChat threadId={j.id} role="patient" height="max-h-[28rem]" />
            <p className="px-1 text-xs text-muted">{st.L('বেগুনি রঙের উত্তর অ্যাপের AI সহকারীর — শুধু আপনার খাতা থেকে (তারিখ, ওষুধের সময়)। চিকিৎসার কথা ডাক্তার নিজে বলবেন।', 'Purple replies are from the app’s AI helper — only from your own records (dates, medicine times). The doctor will tell you about treatment.')}</p>
        </div>
    );
}
