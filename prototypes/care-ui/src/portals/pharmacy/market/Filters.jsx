// Supplier search filters: 3 quick chips always visible + "ফিল্টার" panel with everything else, and the active
// filters as removable chips ("সব মুছুন"). passSupplier() is the one rule both the medicine and the list views use.

import { SlidersHorizontal, X } from 'lucide-react';
import { Button, Drawer, Field, Select } from '../../../ui/kit';
import { cx, fmtNum, taka } from '../../../lib/format';

export const BLANK_FILTERS = { myArea: false, sameDay: false, credit: false, creditMin: 0, areas: [], companies: [], services: [], minOrderMax: 0, verified: false, ratingMin: 0, discMin: 0, hasOffer: false, who: 'all', openPrice: false };

/** s: market supplier · quote (optional): its quote for one medicine (discount / offer filters) */
export function passSupplier(s, f, area, quote) {
    if (f.myArea && !s.deliversTo.includes(area)) return false;
    if (f.sameDay && !s.sameDay) return false;
    if (f.credit && !(s.credit > 0)) return false;
    if (f.creditMin && !(s.credit >= f.creditMin)) return false;
    if (f.areas.length && !f.areas.some((a) => s.deliversTo.includes(a) || s.area === a)) return false;
    if (f.companies.length && !f.companies.some((c) => s.companies.includes(c))) return false;
    if (f.services?.length && !f.services.every((x) => (s.services || []).includes(x))) return false;
    if (f.minOrderMax && s.minOrder > f.minOrderMax) return false;
    if (f.verified && !s.verified) return false;
    if (f.ratingMin && s.rating < f.ratingMin) return false;
    if (f.discMin && (quote ? quote.disc : s.disc) < f.discMin) return false;
    if (f.hasOffer && quote && !quote.offer) return false;
    if (f.who === 'mine' && !(s.connected || s.mine)) return false;
    if (f.who === 'new' && (s.connected || s.mine)) return false;
    if (f.openPrice && s.prices !== 'all') return false;
    return true;
}

/**
 * Nothing found? → the one active filter whose removal brings back the most results: { label, patch, n } or null.
 * countWith(f2) = how many results with filters f2 (the page's own count, so it matches what will show).
 */
export function loosenOne(f, area, countWith) {
    return (
        activeOf(f, area)
            .map((a) => ({ label: a.label, patch: a.patch, n: countWith({ ...f, ...a.patch }) }))
            .filter((x) => x.n > 0)
            .sort((a, b) => b.n - a.n)[0] || null
    );
}

/** Active filters as { key, label, clear } for the chip row. */
function activeOf(f, area) {
    const out = [];
    const add = (key, label, patch) => out.push({ key, label, patch });
    if (f.myArea) add('myArea', `${area}-এ দেয়`, { myArea: false });
    if (f.sameDay) add('sameDay', 'আজই ডেলিভারি', { sameDay: false });
    if (f.credit) add('credit', 'বাকিতে দেয়', { credit: false });
    if (f.creditMin) add('creditMin', `বাকি কমপক্ষে ${fmtNum(f.creditMin)} দিন`, { creditMin: 0 });
    f.areas.forEach((a) => add(`a-${a}`, a, { areas: f.areas.filter((x) => x !== a) }));
    f.companies.forEach((c) => add(`c-${c}`, c, { companies: f.companies.filter((x) => x !== c) }));
    (f.services || []).forEach((x) => add(`sv-${x}`, x, { services: f.services.filter((y) => y !== x) }));
    if (f.minOrderMax) add('minOrderMax', `সর্বনিম্ন অর্ডার ≤ ${taka(f.minOrderMax)}`, { minOrderMax: 0 });
    if (f.verified) add('verified', 'যাচাই করা', { verified: false });
    if (f.ratingMin) add('ratingMin', `রেটিং ${fmtNum(f.ratingMin, { decimals: 1 })}+`, { ratingMin: 0 });
    if (f.discMin) add('discMin', `ছাড় ${fmtNum(f.discMin)}%+`, { discMin: 0 });
    if (f.hasOffer) add('hasOffer', 'অফার আছে', { hasOffer: false });
    if (f.who !== 'all') add('who', f.who === 'mine' ? 'আমার সাপ্লায়ার' : 'নতুন সাপ্লায়ার', { who: 'all' });
    if (f.openPrice) add('openPrice', 'দাম খোলা', { openPrice: false });
    return out;
}

const Chip = ({ on, onClick, children }) => (
    <button type="button" aria-pressed={on} onClick={onClick} className={cx('min-h-10 rounded-full px-3 text-sm ring-1', on ? 'bg-ink text-white ring-ink' : 'bg-white ring-line hover:bg-slate-50')}>
        {children}
    </button>
);

