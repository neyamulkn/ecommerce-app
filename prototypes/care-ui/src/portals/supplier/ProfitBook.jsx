// লাভ-খরচ — the distributor's month on one card: বিক্রি − মালের দাম − খরচ = থাকল. Expenses are one-line entries
// (kind chips + amount). Numbers: mock/slices/supplierBooks.js (one calculation; the AI uses the same).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, Field, FormPopover, Input, SectionTitle, Segmented } from '../../ui/kit';
import { cx, fmtDate, fmtNum, taka } from '../../lib/format';
import { EXPENSE_KINDS, monthRange, supplierProfit } from '../../mock/slices/supplierBooks';

const Line = ({ label, value, sub, minus, strong, tone }) => (
    <div className={cx('flex items-baseline justify-between gap-3 py-2', strong && 'border-t border-line pt-3')}>
        <div className="min-w-0">
            <div className={cx('text-sm', strong && 'font-semibold')}>{label}</div>
            {sub && <div className="text-xs text-muted">{sub}</div>}
        </div>
        <div className={cx('shrink-0 tabular-nums', strong ? 'text-lg font-semibold' : 'text-sm', tone)}>
            {minus ? '− ' : value < 0 ? '− ' : ''}
            {taka(Math.abs(value))}
        </div>
    </div>
);

