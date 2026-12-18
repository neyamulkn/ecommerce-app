// Units & Packaging — global units, tenant custom units (Private/Pending/Mapped), templates, per-medicine versions.

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Send, Boxes, History, Info } from 'lucide-react';
import { useStore } from '../../mock/store';
import { globalUnits, packTemplates, buildPack } from '../../mock/slices/pharmacySales';
import { Badge, Button, Card, ChipTabs, Field, FormDrawer, FormPopover, Input, LinkButton, PageHeader, Select, SectionTitle, StatusBadge } from '../../ui/kit';
import { fmtDate, fmtNum, fmtQty, unitName, cx } from '../../lib/format';

/** "১ বক্স = ১০ স্ট্রিপ = ১০০ ট্যাবলেট" (follows lang). Same maths as conversionText. */
const conversionText = (pack) => (pack?.length ? pack.map((p, i) => fmtQty(i === 0 ? 1 : pack[0].base / p.base, p.unit)).join(' = ') : '');
const UNIT_STATUS = {
    private: { bn: 'শুধু আমার দোকানে', en: 'Private', tone: 'slate' },
    pending: { bn: 'যাচাই চলছে', en: 'Pending', tone: 'amber' },
    mapped: { bn: 'মিলানো হয়েছে', en: 'Mapped', tone: 'green' },
};

const levelsFromPack = (pack) => pack.map((p, i) => (i < pack.length - 1 ? { unit: p.unit, per: p.base / pack[i + 1].base } : { unit: p.unit }));

