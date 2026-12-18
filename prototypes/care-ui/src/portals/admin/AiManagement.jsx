// AI Management — providers, prompts, red-flag safety rules (editable), usage & cost per tenant, low-confidence review.

import { useState } from 'react';
import { Plus, Trash2, Pencil, Check, X, Send, ChevronRight, Zap, RefreshCw, ArrowUp, ArrowDown, KeyRound } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, Modal, PageHeader, Stat } from '../../ui/kit';
import { taka, fmtDate as shortDate, fmtNum, cx } from '../../lib/format';
import { Bars, DataTable, FormSheet, Note, ReasonSheet, Toggle, useTab } from './common';
import { AI_TASKS, activeFor, isUsable, providerRows } from '../../lib/ai/providers';
import AiPages from './AiPages';
import { allowanceOf, PER_BN } from '../../lib/allowance';

export default function AiManagement() {
    const [tab, setTab] = useTab('safety');
    return (
        <div>
            <PageHeader title="AI ব্যবস্থাপনা" en="AI management" subtitle="AI তথ্য তোলে ও সারাংশ দেয় — বিক্রি বা প্রেসক্রিপশন কখনো নিজে করে না" />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'safety', label: 'নিরাপত্তা নিয়ম' },
                    { value: 'protocols', label: 'ট্রায়াজ প্রোটোকল' },
                    { value: 'usage', label: 'ব্যবহার ও খরচ' },
                    { value: 'pages', label: 'পাতা অনুযায়ী' },
                    { value: 'review', label: 'সন্দেহজনক ফল যাচাই' },
                    { value: 'providers', label: 'প্রোভাইডার' },
                    { value: 'prompts', label: 'প্রম্পট' },
                ]}
            />
            {tab === 'safety' && <Safety />}
            {tab === 'protocols' && <Protocols />}
            {tab === 'providers' && <Providers />}
            {tab === 'prompts' && <Prompts />}
            {tab === 'usage' && <Usage />}
            {tab === 'review' && <Review />}
            {tab === 'pages' && <AiPages />}
        </div>
    );
}

function Safety() {
    const { adm_redFlags, bizUpdate, bizAdd, bizRemove } = useStore();
    const [edit, setEdit] = useState(null); // rule or {} for new
    return (
        <>
            <Note tone="amber">Red flag ও routing <b>কোডে</b> চলে (AI-এর আগে) — মিললেই রোগীকে জরুরি পরামর্শ দেখায়; AI এই নিয়ম বদলাতে পারে না।</Note>
            <div className="my-3 flex justify-end"><Button onClick={() => setEdit({})}><Plus className="h-4 w-4" /> নিয়ম</Button></div>
            <div className="space-y-2">
                {adm_redFlags.map((r) => (
                    <Card key={r.id} className="flex items-center gap-3 p-3">
                        <span className={`h-3 w-3 shrink-0 rounded-full ${r.level === 'red' ? 'bg-rose-500' : 'bg-amber-400'}`} />
                        <div className="min-w-0 flex-1">
                            <div className="font-medium">{r.text}</div>
                            <div className="text-sm text-muted">→ {r.action}</div>
                        </div>
                        <Toggle on={r.on} onChange={(v) => bizUpdate('adm_redFlags', r.id, { on: v }, { msg: v ? 'নিয়ম চালু' : 'নিয়ম বন্ধ', audit: `Red-flag ${v ? 'on' : 'off'}`, target: r.text })} label={r.text} />
                        <Button size="icon" variant="ghost" onClick={() => setEdit(r)} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" className="text-rose-600" onClick={() => bizRemove('adm_redFlags', r.id, { msg: 'নিয়ম মুছে ফেলা হয়েছে', audit: 'Red-flag deleted', target: r.text })} aria-label="Delete"><Trash2 className="h-4 w-4" /></Button>
                    </Card>
                ))}
            </div>
            <FormSheet
                open={!!edit}
                onClose={() => setEdit(null)}
                title={edit?.id ? 'নিয়ম এডিট' : 'নতুন red-flag নিয়ম'}
                initial={edit?.id ? edit : { level: 'red' }}
                fields={[
                    { key: 'text', label: 'লক্ষণ / শর্ত', required: true, placeholder: 'যেমন: ১০৪°F-এর বেশি জ্বর' },
                    { key: 'action', label: 'কী করতে বলবে', required: true, placeholder: 'Emergency — হাসপাতালে' },
                    { key: 'level', label: 'মাত্রা', type: 'select', options: [{ value: 'red', label: 'লাল — জরুরি' }, { value: 'yellow', label: 'হলুদ — আজই ডাক্তার' }], required: true },
                ]}
                onSave={(v) => {
                    if (edit.id) bizUpdate('adm_redFlags', edit.id, v, { msg: 'নিয়ম আপডেট', audit: 'Red-flag edited', target: v.text });
                    else bizAdd('adm_redFlags', { ...v, on: true }, { msg: 'নিয়ম যোগ হয়েছে', audit: 'Red-flag added', prefix: 'RF' });
                    setEdit(null);
                }}
            />
        </>
    );
}

