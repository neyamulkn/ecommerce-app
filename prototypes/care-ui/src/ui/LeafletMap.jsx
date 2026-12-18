// Leaflet implementation behind <NearbyMap> (loaded lazily so list screens stay light).
// Plain Leaflet in a small wrapper (no react-leaflet → no React 19 peer-dep issues).

import { useEffect, useMemo, useRef, useState } from 'react';
import Lf from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './nearbyMap.css';
import { ChevronLeft, ChevronRight, Clock, MapPin, Search, WifiOff, X } from 'lucide-react';
import { cx, taka, digits, lx } from '../lib/format';
import { haversineKm, kmText } from '../lib/geo';
import { PIN } from './mapPins';

const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>';
const DEFAULT_CENTER = { lat: 23.8062, lng: 90.3679 };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bnD = (v) => digits(v); // follows the app language
const pinText =(it) => it.pinLabel ?? (it.price != null && it.price > 0 ? taka(it.price) : '');

function pinIcon(it) {
    const c = PIN[it.status] || PIN.info;
    const text = pinText(it);
    const html = `<div class="nk-pin${text ? '' : ' is-dot'}" style="--pin-bg:${c.bg};--pin-fg:${c.fg}">${text ? esc(text) : '<span class="nk-dot"></span>'}</div>`;
    return Lf.divIcon({ className: 'nk-pin-wrap', html, iconSize: null });
}

function meIcon(me) {
    const html = `<div class="nk-me${me.kind === 'shop' ? ' is-shop' : ''}"><span class="nk-me-dot"></span><span class="nk-me-label">${esc(me.label || lx('আপনি এখানে', 'You are here'))}</span></div>`;
    return Lf.divIcon({ className: 'nk-pin-wrap', html, iconSize: null });
}

/**
 * items: [{ id, name, lat, lng, status, price?, pinLabel?, distanceKm, open, hoursLabel, sharingLabel, stockLabel, phone, area }]
 * center / me: { lat, lng, label, kind: 'me'|'shop' } · selectedId / onSelect · hoveredId / onHover
 * actions(item) → [{ key, label, icon, onClick, href, primary, disabled }] for the tapped-pin card
 * circles: [{ id, lat, lng, radius (m), color, label }] (coverage) · fitMaxKm: ignore far pins when fitting
 * onAreaChange(ids | null): "এই এলাকায় খুঁজুন" result · cardClassName: e.g. 'lg:hidden'
 */