export default function Packaging({ embedded = false }) {
    const { sales_customUnits, sales_packVersions, medicines, stockOf, addCustomUnit, submitCustomUnit, addPackVersion, L, lang } = useStore();
    const un = (u) => unitName(u, lang);
    const [params] = useSearchParams();
    const [tab, setTab] = useState(params.get('med') ? 'medicine' : 'units');
    const [unitForm, setUnitForm] = useState(null);
    const [medId, setMedId] = useState(Number(params.get('med')) || medicines[0]?.id);
    const [verForm, setVerForm] = useState(null);

    const med = medicines.find((m) => m.id === medId);
    const versions = med ? sales_packVersions[med.id] || [{ v: 1, at: null, pack: med.pack, note: 'প্রথম ভার্সন' }] : [];
    return (
        <div className="mx-auto max-w-4xl">
            {!embedded && <PageHeader title="ইউনিট ও প্যাকেজিং" en="Units & Packaging" subtitle={L('ইউনিট, প্যাকেটের ছাঁচ ও প্রতিটি ওষুধের প্যাকেট', 'Units, templates and per-medicine pack versions')} />}
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'units', label: 'ইউনিট' },
                    { value: 'templates', label: 'প্যাকেটের ছাঁচ', count: fmtNum(packTemplates.length) },
                    { value: 'medicine', label: 'ওষুধের প্যাকেট' },
                ]}
            />

            {tab === 'units' && (
                <div className="space-y-4">
                    <Card className="p-4">
                        <SectionTitle>সবার জন্য ইউনিট (অ্যাডমিন ঠিক করে)</SectionTitle>
                        <div className="flex flex-wrap gap-2">
                            {globalUnits.map((u) => (
                                <Badge key={u} tone="brand" className="px-3 py-1 text-sm">
                                    {un(u)}
                                </Badge>
                            ))}
                        </div>
                    </Card>
                    <Card className="p-4">
                        <SectionTitle
                            action={
                                // 2 fields + a choice → FormPopover beside its button
                                <FormPopover
                                    title="নিজের ইউনিট"
                                    placement="bottom-end"
                                    onOpenChange={(o) => setUnitForm(o ? { name: '', bn: '', submit: true } : null)}
                                    saveDisabled={!unitForm?.name.trim() || globalUnits.concat(sales_customUnits.map((u) => u.name)).some((u) => u.toLowerCase() === unitForm?.name.trim().toLowerCase())}
                                    onSave={() => {
                                        addCustomUnit(unitForm.name.trim(), unitForm.bn.trim(), unitForm.submit);
                                        setUnitForm(null);
                                    }}
                                    trigger={({ ref, props }) => (
                                        <Button ref={ref} {...props} variant="outline">
                                            <Plus className="h-4 w-4" /> নিজের ইউনিট
                                        </Button>
                                    )}
                                >
                                    {unitForm && (
                                        <div className="space-y-3">
                                            <Field label="ইউনিটের নাম (ইংরেজিতে)" hint="আগে থেকে থাকা নাম দেওয়া যাবে না">
                                                <Input autoFocus value={unitForm.name} onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })} placeholder="Pouch" />
                                            </Field>
                                            <Field label="বাংলা নাম">
                                                <Input value={unitForm.bn} onChange={(e) => setUnitForm({ ...unitForm, bn: e.target.value })} placeholder="পাউচ" />
                                            </Field>
                                            <div className="grid grid-cols-2 gap-2">
                                                {[
                                                    { v: false, t: 'শুধু আমার দোকানে', s: 'অন্য কেউ দেখবে না' },
                                                    { v: true, t: 'অ্যাডমিনকে পাঠান', s: 'যাচাই হলে সবাই পাবে' },
                                                ].map((o) => (
                                                    <button
                                                        key={o.s}
                                                        type="button"
                                                        aria-pressed={unitForm.submit === o.v}
                                                        onClick={() => setUnitForm({ ...unitForm, submit: o.v })}
                                                        className={cx('rounded-xl p-3 text-left text-sm ring-1', unitForm.submit === o.v ? 'bg-ink text-white ring-ink' : 'ring-line')}
                                                    >
                                                        <div className="font-medium">{o.t}</div>
                                                        <div className="text-xs opacity-75">{o.s}</div>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </FormPopover>
                            }
                        >
                            আপনার নিজের ইউনিট
                        </SectionTitle>
                        <p className="mb-2 text-xs text-muted">শুধু আমার দোকানে = অন্য কেউ দেখবে না · যাচাই চলছে = অ্যাডমিন দেখছে · মিলানো হয়েছে = সবার ইউনিটের সাথে যুক্ত</p>
                        <ul className="divide-y divide-line">
                            {sales_customUnits.map((u) => (
                                // phone: the name keeps its room; badge + button drop to the next line instead of sitting on the name
                                <li key={u.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm [&>*:not(:first-child)]:shrink-0">
                                    <div className="min-w-[8rem] flex-1">
                                        <div className="font-medium">
                                            {u.name} <span className="text-muted">({u.bn})</span>
                                        </div>
                                        {u.mappedTo && <div className="text-xs text-muted">→ সবার ইউনিট: {un(u.mappedTo)}</div>}
                                    </div>
                                    <StatusBadge status={u.status} map={UNIT_STATUS} />
                                    {u.status === 'Private' && (
                                        <Button variant="outline" onClick={() => submitCustomUnit(u.id)}>
                                            <Send className="h-3.5 w-3.5" /> অ্যাডমিনকে পাঠান
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </Card>
                </div>
            )}

            {tab === 'templates' && (
                <div className="grid gap-2 sm:grid-cols-2">
                    {packTemplates.map((t) => {
                        const p = buildPack(t.levels);
                        return (
                            <Card key={t.id} className="p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="font-semibold">{t.name}</div>
                                    <Boxes className="h-4 w-4 text-slate-400" />
                                </div>
                                <div className="mt-1 text-sm text-muted">{conversionText(p)}</div>
                                <div className="mt-2 flex flex-wrap gap-1">
                                    {t.levels.map((l) => (
                                        <Badge key={l.unit}>{un(l.unit)}</Badge>
                                    ))}
                                </div>
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted">
                                    <span>{fmtNum(medicines.filter((m) => conversionText(m.pack) === conversionText(p)).length)}টি ওষুধ ব্যবহার করছে</span>
                                    <LinkButton to="/pharmacy/medicines?add=1" arrow className="text-sm">
                                        এই ছাঁচে নতুন ওষুধ
                                    </LinkButton>
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {tab === 'medicine' && med && (
                <div className="space-y-4">
                    <Field label="ওষুধ">
                        <Select value={medId} onChange={(e) => setMedId(Number(e.target.value))}>
                            {medicines.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.brand} — {m.company}
                                </option>
                            ))}
                        </Select>
                    </Field>
                    <Card className="p-4">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <div className="font-semibold">{med.brand}</div>
                                <div className="text-sm text-muted">{conversionText(med.pack)}</div>
                                <div className="mt-1 text-xs text-muted">স্টক: {fmtQty(stockOf(med.id), med.pack)}</div>
                            </div>
                            <Badge tone="brand">সংস্করণ {fmtNum(versions[versions.length - 1].v)} (চলতি)</Badge>
                        </div>
                        <table className="mt-3 w-full text-sm">
                            <thead className="text-xs text-muted">
                                <tr>
                                    <th className="text-left font-normal">ইউনিট</th>
                                    <th className="text-left font-normal">= ছোট ইউনিট</th>
                                    <th className="text-right font-normal">বিক্রি</th>
                                </tr>
                            </thead>
                            <tbody>
                                {med.pack.map((p) => (
                                    <tr key={p.unit} className="border-t border-line">
                                        <td className="py-2 font-medium">{un(p.unit)}</td>
                                        <td>{fmtQty(p.base, med.pack[med.pack.length - 1].unit)}</td>
                                        <td className="text-right">{med.sell.includes(p.unit) ? '✓' : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            প্যাকেট বদলালে নতুন সংস্করণ হয়, পুরোনো হিসাব বদলাবে না। স্টক সবচেয়ে ছোট ইউনিটে থাকে, তাই আগের বিক্রি/কেনা ঠিক থাকে।
                        </div>
                        <Button className="mt-3 w-full" variant="soft" onClick={() => setVerForm({ levels: levelsFromPack(med.pack), note: '' })}>
                            <Plus className="h-4 w-4" /> নতুন প্যাকেট সংস্করণ
                        </Button>
                    </Card>
                    <Card className="p-4">
                        <SectionTitle>
                            <span className="flex items-center gap-1.5">
                                <History className="h-4 w-4" /> আগের সংস্করণগুলো
                            </span>
                        </SectionTitle>
                        <ul className="divide-y divide-line text-sm">
                            {[...versions].reverse().map((v) => (
                                <li key={v.v} className="py-2">
                                    <div className="flex justify-between">
                                        <b>সংস্করণ {fmtNum(v.v)}</b>
                                        <span className="text-xs text-muted">{v.at ? fmtDate(v.at) : 'শুরু থেকে'}</span>
                                    </div>
                                    <div className="text-xs text-muted">
                                        {conversionText(v.pack)} · {v.note}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </Card>
                </div>
            )}

            {/* short form → FormDrawer (Enter saves, unsaved note asks first) */}
            <FormDrawer
                open={!!verForm}
                onClose={() => setVerForm(null)}
                title={`নতুন সংস্করণ — ${med?.brand || ''}`}
                saveText="নতুন সংস্করণ সেভ"
                dirty={!!verForm?.note.trim()}
                saveDisabled={!verForm?.note.trim() || verForm?.levels.slice(0, -1).some((l) => !(l.per > 0))}
                onSave={() => addPackVersion(med.id, buildPack(verForm.levels), verForm.note.trim())}
            >
                {verForm && (
                    <div className="space-y-3 text-sm">
                        {verForm.levels.map((l, i) => (
                            <div key={l.unit} className="flex items-center gap-2">
                                <span className="w-20 font-medium">{un(l.unit)}</span>
                                {i < verForm.levels.length - 1 ? (
                                    <>
                                        <span className="text-muted">এ</span>
                                        <Input
                                            inputMode="numeric"
                                            className="w-20 text-center"
                                            value={l.per || ''}
                                            onChange={(e) => setVerForm({ ...verForm, levels: verForm.levels.map((x, j) => (j === i ? { ...x, per: parseInt(e.target.value.replace(/\D/g, '') || '0', 10) } : x)) })}
                                        />
                                        <span className="text-muted">{un(verForm.levels[i + 1].unit)}</span>
                                    </>
                                ) : (
                                    <span className="text-muted">সবচেয়ে ছোট ইউনিট</span>
                                )}
                            </div>
                        ))}
                        <p className="rounded-xl bg-slate-50 p-2 text-xs">নতুন: {conversionText(buildPack(verForm.levels))}</p>
                        <Field label="কারণ / নোট *">
                            <Input value={verForm.note} onChange={(e) => setVerForm({ ...verForm, note: e.target.value })} placeholder="যেমন: কোম্পানি এখন 10×6 প্যাক দিচ্ছে" />
                        </Field>
                    </div>
                )}
            </FormDrawer>
        </div>
    );
}
