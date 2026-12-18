// Warehouse → "দোকানের চাহিদা": what to send each shop now, what to buy from suppliers, and the per-medicine picture.
// Numbers: auto/warehousePlan.js. Actions reuse stk_createTransfer (approval rules apply) and createPO.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightLeft, ShoppingCart, Store, Truck, Check, Info } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Button, Card, EmptyState, SubTabs } from '../../ui/kit';
import DataTablePagination from '@backend/components/table/DataTablePagination';
import useLocalTable from '../../lib/useLocalTable';
import { taka, fmtNum, digits, cx } from '../../lib/format';
import { humanStock, unitName } from '../../lib/format';
import { warehousePlan, SHOP_DAYS, WH_DAYS } from './auto/warehousePlan';

const daysText = (d, L) => (d === Infinity ? L('বিক্রি নেই', 'no sales') : d < 1 ? L('আজই শেষ', 'out today') : L(`~${digits(Math.round(d))} দিন`, `~${Math.round(d)} d`));
const daysTone = (d) => (d < 2 ? 'text-rose-600' : d < 5 ? 'text-amber-700' : 'text-muted');

export default function WarehousePlan({ warehouseId }) {
    const st = useStore();
    const { L, lang, stk_createTransfer, createPO, suppliers = [] } = st;
    const plan = useMemo(() => warehousePlan(st, warehouseId), [st.medicines, st.sales, st.batches, st.stk_outletWork, st.stk_outletStock, warehouseId]); // eslint-disable-line react-hooks/exhaustive-deps
    const shopIds = Object.keys(plan.send);
    const supIds = Object.keys(plan.buy);
    const [sub, setSub] = useState(shopIds.length ? 'send' : supIds.length ? 'buy' : 'all');
    const [skip, setSkip] = useState({}); // `${group}:${medicineId}` → true = left out
    const [done, setDone] = useState({}); // group → created id
    const pg = useLocalTable(plan.rows, { perPage: 20, resetOn: [sub] });
    const toggle = (k) => setSkip((s) => ({ ...s, [k]: !s[k] }));
    const shopName = (id) => plan.shops.find((o) => o.id === id)?.name || id;
    const supName = (id) => suppliers.find((s) => String(s.id) === String(id))?.name || id;

    const groupCard = ({ kind, id, lines }) => {
        const key = `${kind}:${id}`;
        const chosen = lines.filter((l) => !skip[`${key}:${l.medicineId}`]);
        const made = done[key];
        const value = kind === 'buy' ? chosen.reduce((a, l) => a + l.qty * l.rate, 0) : 0;
        return (
            <Card key={key} className="p-3">
                <div className="mb-2 flex items-center gap-2">
                    {kind === 'send' ? <Store className="h-4 w-4 text-brand-700" /> : <Truck className="h-4 w-4 text-brand-700" />}
                    <span className="min-w-0 flex-1 truncate font-semibold">{kind === 'send' ? shopName(id) : supName(id)}</span>
                    <span className="text-xs text-muted">
                        {fmtNum(chosen.length)}/{fmtNum(lines.length)} {L('লাইন', 'lines')}
                        {kind === 'buy' && ` · ${taka(value)}`}
                    </span>
                </div>
                <ul className="divide-y divide-line">
                    {lines.map((l) => {
                        const k = `${key}:${l.medicineId}`;
                        return (
                            <li key={l.medicineId}>
                                <label className={cx('flex min-h-10 items-center gap-2 py-1 text-sm', made && 'opacity-60')}>
                                    <input type="checkbox" className="h-4 w-4" checked={!skip[k]} disabled={!!made} onChange={() => toggle(k)} />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate">{l.name}</span>
                                        {l.why?.length > 0 && <span className="block truncate text-[11px] text-violet-700">{l.why.join(' · ')}</span>}
                                    </span>
                                    {kind === 'send' && <span className={cx('text-[11px]', daysTone(l.daysLeft))}>{daysText(l.daysLeft, L)}</span>}
                                    <span className="w-24 text-right font-medium tabular-nums">
                                        {fmtNum(l.qty)} {unitName(l.unit, lang)}
                                    </span>
                                    {kind === 'buy' && <span className="w-16 text-right text-xs text-muted tabular-nums">{taka(l.qty * l.rate)}</span>}
                                </label>
                            </li>
                        );
                    })}
                </ul>
                <div className="mt-2 flex items-center justify-end gap-2">
                    {made ? (
                        <Link to={kind === 'send' ? '/pharmacy/transfers' : '/pharmacy/buy-list?tab=po'} className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-emerald-700">
                            <Check className="h-4 w-4" /> {made} — {L('দেখুন', 'open')}
                        </Link>
                    ) : (
                        <Button
                            size="sm"
                            disabled={!chosen.length}
                            onClick={() => {
                                const out = chosen.map(({ medicineId, unit, qty, rate }) => (kind === 'buy' ? { medicineId, unit, qty, rate } : { medicineId, unit, qty }));
                                const made2 = kind === 'send' ? stk_createTransfer({ from: warehouseId, to: id, lines: out, note: L('গুদামের পরিকল্পনা — দোকানের বিক্রি দেখে', 'Warehouse plan — from shop sales') }) : createPO({ supplierId: Number(id), lines: out, fromRequest: null, outletId: warehouseId, fromPlan: true });
                                setDone((d) => ({ ...d, [key]: made2 || '✓' }));
                            }}
                        >
                            {kind === 'send' ? <ArrowRightLeft className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
                            {kind === 'send' ? L('ট্রান্সফার তৈরি', 'Create transfer') : L('অর্ডার তৈরি', 'Create order')}
                        </Button>
                    )}
                </div>
            </Card>
        );
    };

    return (
        <div>
            <p className="mb-2 flex items-start gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-muted">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                {L(
                    `গুদাম নিজে বিক্রি করে না — তাই হিসাব হয় দোকানগুলোর বিক্রি দেখে: প্রতিটা দোকানে ~${digits(SHOP_DAYS)} দিনের মাল, গুদামে সব দোকানের ~${digits(WH_DAYS)} দিনের মাল + সাপ্লায়ার আসার দিন, সাথে সামনের মৌসুম / উৎসবের বাড়তি চাহিদা (বেগুনি লেখা)। টিক তুলে দিলে সেই লাইন বাদ।`,
                    `The warehouse sells nothing — so this follows the shops' sales: ~${SHOP_DAYS} days on each shop's shelf, ~${WH_DAYS} days for all shops in the warehouse + supplier lead time, plus the coming season / festivals (purple). Untick to leave a line out.`,
                )}
            </p>
            <SubTabs
                aria-label={L('গুদামের পরিকল্পনা', 'Warehouse plan')}
                value={sub}
                onChange={setSub}
                items={[
                    { value: 'send', label: L('দোকানে পাঠান', 'Send to shops'), count: plan.totals.sendLines || undefined },
                    { value: 'buy', label: L('সাপ্লায়ার থেকে কিনুন', 'Buy from suppliers'), count: plan.totals.buyLines || undefined },
                    { value: 'all', label: L('সব ওষুধের হিসাব', 'All medicines'), count: plan.rows.length },
                ]}
            />

            {sub === 'send' &&
                (shopIds.length ? (
                    <div className="grid gap-3 lg:grid-cols-2">{shopIds.map((id) => groupCard({ kind: 'send', id, lines: plan.send[id] }))}</div>
                ) : (
                    <EmptyState icon={Store} title={L('এখন কোনো দোকানে পাঠাতে হবে না', 'No shop needs stock now')} text={L('সব দোকানে এক সপ্তাহের মাল আছে।', 'Every shop has about a week of stock.')} />
                ))}

            {sub === 'buy' &&
                (supIds.length ? (
                    <>
                        <p className="mb-2 text-sm">
                            {L('মোট আনুমানিক', 'Estimated total')}: <b>{taka(plan.totals.buyValue)}</b>
                        </p>
                        <div className="grid gap-3 lg:grid-cols-2">{supIds.map((id) => groupCard({ kind: 'buy', id, lines: plan.buy[id] }))}</div>
                    </>
                ) : (
                    <EmptyState icon={Truck} title={L('এখন কিছু কিনতে হবে না', 'Nothing to buy now')} text={L('গুদামে সব দোকানের তিন সপ্তাহের মাল আছে।', 'The warehouse holds about three weeks for all shops.')} />
                ))}

            {sub === 'all' && (
                <Card className="divide-y divide-line">
                    {pg.data.map((r) => (
                        <div key={r.m.id} className="px-3 py-2 text-sm">
                            <div className="flex items-center gap-2">
                                <span className="min-w-0 flex-1 truncate font-semibold">{r.m.brand}</span>
                                <span className="text-xs text-muted">
                                    {L('গুদামে', 'Warehouse')} {humanStock(r.wh, r.m.pack, lang)} · <span className={daysTone(r.whDaysLeft)}>{daysText(r.whDaysLeft, L)}</span>
                                </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                                {r.per.map((p) => (
                                    <span key={p.shop.id}>
                                        {p.shop.name.split(' —')[0]}: {humanStock(p.stock, r.m.pack, lang)} · <span className={daysTone(p.daysLeft)}>{daysText(p.daysLeft, L)}</span>
                                    </span>
                                ))}
                                {r.why.length > 0 && <span className="font-medium text-violet-700">{r.why.join(' · ')}</span>}
                                {r.boxes > 0 && (
                                    <span className="font-medium text-brand-700">
                                        {L('কিনুন', 'Buy')} {fmtNum(r.boxes)} {unitName(r.box.unit, lang)}
                                    </span>
                                )}
                            </div>
                        </div>
                    ))}
                    {!plan.rows.length && <EmptyState icon={Info} title={L('সব ঠিক আছে', 'All fine')} text={L('কোনো দোকানে বা গুদামে কিছুর দরকার নেই।', 'No shop or the warehouse needs anything.')} />}
                    <div className="p-2">
                        <DataTablePagination type={pg.type} meta={pg.meta} page={pg.page} setPage={pg.setPage} loadMore={pg.loadMore} />
                    </div>
                </Card>
            )}
        </div>
    );
}
