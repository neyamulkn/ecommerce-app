// Stock Count — count the shelf (all or one rack), see variance vs system,
// Post → each variance becomes an Adjustment with reason "Physical Count".

import { useState } from 'react';
import { ClipboardCheck, Play, Send, X, CheckCircle2, ClipboardList, Boxes } from 'lucide-react';
import { useStore } from '../../mock/store';
import { HowItWorks } from '../../ui/Motion';
import { Badge, Button, Card, CheckRow, EmptyState, Modal, PageHeader, Select, Stat, StatusBadge, StickyBar, confirmAsk } from '../../ui/kit';
import { fmtQty, fmtNum, fmtDate, fmtTime, taka, unitName, cx } from '../../lib/format';

// one strip for both screens; while counting it marks where this count stands
const HOW_STEPS = [
    { icon: ClipboardList, t: 'তাকের ওষুধ গুনুন', en: 'Count the medicines on the rack' },
    { icon: Boxes, t: 'হিসাবের সাথে মেলান', en: 'Match with the records' },
    { icon: CheckCircle2, t: 'স্টক ঠিক হবে', en: 'Stock gets corrected' },
];
const HOW_NOTE = 'শুধু যা গুনেছেন তা বদলাবে — খালি ঘর মানে “না গোনা”, শূন্য নয়। একটাও না পেলে শূন্য লিখুন।';
const HOW_NOTE_EN = 'Only what you counted will change — an empty box means "not counted", not zero. If you find none, write zero.';
const howSteps = (L) => HOW_STEPS.map((s) => ({ ...s, t: L(s.t, s.en) }));

const COUNT_MAP = { posted: { bn: 'মেলানো হয়েছে', en: 'Posted', tone: 'green' } };

