// Import & Opening Stock — the shop's own Excel / CSV (read for real: lib/sheet.js), checked row by row, or opening
// stock by hand. Each row becomes a batch with a movement of type 'Opening'. A medicine the shop does not have yet is
// taken from the Global Medicine Master, or added as new (Admin review) — a first-day shop starts with an empty list.
// Column / date / unit rules: lib/stockImport.js · backend: docs/backend/changes-2026-11-15.md §14.

import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, Download, ChevronLeft, PackagePlus, History } from 'lucide-react';
import { useStore } from '../../mock/store';
import { Badge, Button, Card, ChipTabs, EmptyState, Field, Input, LinkButton, PageHeader, Select, StatusBadge, StickyBar } from '../../ui/kit';
import { taka, daysFromNow, daysUntil, fmtDate, fmtNum, fmtQty, unitBase, unitName, cx } from '../../lib/format';
import { readSheet, downloadCsv } from '../../lib/sheet';
import { TEMPLATE, rowsFromSheet, parseUnit, packFor, guessForm, matchMedicine } from '../../lib/stockImport';

// "নমুনা ফাইল" — the mistakes shops really make: an unknown name, a master medicine, a missing price, month-only dates.
const SAMPLE = [
    ['ওষুধ', 'ব্যাচ', 'মেয়াদ', 'পরিমাণ', 'ইউনিট', 'কেনা দাম', 'বিক্রির দাম'],
    ['Napa 500', 'NP2501', '31/12/2027', '5', 'বক্স', '102', '120'],
    ['Seclo 20 cap', 'SC2502', '06/2027', '20', 'পাতা', '49', '60'],
    ['Ace 500', '', '09/27', '10', 'স্ট্রিপ', '10', '12'],
    ['Fexo 120', 'FX2503', '', '2', 'বক্স', '365', ''],
    ['Napa 500', 'NP2501', '31/12/2027', '5', 'বক্স', '102', '120'],
    ['Ceevit 250', 'CV2503', 'Mar-2027', '4', 'বক্স', '168', ''],
    ['Tofen 1 mg', 'TF0925', '30/11/2027', '6', 'স্ট্রিপ', '28', '35'],
    ['Comet 500', 'CM2505', '12/2027', '2', 'বক্স', '', ''],
];

const perOf = (pack, unit) => pack.find((p) => p.unit === unit)?.base || 0;

function validate(rows, medicines, globals) {
    const seen = new Set();
    return rows.map((r) => {
        const hit = r.medicineId
            ? { med: medicines.find((m) => m.id === r.medicineId) }
            : r.globalId
              ? { global: globals.find((g) => g.id === r.globalId) }
              : r.asNew
                ? null
                : matchMedicine(r.name, r.strength, medicines, globals);
        const med = hit?.med || null;
        const global = hit?.global || null;
        const source = med ? 'shop' : global ? 'master' : r.asNew ? 'new' : null;
        const pack = med?.pack || global?.pack || packFor(global?.form || guessForm(r.name)); // the master's real box size
        const unit = r.unit || parseUnit(r.unitRaw, pack);
        const errors = [];
        if (!source) errors.push('unknown');
        if (!r.expiry) errors.push('expiry');
        else if (daysUntil(r.expiry) < 0) errors.push('expired');
        if (!(r.qty > 0)) errors.push('qty');
        if (!(parseFloat(r.cost) > 0)) errors.push('cost');
        if (!unit) errors.push('unit');
        if (source === 'new' && !(parseFloat(r.mrp) > 0)) errors.push('mrp'); // a new medicine needs its selling price
        // price sense check (per piece): buying above the selling price = a wrong unit or box size, almost always
        const per = unit ? perOf(pack, unit) : 0;
        const mrpBase = med?.mrp || (parseFloat(r.mrp) > 0 && per ? parseFloat(r.mrp) / per : 0) || global?.mrp || 0;
        const costBase = per && parseFloat(r.cost) > 0 ? parseFloat(r.cost) / per : 0;
        if (mrpBase && costBase > mrpBase * 1.001) errors.push('loss');
        const warns = mrpBase && costBase && costBase < mrpBase * 0.3 ? ['cheap'] : [];
        const k = `${med?.id || global?.id || r.name.toLowerCase()}-${r.batch}`;
        const duplicate = seen.has(k);
        if (!r.skip) seen.add(k);
        if (duplicate) errors.push('duplicate');
        return { ...r, med, global, source, pack, unit, brand: med?.brand || global?.brand || r.name, errors, warns, mrpBase, costBase, ok: errors.length === 0 && !r.skip };
    });
}