export default function LeafletMap({
    items = [], center, me, selectedId: selProp, onSelect, hoveredId, onHover, actions, circles, height = 360,
    fitMaxKm = 15, onAreaChange, areaActive, cardClassName, searchArea = true, ariaLabel = lx('কাছের ফার্মেসির ম্যাপ', 'Map of nearby pharmacies'), zoom = 15,
}) {
    const boxRef = useRef(null);
    const mapRef = useRef(null);
    const markers = useRef(new Map());
    const extras = useRef(null); // layer group for me + circles
    const userAct = useRef(false); // the next move comes from the user
    const needFit = useRef(false);
    const [ready, setReady] = useState(false);
    const [moved, setMoved] = useState(false);
    const [area, setArea] = useState(null); // LatLngBounds after "search this area"
    const [tiles, setTiles] = useState({ ok: 0, err: 0 });
    const [selLocal, setSelLocal] = useState(null);
    const controlled = selProp !== undefined;
    const selectedId = controlled ? selProp : selLocal;
    const select = (id) => {
        if (!controlled) setSelLocal(id);
        onSelect?.(id);
    };
    const selectRef = useRef(select);
    selectRef.current = select;
    const hoverRef = useRef(onHover);
    hoverRef.current = onHover;

    const geoItems = useMemo(() => items.filter((it) => it.lat != null && it.lng != null), [items]);
    const visible = useMemo(() => (area ? geoItems.filter((it) => area.contains([it.lat, it.lng])) : geoItems), [geoItems, area]);
    const fitKey = geoItems.map((i) => i.id).join(',');
    const origin = center || me || DEFAULT_CENTER;

    /* ---------- create the map once ---------- */
    useEffect(() => {
        const map = Lf.map(boxRef.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true, keyboard: true });
        map.setView([origin.lat, origin.lng], zoom);
        const layer = Lf.tileLayer(TILE_URL, { attribution: TILE_ATTR, maxZoom: 19, className: 'nk-tiles' });
        layer.on('tileload', () => setTiles((t) => (t.ok ? t : { ...t, ok: 1 })));
        layer.on('tileerror', () => setTiles((t) => ({ ...t, err: t.err + 1 })));
        layer.addTo(map);
        extras.current = Lf.layerGroup().addTo(map);
        // Wheel zoom only once the user is "in" the map — page scrolling is never hijacked.
        map.on('focus click', () => map.scrollWheelZoom.enable());
        map.on('blur mouseout', () => map.scrollWheelZoom.disable());
        // Only a move the user made (drag, wheel, +/−, keys) offers "এই এলাকায় খুঁজুন" — not our own fit/pan/resize.
        const box = boxRef.current;
        const mark = () => (userAct.current = true);
        box.addEventListener('pointerdown', mark);
        box.addEventListener('wheel', mark, { passive: true });
        box.addEventListener('keydown', mark);
        map.on('moveend', () => {
            if (userAct.current) setMoved(true);
            userAct.current = false;
        });
        map.on('dragend', () => setMoved(true)); // a drag is always the user (don't wait for the inertia to end)
        map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noreferrer">Leaflet</a>');
        map.on('click', () => selectRef.current(null));
        mapRef.current = map;
        // The map often mounts inside an animating sheet / hidden tab → keep its size right.
        const ro = new ResizeObserver(() => {
            map.invalidateSize();
            if (needFit.current && boxRef.current?.clientWidth) fitRef.current();
        });
        ro.observe(boxRef.current);
        setReady(true);
        const store = markers.current;
        return () => {
            ro.disconnect();
            map.remove();
            mapRef.current = null;
            store.clear();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /* ---------- me / own shop + coverage circles ---------- */
    useEffect(() => {
        const g = extras.current;
        if (!ready || !g) return;
        g.clearLayers();
        for (const c of circles || []) {
            Lf.circle([c.lat, c.lng], { radius: c.radius || 600, color: c.color, weight: 2, fillColor: c.color, fillOpacity: 0.14, dashArray: c.dashed ? '6 6' : null, interactive: false }).addTo(g);
            if (c.label) Lf.marker([c.lat, c.lng], { icon: Lf.divIcon({ className: 'nk-pin-wrap', html: `<div class="nk-me"><span class="nk-me-label" style="background:${c.color}">${esc(c.label)}</span></div>`, iconSize: null }), interactive: false, keyboard: false }).addTo(g);
        }
        if (me?.lat != null) Lf.marker([me.lat, me.lng], { icon: meIcon(me), interactive: false, keyboard: false, zIndexOffset: -500 }).addTo(g);
    }, [ready, me?.lat, me?.lng, me?.label, me?.kind, circles]);

    /* ---------- pins (rebuilt only when their look changes) ---------- */
    const highlight = () => {
        for (const [id, { marker }] of markers.current) {
            const el = marker.getElement()?.firstElementChild;
            if (!el) continue;
            el.classList.toggle('is-selected', id === selectedId);
            el.classList.toggle('is-hover', id === hoveredId && id !== selectedId);
            marker.setZIndexOffset(id === selectedId ? 1000 : id === hoveredId ? 900 : 0);
        }
    };
    useEffect(() => {
        const map = mapRef.current;
        if (!ready || !map) return;
        const seen = new Set();
        for (const it of visible) {
            seen.add(it.id);
            const sig = `${it.status}|${pinText(it)}|${it.lat},${it.lng}|${it.name}`;
            const cur = markers.current.get(it.id);
            if (cur?.sig === sig) continue;
            cur?.marker.remove();
            const label = `${it.name}${it.stockLabel ? ` — ${it.stockLabel}` : ''}${it.open === false ? lx(' — বন্ধ', ' — closed') : ''}`;
            const m = Lf.marker([it.lat, it.lng], { icon: pinIcon(it), title: label, keyboard: true, riseOnHover: true });
            m.on('click', () => {
                userAct.current = false; // the pan that follows is ours
                selectRef.current(it.id);
            });
            m.on('mouseover', () => hoverRef.current?.(it.id));
            m.on('mouseout', () => hoverRef.current?.(null));
            m.addTo(map);
            const el = m.getElement();
            el?.setAttribute('role', 'button');
            el?.setAttribute('aria-label', label);
            markers.current.set(it.id, { marker: m, sig });
        }
        for (const [id, { marker }] of markers.current) {
            if (!seen.has(id)) {
                marker.remove();
                markers.current.delete(id);
            }
        }
        highlight();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, visible]);
    useEffect(highlight); // selection / hover → classes only

    /* ---------- fit to the shops (not to a far-away one) ---------- */
    const fit = () => {
        const map = mapRef.current;
        if (!map) return;
        if (!boxRef.current?.clientWidth) {
            needFit.current = true; // hidden (list mode / closed tab) → fit once it gets a size
            return;
        }
        needFit.current = false;
        const near = geoItems.filter((it) => !fitMaxKm || (haversineKm(origin, it) ?? 0) <= fitMaxKm);
        const pts = [...near.map((it) => [it.lat, it.lng]), ...(me?.lat != null ? [[me.lat, me.lng]] : [])];
        userAct.current = false;
        if (pts.length >= 2) map.fitBounds(pts, { padding: [36, 36], maxZoom: 16, animate: false });
        else if (pts.length === 1) map.setView(pts[0], zoom, { animate: false });
        else map.setView([origin.lat, origin.lng], zoom, { animate: false });
        setMoved(false);
    };
    const fitRef = useRef(fit);
    fitRef.current = fit;
    useEffect(() => {
        if (ready && !area) fit();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, fitKey]);

    // Parent cleared the "this area" filter (e.g. a chip above the list).
    useEffect(() => {
        if (areaActive === false && area) setArea(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [areaActive]);

    /* ---------- bring the selected shop into view ---------- */
    useEffect(() => {
        const map = mapRef.current;
        const it = geoItems.find((x) => x.id === selectedId);
        if (!map || !it || !boxRef.current?.clientWidth) return;
        if (!map.getBounds().pad(-0.15).contains([it.lat, it.lng])) {
            userAct.current = false;
            map.panTo([it.lat, it.lng]);
        }
        // Only when the selection changes — never fight the user's own panning.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId]);

    const searchHere = () => {
        const b = mapRef.current.getBounds();
        setArea(b);
        setMoved(false);
        onAreaChange?.(geoItems.filter((it) => b.contains([it.lat, it.lng])).map((it) => it.id));
    };
    const clearArea = () => {
        setArea(null);
        onAreaChange?.(null);
    };

    const sel = visible.find((x) => x.id === selectedId);
    const idx = sel ? visible.indexOf(sel) : -1;
    const step = (d) => visible.length && select(visible[(idx + d + visible.length) % visible.length].id);
    const touch = useRef(null);
    const offline = (tiles.err >= 3 && !tiles.ok) || (typeof navigator !== 'undefined' && navigator.onLine === false);

    return (
        <div className="nk-map relative overflow-hidden rounded-2xl border border-line" style={{ height }} role="region" aria-label={ariaLabel}>
            <div ref={boxRef} className="absolute inset-0" />

            {offline && (
                <div className="pointer-events-none absolute inset-x-2 top-2 z-[1000] flex items-start gap-2 rounded-xl bg-white/95 p-2.5 text-xs text-slate-700 shadow">
                    <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{lx('ম্যাপের ছবি লোড হয়নি (ইন্টারনেট নেই?) — পিন আর লিস্ট ঠিকই কাজ করছে।', 'Map tiles did not load (no internet?) — pins and the list still work.')}</span>
                </div>
            )}

            {searchArea && !offline && (moved || area) && (
                <div className="absolute inset-x-0 top-2 z-[1000] flex justify-center px-2">
                    {moved ? (
                        <button type="button" onClick={searchHere} className="flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-brand-800 shadow-lg ring-1 ring-line">
                            <Search className="h-4 w-4" /> {lx('এই এলাকায় খুঁজুন', 'Search this area')}
                        </button>
                    ) : (
                        <button type="button" onClick={clearArea} className="flex h-11 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-medium shadow-lg ring-1 ring-line">
                            {lx(`এই এলাকায় ${bnD(visible.length)}টা দোকান`, `${visible.length} pharmacies in this area`)} <X className="h-4 w-4" /> <span className="sr-only">{lx('সব দেখান', 'Show all')}</span>
                        </button>
                    )}
                </div>
            )}

            {sel && (
                <div
                    className={cx('absolute inset-x-2 bottom-2 z-[1000] rounded-2xl bg-white p-3 shadow-xl ring-1 ring-line', cardClassName)}
                    onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
                    onTouchEnd={(e) => {
                        const dx = e.changedTouches[0].clientX - (touch.current ?? 0);
                        if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1);
                    }}
                    aria-live="polite"
                >
                    <div className="flex items-start gap-2">
                        <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: (PIN[sel.status] || PIN.info).bg }} aria-hidden />
                        <div className="min-w-0 flex-1">
                            <div className="truncate font-semibold">{sel.name}</div>
                            <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                                <span className="inline-flex items-center gap-0.5"><MapPin className="h-3 w-3" /> {sel.area}{sel.distanceKm != null && ` · ${kmText(sel.distanceKm)}`}</span>
                                {sel.hoursLabel && <span className="inline-flex items-center gap-0.5"><Clock className="h-3 w-3" /> {sel.open ? lx('খোলা', 'Open') : lx('বন্ধ', 'Closed')} · {sel.hoursLabel}</span>}
                            </div>
                        </div>
                        <button type="button" onClick={() => select(null)} className="-mr-1 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100" aria-label={lx('বন্ধ করুন', 'Close')}>
                            <X className="h-5 w-5" />
                        </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className={cx('font-semibold', sel.status === 'yes' ? 'text-emerald-700' : sel.status === 'maybe' ? 'text-amber-700' : 'text-slate-500')}>
                            {sel.stockLabel || (PIN[sel.status] || PIN.info).text}
                        </span>
                        <span className="flex items-center gap-2 text-xs text-muted">
                            {sel.sharingLabel}
                            {sel.price > 0 && <b className="text-base text-ink tabular-nums">{taka(sel.price)}</b>}
                        </span>
                    </div>
                    {actions && (
                        <div className="mt-2 flex gap-2">
                            {actions(sel).filter(Boolean).map((a) => {
                                const Icon = a.icon;
                                const cls = cx('flex h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-sm font-medium', a.primary ? 'bg-brand-700 text-white' : 'bg-white text-ink ring-1 ring-line', a.disabled && 'pointer-events-none opacity-40');
                                const body = <>{Icon && <Icon className="h-4 w-4 shrink-0" />}<span className="truncate">{a.label}</span></>;
                                return a.href ? <a key={a.key || a.label} href={a.href} className={cls}>{body}</a> : <button key={a.key || a.label} type="button" disabled={a.disabled} onClick={() => a.onClick?.(sel)} className={cls}>{body}</button>;
                            })}
                        </div>
                    )}
                    {visible.length > 1 && (
                        <div className="mt-2 flex items-center justify-between text-xs text-muted">
                            <button type="button" onClick={() => step(-1)} className="flex h-11 items-center gap-1 rounded-lg px-2 hover:bg-slate-100" aria-label={lx('আগের দোকান', 'Previous pharmacy')}><ChevronLeft className="h-4 w-4" /> {lx('আগের', 'Previous')}</button>
                            <span className="tabular-nums">{bnD(idx + 1)} / {bnD(visible.length)}</span>
                            <button type="button" onClick={() => step(1)} className="flex h-11 items-center gap-1 rounded-lg px-2 hover:bg-slate-100" aria-label={lx('পরের দোকান', 'Next pharmacy')}>{lx('পরের', 'Next')} <ChevronRight className="h-4 w-4" /></button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
