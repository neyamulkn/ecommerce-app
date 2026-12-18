// <NearbyMap> — one reusable "nearby pharmacies" map (list + map, Booking style, for medicine urgency).
// The list stays the primary, accessible UI; the map is an extra view. Leaflet loads lazily.
//
//   <NearbyMap items={[toMapItem(p, { view, price })]} me={{ lat, lng, label: 'আপনি এখানে' }}
//              selectedId={id} onSelect={setId} actions={(it) => [{ label, icon, onClick | href, primary }]} />
//
// Also exported: <ListMapToggle> (লিস্ট ↔ ম্যাপ) and <MapLegend>.

import { Component, lazy, Suspense } from 'react';
import { List, Map as MapIcon, MapPinOff } from 'lucide-react';
import { cx, lx } from '../lib/format';
import { PIN, STOCK_LEGEND } from './mapPins';

export { STOCK_LEGEND, toMapItem } from './mapPins';

const LeafletMap = lazy(() => import('./LeafletMap'));

/** If the map library itself fails (very old browser, chunk offline) the list still works. */
class MapBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() {
        return { failed: true };
    }
    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <div style={{ height: this.props.height }} className="grid place-items-center rounded-2xl border border-dashed border-line bg-slate-50 p-4 text-center text-sm text-muted">
                <div>
                    <MapPinOff className="mx-auto mb-1 h-6 w-6 text-slate-400" />
                    {lx('ম্যাপ এখন দেখানো যাচ্ছে না — লিস্ট থেকে দোকান বেছে নিন।', 'The map cannot be shown now — pick a pharmacy from the list.')}
                </div>
            </div>
        );
    }
}

export default function NearbyMap({ height = 360, legend = STOCK_LEGEND, className, note, ...props }) {
    return (
        <div className={className}>
            <MapBoundary height={height}>
                <Suspense fallback={<div style={{ height }} className="grid animate-pulse place-items-center rounded-2xl bg-slate-100 text-sm text-muted">{lx('ম্যাপ খুলছে…', 'Opening map…')}</div>}>
                    <LeafletMap height={height} {...props} />
                </Suspense>
            </MapBoundary>
            {(legend || note) && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    {legend && <MapLegend items={legend} />}
                    {note && <p className="text-[11px] text-muted">{note}</p>}
                </div>
            )}
        </div>
    );
}

/** Small plain-Bangla legend: [{ status | color, label }]. */
export function MapLegend({ items = STOCK_LEGEND, className }) {
    return (
        <ul className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted', className)} aria-label={lx('রঙের মানে', 'What the colours mean')}>
            {items.map((x) => (
                <li key={x.label} className="flex items-center gap-1.5">
                    <span className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: x.color || (PIN[x.status] || PIN.info).bg }} aria-hidden />
                    {x.label}
                </li>
            ))}
        </ul>
    );
}

/** লিস্ট ↔ ম্যাপ switch (44px targets). */
export function ListMapToggle({ value, onChange, className, listLabel = lx('লিস্ট', 'List'), mapLabel = lx('ম্যাপ', 'Map') }) {
    const opt = [
        { v: 'list', label: listLabel, icon: List },
        { v: 'map', label: mapLabel, icon: MapIcon },
    ];
    return (
        <div className={cx('inline-grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1', className)} role="group" aria-label={lx('দেখার ধরন', 'View')}>
            {opt.map(({ v, label, icon: Icon }) => (
                <button
                    key={v}
                    type="button"
                    aria-pressed={value === v}
                    onClick={() => onChange(v)}
                    className={cx('flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition', value === v ? 'bg-white text-ink shadow-sm' : 'text-slate-500')}
                >
                    <Icon className="h-4 w-4" /> {label}
                </button>
            ))}
        </div>
    );
}
