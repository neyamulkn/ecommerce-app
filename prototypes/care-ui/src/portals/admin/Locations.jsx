// Admin → এলাকার লিস্ট — the ONE location tree of the site (lib/locations.js, docs/cross/locations.md).
// Tabs: এলাকার গাছ (Bangla first, every name / spelling searchable, tap a place → edit names) · নতুন এলাকা/বাজার
// (places people typed — keep, or merge so the spelling becomes an alias) · ফাইল থেকে বসান (CSV / JSON → preview →
// add; the real build imports the official BBS list with codes) · জোন.
// Same idea as core's pages/LocationManager.jsx (drill into a parent, can't delete a place with places inside) +
// names in every language, other spellings, review of typed places and bulk import.

import { useMemo, useState } from 'react';
import { ChevronRight, Plus, MapPin, Store, Check, GitMerge, X, Pencil, Upload, FileText } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, Drawer, EmptyState, Field, FormDrawer, FormPopover, Input, PageHeader, Select } from '../../ui/kit';
import { cx, fmtNum } from '../../lib/format';
import { normalize } from '../../lib/search';
import { COUNTRIES, TYPE_BN, flatLocations, nameOf, pathText } from '../../lib/locations';
import LocationPick from '../../ui/LocationPick';
import { Note, useTab } from './common';

// what can be added under each level (under an upazila: a union / ward, or a village / bazar straight away)
const NEXT = { division: ['district'], district: ['upazila'], upazila: ['union', 'area'], union: ['area'], area: [] };
// the languages a place can have a name in besides the main one (real build: the `languages` table, only active ones)
const LANGS = [{ code: 'bn', bn: 'বাংলা নাম' }];
const aliasesOf = (n) => (n.names || []).filter((x) => x.kind === 'alias').map((x) => x.name);
const splitList = (t) => String(t || '').split(/[|;,]/).map((x) => x.trim()).filter(Boolean);
const namesFrom = (langs, aliases) => [...Object.entries(langs).filter(([, v]) => v.trim()).map(([locale, name]) => ({ locale, name: name.trim() })), ...aliases.map((name) => ({ kind: 'alias', name }))];

export const flattenAreas = (nodes, path = []) =>
    nodes.flatMap((n) => (n.type === 'area' ? [{ name: n.name, path: [...path, n.name] }] : flattenAreas(n.children || [], [...path, n.name])));

