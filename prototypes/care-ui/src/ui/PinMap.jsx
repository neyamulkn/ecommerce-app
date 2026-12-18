// "Move the map, the pin stays in the middle" — the Foodpanda / Pathao way (owner 2026-11-25): on a phone a finger
// dragging a small pin hides it; moving the map keeps the pin in sight. Used by ui/AddressFields.jsx (loaded only when opened).
// Plain Leaflet + OpenStreetMap tiles like ui/LeafletMap.jsx: free, no key.
// A point is sent only when zoomed in close enough to see streets (zoom ≥ MIN_ZOOM) — a pin on a whole-country view is a guess.

import { useEffect, useRef, useState } from 'react';
import Lf from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './nearbyMap.css';
import { lx } from '../lib/format';

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';
const MIN_ZOOM = 15;

export default function PinMap({ lat, lng, onMove, zoom = 16, height = 280 }) {
    const box = useRef(null);
    const map = useRef(null);
    const quiet = useRef(false); // the next move is ours (outside point changed) — don't send it back
    const last = useRef({ lat, lng });
    const moveRef = useRef(onMove);
    moveRef.current = onMove;
    const [far, setFar] = useState(zoom < MIN_ZOOM);

    useEffect(() => {
        const m = Lf.map(box.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
        m.setView([lat, lng], zoom);
        Lf.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19, className: 'nk-tiles' }).addTo(m);
        m.on('moveend', () => {
            const z = m.getZoom();
            setFar(z < MIN_ZOOM);
            if (quiet.current) return void (quiet.current = false);
            if (z < MIN_ZOOM) return;
            const c = m.getCenter();
            const p = { lat: +c.lat.toFixed(5), lng: +c.lng.toFixed(5) };
            if (Math.abs(p.lat - last.current.lat) < 1e-5 && Math.abs(p.lng - last.current.lng) < 1e-5) return;
            last.current = p;
            moveRef.current?.(p);
        });
        map.current = m;
        return () => m.remove();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // the point changed from outside (area picked, GPS) → bring it to the middle without sending it back
    useEffect(() => {
        const m = map.current;
        if (!m || (Math.abs(last.current.lat - lat) < 1e-5 && Math.abs(last.current.lng - lng) < 1e-5)) return;
        last.current = { lat, lng };
        quiet.current = true;
        m.setView([lat, lng], Math.max(m.getZoom(), MIN_ZOOM));
    }, [lat, lng]);

    return (
        <div className="relative w-full overflow-hidden rounded-xl ring-1 ring-line" style={{ height }}>
            <div ref={box} className="h-full w-full" role="application" aria-label={lx('ম্যাপ — ম্যাপ সরিয়ে পিন দরজার ওপর আনুন', 'Map — move the map to bring the pin over the door')} />
            {/* the pin: always in the middle, its tip on the point */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-[500] -translate-x-1/2 -translate-y-full" aria-hidden="true">
                <svg width="34" height="44" viewBox="0 0 34 44" className="drop-shadow-md">
                    <path d="M17 43s15-14.6 15-26A15 15 0 0 0 2 17c0 11.4 15 26 15 26Z" fill="#0f766e" stroke="#fff" strokeWidth="2" />
                    <circle cx="17" cy="17" r="5.5" fill="#fff" />
                </svg>
            </div>
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-[499] h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/30" aria-hidden="true" />
            {far && (
                <div className="pointer-events-none absolute inset-x-2 bottom-6 z-[500] rounded-lg bg-white/95 px-3 py-1.5 text-center text-xs text-slate-700 shadow">
                    {lx('আরও কাছে আনুন (+) — রাস্তা দেখা গেলে পিন বসবে', 'Zoom in more (+) — the pin sets once streets show')}
                </div>
            )}
        </div>
    );
}