export default function ProfitBook() {
    const s = useStore();
    const { L } = s;
    const [m, setM] = useState(0);
    const r = monthRange(m);
    const p = supplierProfit(s, r);
    const other = supplierProfit(s, monthRange(m - 1));
    const [f, setF] = useState({ kind: EXPENSE_KINDS[0], amount: '', note: '' });
    const [marginEdit, setMarginEdit] = useState(false);
    const diff = p.profit - other.profit;

    return (
        <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold">{r.label}</div>
                    <Segmented options={[{ value: 0, label: L('এই মাস', 'This month') }, { value: -1, label: L('গত মাস', 'Last month') }]} value={m} onChange={setM} />
                </div>
                {/* the same month broken down — the question that comes right after "how much profit" */}
                <Link to={`/supplier/trade-book?p=${m === 0 ? 'month' : 'last'}&by=med`} className="mb-2 flex min-h-10 items-center justify-between rounded-xl bg-brand-50 px-3 text-sm font-medium text-brand-800 hover:bg-brand-100">
                    {L('কোন ওষুধ / কোম্পানি / দোকানে কত লাভ?', 'Profit by medicine / company / shop?')} <span>{L('কেনা-বেচার হিসাব →', 'Trade book →')}</span>
                </Link>
                <Line label={L('বিক্রি', 'Sales')} sub={L(`${fmtNum(p.bills)}টা বিল`, `${fmtNum(p.bills)} bills`)} value={p.sales} />
                {p.returns > 0 && <Line label={L('ফেরত / মেয়াদের ক্রেডিট নোট', 'Return / expiry credit notes')} value={p.returns} minus />}
                <Line
                    label={L('মালের দাম', 'Cost of goods')}
                    sub={p.guessed ? L(`আনুমানিক — ${fmtNum(p.guessBills)}টা বিলের মালের দাম জানা নেই, গড় লাভ ${fmtNum(s.sup_marginPct ?? 12)}% ধরা`, `Estimate — cost unknown for ${fmtNum(p.guessBills)} bills, average margin ${fmtNum(s.sup_marginPct ?? 12)}% used`) : L('গুদাম থেকে যে ব্যাচ গেছে তার কেনা দাম', 'Buying price of the batches sent from the godown')}
                    value={p.cost}
                    minus
                />
                <Line label={L('মালে লাভ', 'Gross profit')} value={p.gross} strong />
                <Line label={L('খরচ', 'Expenses')} sub={p.byKind.length ? p.byKind.slice(0, 3).map(([k, v]) => `${k} ${taka(v)}`).join(' · ') : L('এই মাসে খরচ লেখা নেই', 'No expenses this month')} value={p.expenses} minus />
                <Line label={L('এই মাসে থাকল (লাভ)', 'Left this month (profit)')} value={p.profit} strong tone={p.profit < 0 ? 'text-rose-700' : 'text-emerald-700'} />
                <p className="mt-1 text-xs text-muted">
                    {L('আগের মাসে', 'Last month')} {taka(other.profit)} · {diff === 0 ? L('একই', 'same') : diff > 0 ? L(`${taka(diff)} বেশি`, `${taka(diff)} more`) : L(`${taka(-diff)} কম`, `${taka(-diff)} less`)}{L('। আদায় করা টাকা আর কোম্পানি থেকে কেনা মাল এখানে গোনা হয় না — মাল বিক্রি হলে তবেই তার দাম খরচ।', '. Collections and goods bought from companies are not counted here — goods cost counts only when sold.')}
                </p>
                {p.guessed && (
                    <div className="mt-2 text-xs">
                        {marginEdit ? (
                            <span className="inline-flex items-center gap-2">
                                {L('গড় লাভ %', 'Average margin %')}
                                <Input
                                    inputMode="decimal"
                                    className="h-9 w-20"
                                    defaultValue={s.sup_marginPct ?? 12}
                                    autoFocus
                                    onBlur={(e) => {
                                        s.sup_setMargin(e.target.value);
                                        setMarginEdit(false);
                                    }}
                                />
                            </span>
                        ) : (
                            <button type="button" onClick={() => setMarginEdit(true)} className="min-h-9 font-medium text-brand-700">
                                {L('গড় লাভ % বদলান', 'Change average margin %')}
                            </button>
                        )}
                    </div>
                )}
            </Card>

            <Card className="p-4">
                <SectionTitle
                    action={
                        <FormPopover
                            title={L('খরচ লিখুন', 'Add expense')}
                            saveText={L('লিখুন', 'Add')}
                            onSave={() => {
                                s.sup_addExpense(f);
                                setF({ kind: f.kind, amount: '', note: '' });
                            }}
                            trigger={({ ref, props }) => (
                                <Button ref={ref} {...props} size="sm">
                                    <Plus className="h-4 w-4" /> {L('খরচ', 'Expense')}
                                </Button>
                            )}
                        >
                            <div className="space-y-3">
                                <div className="flex flex-wrap gap-1.5">
                                    {EXPENSE_KINDS.map((k) => (
                                        <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })} className={cx('min-h-9 rounded-full px-3 text-sm ring-1', f.kind === k ? 'bg-brand-50 text-brand-800 ring-brand-400' : 'bg-white ring-line')}>
                                            {k}
                                        </button>
                                    ))}
                                </div>
                                <Field label={L('টাকা', 'Amount')}>
                                    <Input inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d]/g, '') })} />
                                </Field>
                                <Field label={L('নোট (ঐচ্ছিক)', 'Note (optional)')}>
                                    <Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
                                </Field>
                            </div>
                        </FormPopover>
                    }
                >
                    {L('খরচ', 'Expenses')} — {r.label}
                </SectionTitle>
                {!p.list.length && <p className="text-sm text-muted">{L('এই মাসে কোনো খরচ লেখা নেই।', 'No expenses written this month.')}</p>}
                <ul className="divide-y divide-line">
                    {p.list.map((e) => (
                        <li key={e.id} className="flex items-center gap-2 py-2 text-sm">
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">{e.kind}</div>
                                <div className="truncate text-xs text-muted">
                                    {fmtDate(e.at)}
                                    {e.note ? ` · ${e.note}` : ''}
                                </div>
                            </div>
                            <b className="tabular-nums">{taka(e.amount)}</b>
                            <button type="button" aria-label={L('মুছুন', 'Delete')} onClick={() => s.sup_deleteExpense(e.id)} className="grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100">
                                <Trash2 className="h-4 w-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            </Card>
        </div>
    );
}
