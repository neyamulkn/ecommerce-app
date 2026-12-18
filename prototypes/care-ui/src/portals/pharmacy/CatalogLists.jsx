// Owner: Agent P2. Catalog lists — Generics (brands under each), Companies, Categories,
// Dosage forms and Racks/Shelves (rack → medicines, move medicine to another rack).

import { lazy, Suspense, useMemo, useState } from 'react';
import useCan from '../../lib/useCan';

const Packaging = lazy(() => import('./Packaging'));
import { useSearchParams, useNavigate } from 'react-router-dom';
import { FlaskConical, Building2, Tags, Pill, LayoutGrid, ChevronRight, MoveRight, Plus, Search, Printer } from 'lucide-react';
import { useStore, stockStatus } from '../../mock/store';
import { Button, Card, ChipTabs, Drawer, EmptyState, Field, FormPopover, Input, PageHeader, Select, StatusBadge } from '../../ui/kit';
import { fmtQty, fmtNum, taka, cx } from '../../lib/format';
import { matchMed, matchText } from '../../lib/search';

const TABS = [
    { value: 'generics', label: 'জেনেরিক', key: 'generic', icon: FlaskConical },
    { value: 'companies', label: 'কোম্পানি', key: 'company', icon: Building2 },
    { value: 'racks', label: 'তাক', key: 'rack', icon: LayoutGrid },
    { value: 'categories', label: 'ধরন', key: 'category', icon: Tags },
    { value: 'forms', label: 'ওষুধের রূপ', key: 'form', icon: Pill },
];
const ST = { out: { bn: 'শেষ', en: 'Out', tone: 'red' }, low: { bn: 'কম', en: 'Low', tone: 'amber' }, ok: { bn: 'আছে', en: 'In stock', tone: 'green' } };

