// Care engine question UI — one question at a time, big tap chips, steppers for numbers.
// Shared by the pharmacy Care Desk and the patient app (same questions + red flags, see lib/careEngine).

import { useEffect, useState } from 'react';
import { Button, Card, Input, QtyStepper } from './kit';
import { cx, lx } from '../lib/format';
import { useStore } from '../mock/store';

// CHRONIC values stay Bangla (saved answers); English label only for the chip
const CHRONIC_EN = { 'ডায়াবেটিস': 'Diabetes', 'উচ্চ রক্তচাপ': 'High blood pressure', 'হাঁপানি': 'Asthma', 'হৃদরোগ': 'Heart disease', 'কিডনি রোগ': 'Kidney disease' };
import { CHRONIC, questionText } from '../lib/careEngine';

export const CareChip = ({ on, onClick, children, tone, className, ...rest }) => (
    <button
        type="button"
        onClick={onClick}
        aria-pressed={!!on}
        className={cx(
            'min-h-12 rounded-2xl px-4 text-[15px] font-semibold ring-1 transition active:scale-[.98]',
            on ? (tone === 'red' ? 'bg-rose-600 text-white ring-rose-600' : 'bg-brand-700 text-white ring-brand-700') : 'bg-white text-ink ring-line hover:bg-slate-50',
            className,
        )}
        {...rest}
    >
        {children}
    </button>
);

export function fmtAnswer(q, v) {
    if (v === 'yes') return lx('হ্যাঁ', 'Yes');
    if (v === 'no') return lx('না', 'No');
    if (v === 'unknown') return lx('জানি না', "Don't know");
    if (v === 'unmeasured') return lx('মাপা হয়নি', 'Not measured');
    if (q.type === 'cough') return lx({ none: 'নেই', dry: 'শুকনো', wet: 'কফসহ', blood: 'রক্ত' }[v], { none: 'None', dry: 'Dry', wet: 'With phlegm', blood: 'Blood' }[v]) || v;
    if (q.type === 'days') return lx(`${v} দিন`, `${v} days`);
    if (q.type === 'temp') return `${v}°F`;
    if (q.type === 'text') return v || lx('নেই', 'None');
    if (Array.isArray(v)) return lx(String(v), v.map((c) => CHRONIC_EN[c] || c).join(','));
    return String(v);
}

