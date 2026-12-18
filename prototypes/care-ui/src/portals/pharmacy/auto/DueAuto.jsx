// "বাকির SMS নিজে থেকে" — one line on the Customers page. Set once; the app reminds every customer on its own
// with a bKash/Nagad pay link, so the owner never has to remember who owes what. Daily job: useDailyJobs().

import { useState } from 'react';
import { BellRing, Settings2 } from 'lucide-react';
import { useStore } from '../../../mock/store';
import { Button, FormPopover, Input, Segmented } from '../../../ui/kit';
import { taka, digits, fmtTime, cx } from '../../../lib/format';
import { dueReminderList, dueSmsText } from './AutoCards';

const DAY_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** compact: one slim line (Customers list) — the rule's details live in the "বদলান" popover. */
export default function DueAutoBar({ compact = false }) {
    const st = useStore();
    const { aw_dueAuto: a = {}, aw_setDueAuto, sales_smsLog = [], customers = [] } = st;
    const [draft, setDraft] = useState(a);
    const lastAuto = sales_smsLog.find((x) => x.auto && x.kind === 'due');
    const next = dueReminderList({ ...st, aw_dueAuto: { ...a, rule: a.rule, weekday: new Date().getDay() } }).length;
    const sample = customers.find((c) => c.due > 0);
    const { L } = st;
    const ruleText = a.rule === 'weekly' ? L(`প্রতি ${DAY_BN[a.weekday]}`, `Every ${DAY_EN[a.weekday]}`) : L('বাকির সীমা পার হলেই', 'As soon as the due limit is crossed');

    return (
        <div className={cx('flex flex-wrap items-center', compact ? 'mb-3 gap-2' : cx('mb-4 gap-3 rounded-2xl p-3 ring-1', a.on ? 'bg-emerald-50/60 ring-emerald-200' : 'bg-slate-50 ring-line'))}>
            <BellRing className={cx('shrink-0', compact ? 'h-4 w-4' : 'h-5 w-5', a.on ? 'text-emerald-700' : 'text-slate-400')} />
            <div className="min-w-0 flex-1 text-sm">
                <div className={compact ? 'truncate text-muted' : 'font-medium'}>{a.on ? L(`বাকির SMS নিজে থেকে যাচ্ছে — ${ruleText}`, `Due SMS goes by itself — ${ruleText}`) : L('বাকির SMS নিজে থেকে যায় না', 'Due SMS does not go by itself')}</div>
                <div className={cx('text-xs text-muted', compact && 'hidden')}>
                    {a.on ? L(digits(`${taka(a.minDue)}-এর বেশি বাকি থাকলে · ${a.payLink ? 'বিকাশ/নগদে দেওয়ার লিংকসহ' : 'লিংক ছাড়া'} · প্রায় ${next} জন`), `When due is over ${taka(a.minDue)} · ${a.payLink ? 'with bKash/Nagad pay link' : 'without link'} · about ${next} people`) : L('চালু করলে কাকে মনে করাতে হবে, অ্যাপ নিজে ঠিক করবে।', 'Turn it on and the app decides by itself whom to remind.')}
                    {lastAuto && L(` · শেষ পাঠানো ${fmtTime(lastAuto.at)}`, ` · last sent ${fmtTime(lastAuto.at)}`)}
                </div>
            </div>
            <FormPopover
                title={L('বাকির SMS নিজে থেকে', 'Due SMS by itself')}
                placement="bottom-end"
                width={320}
                onOpenChange={(o) => o && setDraft(a)}
                saveText={L('সেভ', 'Save')}
                onSave={() => aw_setDueAuto(draft)}
                trigger={({ ref, props }) => (
                    compact ? (
                        <button ref={ref} {...props} type="button" className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand-700">
                            <Settings2 className="h-4 w-4" /> {L('বদলান', 'Change')}
                        </button>
                    ) : (
                        <Button ref={ref} {...props} type="button" variant="outline" size="sm" className="min-h-11">
                            <Settings2 className="h-4 w-4" /> {L('বদলান', 'Change')}
                        </Button>
                    )
                )}
            >
                <div className="space-y-3 text-sm">
                    <Segmented value={draft.on ? 'on' : 'off'} onChange={(v) => setDraft({ ...draft, on: v === 'on' })} options={[{ value: 'on', label: L('চালু', 'On') }, { value: 'off', label: L('বন্ধ', 'Off') }]} />
                    <Segmented value={draft.rule} onChange={(v) => setDraft({ ...draft, rule: v })} options={[{ value: 'weekly', label: L('সপ্তাহে একবার', 'Once a week') }, { value: 'over_limit', label: L('সীমা পার হলে', 'When over limit') }]} />
                    {draft.rule === 'weekly' && (
                        <div className="flex flex-wrap gap-1.5">
                            {DAY_BN.map((d, i) => (
                                <button key={d} type="button" onClick={() => setDraft({ ...draft, weekday: i })} className={cx('min-h-9 rounded-full px-3 text-xs ring-1', draft.weekday === i ? 'bg-ink text-white ring-ink' : 'ring-line')}>
                                    {L(d, DAY_EN[i])}
                                </button>
                            ))}
                        </div>
                    )}
                    <label className="block">
                        <span className="mb-1 block text-xs font-medium">{L('কত টাকার বেশি বাকি হলে', 'When due is more than (Tk)')}</span>
                        <Input inputMode="numeric" value={draft.minDue ?? ''} onChange={(e) => setDraft({ ...draft, minDue: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) })} />
                    </label>
                    <label className="flex min-h-11 items-center gap-2">
                        <input type="checkbox" className="h-5 w-5" checked={!!draft.payLink} onChange={(e) => setDraft({ ...draft, payLink: e.target.checked })} /> {L('বিকাশ/নগদে দেওয়ার লিংক দিন', 'Add bKash/Nagad pay link')}
                    </label>
                    {sample && <p className="rounded-xl bg-slate-50 p-2 text-xs text-slate-700">{L('নমুনা', 'Sample')}: {dueSmsText(sample, undefined, draft.payLink)}</p>}
                </div>
            </FormPopover>
        </div>
    );
}