export default function CatalogLists() {
    const { medicines, stockOf, stk_extraRacks = [], stk_addRack, L } = useStore();
    const [params, setParams] = useSearchParams();
    const canKey = useCan();
    const tab = params.get('tab') || 'generics';
    const T = TABS.find((t) => t.value === tab) || TABS[0];
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(null);
    const [newRack, setNewRack] = useState('');

    const groups = useMemo(() => {
        const map = {};
        for (const m of medicines) {
            const k = m[T.key] || '—';
            (map[k] ||= []).push(m);
        }
        if (T.key === 'rack') for (const r of stk_extraRacks) map[r] ||= [];
        return Object.entries(map)
            .map(([name, meds]) => ({ name, meds, inStock: meds.filter((m) => stockOf(m.id) > 0).length, value: meds.reduce((a, m) => a + stockOf(m.id) * m.cost, 0) }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [medicines, T.key, stockOf, stk_extraRacks]);

    const list = groups.filter((g) => matchText(q, g.name) || g.meds.some((m) => matchMed(m, q)));
    const cur = groups.find((g) => g.name === open);

    return (
        <div>
            <PageHeader
                title="লিস্ট সেটআপ"
                en="Catalog setup"
                subtitle="জেনেরিক, কোম্পানি, তাক, ধরন, রূপ — আর ইউনিট ও প্যাকেট। একবার ঠিক করলে রোজ লাগে না।"
                primary={
                    tab === 'racks' && (
                        // one field → FormPopover beside its button
                        <FormPopover
                            title="নতুন তাক"
                            placement="bottom-end"
                            saveDisabled={!newRack.trim()}
                            onOpenChange={(o) => o && setNewRack('')}
                            onSave={() => {
                                stk_addRack(newRack.trim().toUpperCase());
                                setNewRack('');
                            }}
                            trigger={({ ref, props }) => (
                                <Button ref={ref} {...props}>
                                    <Plus className="h-4 w-4" /> নতুন তাক
                                </Button>
                            )}
                        >
                            <Field label="তাকের কোড" hint="যেমন A-02, F-03 (ফ্রিজ), X-02 (তালা দেওয়া)">
                                <Input autoFocus value={newRack} onChange={(e) => setNewRack(e.target.value)} placeholder="A-02" />
                            </Field>
                        </FormPopover>
                    )
                }
            />
            <ChipTabs
                items={[
                    ...TABS.map((t) => ({ value: t.value, label: t.label, count: t.value === tab ? fmtNum(groups.length) : undefined })),
                    // ইউনিট ও প্যাকেট (was its own menu item) — only for people who may change the catalog
                    ...(canKey('pharmacy-catalog-edit') ? [{ value: 'units', label: 'ইউনিট ও প্যাকেট' }] : []),
                ]}
                value={tab}
                onChange={(v) => (setParams({ tab: v }), setQ(''))}
            />
            {tab === 'units' ? (
                <Suspense fallback={null}>
                    <Packaging embedded />
                </Suspense>
            ) : (
            <>
            <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input className="pl-9" placeholder={`${T.label} বা ব্র্যান্ড খুঁজুন`} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {list.length ? (
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                    {list.map((g) => (
                        <button key={g.name} onClick={() => setOpen(g.name)} className="text-left">
                            <Card className="flex h-full items-center gap-3 p-3.5 transition hover:border-brand-500">
                                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                                    <T.icon className="h-5 w-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-semibold">{g.name}</div>
                                    <div className="truncate text-xs text-muted">{g.meds.length ? g.meds.map((m) => m.brand).join(', ') : 'খালি তাক'}</div>
                                </div>
                                <div className="text-right text-xs">
                                    <div>
                                        <b>{fmtNum(g.meds.length)}</b> ব্র্যান্ড
                                    </div>
                                    <div className={cx(g.inStock < g.meds.length ? 'text-amber-700' : 'text-emerald-700')}>{fmtNum(g.inStock)} স্টকে</div>
                                </div>
                                <ChevronRight className="h-4 w-4 text-slate-300" />
                            </Card>
                        </button>
                    ))}
                </div>
            ) : (
                <EmptyState icon={T.icon} tone="slate" title="কিছু পাওয়া যায়নি" text={q ? 'বানান দেখুন বা অন্য নাম লিখে খুঁজুন।' : 'এই ভাগে এখনো কোনো ওষুধ নেই।'} />
            )}
            </>
            )}

            {cur && <GroupSheet g={cur} T={T} onClose={() => setOpen(null)} racks={groups} />}
        </div>
    );
}

function GroupSheet({ g, T, onClose, racks }) {
    const { stockOf, stk_moveRack, notify, sendToPos } = useStore();
    const nav = useNavigate();
    const [moving, setMoving] = useState(null);
    const [target, setTarget] = useState('');
    const rackNames = racks.map((r) => r.name).filter((r) => r !== g.name);

    // group detail (brands, stock, rack moves) beside the list → Drawer
    return (
        <Drawer
            open
            onClose={onClose}
            title={`${T.label}: ${g.name}`}
            wide
            footer={
                T.key === 'rack' ? (
                    <Button variant="outline" className="w-full" onClick={() => notify(`তাক ${g.name}-এর ${fmtNum(g.meds.length)}টি লেবেল প্রিন্টারে গেছে ("লেবেল" পাতা থেকেও করা যায়)`)}>
                        <Printer className="h-4 w-4" /> তাকের লেবেল প্রিন্ট
                    </Button>
                ) : null
            }
        >
            <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-slate-50 p-2">
                    <div className="text-muted">ব্র্যান্ড</div>
                    <b className="text-base">{fmtNum(g.meds.length)}</b>
                </div>
                <div className="rounded-xl bg-slate-50 p-2">
                    <div className="text-muted">স্টকে আছে</div>
                    <b className="text-base">{fmtNum(g.inStock)}</b>
                </div>
                <div className="rounded-xl bg-slate-50 p-2">
                    <div className="text-muted">কেনা দামে মোট</div>
                    <b className="text-base">{taka(Math.round(g.value))}</b>
                </div>
            </div>
            {!g.meds.length && <EmptyState compact icon={LayoutGrid} tone="slate" title="এই তাকে এখনো কোনো ওষুধ নেই" text="অন্য তাক থেকে ওষুধ সরিয়ে আনুন।" />}
            <ul className="space-y-2">
                {g.meds.map((m) => {
                    const qty = stockOf(m.id);
                    const st = stockStatus(m, qty);
                    return (
                        <li key={m.id} className="rounded-xl border border-line p-3">
                            <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">
                                        {m.brand} <span className="text-xs text-muted">{m.strength}</span>
                                    </div>
                                    <div className="text-xs text-muted">
                                        {[m.company, m.generic, m.form].filter((x) => x && x !== '—').join(' · ')} · তাক {m.rack}
                                    </div>
                                    <div className="mt-0.5 text-xs">{qty ? fmtQty(qty, m.pack) : '—'}</div>
                                </div>
                                <StatusBadge status={st} map={ST} />
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {T.key === 'rack' && (
                                    <Button variant="outline" className="text-sm" onClick={() => (setMoving(m), setTarget(rackNames[0] || ''))}>
                                        <MoveRight className="h-4 w-4" /> অন্য তাকে
                                    </Button>
                                )}
                                {qty > 0 && (
                                    <Button
                                        className="text-sm"
                                        variant="ghost"
                                        onClick={() => {
                                            sendToPos([{ medicineId: m.id, unit: m.sell?.[0] || m.pack[0].unit, qty: 1 }], { source: 'catalog' });
                                            nav('/pharmacy/pos');
                                        }}
                                    >
                                        বিক্রিতে দিন
                                    </Button>
                                )}
                                {qty <= 0 && (
                                    <Button className="text-sm" variant="ghost" onClick={() => nav('/pharmacy/purchase')}>
                                        কিনুন
                                    </Button>
                                )}
                            </div>
                            {moving?.id === m.id && (
                                <div className="mt-2 flex gap-2">
                                    <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                                        {rackNames.map((r) => (
                                            <option key={r}>{r}</option>
                                        ))}
                                    </Select>
                                    <Button
                                        disabled={!target}
                                        onClick={() => {
                                            stk_moveRack(m.id, target);
                                            setMoving(null);
                                        }}
                                    >
                                        সরান
                                    </Button>
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </Drawer>
    );
}
