// MR-এর মাসিক টার্গেট — live: orders the MR took (app + memo) and cash they collected this month, against the
// target and against where they should be today (day of month). Incentive works itself out from the owner's rule.
// No month-end notebook counting, no argument: every number opens to the orders / collections behind it.
import { useState } from 'react';
import { Target, Pencil } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, Field, FormPopover, Input, SectionTitle } from '../../ui/kit';
import { taka, fmtNum, cx } from '../../lib/format';
import { mrProgress } from '../../mock/slices/supplierOps';

function Bar({ label, value, target, p, pace }) {
    const pct = Math.min(100, Math.round(p * 100));
    const behind = p < pace - 0.05;
    return (
        <div>
            <div className="flex justify-between text-xs">
                <span>{label}</span>
                <span className="tabular-nums"><b>{taka(Math.round(value))}</b> / {taka(target)} · {fmtNum(pct)}%</span>
            </div>
            <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div className={cx('h-full rounded-full', behind ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
                {/* today's pace marker: where they should be by now */}
                <div className="absolute top-0 h-full w-0.5 bg-ink/60" style={{ left: `${Math.round(pace * 100)}%` }} aria-hidden />
            </div>
        </div>
    );
}

export function MrTargetCard({ name, compact = false }) {
    const s = useStore();
    const { L } = s;
    const g = mrProgress(s, name);
    const [f, setF] = useState(null);
    if (!g) return null;
    const behind = g.pS < g.pace - 0.05 || g.pC < g.pace - 0.05;
    return (
        <Card className="p-4">
            <div className="mb-2 flex items-start justify-between gap-2">
                <div>
                    <div className="font-semibold">{name}</div>
                    <div className="text-xs text-muted">{L(`এই মাস · ${fmtNum(g.daysLeft)} দিন বাকি · দাগ = আজ পর্যন্ত যেখানে থাকা উচিত`, `This month · ${fmtNum(g.daysLeft)} days left · line = where they should be by today`)}</div>
                </div>
                {!compact && (
                    <FormPopover
                        title={L(`${name} — টার্গেট`, `${name} — target`)}
                        placement="bottom-end"
                        onOpenChange={(o) => o && setF({ sales: String(g.target.sales), collect: String(g.target.collect) })}
                        onSave={() => s.sup_setTarget(name, { sales: Number(f.sales) || 0, collect: Number(f.collect) || 0 })}
                        trigger={({ ref, props }) => <Button ref={ref} {...props} variant="ghost" size="icon" aria-label={L('টার্গেট বদলান', 'Change target')}><Pencil className="h-4 w-4" /></Button>}
                    >
                        {f && (
                            <div className="grid grid-cols-2 gap-2">
                                <Field label={L('বিক্রি (৳)', 'Sales (৳)')}><Input inputMode="numeric" value={f.sales} onChange={(e) => setF({ ...f, sales: e.target.value })} /></Field>
                                <Field label={L('আদায় (৳)', 'Collection (৳)')}><Input inputMode="numeric" value={f.collect} onChange={(e) => setF({ ...f, collect: e.target.value })} /></Field>
                            </div>
                        )}
                    </FormPopover>
                )}
            </div>
            <div className="space-y-2.5">
                <Bar label={L('বিক্রি (অর্ডার নিয়েছেন)', 'Sales (orders taken)')} value={g.sales} target={g.target.sales} p={g.pS} pace={g.pace} />
                <Bar label={L('আদায় (নগদ/bKash তুলেছেন)', 'Collection (cash/bKash)')} value={g.collect} target={g.target.collect} p={g.pC} pace={g.pace} />
            </div>
            <div className={cx('mt-3 rounded-xl px-3 py-2 text-sm', g.qualifies ? 'bg-emerald-50 text-emerald-900' : behind ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-700')}>
                {g.qualifies ? (
                    <>{L('ইনসেনটিভ এখন পর্যন্ত', 'Incentive so far')} <b>{taka(g.incentive)}</b> {L('— যত বেশি বিক্রি/আদায়, তত বাড়বে।', '— more sales/collection, more incentive.')}</>
                ) : (
                    <>{L('ইনসেনটিভ শুরু হতে আর বিক্রি', 'Incentive needs')} <b>{taka(Math.round(g.needSales))}</b>{L('', ' more sales')}{g.needCollect > 0 && <> {L('ও আদায়', 'and')} <b>{taka(Math.round(g.needCollect))}</b>{L('', ' collection')}</>}{L(' লাগবে।', '.')}</>
                )}
                {behind && <span className="block text-xs">{L(`আজ পর্যন্ত যতটা হওয়ার কথা তার চেয়ে পিছিয়ে — ${fmtNum(g.daysLeft)} দিনে ধরতে হবে।`, `Behind today's pace — catch up in ${fmtNum(g.daysLeft)} days.`)}</span>}
            </div>
        </Card>
    );
}

/** All targets + the incentive rule (owner). */
export default function Targets() {
    const s = useStore();
    const { L } = s;
    const names = Object.keys(s.sup_targets || {});
    const r = s.sup_incentive || { salesPct: 1, collectPct: 0.5, minPct: 80 };
    const [f, setF] = useState(null);
    if (!names.length) return null;
    return (
        <div className="mb-5">
            <SectionTitle
                action={
                    <FormPopover
                        title={L('ইনসেনটিভের নিয়ম', 'Incentive rule')}
                        placement="bottom-end"
                        onOpenChange={(o) => o && setF({ salesPct: String(r.salesPct), collectPct: String(r.collectPct), minPct: String(r.minPct) })}
                        onSave={() => s.sup_setIncentive({ salesPct: Number(f.salesPct) || 0, collectPct: Number(f.collectPct) || 0, minPct: Number(f.minPct) || 0 })}
                        trigger={({ ref, props }) => <Button ref={ref} {...props} variant="link">{L(`নিয়ম: বিক্রির ${fmtNum(r.salesPct)}% + আদায়ের ${fmtNum(r.collectPct)}% · ${fmtNum(r.minPct)}% টার্গেট হলে`, `Rule: ${fmtNum(r.salesPct)}% of sales + ${fmtNum(r.collectPct)}% of collection · from ${fmtNum(r.minPct)}% of target`)}</Button>}
                    >
                        {f && (
                            <div className="grid grid-cols-3 gap-2">
                                <Field label={L('বিক্রির %', 'Sales %')}><Input inputMode="decimal" value={f.salesPct} onChange={(e) => setF({ ...f, salesPct: e.target.value })} /></Field>
                                <Field label={L('আদায়ের %', 'Collection %')}><Input inputMode="decimal" value={f.collectPct} onChange={(e) => setF({ ...f, collectPct: e.target.value })} /></Field>
                                <Field label={L('শুরু (টার্গেটের %)', 'Starts at (% of target)')}><Input inputMode="numeric" value={f.minPct} onChange={(e) => setF({ ...f, minPct: e.target.value })} /></Field>
                            </div>
                        )}
                    </FormPopover>
                }
            >
                <span className="flex items-center gap-1.5"><Target className="h-4 w-4" /> {L('এই মাসের টার্গেট (লাইভ)', 'This month\'s targets (live)')}</span>
            </SectionTitle>
            <div className="grid gap-3 md:grid-cols-2">
                {names.map((n) => <MrTargetCard key={n} name={n} />)}
            </div>
            <p className="mt-2 text-xs text-muted">{L('MR "অর্ডার নিন"-এ যা নেয় আর "টাকা নিন"-এ যা তোলে, সাথে সাথে এখানে যোগ হয় — ফার্মেসি নিশ্চিত না করা আদায় গোনা হয় না।', 'What the MR takes in "Take order" and collects in "Take money" adds here at once — collections the pharmacy has not confirmed do not count.')} <Badge tone="slate">{L('মাসের আগের অংশ ডেমোতে আগে থেকে বসানো', 'Earlier part of the month is pre-filled in the demo')}</Badge></p>
        </div>
    );
}
