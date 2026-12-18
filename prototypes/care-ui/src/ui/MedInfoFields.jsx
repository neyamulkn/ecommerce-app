// "ওষুধ জানুন" fields — the same form for Admin (Medicine Master → details, saved per generic for every brand of it)
// and the pharmacy (Add medicine → optional section, sent with the medicine to Admin for review).
// Lists are typed one point per line. Read back by lib/medInfo.js for every portal.

import { Field, Input } from './kit';
import { cx, lx } from '../lib/format';

/** key, label, hint, list (one per line) */
export const MED_INFO_FIELDS = [
    { key: 'group', get label() { return lx('কোন ধরনের ওষুধ', 'Medicine type'); }, get hint() { return lx('যেমন: জ্বর ও ব্যথা কমানোর ওষুধ · অ্যান্টিবায়োটিক · গ্যাস্ট্রিকের ওষুধ (PPI)', 'e.g. fever and pain relief · antibiotic · gastric medicine (PPI)'); } },
    { key: 'use', get label() { return lx('কেন খাবে / কী কাজে লাগে', 'Uses'); }, list: true, get hint() { return lx('প্রতি লাইনে একটা — যেমন: জ্বর কমায়', 'One per line — e.g. lowers fever'); } },
    { key: 'how', get label() { return lx('কীভাবে কাজ করে', 'How it works'); }, get hint() { return lx('এক-দুই লাইনে সহজ ভাষায়', 'One or two lines in plain words'); } },
    { key: 'side', get label() { return lx('সাধারণ পার্শ্বপ্রতিক্রিয়া', 'Common side effects'); }, list: true, get hint() { return lx('যেমন: বমি ভাব · মাথাব্যথা', 'e.g. nausea · headache'); } },
    { key: 'serious', get label() { return lx('এগুলো হলে সাথে সাথে ডাক্তার', 'See a doctor at once if'); }, list: true, get hint() { return lx('বিপদের লক্ষণ — যেমন: শ্বাসকষ্ট, মুখ ফুলে যাওয়া', 'Danger signs — e.g. breathing trouble, swollen face'); } },
    { key: 'avoid', get label() { return lx('কারা খাবেন না', 'Who must not take it'); }, list: true, get hint() { return lx('যেমন: এই ওষুধে অ্যালার্জি · লিভারের গুরুতর রোগ', 'e.g. allergy to this medicine · serious liver disease'); } },
    { key: 'caution', get label() { return lx('কারা সাবধানে খাবেন / খেয়াল রাখুন', 'Take with care'); }, list: true, get hint() { return lx('যেমন: কিডনির রোগ থাকলে ডাক্তারকে বলুন · গাড়ি চালানো নয়', 'e.g. tell the doctor about kidney disease · no driving'); } },
    { key: 'pregnancy', get label() { return lx('গর্ভাবস্থা ও বুকের দুধ', 'Pregnancy and breastfeeding'); }, get hint() { return lx('যেমন: ডাক্তারের পরামর্শ ছাড়া নয়', 'e.g. not without a doctor\'s advice'); } },
    { key: 'child', get label() { return lx('শিশুদের', 'Children'); }, get hint() { return lx('যেমন: ১২ বছরের কম নয় · ওজন অনুযায়ী সিরাপ', 'e.g. not under 12 · syrup by weight'); } },
    { key: 'food', get label() { return lx('কখন খাবেন (খাবারের আগে / পরে)', 'When to take (before / after food)'); }, get hint() { return lx('যেমন: সকালে খালি পেটে, খাবারের ৩০ মিনিট আগে', 'e.g. morning on an empty stomach, 30 minutes before food'); } },
    { key: 'storage', get label() { return lx('কীভাবে রাখবেন', 'Storage'); }, get hint() { return lx('যেমন: ঠান্ডা, শুকনো জায়গায় · ফ্রিজে (২–৮°C)', 'e.g. cool, dry place · in the fridge (2–8°C)'); } },
];

const toText = (v) => (Array.isArray(v) ? v.join('\n') : v || '');
/** Form value (strings) → stored shape (lists as arrays, empty fields dropped). */
export function cleanMedInfo(v) {
    const out = {};
    for (const f of MED_INFO_FIELDS) {
        const raw = v?.[f.key];
        if (f.list) {
            const arr = (Array.isArray(raw) ? raw : String(raw || '').split('\n')).map((x) => x.trim()).filter(Boolean);
            if (arr.length) out[f.key] = arr;
        } else if (String(raw || '').trim()) out[f.key] = String(raw).trim();
    }
    return out;
}
/** The main facts still empty (for "তথ্য অসম্পূর্ণ"): why take it, side effects, and who must not / be careful. */
const has = (v) => (Array.isArray(v) ? v.length > 0 : !!String(v || '').trim());
export const missingInfo = (info) => [...(!has(info?.use) ? ['use'] : []), ...(!has(info?.side) ? ['side'] : []), ...(!has(info?.avoid) && !has(info?.caution) ? ['avoid'] : [])];

/** value: { group, use: [] | '…\n…', … } · onChange(next) · optional: show "(ঐচ্ছিক)" on every label */
export default function MedInfoFields({ value = {}, onChange, optional = false, className }) {
    const set = (k, v) => onChange({ ...value, [k]: v });
    return (
        <div className={cx('grid gap-3 sm:grid-cols-2', className)}>
            {MED_INFO_FIELDS.map((f) => (
                <Field key={f.key} label={`${f.label}${optional ? lx(' (ঐচ্ছিক)', ' (optional)') : ''}`} hint={f.hint} className={f.list || f.key === 'how' ? 'sm:col-span-2' : undefined}>
                    {f.list || f.key === 'how' ? (
                        <textarea
                            rows={f.list ? 3 : 2}
                            value={toText(value[f.key])}
                            onChange={(e) => set(f.key, e.target.value)}
                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-[15px] outline-none focus:border-brand-500"
                            lang="bn"
                        />
                    ) : (
                        <Input value={toText(value[f.key])} onChange={(e) => set(f.key, e.target.value)} lang="bn" />
                    )}
                </Field>
            ))}
        </div>
    );
}