/** One question at a time — big tap chips; numbers with steppers. `mode` picks the wording (patient = spoken to them). */
export function QuestionCard({ q, value, onAnswer, onSkip, onBack, mode = 'pharmacy' }) {
    const { L } = useStore();
    const [num, setNum] = useState(() => (typeof value === 'number' ? value : q.type === 'days' ? 1 : q.type === 'num' ? 3 : 0));
    const [temp, setTemp] = useState(() => (value && value !== 'unmeasured' ? Number(value) : 100.4));
    const [txt, setTxt] = useState(typeof value === 'string' ? value : '');
    const [chronic, setChronic] = useState(Array.isArray(value) ? value : []);
    useEffect(() => {
        setNum(typeof value === 'number' ? value : q.type === 'days' ? 1 : q.type === 'num' ? 3 : 0);
        setTxt(typeof value === 'string' && q.type === 'text' ? value : '');
        setChronic(Array.isArray(value) ? value : []);
        if (q.type === 'temp') setTemp(value && value !== 'unmeasured' ? Number(value) : 100.4);
    }, [q.key]); // eslint-disable-line react-hooks/exhaustive-deps
    const yn = (opts) => (
        <div className={cx('grid gap-2', opts.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
            {opts.map(([v, l]) => (
                <CareChip key={v} on={value === v} tone={q.red && ((q.inverse && v === 'no') || (!q.inverse && v === 'yes')) ? 'red' : undefined} onClick={() => onAnswer(q.key, v)} className="min-h-14 text-base">
                    {l}
                </CareChip>
            ))}
        </div>
    );
    return (
        <Card className="p-4">
            <div className="mb-3 text-lg font-semibold leading-snug">{questionText(q, mode)}</div>
            {q.type === 'yn' && yn([['yes', L('হ্যাঁ', 'Yes')], ['no', L('না', 'No')]])}
            {q.type === 'ynu' && yn([['yes', L('হ্যাঁ', 'Yes')], ['no', L('না', 'No')], ['unknown', L('জানি না', "Don't know")]])}
            {q.type === 'cough' &&
                yn([
                    ['dry', L('শুকনো', 'Dry')],
                    ['wet', L('কফসহ', 'With phlegm')],
                    ['blood', L('রক্ত আসে', 'With blood')],
                ])}
            {(q.type === 'days' || q.type === 'num') && (
                <div className="space-y-2">
                    <QtyStepper value={num} min={0} onChange={setNum} />
                    <div className="flex flex-wrap gap-1.5">
                        {(q.type === 'days' ? [1, 2, 3, 5, 7, 14, 21] : [2, 4, 6, 8, 10]).map((n) => (
                            <button key={n} type="button" className={cx('h-10 min-w-11 rounded-xl px-3 text-sm ring-1', num === n ? 'bg-ink text-white ring-ink' : 'ring-line')} onClick={() => setNum(n)}>
                                {n}
                                {q.type === 'days' ? L(' দিন', 'd') : ''}
                            </button>
                        ))}
                    </div>
                    <Button size="lg" className="w-full" onClick={() => onAnswer(q.key, num)}>
                        {L('ঠিক আছে', 'OK')} — {num} {q.type === 'days' ? L('দিন', 'days') : L('বার', 'times')}
                    </Button>
                </div>
            )}
            {q.type === 'temp' && (
                <div className="space-y-2">
                    <div className="flex h-12 items-center overflow-hidden rounded-xl border border-line bg-white">
                        <button type="button" className="h-full w-12 text-2xl text-slate-600" onClick={() => setTemp((t) => Math.round((t - 0.2) * 10) / 10)} aria-label={L('কম', 'Less')}>
                            −
                        </button>
                        <div className="flex-1 text-center text-lg font-semibold tabular-nums">{temp.toFixed(1)}°F</div>
                        <button type="button" className="h-full w-12 text-2xl text-slate-600" onClick={() => setTemp((t) => Math.round((t + 0.2) * 10) / 10)} aria-label={L('বেশি', 'More')}>
                            +
                        </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {[99, 100, 101, 102, 103, 104].map((n) => (
                            <button key={n} type="button" className={cx('h-10 rounded-xl px-3 text-sm ring-1', Math.floor(temp) === n ? 'bg-ink text-white ring-ink' : 'ring-line')} onClick={() => setTemp(n)}>
                                {n}°
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-[1fr_auto] gap-2">
                        <Button size="lg" onClick={() => onAnswer(q.key, temp.toFixed(1))}>
                            {L('ঠিক আছে', 'OK')} — {temp.toFixed(1)}°F
                        </Button>
                        <Button size="lg" variant="outline" onClick={() => onAnswer(q.key, 'unmeasured')}>
                            {L('মাপা হয়নি', 'Not measured')}
                        </Button>
                    </div>
                </div>
            )}
            {q.type === 'text' && (
                <div className="space-y-2">
                    <Input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder={q.placeholder} onKeyDown={(e) => e.key === 'Enter' && onAnswer(q.key, txt.trim())} />
                    <div className="grid grid-cols-2 gap-2">
                        <CareChip on={value === ''} onClick={() => onAnswer(q.key, '')}>
                            {L('নেই', 'None')}
                        </CareChip>
                        <Button size="lg" disabled={!txt.trim()} onClick={() => onAnswer(q.key, txt.trim())}>
                            {L('ঠিক আছে', 'OK')}
                        </Button>
                    </div>
                </div>
            )}
            {q.type === 'chronic' && (
                <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                        {CHRONIC.map((c) => (
                            <CareChip key={c} on={chronic.includes(c)} className="min-h-11 px-3 text-sm" onClick={() => setChronic(chronic.includes(c) ? chronic.filter((x) => x !== c) : [...chronic, c])}>
                                {L(c, CHRONIC_EN[c])}
                            </CareChip>
                        ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <CareChip on={Array.isArray(value) && !value.length} onClick={() => onAnswer(q.key, [])}>
                            {L('নেই', 'None')}
                        </CareChip>
                        <Button size="lg" disabled={!chronic.length} onClick={() => onAnswer(q.key, chronic)}>
                            {L('ঠিক আছে', 'OK')}
                        </Button>
                    </div>
                </div>
            )}
            <div className="mt-3 flex justify-between text-sm">
                {onBack ? (
                    <button type="button" className="min-h-11 px-2 text-slate-600" onClick={onBack}>
                        {L('← আগের প্রশ্ন', '← Previous question')}
                    </button>
                ) : (
                    <span />
                )}
                <button type="button" className="min-h-11 px-2 text-slate-600" onClick={onSkip}>
                    {L('জানা নেই, পরে →', "Don't know, later →")}
                </button>
            </div>
        </Card>
    );
}