export default function StockCount({ embedded = false }) {
    const { medicines, stk_counts = [], stk_startCount, stk_setCountLine, stk_postCount, stk_cancelCount, lang, L } = useStore();
    const [rack, setRack] = useState('all');
    const [confirm, setConfirm] = useState(false);
    const [onlyDiff, setOnlyDiff] = useState(false);
    const [search, setSearch] = useState('');
    const racks = [...new Set(medicines.map((m) => m.rack))].sort();
    const active = stk_counts.find((c) => c.status === 'open');
    const med = (id) => medicines.find((m) => m.id === id);

    if (!active)
        return (
            <div>
                {embedded ? (
                    <p className="mb-3 text-sm text-muted">{L('দোকান বন্ধের পর বা মাস শেষে তাকের ওষুধ গুনে মিলিয়ে নিন — গোনার সময় বিক্রি চলতে পারে।', 'After closing or at month end, count the rack and match it — selling can go on while you count.')}</p>
                ) : (
                    <PageHeader
                        title="স্টক গণনা"
                        en="Stock Count"
                        subtitle={L('দোকান বন্ধের পর বা মাস শেষে তাকের ওষুধ গুনে মিলিয়ে নিন। গোনার সময় বিক্রি চলতে পারে — শেষে বর্তমান স্টকের সাথে মেলানো হবে।', 'After closing or at month end, count the rack and match it. Selling can go on while you count — at the end it is matched with the current stock.')}
                    />
                )}
                <HowItWorks id="ph-stock-count" steps={howSteps(L)} note={L(HOW_NOTE, HOW_NOTE_EN)} />
                <Card className="mb-4 space-y-3 p-4 md:max-w-md">
                    <div className="font-semibold">{L('নতুন গণনা শুরু করুন', 'Start a new count')}</div>
                    <Select value={rack} onChange={(e) => setRack(e.target.value)} aria-label={L('কোন তাক গুনবেন', 'Which rack to count')}>
                        <option value="all">{L('সব ওষুধ', 'All medicines')} ({fmtNum(medicines.length)})</option>
                        {racks.map((r) => (
                            <option key={r} value={r}>
                                {L('তাক', 'Rack')} {r} ({fmtNum(medicines.filter((m) => m.rack === r).length)})
                            </option>
                        ))}
                    </Select>
                    <Button size="lg" className="w-full" onClick={() => stk_startCount({ rack })}>
                        <Play className="h-4 w-4" /> {L('গণনা শুরু করুন', 'Start count')}
                    </Button>
                </Card>
                <h3 className="mb-2 text-[15px] font-semibold">{L('আগের গণনা', 'Past counts')}</h3>
                {stk_counts.length ? (
                    <div className="grid gap-2 md:grid-cols-2">
                        {stk_counts.map((c) => (
                            <Card key={c.id} className="flex items-center gap-3 p-3">
                                <ClipboardCheck className="h-5 w-5 text-slate-400" />
                                <div className="min-w-0 flex-1">
                                    <div className="font-medium">
                                        {c.id} · {c.rack === 'all' ? L('সব ওষুধ', 'All medicines') : L(`তাক ${c.rack}`, `Rack ${c.rack}`)}
                                    </div>
                                    <div className="text-xs text-muted">
                                        {fmtDate(c.at)} {fmtTime(c.at)} · {fmtNum(c.lines.filter((l) => l.counted != null).length)}/{fmtNum(c.lines.length)} {L('গোনা', 'counted')}
                                        {c.status === 'posted' && ` · ${L(`${fmtNum(c.adjusted)}টি ঠিক করা হয়েছে`, `${fmtNum(c.adjusted)} corrected`)}`}
                                    </div>
                                </div>
                                <StatusBadge status={c.status === 'posted' ? 'posted' : 'cancelled'} map={COUNT_MAP} />
                            </Card>
                        ))}
                    </div>
                ) : (
                    <EmptyState icon={ClipboardCheck} title={L('এখনো কোনো গণনা হয়নি', 'No counts yet')} text={L('উপরে তাক বেছে প্রথম গণনা শুরু করুন।', 'Pick a rack above and start your first count.')} compact />
                )}
            </div>
        );

    const counted = active.lines.filter((l) => l.counted != null);
    const diffs = counted.filter((l) => l.counted !== l.system);
    const value = diffs.reduce((a, l) => a + (l.counted - l.system) * (med(l.medicineId)?.cost || 0), 0);

    // one box per pack level (বক্স · স্ট্রিপ · ট্যাবলেট) — people count strips on the shelf, not loose tablets
    const partsOf = (l, m) => {
        if (l.counted == null) return m.pack.map(() => '');
        let left = l.counted;
        return m.pack.map((p) => {
            const n = Math.floor(left / p.base);
            left -= n * p.base;
            return String(n);
        });
    };
    const setPart = (l, m, i, v) => {
        const parts = partsOf(l, m);
        parts[i] = v;
        if (parts.every((x) => x === '')) return stk_setCountLine(active.id, l.medicineId, null);
        stk_setCountLine(active.id, l.medicineId, parts.reduce((a, x, k) => a + (parseInt(x || '0', 10) || 0) * m.pack[k].base, 0));
    };
    const diffText = (d, m) => `${fmtQty(Math.abs(d), m.pack)} ${d > 0 ? L('বেশি', 'more') : L('কম', 'less')}`;
    const q = search.trim().toLowerCase();
    const shown = active.lines.filter((l) => {
        if (onlyDiff && !(l.counted != null && l.counted !== l.system)) return false;
        if (!q) return true;
        const m = med(l.medicineId);
        return [m.brand, m.nameBn, m.generic, m.rack, ...(m.aliases || [])].some((x) => String(x || '').toLowerCase().includes(q));
    });

    const cancelBtn = (
        <Button
            variant="ghost"
            onClick={async () => {
                // throwing away counted lines can't be undone → confirmAsk (nothing counted yet → cancel at once)
                if (counted.length && !(await confirmAsk({ title: L('গণনা বাতিল করবেন?', 'Cancel the count?'), body: L(`${fmtNum(counted.length)}টি গোনা লাইন মুছে যাবে — স্টক বদলাবে না।`, `${fmtNum(counted.length)} counted lines will be removed — stock will not change.`), confirmText: L('হ্যাঁ, বাতিল', 'Yes, cancel'), cancelText: L('না, থাকুন', 'No, keep it'), tone: 'danger' }))) return;
                stk_cancelCount(active.id);
            }}
        >
            <X className="h-4 w-4" /> {L('বাতিল', 'Cancel')}
        </Button>
    );
    const where = `${active.rack === 'all' ? L('সব ওষুধ', 'All medicines') : L(`তাক ${active.rack}`, `Rack ${active.rack}`)} · ${L('শুরু', 'Started')} ${fmtTime(active.at)}`;

    return (
        <div>
            {/* inside স্টক মেলানো the page already has a title → one small line, not a second header */}
            {embedded ? (
                <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="min-w-0 text-sm">
                        <span className="font-semibold">{L('গণনা চলছে', 'Counting')}</span> <span className="text-muted">· {where}</span>
                    </div>
                    {cancelBtn}
                </div>
            ) : (
                <PageHeader title={`গণনা ${active.id}`} en="Stock Count" subtitle={where} actions={cancelBtn} />
            )}
            <HowItWorks id="ph-stock-count" steps={howSteps(L)} note={L(HOW_NOTE, HOW_NOTE_EN)} active={counted.length ? 1 : 0} />
            <div className="mb-3 grid grid-cols-3 gap-3">
                <Stat label={L('গোনা হয়েছে', 'Counted')} value={`${fmtNum(counted.length)}/${fmtNum(active.lines.length)}`} />
                <Stat label={L('মেলেনি', 'Not matching')} value={fmtNum(diffs.length)} tone={diffs.length ? 'amber' : 'green'} />
                <Stat label={L('টাকার হিসাবে', 'In money')} value={taka(Math.round(value))} tone={value < 0 ? 'red' : 'green'} />
            </div>
            {active.lines.length > 8 && (
                <input
                    type="search"
                    className="mb-2 h-11 w-full rounded-xl border border-line bg-surface px-3 text-[15px] outline-none focus:border-brand-500"
                    placeholder={L('ওষুধের নাম বা তাক লিখে খুঁজুন', 'Search by medicine name or rack')}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label={L('গণনার লিস্টে খুঁজুন', 'Search the count list')}
                />
            )}
            <CheckRow className="mb-3 -mx-3" checked={onlyDiff} onChange={(on) => setOnlyDiff(on)} label={L('শুধু যেগুলো মেলেনি সেগুলো দেখান', 'Show only the ones that do not match')} />
            <div className="space-y-2">
                {q && !shown.length && <EmptyState icon={ClipboardList} title={L('মেলেনি', 'No match')} text={L('এই নামে কোনো ওষুধ এই গণনায় নেই।', 'No medicine with this name in this count.')} compact />}
                {shown.map((l) => {
                        const m = med(l.medicineId);
                        const parts = partsOf(l, m);
                        const diff = l.counted == null ? null : l.counted - l.system;
                        return (
                            <Card key={l.medicineId} className={cx('p-3', diff ? 'border-amber-300' : diff === 0 ? 'border-emerald-200' : '')}>
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="font-medium">{m.brand}</div>
                                        <div className="text-xs text-muted">
                                            {L('তাক', 'Rack')} {m.rack} · {L('হিসাবে আছে', 'In records')} {fmtQty(l.system, m.pack)}
                                        </div>
                                    </div>
                                    {diff != null && (
                                        <Badge tone={diff === 0 ? 'green' : 'amber'}>
                                            {diff === 0 ? (
                                                <>
                                                    <CheckCircle2 className="h-3 w-3" /> {L('মিলেছে', 'Matches')}
                                                </>
                                            ) : (
                                                diffText(diff, m)
                                            )}
                                        </Badge>
                                    )}
                                </div>
                                <div className="mt-2 flex items-end gap-2">
                                    {m.pack.map((p, i) => (
                                        <label key={p.unit} className="min-w-0 flex-1 text-xs text-muted">
                                            {unitName(p.unit, lang)}
                                            <input
                                                inputMode="numeric"
                                                className="mt-0.5 h-11 w-full rounded-xl border border-line px-2 text-center text-[15px] outline-none focus:border-brand-500"
                                                placeholder="—"
                                                value={parts[i]}
                                                onChange={(e) => setPart(l, m, i, e.target.value.replace(/[^0-9০-৯]/g, '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d)))}
                                                aria-label={`${m.brand} — ${unitName(p.unit, lang)}`}
                                            />
                                        </label>
                                    ))}
                                    <Button variant="soft" className="shrink-0 px-3" onClick={() => stk_setCountLine(active.id, l.medicineId, l.system)} aria-label={L('হিসাবের সমান', 'Same as records')}>
                                        <CheckCircle2 className="h-4 w-4" /> <span className="max-sm:hidden">{L('হিসাবের সমান', 'Same as records')}</span><span className="sm:hidden">{L('সমান', 'Same')}</span>
                                    </Button>
                                </div>
                            </Card>
                        );
                    })}
                {onlyDiff && !diffs.length && <EmptyState icon={CheckCircle2} title={L('সব মিলেছে', 'All match')} text={L('গোনা ওষুধের কোনোটিতে গরমিল নেই।', 'No mismatch in any counted medicine.')} compact />}
            </div>
            <StickyBar desktop="sticky">
                <Button size="lg" className="w-full" disabled={!counted.length} onClick={() => setConfirm(true)}>
                    <Send className="h-4 w-4" /> {L(`গণনা শেষ — ${fmtNum(diffs.length)}টি গরমিল ঠিক হবে`, `Finish count — ${fmtNum(diffs.length)} mismatches will be fixed`)}
                </Button>
            </StickyBar>
            {/* stock adjustment with a list to check → Modal (review before posting) */}
            <Modal
                open={confirm}
                onClose={() => setConfirm(false)}
                title={L('গণনা মিলিয়ে স্টক ঠিক করবেন?', 'Correct stock to match the count?')}
                footer={
                    <div className="flex gap-2">
                        <Button variant="outline" size="lg" className="flex-1" onClick={() => setConfirm(false)}>
                            {L('না', 'No')}
                        </Button>
                        <Button
                            size="lg"
                            className="flex-[2]"
                            onClick={() => {
                                stk_postCount(active.id);
                                setConfirm(false);
                            }}
                        >
                            {L('হ্যাঁ, স্টক ঠিক করুন', 'Yes, correct stock')}
                        </Button>
                    </div>
                }
            >
                <p className="text-sm text-muted">{L(`গোনা ${fmtNum(counted.length)}টি ওষুধের স্টক গোনা সংখ্যায় বসানো হবে (কারণ: হাতে গণনা)। না গোনা ওষুধ বদলাবে না।`, `Stock of the ${fmtNum(counted.length)} counted medicines will be set to the counted number (reason: hand count). Medicines not counted will not change.`)}</p>
                {value <= -1 && <p className="mt-2 text-sm font-medium text-rose-700">{L('কম পাওয়া মালের কেনা দাম', 'Buying price of missing goods')} {taka(Math.round(-value))} — {L('লোকসানের হিসাবে লেখা হবে', 'will be written as a loss')}</p>}
                {value >= 1 && <p className="mt-2 text-sm font-medium text-emerald-700">{L('বেশি পাওয়া মাল', 'Extra goods found')} {taka(Math.round(value))} — {L('স্টকে যোগ হবে', 'will be added to stock')}</p>}
                <ul className="mt-3 space-y-1 text-sm">
                    {diffs.map((l) => {
                        const m = med(l.medicineId);
                        const d = l.counted - l.system;
                        return (
                            <li key={l.medicineId} className="flex justify-between">
                                <span>{m.brand}</span>
                                <b className={d > 0 ? 'text-emerald-700' : 'text-rose-700'}>{diffText(d, m)}</b>
                            </li>
                        );
                    })}
                </ul>
            </Modal>
        </div>
    );
}