export default function Locations() {
    const { adm_locations, adm_zones, adm_addLocation, bizAdd, adm_areaSuggestions } = useStore();
    const [tab, setTab] = useTab('tree');
    const [adding, setAdding] = useState(null); // { parentId, types, el }
    const [form, setForm] = useState({ type: 'area', name: '', bn: '', aliases: '' });
    const [editing, setEditing] = useState(null); // node id
    const [zoneOpen, setZoneOpen] = useState(false);
    const [zone, setZone] = useState({ name: '', areas: [] });
    const areas = flattenAreas(adm_locations);

    return (
        <div>
            <PageHeader title="এলাকার লিস্ট" en="Locations" subtitle="সব পোর্টালের এক লিস্ট — বাংলা নাম, অন্য বানান, মানুষের যোগ করা গ্রাম / বাজার, ফাইল থেকে বসানো" />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'tree', label: 'এলাকার গাছ' },
                    { value: 'queue', label: 'নতুন এলাকা/বাজার', count: fmtNum((adm_areaSuggestions || []).filter((a) => a.status === 'pending').length) },
                    { value: 'import', label: 'ফাইল থেকে বসান' },
                    { value: 'zones', label: 'জোন', count: fmtNum(adm_zones.length) },
                ]}
            />

            {tab === 'queue' && <AreaQueue />}
            {tab === 'import' && <ImportTab />}

            {tab === 'tree' && (
                <LocationTree
                    nodes={adm_locations}
                    onEdit={setEditing}
                    onAdd={(parentId, types, el) => {
                        setAdding({ parentId, types, el });
                        setForm({ type: types[types.length - 1], name: '', bn: '', aliases: '' });
                    }}
                />
            )}

            {tab === 'zones' && (
                <>
                    <div className="mb-3 flex justify-end"><Button onClick={() => setZoneOpen(true)}><Plus className="h-4 w-4" /> নতুন জোন</Button></div>
                    {adm_zones.length === 0 && <EmptyState icon={MapPin} title="এখনো কোনো জোন নেই" text="কয়েকটা এলাকা মিলিয়ে একটা জোন বানান — সাপ্লায়ার ও রিপোর্টে কাজে লাগবে।" actionLabel="নতুন জোন" onAction={() => setZoneOpen(true)} />}
                    <div className="grid gap-3 md:grid-cols-2">
                        {adm_zones.map((z) => (
                            <Card key={z.id} className="p-4">
                                <div className="flex items-center justify-between">
                                    <div className="font-semibold">{z.name}</div>
                                    <Badge tone="brand">{fmtNum(z.pharmacies)}টি ফার্মেসি</Badge>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-1.5">{z.areas.map((a) => <Badge key={a}>{a}</Badge>)}</div>
                            </Card>
                        ))}
                    </div>
                </>
            )}

            {/* add one place: main name + Bangla + other spellings in the same small form */}
            <FormPopover
                open={!!adding}
                onOpenChange={(o) => !o && setAdding(null)}
                anchor={adding?.el}
                placement="bottom-end"
                width={340}
                title={`নতুন ${TYPE_BN[form.type] || ''}`}
                saveText="যোগ করুন"
                saveDisabled={!form.name.trim()}
                onSave={() => adm_addLocation(adding.parentId, form.name.trim(), form.type, { names: namesFrom({ bn: form.bn }, splitList(form.aliases)) })}
            >
                {adding && (
                    <div className="space-y-3">
                        {adding.types.length > 1 && (
                            <Field label="কী যোগ করবেন">
                                <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                                    {adding.types.map((t) => <option key={t} value={t}>{TYPE_BN[t]}</option>)}
                                </Select>
                            </Field>
                        )}
                        <Field label="মূল নাম (ইংরেজি / সরকারি)"><Input autoFocus data-autofocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="যেমন Mirpur 12" /></Field>
                        <Field label="বাংলা নাম"><Input value={form.bn} onChange={(e) => setForm({ ...form, bn: e.target.value })} placeholder="যেমন মিরপুর ১২" /></Field>
                        <Field label="অন্য বানান (ঐচ্ছিক)" hint="কমা দিয়ে — খুঁজলে এগুলোতেও পাবে"><Input value={form.aliases} onChange={(e) => setForm({ ...form, aliases: e.target.value })} placeholder="Mirpur-12, মিরপুর-১২" /></Field>
                    </div>
                )}
            </FormPopover>

            <Drawer open={!!editing} onClose={() => setEditing(null)} title="এলাকা বদলান">
                {editing && <EditPlace key={editing} id={editing} onDone={() => setEditing(null)} />}
            </Drawer>

            <FormDrawer
                open={zoneOpen}
                onClose={() => setZoneOpen(false)}
                title="নতুন জোন"
                dirty={!!zone.name.trim() || zone.areas.length > 0}
                saveDisabled={!zone.name.trim() || !zone.areas.length}
                onSave={() => { bizAdd('adm_zones', { ...zone, pharmacies: zone.areas.length * 14 }, { msg: 'জোন তৈরি হয়েছে', audit: 'Zone created', prefix: 'Z' }); setZone({ name: '', areas: [] }); }}
            >
                <div className="space-y-3">
                    <Field label="জোনের নাম"><Input value={zone.name} onChange={(e) => setZone({ ...zone, name: e.target.value })} placeholder="যেমন ধানমন্ডি জোন" /></Field>
                    <div className="text-[13px] font-medium text-slate-700">এলাকা বাছুন</div>
                    <div className="flex flex-wrap gap-2">
                        {areas.map((a) => {
                            const on = zone.areas.includes(a.name);
                            return (
                                <button type="button" key={a.path.join('/')} aria-pressed={on} onClick={() => setZone({ ...zone, areas: on ? zone.areas.filter((x) => x !== a.name) : [...zone.areas, a.name] })} className={cx('min-h-11 rounded-full px-4 py-2 text-sm ring-1', on ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white ring-line')}>
                                    {a.name}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </FormDrawer>
        </div>
    );
}

/** One place: main name, a name per language, other spellings (chips), official code, where it is. */
function EditPlace({ id, onDone }) {
    const { adm_locations, adm_updateLocation } = useStore();
    const row = flatLocations(adm_locations).find((r) => r.id === id);
    const n = row?.node;
    const [f, setF] = useState(() => ({
        name: n?.name || '',
        langs: Object.fromEntries(LANGS.map((l) => [l.code, (n?.names || []).find((x) => x.locale === l.code && x.kind !== 'alias')?.name || ''])),
        aliases: n ? aliasesOf(n) : [],
        alias: '',
        code: n?.code || '',
        lat: n?.lat ?? '',
        lng: n?.lng ?? '',
    }));
    if (!n) return null;
    const addAlias = () => f.alias.trim() && !f.aliases.includes(f.alias.trim()) && setF({ ...f, aliases: [...f.aliases, f.alias.trim()], alias: '' });
    const save = () => {
        adm_updateLocation(id, {
            name: f.name.trim() || n.name,
            names: namesFrom(f.langs, f.aliases),
            code: f.code.trim() || undefined,
            ...(f.lat !== '' && f.lng !== '' ? { lat: Number(f.lat), lng: Number(f.lng) } : {}),
        });
        onDone();
    };
    return (
        <div className="space-y-3">
            <p className="text-sm text-muted">
                {TYPE_BN[n.type]} · {pathText(row)}
                {n.review === 'pending' && <Badge tone="amber" className="ml-1">মানুষের যোগ করা — রিভিউ বাকি</Badge>}
            </p>
            <Field label="মূল নাম (ইংরেজি / সরকারি)" hint="বদলালে পুরোনো নামটা অন্য বানান হিসেবে থেকে যায় — পুরোনো ঠিকানাও খুঁজে পায়">
                <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            {LANGS.map((l) => (
                <Field key={l.code} label={l.bn}>
                    <Input value={f.langs[l.code]} onChange={(e) => setF({ ...f, langs: { ...f.langs, [l.code]: e.target.value } })} />
                </Field>
            ))}
            <Field label="অন্য বানান" hint="Chittagong / Chattogram, Pallobi — এগুলো শুধু খোঁজার জন্য, দেখায় না">
                <div className="space-y-2">
                    {f.aliases.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                            {f.aliases.map((a) => (
                                <span key={a} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 py-0.5 pl-2 pr-0.5 text-sm">
                                    {a}
                                    <button type="button" aria-label={`${a} বাদ`} onClick={() => setF({ ...f, aliases: f.aliases.filter((x) => x !== a) })} className="grid h-6 w-6 place-items-center rounded-md text-slate-400 hover:bg-slate-200">
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                    <div className="flex gap-2">
                        <Input value={f.alias} onChange={(e) => setF({ ...f, alias: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addAlias())} placeholder="নতুন বানান লিখে Enter" />
                        <Button variant="outline" onClick={addAlias} disabled={!f.alias.trim()}>যোগ</Button>
                    </div>
                </div>
            </Field>
            <div className="grid grid-cols-3 gap-2">
                <Field label="সরকারি কোড" hint="BBS"><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
                <Field label="অক্ষাংশ"><Input inputMode="decimal" value={f.lat} onChange={(e) => setF({ ...f, lat: e.target.value })} /></Field>
                <Field label="দ্রাঘিমাংশ"><Input inputMode="decimal" value={f.lng} onChange={(e) => setF({ ...f, lng: e.target.value })} /></Field>
            </div>
            <div className="flex gap-2 pt-1">
                <Button variant="outline" className="flex-1" onClick={onDone}>বাতিল</Button>
                <Button className="flex-[2]" onClick={save}><Check className="h-4 w-4" /> সেভ করুন</Button>
            </div>
        </div>
    );
}

const SUG_STATUS = { approved: ['যোগ হয়েছে', 'green'], merged: ['একসাথে করা হয়েছে', 'blue'], rejected: ['বাতিল', 'red'] };

/** Villages / bazars people typed (signup, addresses …) — already usable; Admin keeps them or merges into a real place. */
function AreaQueue() {
    const { adm_areaSuggestions = [], adm_locations, adm_approveArea, adm_mergeArea, bizUpdate } = useStore();
    const [approve, setApprove] = useState(null);
    const [merge, setMerge] = useState(null);
    const [name, setName] = useState('');
    const [target, setTarget] = useState(null); // location id
    const [el, setEl] = useState(null);
    const pending = adm_areaSuggestions.filter((a) => a.status === 'pending').sort((a, b) => b.count - a.count);
    const done = adm_areaSuggestions.filter((a) => a.status !== 'pending');
    const flat = flatLocations(adm_locations);

    return (
        <div className="space-y-3">
            <Note>লিস্টে না পেয়ে মানুষ যে গ্রাম / বাজার যোগ করেছে — তারা এখনই বাছতে পারছে। ঠিক থাকলে "রাখুন"; একই জায়গা অন্য বানানে লেখা হলে "মেলান" — তখন লেখা বানানটা আসল জায়গার অন্য বানান হয়ে যায়, খুঁজলে পাবে।</Note>
            {pending.length === 0 && <Card><EmptyState compact icon={Check} title="নতুন কিছু নেই" text="কেউ লিস্টের বাইরের গ্রাম / বাজার যোগ করলে এখানে আসবে।" /></Card>}
            <div className="grid gap-3 md:grid-cols-2">
                {pending.map((a) => (
                    <Card key={a.id} className="p-4">
                        <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 font-semibold">
                                    {a.type === 'market' ? <Store className="h-4 w-4 text-amber-600" /> : <MapPin className="h-4 w-4 text-brand-700" />} {a.name}
                                </div>
                                <div className="text-xs text-muted">{a.parentPath}</div>
                                <div className="mt-0.5 text-xs text-muted">যোগ করেছেন: {a.by}{a.nodeId ? ' · এখনই ব্যবহার হচ্ছে' : ''}</div>
                            </div>
                            <Badge tone="violet">{fmtNum(a.count)} জন</Badge>
                        </div>
                        {a.similar && <div className="mt-2"><Badge tone="amber">মিল আছে: {a.similar}</Badge></div>}
                        <div className="mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
                            <Button onClick={(e) => { setEl(e.currentTarget); setMerge(null); setApprove(a); setName(a.name); }}><Check className="h-4 w-4" /> রাখুন</Button>
                            <Button variant="outline" onClick={(e) => { setEl(e.currentTarget); setApprove(null); setMerge(a); setTarget(flat.find((r) => r.node.name === a.similar)?.id || null); }}><GitMerge className="h-4 w-4" /> মেলান</Button>
                            <Button size="icon" variant="outline" className="text-rose-600" aria-label="বাতিল" title="বাতিল" onClick={() => bizUpdate('adm_areaSuggestions', a.id, { status: 'rejected' }, { msg: 'বাতিল — যিনি যোগ করেছেন তাঁকে জানানো হয়েছে', audit: 'Area suggestion rejected', target: a.name })}><X className="h-4 w-4" /></Button>
                        </div>
                    </Card>
                ))}
            </div>
            {done.length > 0 && (
                <Card className="divide-y divide-line">
                    {done.map((a) => (
                        <div key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                            <span className="min-w-0 truncate">{a.name} {a.mergeWith ? `→ ${a.mergeWith}` : a.finalName && a.finalName !== a.name ? `→ ${a.finalName}` : ''}</span>
                            <Badge tone={SUG_STATUS[a.status][1]}>{SUG_STATUS[a.status][0]}</Badge>
                        </div>
                    ))}
                </Card>
            )}

            <FormPopover open={!!approve} onOpenChange={(o) => !o && setApprove(null)} anchor={el} title="লিস্টে রাখুন" saveText="রাখুন" saveDisabled={!name.trim()} onSave={() => adm_approveArea(approve.id, name)}>
                {approve && (
                    <Field label="সঠিক বানান" hint={`জায়গা: ${approve.parentPath}`}>
                        <Input autoFocus data-autofocus value={name} onChange={(e) => setName(e.target.value)} />
                    </Field>
                )}
            </FormPopover>
            <FormPopover open={!!merge} onOpenChange={(o) => !o && setMerge(null)} anchor={el} width={360} title={`মেলান — ${merge?.name || ''}`} saveText={<><GitMerge className="h-4 w-4" /> মেলান</>} saveDisabled={!target} onSave={() => adm_mergeArea(merge.id, flat.find((r) => r.id === target)?.node.name)}>
                <Field label="আসল জায়গা" hint="এই নামের অন্য বানান হিসেবে থাকবে">
                    <LocationPick value={target} onChange={(id) => setTarget(id)} types={['area', 'union']} />
                </Field>
            </FormPopover>
        </div>
    );
}

/**
 * CSV / JSON → preview → add. One row per place; the parent is found by its path of main names ("Dhaka > Dhaka >
 * Mirpur") — a row of the same file can be a parent too. Columns: path, type, name, bn, aliases (| or ;), code.
 * Already there (same name under the same parent) → skipped, not doubled. Real build: the official BBS file with codes.
 */
const SAMPLE = `path,type,name,bn,aliases,code
Rangpur > Rangpur > Mithapukur,union,Balarhat,বালারহাট,,
Rangpur > Rangpur > Mithapukur > Balarhat,area,Balarhat Bazar,বালারহাট বাজার,Balarhat Hat,
Dhaka > Dhaka > Mirpur,area,Mirpur 12,মিরপুর ১২,Mirpur-12|মিরপুর-১২,
Dhaka > Dhaka > Mirpur,area,Pallabi,পল্লবী,,`;

function parseRows(text) {
    const t = text.trim();
    if (!t) return [];
    if (t.startsWith('[') || t.startsWith('{')) {
        const j = JSON.parse(t);
        return (Array.isArray(j) ? j : j.data || []).map((r) => ({ path: r.path || '', type: r.type || 'area', name: r.name || '', bn: r.bn || r.bn_name || r.name_bn || '', aliases: Array.isArray(r.aliases) ? r.aliases : splitList(r.aliases), code: r.code || '' }));
    }
    const [head, ...lines] = t.split(/\r?\n/).filter((l) => l.trim());
    const cols = head.split(',').map((c) => c.trim().toLowerCase());
    return lines.map((l) => {
        const v = l.split(',');
        const get = (k) => (v[cols.indexOf(k)] || '').trim();
        return { path: get('path'), type: get('type') || 'area', name: get('name'), bn: get('bn') || get('bn_name'), aliases: splitList(get('aliases')), code: get('code') };
    });
}

function ImportTab() {
    const { adm_locations, adm_importLocations, adm_locImports = [] } = useStore();
    const [text, setText] = useState('');
    const [file, setFile] = useState('');
    const preview = useMemo(() => {
        let rows = [];
        try {
            rows = parseRows(text);
        } catch {
            return { rows: [], err: 'ফাইল পড়া গেল না — CSV বা JSON দিন' };
        }
        const flat = flatLocations(adm_locations);
        const pathOf = (r) => r.trail.map((n) => n.name).join(' > ');
        const seen = []; // rows of this file, by their own path
        return {
            rows: rows.map((r, i) => {
                const parentPath = r.path.split('>').map((x) => x.trim()).filter(Boolean).join(' > ');
                const parent = flat.find((x) => normalize(pathOf(x)) === normalize(parentPath));
                const parentRef = parent ? null : seen.findIndex((x) => x && normalize(x) === normalize(parentPath));
                const own = `${parentPath} > ${r.name}`;
                const exists = parent && (parent.node.children || []).some((c) => normalize(c.name) === normalize(r.name));
                const status = !r.name ? 'error' : exists ? 'exists' : !parent && parentPath && parentRef < 0 ? 'noParent' : !TYPE_BN[r.type] ? 'error' : 'new';
                seen[i] = status === 'new' ? own : null;
                return { ...r, parentId: parent?.id || null, parentRef: parent ? null : parentRef >= 0 ? parentRef : null, status };
            }),
        };
    }, [text, adm_locations]);
    const fresh = preview.rows.filter((r) => r.status === 'new');
    const onFile = async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        setFile(f.name);
        setText(await f.text());
    };
    const go = () => {
        // keep parentRef pointing inside the rows actually sent
        const keep = preview.rows.map((r, i) => (r.status === 'new' ? i : -1)).filter((i) => i >= 0);
        const rows = keep.map((i) => {
            const r = preview.rows[i];
            return { parentId: r.parentId, parentRef: r.parentRef != null ? keep.indexOf(r.parentRef) : null, type: r.type, name: r.name, names: namesFrom({ bn: r.bn }, r.aliases), code: r.code };
        });
        adm_importLocations(rows, file || 'paste');
        setText('');
        setFile('');
    };
    const ST = { new: ['নতুন', 'green'], exists: ['আগে থেকেই আছে — বাদ', 'slate'], noParent: ['ওপরের জায়গা পাওয়া যায়নি', 'red'], error: ['ভুল লাইন', 'red'] };
    return (
        <div className="space-y-3">
            <Note>সরকারি তালিকা (BBS — জেলা, উপজেলা, ইউনিয়ন, কোডসহ) বা নিজের তালিকা একবারে বসান। আগে দেখে নিন কী নতুন, কী আগে থেকেই আছে — একই জায়গা দুইবার বসবে না।</Note>
            <Card className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-medium ring-1 ring-line hover:bg-slate-50">
                        <Upload className="h-4 w-4" /> ফাইল বাছুন (.csv / .json)
                        <input type="file" accept=".csv,.json,text/csv,application/json" className="sr-only" onChange={onFile} />
                    </label>
                    <Button variant="ghost" onClick={() => (setText(SAMPLE), setFile('নমুনা.csv'))}><FileText className="h-4 w-4" /> নমুনা দেখুন</Button>
                    {file && <span className="text-xs text-muted">{file}</span>}
                </div>
                <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={'অথবা এখানে পেস্ট করুন — কলাম: path,type,name,bn,aliases,code'} className="min-h-32 w-full rounded-xl border border-line bg-white p-3 font-mono text-xs outline-none focus:border-brand-500" />
                <p className="text-xs text-muted">path = ওপরের জায়গাগুলোর মূল নাম "&gt;" দিয়ে (বিভাগ &gt; জেলা &gt; উপজেলা)। type = district / upazila / union / area। aliases = | দিয়ে।</p>
                {preview.err && <p className="text-sm text-rose-600">{preview.err}</p>}
            </Card>
            {preview.rows.length > 0 && (
                <Card className="p-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
                        <span className="text-sm">
                            মোট {fmtNum(preview.rows.length)} · <b className="text-emerald-700">নতুন {fmtNum(fresh.length)}</b> · বাদ {fmtNum(preview.rows.length - fresh.length)}
                        </span>
                        <Button disabled={!fresh.length} onClick={go}><Check className="h-4 w-4" /> {fmtNum(fresh.length)}টা বসান</Button>
                    </div>
                    <ul className="divide-y divide-line">
                        {preview.rows.map((r, i) => (
                            <li key={i} className="flex items-center gap-2 px-4 py-2 text-sm">
                                <span className="min-w-0 flex-1">
                                    <span className="font-medium">{r.bn || r.name}</span> <span className="text-xs text-muted">{r.name !== r.bn && r.bn ? r.name : ''} · {TYPE_BN[r.type] || r.type}</span>
                                    <span className="block truncate text-xs text-muted">{r.path}{r.aliases.length ? ` · অন্য বানান: ${r.aliases.join(', ')}` : ''}</span>
                                </span>
                                <Badge tone={ST[r.status][1]}>{ST[r.status][0]}</Badge>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
            {adm_locImports.length > 0 && (
                <Card className="divide-y divide-line">
                    {adm_locImports.map((x) => (
                        <div key={x.id} className="flex items-center justify-between px-4 py-2 text-sm">
                            <span>{x.file}</span>
                            <span className="text-muted">{fmtNum(x.added)}টা বসেছে</span>
                        </div>
                    ))}
                </Card>
            )}
        </div>
    );
}

/** Does this node or any child match the search text (any language / spelling)? */
const selfMatch = (n, q) => normalize([n.name, ...(n.names || []).map((x) => x.name)].join(' ')).includes(q);
const matches = (n, q) => !q || selfMatch(n, q) || (n.children || []).some((c) => matches(c, q));
const allIds = (nodes) => nodes.flatMap((n) => (n.children?.length ? [n.id, ...allIds(n.children)] : []));
const countAreas = (n) => (n.type === 'area' ? 1 : (n.children || []).reduce((a, c) => a + countAreas(c), 0));

/** Tree row: tap the arrow / row to open, the name to edit, "+" adds the next level. Bangla name first. */
function Node({ node, depth, onAdd, onEdit, openIds, toggle, q }) {
    // the place itself matches → everything inside shows; otherwise only the branch that leads to a match
    const inner = q && selfMatch(node, q) ? '' : q;
    const kids = (node.children || []).filter((c) => c.review !== 'merged' && matches(c, inner));
    const open = q ? true : openIds.has(node.id);
    const leaf = !(node.children || []).length;
    const areaCount = node.type === 'area' ? 0 : countAreas(node);
    const bn = nameOf(node, 'bn');
    const next = NEXT[node.type] || [];
    return (
        <li role="treeitem" aria-expanded={leaf ? undefined : open} aria-level={depth + 1}>
            <div className="flex items-center gap-1" style={{ paddingLeft: depth * 18 }}>
                <button type="button" onClick={() => !leaf && toggle(node.id)} aria-label={leaf ? undefined : open ? 'বন্ধ' : 'খুলুন'} className={cx('grid h-11 w-8 shrink-0 place-items-center rounded-lg', !leaf && 'hover:bg-slate-50')}>
                    {node.type === 'area' ? <MapPin className="h-4 w-4 text-slate-400" /> : <ChevronRight className={cx('h-4 w-4 text-slate-400 transition', open && 'rotate-90', leaf && 'opacity-30')} />}
                </button>
                <button type="button" onClick={() => onEdit(node.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-1 text-left hover:bg-slate-50" title="নাম / বানান বদলান">
                    <span className={cx('truncate', depth === 0 ? 'font-semibold' : 'font-medium')}>{bn}</span>
                    {bn !== node.name && <span className="hidden truncate text-xs text-muted sm:inline">{node.name}</span>}
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{TYPE_BN[node.type]?.split(' / ')[0]}</span>
                    {node.review === 'pending' && <Badge tone="amber">নতুন</Badge>}
                    {aliasesOf(node).length > 0 && <span className="hidden shrink-0 text-[11px] text-muted md:inline">+{fmtNum(aliasesOf(node).length)} বানান</span>}
                    {areaCount > 0 && <span className="ml-auto shrink-0 text-xs tabular-nums text-muted">{fmtNum(areaCount)} এলাকা</span>}
                    <Pencil className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                </button>
                {next.length > 0 && (
                    <Button variant="ghost" size="icon" onClick={(e) => { if (!open) toggle(node.id); onAdd(node.id, next, e.currentTarget); }} aria-label={`${bn}-এ ${next.map((t) => TYPE_BN[t]).join(' বা ')} যোগ করুন`} title="যোগ করুন">
                        <Plus className="h-4 w-4" />
                    </Button>
                )}
            </div>
            {open && kids.length > 0 && (
                <ul role="group">
                    {kids.map((c) => <Node key={c.id} node={c} depth={depth + 1} onAdd={onAdd} onEdit={onEdit} openIds={openIds} toggle={toggle} q={inner} />)}
                </ul>
            )}
        </li>
    );
}

function LocationTree({ nodes, onAdd, onEdit }) {
    const [q, setQ] = useState('');
    const [openIds, setOpenIds] = useState(() => new Set(nodes.map((n) => n.id)));
    const ids = allIds(nodes);
    const allOpen = ids.length > 0 && ids.every((id) => openIds.has(id));
    const toggle = (id) => setOpenIds((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const needle = normalize(q.trim());
    const shown = nodes.filter((n) => matches(n, needle));
    const country = COUNTRIES[0];
    return (
        <Card className="p-2 sm:p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
                <span className="text-xs text-muted">{nameOf(country)} · ধাপ: {country.levels.map((l) => l.bn).join(' → ')}</span>
            </div>
            <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
                <Input className="min-w-[12rem] flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="যেকোনো ভাষা বা বানানে খুঁজুন — মিরপুর, Pallobi…" aria-label="এলাকা খুঁজুন" />
                <Button variant="link" onClick={() => setOpenIds(allOpen ? new Set() : new Set(ids))}>{allOpen ? 'সব বন্ধ করুন' : 'সব খুলুন'}</Button>
            </div>
            {shown.length === 0 ? (
                <EmptyState compact tone="slate" icon={MapPin} title="এই নামে কোনো এলাকা নেই" text="বানান বদলে খুঁজুন, অথবা ঠিক জায়গায় “+” চেপে যোগ করুন।" />
            ) : (
                <ul role="tree" aria-label="এলাকার গাছ">
                    {shown.map((n) => <Node key={n.id} node={n} depth={0} onAdd={onAdd} onEdit={onEdit} openIds={openIds} toggle={toggle} q={needle} />)}
                </ul>
            )}
            <Button variant="ghost" className="mt-1 w-full justify-start" onClick={(e) => onAdd(null, ['division'], e.currentTarget)}>
                <Plus className="h-4 w-4" /> বিভাগ যোগ করুন
            </Button>
        </Card>
    );
}