/** Quick chips + "ফিল্টার (n)" + active chips. */
export function FilterBar({ f, setF, area, open, setOpen, sort, setSort, sortOptions }) {
    const active = activeOf(f, area);
    return (
        <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
                <Chip on={f.myArea} onClick={() => setF({ ...f, myArea: !f.myArea })}>
                    আমার এলাকায় দেয়
                </Chip>
                <Chip on={f.sameDay} onClick={() => setF({ ...f, sameDay: !f.sameDay })}>
                    আজই ডেলিভারি
                </Chip>
                <Chip on={f.credit} onClick={() => setF({ ...f, credit: !f.credit })}>
                    বাকিতে দেয়
                </Chip>
                <Button variant="outline" size="sm" className="min-h-10" onClick={() => setOpen(true)}>
                    <SlidersHorizontal className="h-4 w-4" /> ফিল্টার{active.length ? ` (${fmtNum(active.length)})` : ''}
                </Button>
                <div className="ml-auto w-36">
                <Select className="h-10 text-sm" aria-label="সাজান" value={sort} onChange={(e) => setSort(e.target.value)}>
                    {sortOptions.map(([v, l]) => (
                        <option key={v} value={v}>
                            {l}
                        </option>
                    ))}
                </Select>
                </div>
            </div>
            {active.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                    {active.map((a) => (
                        <button key={a.key} type="button" onClick={() => setF({ ...f, ...a.patch })} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-brand-50 px-2.5 text-xs font-medium text-brand-800 ring-1 ring-brand-200">
                            {a.label} <X className="h-3 w-3" aria-hidden />
                        </button>
                    ))}
                    <button type="button" onClick={() => setF(BLANK_FILTERS)} className="min-h-8 px-2 text-xs font-medium text-rose-700">
                        সব মুছুন
                    </button>
                </div>
            )}
        </div>
    );
}

/** Full filter panel (drawer): every option in plain sections. */
export function FilterPanel({ open, onClose, f, setF, area, areas, companies, services = [], count }) {
    const toggle = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
    const pills = (k, list) => (
        <div className="flex flex-wrap gap-1.5">
            {list.map((v) => (
                <Chip key={v} on={f[k].includes(v)} onClick={() => toggle(k, v)}>
                    {v}
                </Chip>
            ))}
        </div>
    );
    const choose = (k, opts) => (
        <div className="flex flex-wrap gap-1.5">
            {opts.map(([v, l]) => (
                <Chip key={String(v)} on={f[k] === v} onClick={() => setF({ ...f, [k]: v })}>
                    {l}
                </Chip>
            ))}
        </div>
    );
    return (
        <Drawer
            open={open}
            onClose={onClose}
            title="ফিল্টার"
            subtitle={`আপনার এলাকা: ${area}`}
            footer={
                <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={() => setF(BLANK_FILTERS)}>
                        সব মুছুন
                    </Button>
                    <Button className="flex-[2]" onClick={onClose}>
                        {fmtNum(count)}টা ফলাফল দেখুন
                    </Button>
                </div>
            }
        >
            <div className="space-y-5 text-sm">
                <section className="space-y-2">
                    <h3 className="font-semibold">ডেলিভারি</h3>
                    <div className="flex flex-wrap gap-1.5">
                        <Chip on={f.myArea} onClick={() => setF({ ...f, myArea: !f.myArea })}>
                            আমার এলাকায় ({area}) দেয়
                        </Chip>
                        <Chip on={f.sameDay} onClick={() => setF({ ...f, sameDay: !f.sameDay })}>
                            আজই ডেলিভারি
                        </Chip>
                    </div>
                    <Field label="এলাকা (কয়েকটা বাছা যায়)">{pills('areas', areas)}</Field>
                </section>
                <section className="space-y-2">
                    <h3 className="font-semibold">টাকা ও শর্ত</h3>
                    <Field label="বাকিতে দেয়">{choose('creditMin', [[0, 'যেকোনো'], [7, '৭ দিন+'], [15, '১৫ দিন+'], [30, '৩০ দিন+']])}</Field>
                    <Field label="সর্বনিম্ন অর্ডার">{choose('minOrderMax', [[0, 'যেকোনো'], [1000, '৳১,০০০ পর্যন্ত'], [2000, '৳২,০০০ পর্যন্ত'], [5000, '৳৫,০০০ পর্যন্ত']])}</Field>
                    <Field label="ছাড় (MRP থেকে)">{choose('discMin', [[0, 'যেকোনো'], [8, '৮%+'], [10, '১০%+'], [12, '১২%+']])}</Field>
                    <div className="flex flex-wrap gap-1.5">
                        <Chip on={f.hasOffer} onClick={() => setF({ ...f, hasOffer: !f.hasOffer })}>
                            অফার আছে
                        </Chip>
                        <Chip on={f.openPrice} onClick={() => setF({ ...f, openPrice: !f.openPrice })}>
                            দাম সবার জন্য খোলা
                        </Chip>
                    </div>
                </section>
                <section className="space-y-2">
                    <h3 className="font-semibold">সাপ্লায়ার</h3>
                    <Field label="কে">{choose('who', [['all', 'সবাই'], ['mine', 'আমার সাপ্লায়ার'], ['new', 'নতুন সাপ্লায়ার']])}</Field>
                    <Field label="রেটিং">{choose('ratingMin', [[0, 'যেকোনো'], [4, '৪+'], [4.5, '৪.৫+']])}</Field>
                    <Chip on={f.verified} onClick={() => setF({ ...f, verified: !f.verified })}>
                        শুধু যাচাই করা
                    </Chip>
                    <Field label="কোম্পানি (কয়েকটা বাছা যায়)">{pills('companies', companies)}</Field>
                    {services.length > 0 && <Field label="সার্ভিস (সব বাছা গুলো দেয় এমন)">{pills('services', services)}</Field>}
                </section>
            </div>
        </Drawer>
    );
}
