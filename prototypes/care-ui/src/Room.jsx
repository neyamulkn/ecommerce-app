// /room/:apptId?as=patient|provider|pharmacy — one call room for whoever sits with the patient (the doctor uses the
// Workspace, which shows the same thread). Video = third-party room embedded here (no Google account, no app install);
// messages, photos, "তথ্য চাই" answers = our thread (ConsultChat), kept in the medical record.
// Phone: ভিডিও | মেসেজ switch (unread dot). Desktop: video left, messages right.
import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Mic, MicOff, Video, VideoOff, PhoneOff, Phone, WifiOff, ShieldCheck } from 'lucide-react';
import { useStore } from './mock/store';
import ConsultChat from './ui/ConsultChat';
import { Button, EmptyState } from './ui/kit';
import { cx, fmtDate, fmtTime, isToday } from './lib/format';

const ROLE_BN = { patient: 'রোগী', provider: 'পল্লী চিকিৎসক', pharmacy: 'ফার্মাসিস্ট' };
const BACK = { patient: '/patient/doctors?tab=appts', provider: '/doctor/specialists', pharmacy: '/pharmacy/care-desk' };

/** Third-party video, embedded (demo picture). Real app: Jitsi / LiveKit / Daily room created by our server per booking, joined with a short-lived token. */
export function VideoStage({ name, sub, audio, onAudio, onEnd, ended }) {
    const [mic, setMic] = useState(true);
    const [cam, setCam] = useState(true);
    return (
        <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-line">
            {!ended && !audio && (
                <div className="flex flex-wrap items-center gap-2 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <WifiOff className="h-4 w-4" /> নেট দুর্বল হলে ছবি আটকে যায় — শুধু অডিওতে চালান
                    <button type="button" onClick={() => onAudio(true)} className="ml-auto h-10 rounded-full bg-amber-500 px-3 text-sm font-medium text-white">শুধু অডিও</button>
                </div>
            )}
            <div className="relative grid aspect-video place-items-center bg-slate-900 text-center text-slate-200">
                <div>
                    <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-white/10 text-3xl">{audio ? <Phone className="h-9 w-9" /> : name?.replace(/^Dr\.\s*/, '')[0]}</div>
                    <div className="mt-2 font-medium">{name}</div>
                    <div className="text-xs opacity-70">{ended ? 'কল শেষ' : audio ? 'শুধু অডিও · কম ডেটা' : sub}</div>
                </div>
                {!audio && !ended && <div className="absolute bottom-2 right-2 grid h-20 w-14 place-items-center rounded-lg bg-slate-700 text-[10px]">{cam ? 'আপনি' : <VideoOff className="h-4 w-4" />}</div>}
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/40 px-2 py-0.5 text-[10px]"><ShieldCheck className="h-3 w-3" /> নিরাপদ ভিডিও (তৃতীয় পক্ষ, ডেমো)</span>
            </div>
            {!ended && (
                <div className="flex flex-wrap items-center justify-center gap-3 p-2.5">
                    <button type="button" onClick={() => setMic(!mic)} aria-pressed={!mic} aria-label={mic ? 'মাইক বন্ধ' : 'মাইক চালু'} className="grid h-12 w-12 place-items-center rounded-full bg-slate-100">{mic ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5 text-rose-600" />}</button>
                    {!audio && <button type="button" onClick={() => setCam(!cam)} aria-pressed={!cam} aria-label={cam ? 'ক্যামেরা বন্ধ' : 'ক্যামেরা চালু'} className="grid h-12 w-12 place-items-center rounded-full bg-slate-100">{cam ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5 text-rose-600" />}</button>}
                    <button type="button" onClick={() => onAudio(!audio)} className="h-12 rounded-full bg-slate-100 px-4 text-sm font-medium">{audio ? 'ভিডিও চালু' : 'শুধু অডিও'}</button>
                    <button type="button" onClick={onEnd} aria-label="কল ছাড়ুন" className="grid h-12 w-12 place-items-center rounded-full bg-rose-600 text-white"><PhoneOff className="h-5 w-5" /></button>
                </div>
            )}
        </div>
    );
}

export default function Room() {
    const { apptId } = useParams();
    const [sp] = useSearchParams();
    const role = ['patient', 'provider', 'pharmacy'].includes(sp.get('as')) ? sp.get('as') : 'patient';
    const navigate = useNavigate();
    const st = useStore();
    const appt = st.appointments.find((a) => a.id === apptId);
    const doc = st.doctors.find((d) => d.id === appt?.doctorId);
    const patient = st.patients.find((p) => p.id === appt?.patientId);
    const [view, setView] = useState(appt?.mode === 'review' ? 'chat' : 'video');
    const [audio, setAudio] = useState(appt?.mode === 'audio');
    const [left, setLeft] = useState(false);
    const unread = (st.cs_threads?.[apptId] || []).filter((m) => m.from !== role).length;

    if (!appt) return <div className="grid min-h-screen place-items-center p-4"><EmptyState title="এই সিরিয়াল পাওয়া যায়নি" text="লিংক ভুল বা বাতিল হয়েছে।" actionLabel="ফিরে যান" to="/" /></div>;
    const callable = ['video', 'audio'].includes(appt.mode) && appt.status !== 'cancelled';
    const when = `${isToday(appt.at) ? 'আজ' : fmtDate(appt.at)} ${fmtTime(appt.at)}`;

    return (
        <div className="min-h-screen bg-canvas">
            <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-line bg-white/95 px-3 py-2 backdrop-blur">
                <button type="button" onClick={() => navigate(BACK[role])} aria-label="ফিরে যান" className="grid h-11 w-11 place-items-center rounded-xl hover:bg-slate-100"><ArrowLeft className="h-5 w-5" /></button>
                <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{doc?.name} · {patient?.name}</div>
                    <div className="truncate text-xs text-muted">{when} · আপনি: {ROLE_BN[role]}{appt.mode === 'review' ? ' · লিখিত পরামর্শ' : ''}</div>
                </div>
            </header>

            {/* phone: one switch */}
            {callable && (
                <div className="grid grid-cols-2 gap-1 p-2 lg:hidden">
                    {[['video', 'ভিডিও'], ['chat', 'মেসেজ']].map(([v, l]) => (
                        <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={cx('relative h-11 rounded-xl text-sm font-medium', view === v ? 'bg-ink text-white' : 'bg-white ring-1 ring-line')}>
                            {l}{v === 'chat' && unread > 0 && view !== 'chat' && <span className="absolute right-3 top-3 h-2.5 w-2.5 rounded-full bg-rose-500" />}
                        </button>
                    ))}
                </div>
            )}

            <main className="mx-auto grid max-w-6xl gap-3 p-2 lg:grid-cols-[1.4fr_1fr] lg:p-4">
                {callable && (
                    <div className={cx(view !== 'video' && 'hidden lg:block')}>
                        <VideoStage name={doc?.name} sub={`যুক্ত আছেন (ডেমো) · ${when}`} audio={audio} onAudio={setAudio} ended={left || appt.status === 'done'} onEnd={() => { setLeft(true); st.notify('কল থেকে বের হলেন — মেসেজ চালু থাকছে'); setView('chat'); }} />
                        <p className="mt-2 px-1 text-[11px] text-muted">ভিডিও চলে আলাদা নিরাপদ সার্ভিসে — অ্যাপ বা Google অ্যাকাউন্ট লাগে না। মেসেজ, ছবি আর রিপোর্ট থাকে NKPharmix-এ, আপনার রেকর্ডে।</p>
                    </div>
                )}
                <div className={cx(callable && view !== 'chat' && 'hidden lg:block')}>
                    <ConsultChat apptId={apptId} role={role} height="max-h-[60vh] lg:max-h-[70vh]" />
                    {role !== 'patient' && <p className="mt-2 px-1 text-[11px] text-muted">ডাক্তার "তথ্য চাই" পাঠালে এখানেই ঘর আসবে — মেপে লিখুন, রঙ দেখে বুঝবেন স্বাভাবিক কিনা।</p>}
                </div>
            </main>
        </div>
    );
}