const ERR = { unknown: 'লিস্টে পাওয়া যায়নি', expiry: 'মেয়াদ নেই / পড়া যায়নি', expired: 'মেয়াদ শেষ', qty: 'পরিমাণ নেই', cost: 'কেনা দাম নেই', unit: 'ইউনিট মেলেনি', mrp: 'বিক্রির দাম নেই', duplicate: 'একই সারি দুবার', loss: 'কেনা দাম বিক্রির দামের বেশি' };
const WARN = { cheap: 'কেনা দাম খুব কম — ইউনিট ঠিক আছে?' };
const SOURCE = { master: { label: 'সবার লিস্ট থেকে নতুন', tone: 'blue' }, new: { label: 'নতুন — অ্যাডমিন দেখবেন', tone: 'violet' } };

export default function ImportData() {
    const { medicines, sales_imports = [], importOpeningStock, notify, L, lang, adm_globalMedicines = [] } = useStore();
    // most small shops write by hand; Excel only when they already keep one (owner 2026-11-25 full-day walk)
    const [tab, setTab] = useState('manual');
    const [step, setStep] = useState(1);
    const [file, setFile] = useState(null);
    const [rows, setRows] = useState([]);
    const [missing, setMissing] = useState([]);
    const [reading, setReading] = useState(false);
    const [result, setResult] = useState(null);
    const fileRef = useRef(null);
    // master medicines the shop does not have yet — offered when a row did not match
    const globals = useMemo(
        () => adm_globalMedicines.filter((g) => !medicines.some((m) => m.globalId === g.id || m.brand.toLowerCase() === g.brand.toLowerCase())),
        [adm_globalMedicines, medicines],
    );

    const checked = useMemo(() => validate(rows, medicines, globals), [rows, medicines, globals]);
    const good = checked.filter((r) => r.ok);
    const bad = checked.filter((r) => !r.ok && !r.skip);
    const value = good.reduce((a, r) => a + r.qty * parseFloat(r.cost), 0);
    const fresh = new Set(good.filter((r) => r.source !== 'shop').map((r) => r.global?.id || r.name.toLowerCase())).size;

    const takeTable = (name, table) => {
        const { rows: parsed, missing: miss } = rowsFromSheet(table);
        if (miss.includes('name')) {
            notify(L('ওষুধের নামের কলাম পাওয়া যায়নি — প্রথম সারিতে "ওষুধ" বা "Medicine" লিখুন (খালি ফাইলটা দেখুন)', 'No medicine-name column — put "Medicine" in the first row (see the template)'), 'error');
            return;
        }
        if (!parsed.length) return notify(L('ফাইলে কোনো ওষুধের সারি নেই', 'No medicine rows in the file'), 'error');
        setFile(name);
        setMissing(miss);
        setRows(parsed.map((r) => ({ ...r, skip: false })));
        setStep(2);
    };
    const load = async (f) => {
        setReading(true);
        try {
            takeTable(f.name, await readSheet(f));
        } catch (e) {
            notify(e.message || L('ফাইলটা পড়া গেল না', 'Could not read the file'), 'error');
        } finally {
            setReading(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };
    const patch = (i, p) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));

    const confirm = () => {
        const made = new Map(); // one new medicine per master id / name, shared by its rows
        const stamp = new Date().toISOString().slice(2, 7).replace('-', ''); // 2611
        const out = good.map((r) => {
            const per = perOf(r.pack, r.unit);
            const base = { batch: r.batch || `OPEN-${stamp}`, expiry: r.expiry, baseQty: r.qty * per, costPerBase: Math.round((parseFloat(r.cost) / per) * 10000) / 10000 };
            if (r.source === 'shop') return { ...base, medicineId: r.med.id };
            const k = r.global?.id || r.name.toLowerCase();
            if (!made.has(k)) {
                const g = r.global;
                const mrp = parseFloat(r.mrp) > 0 ? Math.round((parseFloat(r.mrp) / per) * 100) / 100 : g?.mrp;
                const common = { category: 'General', pack: r.pack, sell: r.pack.map((x) => x.unit), mrp, cost: base.costPerBase, maxDisc: 5, rack: 'NEW', reorder: 100, rx: false };
                made.set(
                    k,
                    g
                        ? { ...common, brand: g.brand, nameBn: g.nameBn, aliases: g.aliases, generic: g.generic, genericBn: g.genericBn, strength: g.strength, form: g.form, company: g.company, globalId: g.id }
                        : { ...common, brand: r.name, generic: r.generic || '', strength: r.strength || '', form: guessForm(r.name), company: r.company || '' },
                );
            }
            return { ...base, newMed: made.get(k), submit: r.source === 'new' };
        });
        const id = importOpeningStock(out, 'excel', { file });
        setResult({ id, count: out.length, value, fresh: made.size });
        setStep(4);
    };

    /* manual */
    // a new shop's own list is empty → search the shop's list AND the master list ("সবার লিস্ট"); batch is optional
    // (shelf counting: nobody copies batch numbers — "OPEN-yymm" is used), expiry and cost stay required
    const [mq, setMq] = useState('');
    const [justAdded, setJustAdded] = useState([]); // what was saved in this sitting — the form clears, the list shows it went in
    const [mf, setMf] = useState({ pick: null, batch: '', expiry: daysFromNow(365), unit: '', qty: '', cost: '' });
    const mMed = mf.pick?.med || mf.pick?.global || null;
    const mUnit = mf.unit || mMed?.pack?.[0]?.unit;
    const mQty = parseFloat(mf.qty) || 0;
    const mCost = parseFloat(mf.cost) || 0;
    const mBase = mMed ? mQty * unitBase(mMed, mUnit) : 0;
    const mValid = mMed && mf.expiry && daysUntil(mf.expiry) >= 0 && mQty > 0 && mCost > 0;
    const mHits = useMemo(() => {
        const q = mq.trim().toLowerCase();
        if (q.length < 2) return [];
        const hit = (x) => [x.brand, x.nameBn, x.generic, ...(x.aliases || [])].some((v) => String(v || '').toLowerCase().includes(q));
        return [...medicines.filter(hit).map((med) => ({ med })), ...globals.filter(hit).map((global) => ({ global }))].slice(0, 8);
    }, [mq, medicines, globals]);

    const saveManual = () => {
        const per = unitBase(mMed, mUnit);
        const stamp = new Date().toISOString().slice(2, 7).replace('-', '');
        const base = { batch: mf.batch.trim().toUpperCase() || `OPEN-${stamp}`, expiry: mf.expiry, baseQty: mBase, costPerBase: Math.round((mCost / per) * 10000) / 10000 };
        const g = mf.pick.global;
        const row = g
            ? { ...base, newMed: { category: g.category || 'General', pack: g.pack, sell: g.pack.map((x) => x.unit), mrp: g.mrp, cost: base.costPerBase, maxDisc: 5, rack: 'NEW', reorder: 100, rx: !!g.rx, brand: g.brand, nameBn: g.nameBn, aliases: g.aliases, generic: g.generic, genericBn: g.genericBn, strength: g.strength, form: g.form, company: g.company, globalId: g.id }, submit: false }
            : { ...base, medicineId: mMed.id };
        importOpeningStock([row], 'manual');
        setJustAdded((a) => [{ k: Date.now(), text: `${mMed.brand} — ${fmtQty(mQty, mUnit)}`, value: mQty * mCost }, ...a]);
        setMf({ ...mf, pick: null, batch: '', qty: '', cost: '', unit: '' });
        setMq('');
    };

    return (
        <div className="mx-auto max-w-5xl">
            <PageHeader title="ইমপোর্ট ও ওপেনিং স্টক" en="Import & opening stock" subtitle={L('পুরোনো খাতা বা এক্সেল থেকে শুরুর স্টক — প্রতিটি ব্যাচে কেনা দাম দিতেই হবে', 'Opening stock from Excel or by hand — cost is required')} />
            <ChipTabs
                value={tab}
                onChange={setTab}
                items={[
                    { value: 'excel', label: 'এক্সেল থেকে আনুন' },
                    { value: 'manual', label: 'হাতে লিখুন' },
                    { value: 'history', label: 'আগের যোগ', count: fmtNum(sales_imports.length) },
                ]}
            />

            {tab === 'excel' && (
                <>
                    <ol className="mb-3 flex gap-1.5 text-xs" aria-label="ধাপ">
                        {['আপলোড', 'যাচাই', 'নিশ্চিত', 'শেষ'].map((s, i) => (
                            <li key={s} aria-current={step === i + 1 ? 'step' : undefined} className={cx('flex-1 rounded-full px-2 py-1.5 text-center font-medium', step > i ? 'bg-brand-700 text-white' : 'bg-slate-100 text-slate-500')}>
                                {fmtNum(i + 1)}. {s}
                            </li>
                        ))}
                    </ol>

                    {step === 1 && (
                        <Card className="p-6 text-center">
                            <FileSpreadsheet className="mx-auto h-12 w-12 text-emerald-600" />
                            <div className="mt-3 font-semibold">{L('আপনার এক্সেল / CSV ফাইল দিন', 'Upload your Excel / CSV file')}</div>
                            <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                                {L('যে কলাম লাগে: ওষুধ, মেয়াদ, পরিমাণ, কেনা দাম। থাকলে ভালো: ব্যাচ, ইউনিট (বক্স/স্ট্রিপ/পিস), বিক্রির দাম। কলামের ক্রম যেকোনো, বাংলা বা ইংরেজি নাম চলবে।', 'Needed: medicine, expiry, qty, cost. Nice to have: batch, unit, selling price. Any order, Bangla or English headers.')}
                            </p>
                            <input ref={fileRef} type="file" accept=".xlsx,.csv,.xls" className="hidden" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
                            <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
                                <Button onClick={() => fileRef.current?.click()} disabled={reading}>
                                    <Upload className="h-4 w-4" /> {reading ? L('পড়া হচ্ছে…', 'Reading…') : L('ফাইল বাছাই', 'Choose file')}
                                </Button>
                                <Button variant="outline" onClick={() => downloadCsv('nkpharmix-shuru-stock.csv', TEMPLATE)}>
                                    <Download className="h-4 w-4" /> {L('খালি ফাইল নামান', 'Download template')}
                                </Button>
                                <Button variant="ghost" onClick={() => takeTable('নমুনা-ফাইল.xlsx', SAMPLE)}>
                                    {L('নমুনা দিয়ে দেখুন', 'Try a sample')}
                                </Button>
                            </div>
                            <p className="mx-auto mt-3 max-w-md text-xs text-muted">
                                {L('নতুন দোকানের লিস্ট খালি থাকে — ফাইলের ওষুধ "সবার লিস্ট" থেকে নিজে থেকে উঠে যাবে; না মিললে নতুন হিসেবে যোগ হবে, অ্যাডমিন দেখে নেবেন।', 'A new shop starts empty — medicines come from the master list; unknown ones are added as new for Admin review.')}
                            </p>
                        </Card>
                    )}

                    {step === 2 && (
                        <div className="space-y-3">
                            <Card className="flex flex-wrap items-center gap-2 p-3 text-sm">
                                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                                <b className="min-w-0 truncate">{file}</b> · {fmtNum(rows.length)} {L('সারি', 'rows')}
                                <Badge tone="green">{fmtNum(good.length)} {L('ঠিক', 'OK')}</Badge>
                                {bad.length > 0 && <Badge tone="red">{fmtNum(bad.length)} {L('ঠিক করতে হবে', 'to fix')}</Badge>}
                                {fresh > 0 && <Badge tone="blue">{fmtNum(fresh)} {L('নতুন ওষুধ', 'new medicines')}</Badge>}
                                {checked.some((r) => r.skip) && <Badge>{fmtNum(checked.filter((r) => r.skip).length)} {L('বাদ', 'skipped')}</Badge>}
                            </Card>
                            {missing.length > 0 && (
                                <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                    {L(`ফাইলে এই কলাম পাওয়া যায়নি: ${missing.map((k) => ({ qty: 'পরিমাণ', cost: 'কেনা দাম', expiry: 'মেয়াদ' })[k] || k).join(', ')} — নিচে প্রতিটা সারিতে লিখে দিন, অথবা ফাইলে কলাম যোগ করে আবার দিন।`, `Missing columns: ${missing.join(', ')} — fill them below or add them to the file.`)}
                                </p>
                            )}
                            {bad.length > 1 && (
                                <div className="flex justify-end">
                                    <LinkButton className="text-sm" onClick={() => setRows(rows.map((r, i) => (checked[i].ok || r.skip ? r : { ...r, skip: true })))}>
                                        {L(`ভুল ${fmtNum(bad.length)}টা সারি আপাতত বাদ দিন`, `Skip the ${bad.length} rows with problems`)}
                                    </LinkButton>
                                </div>
                            )}

                            <div className="space-y-2">
                                {checked.map((r, i) => (
                                    <Card key={i} className={cx('space-y-2 p-3 text-sm', r.skip ? 'opacity-50' : r.errors.length ? 'border-rose-300 bg-rose-50' : '')}>
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="font-medium">
                                                    <span className="text-muted">#{fmtNum(r.row)}</span> {r.brand}
                                                    {r.source === 'shop' && r.med.brand.toLowerCase() !== r.name.toLowerCase() && <span className="text-xs font-normal text-muted"> ← “{r.name}”</span>}
                                                </div>
                                                <div className="text-xs text-muted">
                                                    {r.batch || L('ব্যাচ নিজে বসবে', 'batch: auto')} · {r.qty > 0 && r.unit ? fmtQty(r.qty, r.unit) : `${r.qty > 0 ? fmtNum(r.qty) : '—'} ${r.unitRaw || ''}`} · {L('কেনা', 'cost')} {parseFloat(r.cost) > 0 ? taka(r.cost) : '—'}
                                                    {parseFloat(r.mrp) > 0 ? ` · ${L('বিক্রি', 'MRP')} ${taka(r.mrp)}` : ''} · {r.expiry ? fmtDate(r.expiry) : r.expiryRaw ? `“${r.expiryRaw}”` : L('মেয়াদ নেই', 'no expiry')}
                                                </div>
                                            </div>
                                            <Status r={r} />
                                        </div>
                                        {!r.skip && (
                                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                                                {r.errors.includes('unknown') && <MedPick r={r} medicines={medicines} globals={globals} onPick={(p) => patch(i, { medicineId: undefined, globalId: undefined, asNew: false, ...p })} />}
                                                {(r.errors.includes('expiry') || r.errors.includes('expired')) && (
                                                    <Input type="date" aria-label={L('মেয়াদ', 'Expiry')} value={r.expiry} onChange={(e) => patch(i, { expiry: e.target.value })} />
                                                )}
                                                {r.errors.includes('qty') && <Input inputMode="decimal" aria-label={L('পরিমাণ', 'Qty')} placeholder={L('পরিমাণ', 'Qty')} value={r.qty > 0 ? r.qty : ''} onChange={(e) => patch(i, { qty: Number(e.target.value) || 0 })} />}
                                                {r.errors.includes('loss') && (
                                                    <p className="text-xs text-rose-700 sm:col-span-2 lg:col-span-4">
                                                        {L(`প্রতি পিস কেনা ৳${fmtNum(Math.round(r.costBase * 100) / 100)}, বিক্রি ৳${fmtNum(Math.round(r.mrpBase * 100) / 100)} — ইউনিট (বক্সে কয়টা) বা দাম ঠিক করুন`, `Cost per piece above the selling price — check the unit or price`)}
                                                    </p>
                                                )}
                                                {(r.errors.includes('unit') || r.errors.includes('loss')) && (
                                                    <Select aria-label={L('ইউনিট', 'Unit')} value="" onChange={(e) => patch(i, { unit: e.target.value })}>
                                                        <option value="">{L(`“${r.unitRaw}” — কোন ইউনিট?`, `“${r.unitRaw}” — which unit?`)}</option>
                                                        {r.pack.map((p) => (
                                                            <option key={p.unit} value={p.unit}>
                                                                {unitName(p.unit, lang)}
                                                            </option>
                                                        ))}
                                                    </Select>
                                                )}
                                                {(r.errors.includes('cost') || r.errors.includes('loss')) && (
                                                    <Input inputMode="decimal" aria-label={L('কেনা দাম', 'Cost')} placeholder={L(`কেনা দাম / ${unitName(r.unit || 'Strip', lang)}`, `Cost / ${r.unit || 'unit'}`)} value={Number.isNaN(r.cost) ? '' : r.cost} onChange={(e) => patch(i, { cost: e.target.value })} />
                                                )}
                                                {r.errors.includes('mrp') && (
                                                    <Input inputMode="decimal" aria-label={L('বিক্রির দাম', 'Selling price')} placeholder={L(`বিক্রির দাম / ${unitName(r.unit || 'Strip', lang)}`, `MRP / ${r.unit || 'unit'}`)} value={Number.isNaN(r.mrp) ? '' : r.mrp} onChange={(e) => patch(i, { mrp: e.target.value })} />
                                                )}
                                            </div>
                                        )}
                                        <LinkButton className="text-sm" onClick={() => patch(i, { skip: !r.skip })}>
                                            {r.skip ? L('আবার রাখুন', 'Keep') : L('এই সারি বাদ দিন', 'Skip this row')}
                                        </LinkButton>
                                    </Card>
                                ))}
                            </div>

                            <StickyBar>
                                <Button variant="outline" onClick={() => setStep(1)} aria-label={L('আগের ধাপ', 'Back')}>
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                                <Button className="flex-1" disabled={!good.length || bad.length > 0} onClick={() => setStep(3)}>
                                    {bad.length ? L(`${fmtNum(bad.length)}টি সারি ঠিক করুন বা বাদ দিন`, `Fix or skip ${bad.length} rows`) : L(`পরের ধাপ — ${fmtNum(good.length)}টি সারি`, `Next — ${good.length} rows`)}
                                </Button>
                            </StickyBar>
                        </div>
                    )}

                    {step === 3 && (
                        <Card className="space-y-3 p-4 text-sm">
                            <div className="font-semibold">{L('নিশ্চিত করুন', 'Confirm')}</div>
                            <ul className="divide-y divide-line">
                                {good.map((r, i) => (
                                    <li key={i} className="flex flex-wrap justify-between gap-2 py-2">
                                        <span className="min-w-0">
                                            {r.brand} · {r.batch || L('ব্যাচ নিজে', 'auto batch')} · {fmtDate(r.expiry)}
                                            {SOURCE[r.source] && (
                                                <Badge tone={SOURCE[r.source].tone} className="ml-1">
                                                    {SOURCE[r.source].label}
                                                </Badge>
                                            )}
                                        </span>
                                        <span className="tabular-nums">
                                            {fmtQty(r.qty, r.unit)} · {taka(r.qty * r.cost)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            <div className="flex justify-between rounded-xl bg-slate-50 p-3">
                                <span>{L('মোট স্টকের দাম (কেনা দামে)', 'Stock value (at cost)')}</span>
                                <b className="tabular-nums">{taka(value)}</b>
                            </div>
                            <p className="text-xs text-muted">
                                {L('প্রতিটি সারি একটি নতুন ব্যাচ হবে, স্টকের হিসাবে “শুরুর স্টক” নামে দেখাবে।', 'Each row becomes a batch, shown as “Opening” in stock history.')}
                                {fresh > 0 && L(` ${fmtNum(fresh)}টা নতুন ওষুধ আপনার লিস্টে উঠবে (তাক "NEW" — পরে বদলাবেন)।`, ` ${fresh} new medicines join your list (rack "NEW").`)}
                            </p>
                            <div className="flex gap-2">
                                <Button variant="outline" onClick={() => setStep(2)} aria-label={L('আগের ধাপ', 'Back')}>
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                                <Button className="flex-1" size="lg" onClick={confirm}>
                                    <CheckCircle2 className="h-4 w-4" /> {L('স্টকে যোগ করুন', 'Add to stock')}
                                </Button>
                            </div>
                        </Card>
                    )}

                    {step === 4 && result && (
                        <Card className="p-6 text-center">
                            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                            <div className="mt-3 text-lg font-semibold">{L(`${fmtNum(result.count)}টি ব্যাচ যোগ হয়েছে`, `${result.count} batches added`)}</div>
                            <p className="text-sm text-muted">
                                {result.id} · {L('দাম', 'value')} {taka(result.value)}
                                {result.fresh > 0 && L(` · ${fmtNum(result.fresh)}টা নতুন ওষুধ`, ` · ${result.fresh} new medicines`)}
                            </p>
                            <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
                                <Link to="/pharmacy/stock" className="inline-flex h-11 items-center justify-center rounded-xl bg-brand-700 px-4 font-medium text-white">
                                    {L('স্টক দেখুন', 'View stock')}
                                </Link>
                                <Link to="/pharmacy/pos" className="inline-flex h-11 items-center justify-center rounded-xl px-4 font-medium ring-1 ring-line">
                                    {L('বিক্রি শুরু করুন', 'Start selling')}
                                </Link>
                                <Button variant="outline" onClick={() => (setStep(1), setRows([]), setFile(null))}>
                                    {L('আরেকটি ফাইল', 'Another file')}
                                </Button>
                            </div>
                        </Card>
                    )}
                </>
            )}

            {tab === 'manual' && (
                <Card className="max-w-xl space-y-3 p-4">
                    <Field label="ওষুধ">
                        {mMed ? (
                            <div className="flex min-h-11 items-center gap-2 rounded-xl bg-slate-50 px-3 ring-1 ring-line">
                                <span className="min-w-0 flex-1 truncate font-medium">
                                    {mMed.brand} <span className="text-xs font-normal text-muted">· {mMed.company}</span>
                                </span>
                                {mf.pick.global && <Badge tone="blue">সবার লিস্ট থেকে</Badge>}
                                <button type="button" className="min-h-9 rounded-lg px-2 text-sm text-brand-700" onClick={() => setMf({ ...mf, pick: null, unit: '' })}>
                                    বদলান
                                </button>
                            </div>
                        ) : (
                            <>
                                <Input autoFocus value={mq} onChange={(e) => setMq(e.target.value)} placeholder="নাম লিখুন — যেমন napa, সেকলো" aria-label="ওষুধ খুঁজুন" />
                                {mHits.length > 0 && (
                                    <ul className="mt-1 divide-y divide-line rounded-xl border border-line">
                                        {mHits.map((h) => {
                                            const x = h.med || h.global;
                                            return (
                                                <li key={(h.med ? 's' : 'g') + x.id}>
                                                    <button type="button" className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-slate-50" onClick={() => setMf({ ...mf, pick: h, unit: '' })}>
                                                        <span className="min-w-0 flex-1 truncate">
                                                            {x.brand} <span className="text-xs text-muted">· {x.strength} · {x.company}</span>
                                                        </span>
                                                        {h.global && <span className="text-xs text-muted">সবার লিস্ট</span>}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                                {mq.trim().length >= 2 && !mHits.length && <p className="mt-1 text-xs text-muted">মেলেনি — এক্সেল ট্যাবে নতুন নাম দিলে অ্যাডমিন দেখে লিস্টে তুলবেন।</p>}
                            </>
                        )}
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="ব্যাচ নম্বর (ঐচ্ছিক)">
                            <Input value={mf.batch} onChange={(e) => setMf({ ...mf, batch: e.target.value.toUpperCase() })} placeholder="NP2501" />
                        </Field>
                        <Field label="মেয়াদ শেষ">
                            <Input type="date" value={mf.expiry} onChange={(e) => setMf({ ...mf, expiry: e.target.value })} />
                        </Field>
                        <Field label="ইউনিট">
                            <Select value={mUnit} onChange={(e) => setMf({ ...mf, unit: e.target.value })}>
                                {(mMed?.pack || []).map((p) => (
                                    <option key={p.unit} value={p.unit}>
                                        {unitName(p.unit, lang)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                        <Field label="পরিমাণ">
                            <Input inputMode="decimal" value={mf.qty} onChange={(e) => setMf({ ...mf, qty: e.target.value })} placeholder="0" />
                        </Field>
                        <Field label={mUnit ? `কেনা দাম / ${unitName(mUnit, lang)}` : 'কেনা দাম'} className="col-span-2" hint="শুরুর স্টকে কেনা দাম দিতেই হবে — লাভ ও স্টকের দামের হিসাবের জন্য">
                            <Input inputMode="decimal" value={mf.cost} onChange={(e) => setMf({ ...mf, cost: e.target.value })} placeholder="0" />
                        </Field>
                    </div>
                    {mMed && mQty > 0 && (
                        <p className="rounded-xl bg-slate-50 p-3 text-sm">
                            = {fmtQty(mBase, mMed.pack, { parts: 3 })} ({fmtQty(mBase, mMed.pack[mMed.pack.length - 1].unit)}) · দাম {taka(mQty * mCost)}
                        </p>
                    )}
                    {mf.expiry && daysUntil(mf.expiry) < 0 && (
                        <p className="flex items-center gap-1.5 text-sm text-rose-600">
                            <AlertTriangle className="h-4 w-4" /> মেয়াদ শেষ ব্যাচ বিক্রির স্টকে নেওয়া যাবে না
                        </p>
                    )}
                    <Button size="lg" className="w-full" disabled={!mValid} onClick={saveManual}>
                        <PackagePlus className="h-4 w-4" /> শুরুর স্টক সেভ
                    </Button>
                    {justAdded.length > 0 && (
                        <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
                            <div className="mb-1 font-medium">
                                এইমাত্র তোলা — {fmtNum(justAdded.length)}টা · {taka(justAdded.reduce((a, x) => a + x.value, 0))}
                            </div>
                            <ul className="space-y-0.5 text-xs">
                                {justAdded.slice(0, 8).map((x) => (
                                    <li key={x.k}>✓ {x.text}</li>
                                ))}
                            </ul>
                            <Link to="/pharmacy/pos" className="mt-2 inline-flex min-h-10 items-center text-sm font-medium text-brand-700">
                                বিক্রি শুরু করুন →
                            </Link>
                        </div>
                    )}
                </Card>
            )}

            {tab === 'history' && (
                <Card className="p-4">
                    {!sales_imports.length && (
                        <EmptyState icon={History} tone="slate" title="এখনো কোনো স্টক যোগ হয়নি" text="এক্সেল ফাইল থেকে বা হাতে লিখে শুরুর স্টক যোগ করলে এখানে দেখাবে।" actionLabel="এক্সেল থেকে আনুন" onAction={() => setTab('excel')} />
                    )}
                    <ul className="divide-y divide-line text-sm">
                        {sales_imports.map((h) => (
                            <li key={h.id} className="flex items-center justify-between gap-2 py-2.5">
                                <span className="min-w-0">
                                    <b>{h.id}</b> · {fmtDate(h.at)} · {fmtNum(h.rows)}টি ব্যাচ
                                    {h.newMeds ? ` · ${fmtNum(h.newMeds)}টা নতুন ওষুধ` : ''}
                                    {h.file && <span className="block truncate text-xs text-muted">{h.file}</span>}
                                </span>
                                <span className="flex items-center gap-2">
                                    <Badge>{h.source === 'excel' ? 'Excel' : 'হাতে'}</Badge>
                                    <span className="tabular-nums">{taka(h.value)}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </Card>
            )}
        </div>
    );
}

function Status({ r }) {
    if (r.skip) return <Badge>বাদ</Badge>;
    if (!r.errors.length)
        return r.warns?.length ? (
            <Badge tone="amber">{WARN[r.warns[0]]}</Badge>
        ) : (
            <StatusBadge status="ok" map={{ ok: { bn: 'ঠিক আছে', en: 'OK', tone: 'green' } }} />
        );
    return (
        <div className="flex flex-wrap gap-1">
            {r.errors.map((e) => (
                <Badge key={e} tone={e === 'duplicate' ? 'amber' : 'red'}>
                    {ERR[e]}
                </Badge>
            ))}
        </div>
    );
}

// Row that matched nothing: pick the shop's medicine, a master medicine (created on import), or "add as new".
function MedPick({ r, medicines, globals, onPick }) {
    const value = r.medicineId ? `m:${r.medicineId}` : r.globalId ? `g:${r.globalId}` : r.asNew ? 'new' : '';
    const pick = (v) => {
        if (v.startsWith('m:')) onPick({ medicineId: Number(v.slice(2)) });
        else if (v.startsWith('g:')) onPick({ globalId: v.slice(2) });
        else if (v === 'new') onPick({ asNew: true });
        else onPick({});
    };
    return (
        <Select className="text-sm" aria-label={`“${r.name}” — কোন ওষুধ?`} value={value} onChange={(e) => pick(e.target.value)}>
            <option value="">“{r.name}” — কোন ওষুধ?</option>
            <option value="new">+ নতুন ওষুধ হিসেবে যোগ করুন (অ্যাডমিন দেখবেন)</option>
            {medicines.length > 0 && (
                <optgroup label="আপনার লিস্ট">
                    {medicines.map((m) => (
                        <option key={m.id} value={`m:${m.id}`}>
                            {m.brand} {m.strength ? `· ${m.strength}` : ''}
                        </option>
                    ))}
                </optgroup>
            )}
            {globals.length > 0 && (
                <optgroup label="সবার লিস্ট">
                    {globals.map((g) => (
                        <option key={g.id} value={`g:${g.id}`}>
                            {g.brand} · {g.company}
                        </option>
                    ))}
                </optgroup>
            )}
        </Select>
    );
}
