// Owner: Agent L. Hero medicine search: "which nearby shop has it, at what price".
// Reuses the patient portal's matchPharmacies (live stock for our pharmacy, shared stock for the rest)
// and the network slice's nearbyView (respects each pharmacy's sharing level + freshness).

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, MapPin, Truck, Clock, X, ArrowRight, BadgeCheck, Bell, Map as MapIcon, Phone } from 'lucide-react';
import { matchPharmacies } from '../portals/patient/common';
import { nearbyView, withGeo } from '../mock/slices/network';
import NearbyMap, { toMapItem } from '../ui/NearbyMap';
import { myLocOf, isOpenNow } from '../lib/geo';
import { useStore } from '../mock/store';
import { taka, cx, fmtKm, fmtQty } from '../lib/format';
import { searchMeds } from '../lib/search';
import { AreaName, GenericName, MedName } from '../ui/Names';
import { useT, SampleTag } from './parts';
import { HERO, POPULAR_MEDICINES, DEMO_AREA, NEARBY_KM } from './content';

/** Same default unit the patient Find Medicines screen uses for a quick add. */
const quickUnit = (m) => (m.sell.includes('Strip') ? 'Strip' : m.sell[m.sell.length - 1]);

/** Up to `limit` nearby pharmacies that show this medicine in stock (respects each shop's sharing level). */
export function useNearbyStock(medId, limit = 3) {
    const { L, medicineById, stockOf, networkPharmacies } = useT();
    const med = medicineById(medId);
    const unit = med ? quickUnit(med) : null;
    const results = useMemo(() => {
        if (!med) return [];
        const nearby = networkPharmacies.filter((p) => p.distanceKm <= NEARBY_KM);
        return matchPharmacies([{ medicineId: med.id, unit, qty: 1 }], nearby, medicineById, stockOf)
            .filter((r) => r.okCount > 0)
            .map((r) => ({ ...r, view: r.ph.live ? { label: L('আছে ✓ (লাইভ)', 'In stock ✓ (live)'), fresh: true } : nearbyView(r.ph, med) }))
            .filter((r) => r.view)
            .slice(0, limit);
    }, [med, unit, networkPharmacies, medicineById, stockOf, L, limit]);
    return { med, unit, results };
}

