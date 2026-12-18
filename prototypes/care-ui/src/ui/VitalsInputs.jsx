// <VitalsInputs value onChange fields? /> — the six counter readings as compact inputs with the স্বাস্থ্য মাপা colour.
// value shape = lib/vitals reading: { bp:{sys,dia}, sugar:{v,when}, temp:{v}, spo2:{v}, pulse:{v}, weight:{v} }.
// Used by the rural provider's home visit (and anywhere readings are typed). Empty = not measured.
import { cx, lx } from '../lib/format';
import { FIELDS, SUGAR_WHEN, VLEVEL, RATE } from '../lib/vitals';

export const blankReading = () => ({ bp: { sys: '', dia: '' }, sugar: { v: '', when: 'random' }, temp: { v: '' }, spo2: { v: '' }, pulse: { v: '' }, weight: { v: '' } });
const num = (v, dec) => (dec ? v.replace(/[^\d.]/g, '') : v.replace(/\D/g, '')).slice(0, 5);

export default function VitalsInputs({ value, onChange, fields = FIELDS.map((f) => f.key) }) {
    const set = (k, patch) => onChange({ ...value, [k]: { ...value[k], ...patch } });
    return (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FIELDS.filter((f) => fields.includes(f.key)).map((f) => {
                const r = RATE[f.key]?.(value[f.key]);
                return (
                    <div key={f.key} className={cx('rounded-xl p-2.5 ring-1', r ? VLEVEL[r.n].box : 'bg-slate-50 ring-line')}>
                        <div className="mb-1 flex items-baseline justify-between text-xs"><b>{f.label.split(' (')[0]}</b><span className="opacity-70">{f.unit}</span></div>
                        {f.key === 'bp' ? (
                            <div className="flex items-center gap-1">
                                <input inputMode="numeric" aria-label={lx('প্রেশার উপরের সংখ্যা', 'Pressure, upper number')} value={value.bp.sys} onChange={(e) => set('bp', { sys: num(e.target.value) })} className="h-11 w-full min-w-0 rounded-lg border border-line bg-white px-1 text-center" placeholder="১২০" />
                                <span>/</span>
                                <input inputMode="numeric" aria-label={lx('প্রেশার নিচের সংখ্যা', 'Pressure, lower number')} value={value.bp.dia} onChange={(e) => set('bp', { dia: num(e.target.value) })} className="h-11 w-full min-w-0 rounded-lg border border-line bg-white px-1 text-center" placeholder="৮০" />
                            </div>
                        ) : (
                            <input inputMode="decimal" aria-label={f.label} value={value[f.key].v} onChange={(e) => set(f.key, { v: num(e.target.value, true) })} className="h-11 w-full rounded-lg border border-line bg-white px-2 text-center" />
                        )}
                        {f.key === 'sugar' && value.sugar.v && (
                            <div className="mt-1 flex flex-wrap gap-1">{SUGAR_WHEN.map((w) => <button key={w.id} type="button" onClick={() => set('sugar', { when: w.id })} aria-pressed={value.sugar.when === w.id} className={cx('min-h-8 rounded-full px-2 text-[10px] ring-1', value.sugar.when === w.id ? 'bg-ink text-white ring-ink' : 'bg-white ring-line')}>{w.label}</button>)}</div>
                        )}
                        {r && <div className="mt-1 text-[11px]">{VLEVEL[r.n].label}</div>}
                    </div>
                );
            })}
        </div>
    );
}
