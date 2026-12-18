// A new patient's first home — "প্রথম দিনের কাজ" (owner 2026-11-26; rule in lib/firstDay.js). Three jobs, the next one
// stands out, done ones tick by themselves; the four everyday buttons stay below so nobody is stuck. The first
// prescription ends it (the normal home with today's medicines takes over). Same idea as the pharmacy's first-day card.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Check, KeyRound, Users, AlarmClock } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card } from '../../ui/kit';
import { cx } from '../../lib/format';
import { RoutineAsk } from './DoseTime';

function Step({ n, done, next, icon: Icon, title, text, children }) {
    return (
        <li className={cx('rounded-2xl p-4 ring-1', done ? 'bg-emerald-50/60 ring-emerald-200' : next ? 'bg-white ring-2 ring-brand-500' : 'bg-white ring-line')}>
            <div className="flex items-start gap-3">
                <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] font-bold', done ? 'bg-emerald-600 text-white' : 'bg-brand-50 text-brand-800')}>
                    {done ? <Check className="h-5 w-5" /> : n}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-[16px] font-semibold">
                        <Icon className="h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" /> {title}
                    </div>
                    {text && <p className="mt-0.5 text-sm text-slate-600">{text}</p>}
                    {!done && children}
                </div>
            </div>
        </li>
    );
}

export default function FirstDay({ fd, quick, onScan }) {
    const st = useStore();
    const navigate = useNavigate();
    const { L } = st;
    const [routine, setRoutine] = useState(false);
    const done = Object.fromEntries(fd.steps.map((x) => [x.key, x.done]));
    const nextKey = fd.steps.find((x) => !x.done)?.key;
    return (
        <div className="mx-auto max-w-xl space-y-4">
            <div>
                <h1 className="text-[22px] font-bold">{L(`স্বাগতম, ${fd.name}`, `Welcome, ${fd.name}`)}</h1>
                <p className="text-[15px] text-slate-600">{L('ওষুধের সময় মনে করাতে ৩টা কাজ — প্রথমটাই আসল, বাকি দুটো চাইলে পরে।', 'Three jobs to get medicine reminders — the first one matters most.')}</p>
            </div>
            <ol className="space-y-3">
                <Step n="১" done={done.rx} next={nextKey === 'rx'} icon={Camera} title={L('প্রেসক্রিপশনের ছবি দিন', 'Add a prescription photo')} text={L('ছবি থেকে ওষুধ আর খাওয়ার সময় বের করে মনে করাবো।', 'We read the medicines and times and remind you.')}>
                    <Button size="lg" className="mt-3 w-full" onClick={() => navigate('/patient/rx?upload=1')}>
                        <Camera className="h-5 w-5" /> {L('ছবি তুলুন', 'Take a photo')}
                    </Button>
                    <button type="button" onClick={onScan} className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 text-[15px] font-medium text-brand-700">
                        <KeyRound className="h-4 w-4" /> {L('ডাক্তারের দেওয়া কোড আছে? লিখুন', "Have the doctor's code? Type it")}
                    </button>
                </Step>
                <Step n="২" done={done.family} next={nextKey === 'family'} icon={Users} title={L('পরিবারের কারো ওষুধ দেখবেন?', "Look after someone's medicines?")} text={L('বাবা-মা, সন্তান — তাঁদের ওষুধও এখান থেকে (ঐচ্ছিক)।', 'Parents, children — their medicines here too (optional).')}>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                        <Button variant="outline" onClick={() => navigate('/patient/family?add=1')}>
                            {L('যোগ করুন', 'Add')}
                        </Button>
                        <Button variant="ghost" onClick={() => st.pat_firstDayMark(fd.accountId, 'family')}>
                            {L('দরকার নেই', 'Not needed')}
                        </Button>
                    </div>
                </Step>
                <Step n="৩" done={done.routine} next={nextKey === 'routine'} icon={AlarmClock} title={L('কখন খান, কখন ঘুমান', 'When you eat and sleep')} text={L('“খাবারের আগে / পরে” ঠিক আপনার সময়ে মনে করাতে — এক মিনিট।', 'So “before / after food” reminds at YOUR time — one minute.')}>
                    {routine ? (
                        <RoutineAsk force className="mt-3 ring-0" />
                    ) : (
                        <Button variant="outline" className="mt-3 w-full" onClick={() => setRoutine(true)}>
                            {L('সময় দিন', 'Set times')}
                        </Button>
                    )}
                </Step>
            </ol>
            <div className="grid grid-cols-4 gap-2">
                {quick.map((q) => (
                    <button key={q.label} onClick={q.onClick} className="press flex min-h-20 flex-col items-center gap-1.5 rounded-2xl border border-line bg-white p-2 py-3 shadow-card">
                        <span className={cx('grid h-11 w-11 place-items-center rounded-2xl', q.tone)}>
                            <q.icon className="h-5 w-5" />
                        </span>
                        <span className="line-clamp-2 text-center text-[12px] font-medium leading-tight">{q.label}</span>
                    </button>
                ))}
            </div>
            <Card className="p-3 text-center text-sm text-slate-600">{L('প্রথম প্রেসক্রিপশন দিলেই এখানে আজকের ওষুধ আসবে।', "Once the first prescription is in, today's medicines show here.")}</Card>
        </div>
    );
}