export default function MedicineSearch() {
    const { t, L, bnNum, medicines, medicineById, stockOf } = useT();
    const [q, setQ] = useState('');
    const [picked, setPicked] = useState(POPULAR_MEDICINES[0]);
    const [focus, setFocus] = useState(false);
    const [showMap, setShowMap] = useState(false);
    const me = myLocOf(useStore());
    const [mapSel, setMapSel] = useState(null);

    const sellable = useMemo(() => medicines.filter((m) => !m.controlled), [medicines]);
    const hits = q.trim().length >= 1 ? searchMeds(sellable, q, { limit: 6 }) : [];
    const { med, unit, results } = useNearbyStock(picked);

    // Same generic, in stock nearby — offered when nobody has the exact brand.
    const substitute = useMemo(() => {
        if (!med || results.length) return null;
        return sellable.find((m) => m.id !== med.id && m.generic === med.generic && stockOf(m.id) > 0) || null;
    }, [med, results.length, sellable, stockOf]);

    const pick = (m) => {
        setPicked(m.id);
        setQ('');
        setFocus(false);
    };

    return (
        <div className="rounded-[1.75rem] border border-line bg-white p-4 shadow-[0_24px_60px_-28px_rgba(15,118,110,0.35)] sm:p-5">
            <label htmlFor="hero-med" className="sr-only">{t(HERO.placeholder)}</label>
            <div className="relative">
                <div className="flex h-14 items-center gap-2 rounded-2xl border-2 border-brand-200 bg-white px-3 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
                    <Search className="h-5 w-5 shrink-0 text-brand-700" />
                    <input
                        id="hero-med"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        onFocus={() => setFocus(true)}
                        onBlur={() => setTimeout(() => setFocus(false), 150)}
                        placeholder={t(HERO.placeholder)}
                        autoComplete="off"
                        className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-slate-400"
                    />
                    {q && (
                        <button type="button" onClick={() => setQ('')} className="grid h-11 w-11 place-items-center rounded-full text-slate-400 hover:bg-slate-100" aria-label={L('মুছুন', 'Clear')}>
                            <X className="h-4 w-4" />
                        </button>
                    )}
                </div>
                {focus && q.trim() && (
                    <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-2xl border border-line bg-white shadow-xl" role="listbox">
                        {hits.length ? (
                            hits.map((m) => (
                                <li key={m.id}>
                                    <button onMouseDown={(e) => e.preventDefault()} onClick={() => pick(m)} className="flex min-h-12 w-full items-center justify-between gap-2 px-4 py-2 text-left hover:bg-brand-50">
                                        <span className="min-w-0">
                                            <MedName med={m} bn />
                                            <span className="block truncate text-xs text-muted">
                                                <GenericName med={m} bn /> · {m.company}
                                            </span>
                                        </span>
                                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                                    </button>
                                </li>
                            ))
                        ) : (
                            <li className="px-4 py-3 text-sm text-muted">{L('ডেমো লিস্টে পাওয়া যায়নি — নাপা, Seclo, প্যারাসিটামল লিখে দেখুন', 'Not in the demo list — try Napa, Seclo, Fexo')}</li>
                        )}
                    </ul>
                )}
            </div>

            {/* light "try one" chips — the selected one is a soft tint, not a second dark button competing with search */}
            <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label={L('জনপ্রিয় ওষুধ', 'Popular medicines')}>
                <span className="shrink-0 text-xs text-muted">{L('যেমন:', 'Try:')}</span>
                {POPULAR_MEDICINES.map((id) => {
                    const m = medicineById(id);
                    if (!m) return null;
                    return (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={picked === id}
                            onClick={() => pick(m)}
                            className={cx('h-11 shrink-0 rounded-full px-3.5 text-sm transition', picked === id ? 'bg-brand-50 font-semibold text-brand-800 ring-1 ring-brand-300' : 'bg-white font-medium text-slate-600 ring-1 ring-line hover:bg-slate-50')}
                        >
                            {m.brand}
                        </button>
                    );
                })}
            </div>

            {med && (
                <div className="mt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 text-sm">
                            <MedName med={med} bn truncate={false} />
                            <GenericName med={med} bn className="text-xs text-muted" />
                            {/* the full page: price per strip, other companies, all shops, what it is for */}
                            <Link to={`/m/${med.globalId ?? med.id}`} className="mt-0.5 inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-brand-700">
                                {L('দাম, বিকল্প ও পুরো তথ্য', 'Price, alternatives, details')} <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-muted">
                            <MapPin className="h-3.5 w-3.5" /> {t(DEMO_AREA)} <SampleTag />
                        </div>
                    </div>
                    {med.rx && (
                        <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{L('এই ওষুধে ডাক্তারের প্রেসক্রিপশন লাগবে — দোকানে Rx দেখাতে হবে।', 'This medicine needs a doctor’s prescription — show your Rx at the shop.')}</p>
                    )}

                    {results.length > 0 && (
                        <div className="mt-3 flex justify-end">
                            <button
                                type="button"
                                aria-pressed={showMap}
                                onClick={() => setShowMap((v) => !v)}
                                className={cx('flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold ring-1 transition', showMap ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-brand-800 ring-brand-200 hover:bg-brand-50')}
                            >
                                {showMap ? <X className="h-4 w-4" /> : <MapIcon className="h-4 w-4" />} {showMap ? L('ম্যাপ বন্ধ', 'Hide map') : L('ম্যাপে দেখুন', 'Show on map')}
                            </button>
                        </div>
                    )}
                    {results.length > 0 && showMap && (
                        <NearbyMap
                            className="mt-3"
                            height={300}
                            items={results.map(({ ph, view, rows }) => toMapItem(ph, { view, price: rows[0].price }))}
                            me={{ ...me, label: L('আপনি এখানে', 'You are here') }}
                            selectedId={mapSel}
                            onSelect={setMapSel}
                            legend={[{ status: 'yes', label: L('আছে ও খোলা', 'In stock, open') }, { status: 'maybe', label: L('হয়তো আছে / কম', 'Maybe / low') }, { status: 'closed', label: L('নেই বা বন্ধ', 'None or closed') }]}
                            actions={(it) => [
                                { key: 'order', label: it.raw.delivery ? L('অর্ডার / রিজার্ভ', 'Order / reserve') : L('রিজার্ভ করুন', 'Reserve'), icon: ArrowRight, primary: true, href: `#/patient/medicines?add=${med.id}` },
                                it.phone && { key: 'call', label: L('কল', 'Call'), icon: Phone, href: `tel:${it.phone}` },
                            ]}
                        />
                    )}
                    {results.length ? (
                        <ul className={cx('mt-3 grid gap-2.5',results.length === 2 && 'md:grid-cols-2', results.length >= 3 && 'md:grid-cols-3')}>
                            {results.map(({ ph, view, rows }) => (
                                <li key={ph.id} className="flex flex-col rounded-2xl border border-line p-3.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1 truncate font-semibold">
                                                {ph.name} {(ph.live || ph.connected) && <BadgeCheck className="h-4 w-4 shrink-0 text-brand-600" aria-label="Verified" />}
                                            </div>
                                            <div className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                                                <MapPin className="h-3.5 w-3.5" /> <AreaName area={ph} /> · {fmtKm(ph.distanceKm)}
                                            </div>
                                        </div>
                                        <span className={cx('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', isOpenNow(withGeo(ph)) ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                                            {isOpenNow(withGeo(ph)) ? L('খোলা', 'Open') : L('বন্ধ', 'Closed')}
                                        </span>
                                    </div>
                                    <div className="mt-2.5 flex items-end justify-between gap-2">
                                        <div>
                                            <div className={cx('text-sm font-semibold', view.fresh ? 'text-emerald-700' : 'text-amber-700')}>
                                                {view.fresh ? view.label : L('নিশ্চিত নয় — ফোন করে জানুন', 'Not sure — call to check')}
                                            </div>
                                            {ph.delivery && (
                                                <div className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                                                    <Truck className="h-3.5 w-3.5" /> {L('হোম ডেলিভারি', 'Home delivery')}
                                                </div>
                                            )}
                                        </div>
                                        <div className="text-right">
                                            <div className="text-lg font-bold tabular-nums">{taka(rows[0].price)}</div>
                                            <div className="text-[11px] text-muted">MRP / {fmtQty(1, unit)}</div>
                                        </div>
                                    </div>
                                    <Link
                                        to={`/patient/medicines?add=${med.id}`}
                                        className="mt-3 flex h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-700 text-sm font-semibold text-white hover:bg-brand-800"
                                    >
                                        {ph.delivery ? L('অর্ডার / রিজার্ভ করুন', 'Order / reserve') : L('রিজার্ভ করুন', 'Reserve')} <ArrowRight className="h-4 w-4" />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="mt-3 rounded-2xl bg-slate-50 p-4 text-sm">
                            <div className="flex items-center gap-2 font-semibold">
                                <Clock className="h-4 w-4 text-amber-600" /> {L('কাছের কোনো দোকানে এখন নেই', 'Not in stock nearby right now')}
                            </div>
                            {substitute && (
                                <p className="mt-1 text-muted">
                                    {L('একই উপাদানের', 'Same ingredient:')} <b className="text-ink">{substitute.brand}</b> {L('কাছে আছে — ডাক্তার/ফার্মাসিস্টকে জিজ্ঞেস করে নিন।', 'is available nearby — check with your doctor or pharmacist.')}
                                </p>
                            )}
                            <Link to={`/patient/medicines?add=${med.id}`} className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-xl bg-white px-4 font-semibold text-brand-700 ring-1 ring-brand-200">
                                <Bell className="h-4 w-4" /> {L('এলে আমাকে জানাবেন', 'Tell me when it arrives')}
                            </Link>
                        </div>
                    )}
                    <p className="mt-3 text-[11px] text-muted">{L('দোকান নিজে ঠিক করে স্টকের কতটুকু দেখাবে। দাম = MRP।', 'Each shop decides how much stock it shows. Price = MRP.')}</p>
                </div>
            )}
        </div>
    );
}