const V_STATUS = {
    draft: { label: 'Draft', tone: 'slate' },
    review: { label: 'Clinical review', tone: 'amber' },
    published: { label: 'Published', tone: 'green' },
    retired: { label: 'Retired', tone: 'slate' },
};
const REVIEWERS = ['Prof. Dr. Mahbubur Rahman (Medicine)', 'Dr. Shahana Parvin (Clinical lead)', 'Dr. Nusrat Jahan (Paediatrics)'];

/** Triage protocol versions: Draft → Clinical review → Published. Only a clinician (not the author) can publish. */
function Protocols() {
    const { adm_triageProtocols = [], adm_protoDraft, adm_protoEdit, adm_protoStep, adm_protoRollback, notify } = useStore();
    const [sel, setSel] = useState(adm_triageProtocols[0]?.id);
    const [ruleEdit, setRuleEdit] = useState(null); // { v, idx|null }
    const [approve, setApprove] = useState(null);
    const [reviewer, setReviewer] = useState(REVIEWERS[0]);
    const [reject, setReject] = useState(null);
    const p = adm_triageProtocols.find((x) => x.id === sel) || adm_triageProtocols[0];
    if (!p) return null;
    const live = p.versions.find((v) => v.status === 'published');
    const work = p.versions.find((v) => ['draft', 'review'].includes(v.status));
    const history = [...p.versions].reverse();

    const saveRule = (vals) => {
        const ver = p.versions.find((v) => v.v === ruleEdit.v);
        const rules = ruleEdit.idx == null ? [...ver.rules, vals] : ver.rules.map((r, i) => (i === ruleEdit.idx ? vals : r));
        adm_protoEdit(p.id, ruleEdit.v, { rules });
        notify('Draft-এ নিয়ম সেভ হয়েছে');
        setRuleEdit(null);
    };

    return (
        <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
                {adm_triageProtocols.map((x) => {
                    const w = x.versions.find((v) => ['draft', 'review'].includes(v.status));
                    return (
                        <button key={x.id} onClick={() => setSel(x.id)} className={cx('min-w-48 shrink-0 rounded-2xl p-3 text-left ring-1 lg:min-w-0', x.id === p.id ? 'bg-brand-50 ring-brand-500' : 'bg-white ring-line')}>
                            <div className="font-medium">{x.name}</div>
                            <div className="text-xs text-muted">{x.area} · Live {x.versions.find((v) => v.status === 'published')?.v || '—'}</div>
                            {w && <Badge tone={V_STATUS[w.status].tone} className="mt-1">{w.v} {V_STATUS[w.status].label}</Badge>}
                        </button>
                    );
                })}
            </div>

            <div className="space-y-3">
                <Note tone="amber">AI triage শুধু Published version ব্যবহার করে। বদল সবসময় নতুন Draft-এ — clinician রিভিউ ছাড়া রোগীর কাছে যায় না।</Note>
                <div className="flex flex-wrap items-center gap-2">
                    {['draft', 'review', 'published'].map((st, i) => {
                        const cur = work ? (work.status === 'draft' ? 0 : 1) : 2;
                        const on = i <= cur;
                        return (
                            <span key={st} className="flex items-center gap-2">
                                <span className={cx('flex h-9 items-center rounded-full px-3 text-xs font-medium ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-500 ring-line')}>{i + 1}. {V_STATUS[st].label}</span>
                                {i < 2 && <ChevronRight className="h-4 w-4 text-slate-300" />}
                            </span>
                        );
                    })}
                    {!work && <Button size="sm" variant="soft" className="ml-auto" onClick={() => adm_protoDraft(p.id)}><Plus className="h-4 w-4" /> নতুন Draft</Button>}
                </div>

                {[work, live].filter(Boolean).map((ver) => {
                    const editable = ver.status === 'draft';
                    return (
                        <Card key={ver.v} className={cx('p-4', ver.status === 'review' && 'border-amber-300')}>
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <div className="font-semibold">{p.name} · {ver.v} <Badge tone={V_STATUS[ver.status].tone}>{V_STATUS[ver.status].label}</Badge></div>
                                    <div className="text-xs text-muted">লেখক: {ver.by} · {shortDate(ver.at)}{ver.reviewer ? ` · Reviewer: ${ver.reviewer}` : ''}</div>
                                    {ver.note && <div className="mt-0.5 text-xs">{ver.note}</div>}
                                    {ver.reviewComment && <div className="mt-1 rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-700">Reviewer: {ver.reviewComment}</div>}
                                </div>
                            </div>
                            <div className="mt-3 space-y-1.5">
                                {ver.rules.map((r, i) => (
                                    <div key={i} className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                                        <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', r.level === 'red' ? 'bg-rose-500' : 'bg-amber-400')} />
                                        <span className="min-w-0 flex-1">{r.text} <span className="text-muted">→ {r.action}</span></span>
                                        {editable && (
                                            <>
                                                <Button size="icon" variant="ghost" onClick={() => setRuleEdit({ v: ver.v, idx: i, init: r })} aria-label="Edit"><Pencil className="h-4 w-4" /></Button>
                                                <Button size="icon" variant="ghost" className="text-rose-600" onClick={() => adm_protoEdit(p.id, ver.v, { rules: ver.rules.filter((_, j) => j !== i) })} aria-label="Delete"><Trash2 className="h-4 w-4" /></Button>
                                            </>
                                        )}
                                    </div>
                                ))}
                            </div>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {editable && (
                                    <>
                                        <Button size="sm" variant="outline" onClick={() => setRuleEdit({ v: ver.v, idx: null, init: { level: 'yellow' } })}><Plus className="h-4 w-4" /> নিয়ম</Button>
                                        <Button size="sm" onClick={() => adm_protoStep(p.id, ver.v, 'submit')}><Send className="h-4 w-4" /> Clinical review-এ পাঠান</Button>
                                    </>
                                )}
                                {ver.status === 'review' && (
                                    <>
                                        <Button size="sm" onClick={() => { setApprove(ver); setReviewer(REVIEWERS.find((r) => !r.startsWith(ver.by)) || REVIEWERS[0]); }}><Check className="h-4 w-4" /> অনুমোদন ও Publish</Button>
                                        <Button size="sm" variant="outline" className="text-rose-600" onClick={() => setReject(ver)}><X className="h-4 w-4" /> ফেরত পাঠান</Button>
                                    </>
                                )}
                            </div>
                        </Card>
                    );
                })}

                <Card className="p-4">
                    <div className="mb-2 text-sm font-semibold">Version history</div>
                    <div className="divide-y divide-line">
                        {history.map((v) => (
                            <div key={v.v} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                                <span>{v.v} · {v.by} · {shortDate(v.publishedAt || v.at)}</span>
                                <span className="flex items-center gap-2">
                                    <Badge tone={V_STATUS[v.status].tone}>{V_STATUS[v.status].label}</Badge>
                                    {v.status === 'retired' && <Button size="sm" variant="ghost" onClick={() => adm_protoRollback(p.id, v.v)}>Rollback</Button>}
                                </span>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            <FormSheet
                open={!!ruleEdit}
                onClose={() => setRuleEdit(null)}
                title={ruleEdit?.idx == null ? 'নতুন নিয়ম' : 'নিয়ম এডিট'}
                initial={ruleEdit?.init || {}}
                fields={[
                    { key: 'text', label: 'লক্ষণ / শর্ত', required: true },
                    { key: 'action', label: 'কী করতে বলবে', required: true },
                    { key: 'level', label: 'মাত্রা', type: 'select', options: [{ value: 'red', label: 'লাল — জরুরি' }, { value: 'yellow', label: 'হলুদ — আজই ডাক্তার' }], required: true },
                ]}
                onSave={saveRule}
            />
            <Modal
                open={!!approve}
                onClose={() => setApprove(null)}
                title={`অনুমোদন — ${p.name} ${approve?.v || ''}`}
                footer={
                    <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" onClick={() => setApprove(null)}>বাতিল</Button>
                        <Button className="flex-[2]" onClick={() => { adm_protoStep(p.id, approve.v, 'approve', { reviewer }); setApprove(null); }}><Check className="h-4 w-4" /> Publish করুন</Button>
                    </div>
                }
            >
                <div className="space-y-3 text-sm">
                    <div className="text-[13px] font-medium">Clinical reviewer (লেখক নিজে নন)</div>
                    {REVIEWERS.filter((r) => !r.startsWith(approve?.by || '—')).map((r) => (
                        <button key={r} onClick={() => setReviewer(r)} className={cx('flex h-11 w-full items-center rounded-xl px-3 text-left ring-1', reviewer === r ? 'bg-brand-50 ring-brand-500' : 'ring-line')}>{r}</button>
                    ))}
                    <p className="text-xs text-muted">Publish হলে আগের version Retired হবে (rollback করা যাবে)। চলমান কেসগুলো আগের version-এই শেষ হবে।</p>
                </div>
            </Modal>
            <ReasonSheet open={!!reject} onClose={() => setReject(null)} title="ফেরত পাঠানোর কারণ" presets={['Red-flag মিস হচ্ছে', 'ভাষা রোগীর জন্য কঠিন', 'Guideline-এর সাথে মেলে না']} onSubmit={(c) => { adm_protoStep(p.id, reject.v, 'reject', { comment: c }); setReject(null); }} />
        </div>
    );
}

/**
 * প্রোভাইডার (owner 2026-11-17): Admin turns any provider on at any time, sets the order, a monthly budget and the key;
 * when one runs out (budget / provider limit / not answering) the next in order answers by itself and Admin is told.
 * Portals never see model names. The key goes straight to the server vault — only its last 4 characters come back.
 */
function Providers() {
    const st = useStore();
    const { bizUpdate, bizSet, notify } = st;
    const rows = providerRows(st);
    const routing = st.adm_aiRouting || { autoSwitch: true, log: [] };
    const [keyFor, setKeyFor] = useState(null);
    const [keyText, setKeyText] = useState('');
    const [budgetFor, setBudgetFor] = useState(null);
    const save = (id, patch, msg, audit) => {
        // saved demo states may lack the provider row (Gemini) or its fields — write the full row once
        if (!(st.adm_aiProviders || []).some((p) => p.id === id)) bizSet('adm_aiProviders', (l) => [...(l || []), { ...rows.find((r) => r.id === id), ...patch }], { msg, audit, target: id });
        else bizUpdate('adm_aiProviders', id, patch, { msg, audit, target: rows.find((r) => r.id === id)?.name });
    };
    const move = (id, dir) => {
        const list = rows.filter((r) => !r.tasks?.includes('ocr'));
        const i = list.findIndex((r) => r.id === id);
        const j = i + dir;
        if (j < 0 || j >= list.length) return;
        const a = list[i];
        const b = list[j];
        bizSet('adm_aiProviders', (l) => {
            const base = rows.map((r) => ({ ...((l || []).find((x) => x.id === r.id) || r) }));
            return base.map((r) => (r.id === a.id ? { ...r, order: b.order } : r.id === b.id ? { ...r, order: a.order } : r));
        }, { msg: `${a.name} এখন ${dir < 0 ? 'আগে' : 'পরে'}`, audit: 'AI provider order', target: a.name });
    };
    const log = (entry) => bizSet('adm_aiRouting', (r) => ({ ...(r || routing), log: [{ at: new Date().toISOString(), ...entry }, ...((r || routing).log || [])].slice(0, 20) }));
    const active = activeFor(st, 'chat');
    // demo: what happens when the provider in use runs out this month
    const simulate = () => {
        if (!active) return;
        save(active.id, { used: active.budget }, null);
        const next = rows.find((p) => p.id !== active.id && p.tasks?.includes('chat') && isUsable(p, routing.autoSwitch !== false));
        log({ from: active.name, to: next?.name || '—', reason: `${active.name}-এর এ মাসের বাজেট শেষ` });
        notify(next ? `${active.name}-এর বাজেট শেষ — এখন থেকে ${next.name} উত্তর দিচ্ছে (Admin-কে জানানো হয়েছে)` : 'আর কোনো চালু প্রোভাইডার নেই — AI থামবে, বাকি সফটওয়্যার চলবে', next ? 'info' : 'error');
    };
    return (
        <div className="space-y-4">
            <Card className="flex flex-wrap items-center gap-3 p-4">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-700"><Zap className="h-5 w-5" /></span>
                <div className="min-w-0 flex-1">
                    <div className="text-sm text-muted">এখন চ্যাট উত্তর দিচ্ছে</div>
                    <div className="text-lg font-semibold">{active ? `${active.name} · ${active.model}` : 'কেউ নেই — AI থেমে আছে'}</div>
                </div>
                <Toggle on={routing.autoSwitch !== false} onChange={(v) => bizSet('adm_aiRouting', { ...routing, autoSwitch: v }, { msg: v ? 'লিমিট শেষ হলে নিজে পরেরটায় যাবে' : 'নিজে বদল বন্ধ — শুধু মূলটা চলবে', audit: 'AI auto-switch', target: String(v) })} label="লিমিট শেষ হলে নিজে পরেরটায়" />
                <span className="text-sm">লিমিট শেষ হলে নিজে পরেরটায়</span>
                <Button size="sm" variant="outline" onClick={simulate} disabled={!active}><RefreshCw className="h-4 w-4" /> ডেমো: বাজেট শেষ হলে</Button>
            </Card>

            <div className="space-y-3">
                {rows.map((p, i) => {
                    const pct = p.budget ? Math.min(100, Math.round(((p.used || 0) / p.budget) * 100)) : 0;
                    const out = (p.used || 0) >= (p.budget || Infinity);
                    const isActive = active?.id === p.id;
                    return (
                        <Card key={p.id} className={cx('p-4', isActive && 'ring-2 ring-violet-300')}>
                            <div className="flex flex-wrap items-start gap-3">
                                <div className="flex flex-col gap-1">
                                    <Button size="icon" variant="ghost" aria-label="আগে" disabled={p.tasks?.includes('ocr') || i === 0} onClick={() => move(p.id, -1)}><ArrowUp className="h-4 w-4" /></Button>
                                    <Button size="icon" variant="ghost" aria-label="পরে" disabled={p.tasks?.includes('ocr')} onClick={() => move(p.id, 1)}><ArrowDown className="h-4 w-4" /></Button>
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-semibold">{p.name}</span>
                                        {isActive && <Badge tone="violet">এখন চলছে</Badge>}
                                        {!p.on ? <Badge tone="slate">বন্ধ</Badge> : out ? <Badge tone="amber">এ মাসের বাজেট শেষ</Badge> : !p.keyLast4 && p.id !== 'ai3' ? <Badge tone="amber">Key নেই</Badge> : <Badge tone="green">ঠিক আছে</Badge>}
                                    </div>
                                    <div className="text-sm text-muted">{p.use} · <span className="font-mono text-xs">{p.model}</span></div>
                                    <div className="mt-1.5 flex flex-wrap gap-1">{(p.tasks || []).map((t) => <Badge key={t}>{AI_TASKS[t]}</Badge>)}</div>
                                    <div className="mt-3 max-w-md">
                                        <div className="flex justify-between text-xs text-muted"><span>এ মাসে খরচ {taka(p.used || 0)}</span><span>বাজেট {taka(p.budget || 0)}</span></div>
                                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className={cx('h-full rounded-full', pct >= 90 ? 'bg-amber-500' : 'bg-violet-500')} style={{ width: `${pct}%` }} /></div>
                                    </div>
                                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                                        <span className="inline-flex items-center gap-1 text-muted"><KeyRound className="h-4 w-4" /> {p.keyLast4 ? `Key সেট আছে ••••${p.keyLast4}` : 'Key দেওয়া হয়নি'}</span>
                                        <Button size="sm" variant="soft" onClick={() => { setKeyFor(p); setKeyText(''); }}>{p.keyLast4 ? 'Key বদলান' : 'Key দিন'}</Button>
                                        <Button size="sm" variant="ghost" onClick={() => notify(p.keyLast4 || p.id === 'ai3' ? `${p.name}: সংযোগ ঠিক আছে · উত্তর ${600 + i * 180} ms (ডেমো)` : `${p.name}: আগে key দিন`, p.keyLast4 || p.id === 'ai3' ? 'success' : 'error')}>পরীক্ষা করুন</Button>
                                        <Button size="sm" variant="ghost" onClick={() => setBudgetFor(p)}>বাজেট</Button>
                                    </div>
                                </div>
                                <Toggle on={!!p.on} onChange={(v) => save(p.id, { on: v }, v ? `${p.name} চালু` : `${p.name} বন্ধ — ক্রমের পরেরটা উত্তর দেবে`, `AI provider ${v ? 'on' : 'off'}`)} label={p.name} />
                            </div>
                        </Card>
                    );
                })}
            </div>

            <Card className="p-4">
                <div className="mb-2 text-sm font-semibold">কখন কোনটা বদলেছে</div>
                <ul className="divide-y divide-line text-sm">
                    {(routing.log || []).map((l, i) => (
                        <li key={i} className="py-2"><span className="text-muted">{shortDate(l.at)}</span> · {l.from} → <b>{l.to}</b> — {l.reason}</li>
                    ))}
                    {!routing.log?.length && <li className="py-2 text-muted">এখনো কোনো বদল হয়নি।</li>}
                </ul>
                <p className="mt-2 text-xs text-muted">বদল হলেই Admin-কে নোটিফিকেশন যায়। মাস শুরু হলে বাজেট নতুন হয় আর মূল প্রোভাইডার নিজে ফেরে। জরুরি অবস্থার নিয়ম (red flag) কোনো মডেলের ওপর নির্ভর করে না — সবসময় চলে।</p>
            </Card>

            <FormSheet
                open={!!budgetFor}
                onClose={() => setBudgetFor(null)}
                title={`${budgetFor?.name || ''} — মাসের বাজেট`}
                initial={{ budget: String(budgetFor?.budget || '') }}
                fields={[{ key: 'budget', label: 'এ মাসের বাজেট (৳) — শেষ হলে পরেরটা চলবে', required: true, placeholder: '15000' }]}
                onSave={(v) => {
                    const n = Number(String(v.budget).replace(/[^\d.]/g, ''));
                    if (n > 0) save(budgetFor.id, { budget: n }, 'বাজেট সেভ হয়েছে', 'AI provider budget');
                    setBudgetFor(null);
                }}
            />
            <Modal
                open={!!keyFor}
                onClose={() => setKeyFor(null)}
                title={`${keyFor?.name || ''} — API key`}
                footer={
                    <div className="flex gap-2">
                        <Button variant="outline" className="flex-1" onClick={() => setKeyFor(null)}>বাতিল</Button>
                        <Button className="flex-[2]" disabled={keyText.trim().length < 8} onClick={() => { save(keyFor.id, { keyLast4: keyText.trim().slice(-4) }, 'Key সার্ভারের গোপন জায়গায় রাখা হয়েছে — এখানে শুধু শেষ ৪ অক্ষর', 'AI provider key changed'); setKeyText(''); setKeyFor(null); }}>সেভ করুন</Button>
                    </div>
                }
            >
                <label className="block text-sm">
                    <span className="mb-1 block font-medium">নতুন key</span>
                    <input type="password" autoComplete="off" value={keyText} onChange={(e) => setKeyText(e.target.value)} className="h-11 w-full rounded-xl border border-line px-3 font-mono" placeholder="sk-…" />
                </label>
                <p className="mt-2 text-xs text-muted">Key সোজা সার্ভারের গোপন ভল্টে যায়, ডেটাবেস বা ব্রাউজারে থাকে না, আর কেউ আবার দেখতে পায় না — শুধু শেষ ৪ অক্ষর দেখায়। প্রোটোটাইপে কিছুই পাঠানো হয় না; আসল key এখানে দেবেন না।</p>
            </Modal>
        </div>
    );
}

function Prompts() {
    const { adm_prompts, bizUpdate } = useStore();
    return (
        <DataTable
            rows={adm_prompts}
            columns={[
                { key: 'name', label: 'Prompt', render: (p) => <span className="font-medium">{p.name}</span> },
                { key: 'version', label: 'Version', render: (p) => <Badge>{p.version}</Badge> },
                { key: 'updated', label: 'আপডেট', render: (p) => shortDate(p.updated) },
                { key: 'owner', label: 'Owner', hideMobile: true },
                {
                    key: 'a', label: '', render: (p) => (
                        <Button size="sm" variant="ghost" onClick={() => bizUpdate('adm_prompts', p.id, (x) => ({ version: `v${parseInt(x.version.slice(1), 10) + 1}`, updated: new Date().toISOString() }), { msg: 'নতুন version publish — আগেরটায় rollback করা যাবে', audit: 'Prompt published', target: p.name })}>
                            নতুন version
                        </Button>
                    ),
                },
            ]}
        />
    );
}

const METER_BN = { 'ai:care': 'রোগীর সমস্যা দেখা', 'ai:med_info': 'ওষুধের প্রশ্ন', 'ai:rx_scan': 'প্রেসক্রিপশন স্ক্যান', 'ai:assistant': 'ব্যবসার সহকারী', 'ai:doctor_rx': 'AI প্রেসক্রিপশন খসড়া', 'ai:trade_chat': 'অর্ডার বানানো', 'ai:market_chat': 'মার্কেট চ্যাট', 'ai:invoice_scan': 'ইনভয়েস স্ক্যান', 'ai:khata_scan': 'খাতা স্ক্যান' };
const PORTAL_BN = { patient: 'রোগীর অ্যাপ', pharmacy: 'ফার্মেসি', doctor: 'ডাক্তার', supplier: 'সাপ্লায়ার' };
// demo accounts — one per portal (real build: every account, searchable)
const ACCOUNTS = [
    { acc: 'pt:pt3', bn: 'রোগী — Nasrin Akter' },
    { acc: 'ph:shifa', bn: 'Shifa Pharmacy' },
    { acc: 'doc:d1', bn: 'Dr. Mahmudul Hasan' },
    { acc: 'sup:rahman', bn: 'Rahman Medicine (সাপ্লায়ার)' },
];

/**
 * Who used AI how much, by portal (this month's AI conversations), and each account's free allowance today —
 * the same "বাকি N" the person sees in their chat. Limits themselves: Admin → ফি ও প্ল্যান (use_free).
 */
function PortalUsage() {
    const st = useStore();
    const m0 = new Date();
    m0.setDate(1);
    m0.setHours(0, 0, 0, 0);
    const byPortal = Object.keys(PORTAL_BN).map((k) => {
        const ss = (st.ai_sessions || []).filter((s) => s.portal === k);
        const msgs = ss.flatMap((s) => s.messages.filter((m) => m.role === 'user' && new Date(m.at) >= m0));
        return { k, talks: ss.filter((s) => new Date(s.updatedAt) >= m0).length, msgs: msgs.length };
    });
    return (
        <>
            <div className="grid grid-cols-2 gap-3 lg:col-span-3 lg:grid-cols-4">
                {byPortal.map((x) => <Stat key={x.k} label={`${PORTAL_BN[x.k]} — এ মাসে`} value={`${fmtNum(x.msgs)}টা প্রশ্ন`} hint={`${fmtNum(x.talks)}টা আলাপ`} />)}
            </div>
            <Card className="p-4 lg:col-span-3">
                <div className="mb-2 text-sm font-semibold">কার কত ফ্রি বাকি (আজ / এ সপ্তাহে)</div>
                <div className="divide-y divide-line">
                    {ACCOUNTS.map((a) => {
                        const rows = Object.keys(METER_BN).map((k) => ({ k, a: allowanceOf(st, a.acc, k) })).filter((r) => r.a);
                        return (
                            <div key={a.acc} className="flex flex-wrap items-start gap-2 py-2.5 text-sm">
                                <span className="w-48 shrink-0 font-medium">{a.bn}</span>
                                <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                                    {rows.length ? rows.map((r) => (
                                        <Badge key={r.k} tone={r.a.left ? 'violet' : 'amber'}>{METER_BN[r.k] || r.k}: {r.a.left ? `${PER_BN[r.a.per]} বাকি ${r.a.leftBn}/${r.a.nBn}` : `${r.a.titleBn} শেষ`}</Badge>
                                    )) : <span className="text-muted">প্ল্যানে সীমা নেই</span>}
                                </span>
                            </div>
                        );
                    })}
                </div>
                <p className="mt-2 text-xs text-muted">ব্যবহারকারী নিজের চ্যাটে শুধু "আজ বাকি N/M" দেখেন — কোন মডেল চলছে দেখেন না। অসুখ / জরুরি প্রশ্ন কখনো সীমায় আটকায় না। সীমা বদলাতে: ফি ও প্ল্যান → ফ্রি ব্যবহার।</p>
            </Card>
        </>
    );
}

function Usage() {
    const { adm_aiUsage } = useStore();
    const total = adm_aiUsage.reduce((a, x) => a + x.cost, 0);
    return (
        <div className="grid gap-4 lg:grid-cols-3">
            <PortalUsage />
            <div className="grid grid-cols-2 gap-3 lg:col-span-3 lg:grid-cols-4">
                <Stat label="এই মাসে খরচ" value={taka(total)} />
                <Stat label="Rx Scan" value={adm_aiUsage.reduce((a, x) => a + x.scans, 0)} />
                <Stat label="Chat / intake" value={adm_aiUsage.reduce((a, x) => a + x.chats, 0)} />
                <Stat label="Add-on আয়" value={taka(24 * 300 + 11 * 500)} tone="green" hint="AI Scan + Care" />
            </div>
            <Card className="p-4 lg:col-span-2">
                <Bars data={adm_aiUsage.map((x) => ({ label: x.tenant, value: x.cost }))} format={taka} />
            </Card>
            <Note tone="slate">খরচ টেন্যান্টের add-on সীমার কাছে গেলে তাকে ও Admin-কে নোটিফিকেশন; সীমা পেরোলে AI বন্ধ, বাকি সফটওয়্যার চলবে।</Note>
        </div>
    );
}

function Review() {
    const { adm_lowConfidence, bizUpdate } = useStore();
    return (
        <DataTable
            rows={adm_lowConfidence}
            columns={[
                { key: 'tenant', label: 'টেন্যান্ট' },
                { key: 'kind', label: 'ধরন' },
                { key: 'text', label: 'কী হয়েছে' },
                { key: 'confidence', label: 'Confidence', render: (r) => <Badge tone="amber">{r.confidence}%</Badge> },
                {
                    key: 'status', label: '', render: (r) =>
                        r.status === 'open' ? (
                            <span className="flex justify-end gap-1 md:justify-start">
                                <Button size="sm" variant="soft" onClick={() => bizUpdate('adm_lowConfidence', r.id, { status: 'corrected' }, { msg: 'সংশোধন training set-এ গেছে', audit: 'AI output corrected', target: r.tenant })}><Check className="h-4 w-4" /> সংশোধিত</Button>
                                <Button size="sm" variant="ghost" onClick={() => bizUpdate('adm_lowConfidence', r.id, { status: 'dismissed' }, { msg: 'Dismissed' })}><X className="h-4 w-4" /></Button>
                            </span>
                        ) : (
                            <Badge tone="green">{r.status}</Badge>
                        ),
                },
            ]}
        />
    );
}
