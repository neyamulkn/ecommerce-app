// A place's address — ONLY where people really search by it (owner 2026-11-25): pharmacy shop, doctor's chamber, lab /
// diagnostic. Customer, supplier office, patient signup keep their plain text box (a list there only slows people down).
// The person does ONE thing, the rest fills itself (owner: "user just location set korbe, baki auto"):
//   1. "এখন দোকানেই আছি" → phone GPS → the nearest area is chosen → "ঠিক আছে?" one tap (setup is usually done on the spot;
//      the button says "in the shop" so nobody presses it from home)
//   2. or search the area (steps + search) → its centre becomes the rough point (map shows the area, distance = "প্রায়")
//   3. or the map ("ম্যাপ থেকে বাছুন", open from the start): the pin stays in the middle, the map moves (Foodpanda / Pathao way).
//      No area yet → the area fills itself from the pin. An area already chosen and the pin lands in another one →
//      "এলাকা বদলে X করব?" (never silently).
//   + বাসা / রোড / চিহ্ন — free text ("পপুলার ডায়াগনস্টিক, ৩ তলা"): never a list
// value = { locationId, line, lat, lng, pinFrom: 'area' | 'gps' | 'pin' } · onChange(next, text)
//   text = "line, village · upazila · district" — saved as the old `address` string too, so every page that shows an
//   address keeps working. Real build: `addresses` row (location_id, line, lat, lng, pin_source) + this text as snapshot.
// No Google iframe / map source / zoom / height settings (core's hotel form) — those are page-builder settings, not for a shopkeeper.

import { lazy, Suspense, useState } from 'react';
import { Check, LocateFixed, Map as MapIcon, X } from 'lucide-react';
import { useStore } from '../mock/store';
import { Button, Field, Input } from './kit';
import LocationPick from './LocationPick';
import { centerOf, findLocation, kmBetween, nearestLocation, pathText } from '../lib/locations';

const PinMap = lazy(() => import('./PinMap'));
const BD_CENTER = { lat: 23.75, lng: 90.39 }; // nothing chosen yet → the map opens over the country (zoom in to place the pin)
const PIN_NOTE = { area: 'এলাকার মাঝখান ধরে — ঠিক দরজা চাইলে পিন দিন', gps: 'ফোনের GPS থেকে — ঠিক জায়গা', pin: 'ম্যাপে পিন দেওয়া — ঠিক জায়গা' };
const PIN_NOTE_EN = { area: 'Area centre — drop a pin for the exact door', gps: 'From phone GPS — exact spot', pin: 'Pinned on the map — exact spot' };

/** "line, place · upazila · district" for any { locationId, line } (falls back to the old text). */
export function addressText(tree, addr = {}, lang = 'bn') {
    const row = addr.locationId && findLocation(tree, addr.locationId);
    return [addr.line?.trim(), row && pathText(row, lang)].filter(Boolean).join(', ') || addr.address || '';
}

export default function AddressFields({ value = {}, onChange, areaLabel, lineLabel, linePlaceholder, placeWord = 'দোকানে', by = '' }) {
    const st = useStore();
    const { L } = st;
    const tree = st.adm_locations || [];
    const [busy, setBusy] = useState(false);
    const [ask, setAsk] = useState(null); // { kind: 'gps' | 'pin', row, at } — waiting for "ঠিক আছে?"
    const [mapOpen, setMapOpen] = useState(false);
    const send = (patch) => {
        const next = { ...value, ...patch };
        onChange(next, addressText(tree, next));
    };
    const exact = value.pinFrom === 'gps' || value.pinFrom === 'pin';

    // 1 — on the spot: GPS → nearest area → confirm
    const here = () => {
        if (!navigator.geolocation) return st.notify?.(L('এই ফোনে জায়গা বের করা যায় না — নিচে এলাকা খুঁজে বাছুন', 'This phone cannot find its location — search the area below'));
        setBusy(true);
        navigator.geolocation.getCurrentPosition(
            (p) => {
                setBusy(false);
                const at = { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) };
                setAsk({ kind: 'gps', at, row: nearestLocation(tree, at)?.row || null });
            },
            () => (setBusy(false), st.notify?.(L('জায়গা পাওয়া গেল না — ফোনের Location চালু করে আবার চাপুন, বা নিচে এলাকা খুঁজুন', 'Location not found — turn on phone Location and tap again, or search the area below'))),
            { enableHighAccuracy: true, timeout: 10000 },
        );
    };
    // 2 — area picked: its centre is the rough point, unless an exact pin is already inside / near it
    const pickArea = (id) => {
        const c = id && centerOf(tree, id);
        const keepPin = exact && c && kmBetween(c, value) < 3;
        send({ locationId: id, ...(keepPin || !c ? {} : { lat: c.lat, lng: c.lng, pinFrom: 'area' }) });
    };
    // 3 — pin moved: keep it; if it fell into another area, ask before changing the area
    const movePin = (at) => {
        const near = nearestLocation(tree, at);
        const cur = value.locationId && findLocation(tree, value.locationId);
        // no area yet → the pin fills it (nothing to overwrite, nothing to ask)
        if (!cur) return send({ ...at, pinFrom: 'pin', ...(near && near.row.type !== 'district' ? { locationId: near.row.id } : {}) });
        send({ ...at, pinFrom: 'pin' });
        const inside = !cur || !near || near.row.trail.some((n) => n.id === cur.id) || cur.trail.some((n) => n.id === near.row.id);
        if (!inside && near.row.type !== 'district') setAsk({ kind: 'pin', at, row: near.row });
    };
    const accept = () => {
        if (ask.kind === 'gps') send({ ...ask.at, pinFrom: 'gps', ...(ask.row ? { locationId: ask.row.id } : {}) });
        else send({ locationId: ask.row.id });
        setAsk(null);
    };

    const askBox = ask && (
        <div role="status" className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900 ring-1 ring-brand-200">
            {ask.kind === 'gps' ? (
                ask.row ? (
                    <p>
                        {L('আপনি আছেন', 'You are at')}: <b>{pathText(ask.row, st.lang)}</b> — {L('ঠিক আছে?', 'is that right?')}
                    </p>
                ) : (
                    <p>{L('জায়গা পাওয়া গেছে, কিন্তু এর এলাকা লিস্টে নেই — পিন রাখছি, নিচে এলাকা খুঁজে বাছুন (না পেলে নতুন যোগ করুন)।', 'Location found, but its area is not in the list — keeping the pin; search the area below (add a new one if missing).')}</p>
                )
            ) : (
                <p>
                    {L('পিন এখন', 'The pin is now in')} <b>{pathText(ask.row, st.lang)}</b> {L('এলাকায় — এলাকাও বদলে এটা করব?', '— change the area to this too?')}
                </p>
            )}
            <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={accept}><Check className="h-4 w-4" /> {ask.kind === 'gps' && !ask.row ? L('পিন রাখুন', 'Keep pin') : L('হ্যাঁ', 'Yes')}</Button>
                <Button size="sm" variant="outline" onClick={() => setAsk(null)}><X className="h-4 w-4" /> {L('না', 'No')}</Button>
            </div>
        </div>
    );

    return (
        <div className="space-y-3">
            <Button variant="outline" className="w-full justify-center" onClick={here} disabled={busy}>
                <LocateFixed className="h-4 w-4" /> {busy ? L('জায়গা খুঁজছি…', 'Finding location…') : L(`এখন ${placeWord}ই আছি — এই জায়গা নিন`, 'I am there now — use this location')}
            </Button>

            {ask?.kind === 'gps' && askBox}

            <Field label={areaLabel || L('এলাকা', 'Area')}>
                <LocationPick value={value.locationId || null} onChange={pickArea} allowCreate by={by} />
            </Field>
            <Field label={lineLabel || L('বাসা / রোড / চিহ্ন', 'House / road / landmark')}>
                <Input value={value.line || ''} onChange={(e) => send({ line: e.target.value })} placeholder={linePlaceholder || L('যেমন: হাসপাতাল রোড, মসজিদের পাশে, ২ তলা', 'e.g. Hospital Road, next to the mosque, 2nd floor')} />
            </Field>

            {/* where it sits on the map — filled by itself; the map is there from the start for people who know maps */}
            <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                        {value.lat != null ? (
                            <>
                                {exact && <Check className="h-3.5 w-3.5 text-emerald-600" />} {L('ম্যাপে', 'On map')}: {L(PIN_NOTE[value.pinFrom] || PIN_NOTE.area, PIN_NOTE_EN[value.pinFrom] || PIN_NOTE_EN.area)}
                            </>
                        ) : (
                            L('ম্যাপ চেনেন? ম্যাপ থেকেও বাছতে পারেন', 'Know maps? You can pick from the map too')
                        )}
                    </span>
                    <Button variant="link" size="sm" onClick={() => setMapOpen((o) => !o)}>
                        <MapIcon className="h-4 w-4" /> {mapOpen ? L('ম্যাপ বন্ধ', 'Close map') : value.lat == null ? L('ম্যাপ থেকে বাছুন', 'Pick from map') : exact ? L('ম্যাপে দেখুন', 'See on map') : L('ঠিক জায়গায় পিন দিন', 'Pin the exact spot')}
                    </Button>
                </div>
                {mapOpen && (
                    <Suspense fallback={<div className="h-[280px] animate-pulse rounded-xl bg-slate-100" />}>
                        {(() => {
                            const at = (value.lat != null ? { lat: value.lat, lng: value.lng } : centerOf(tree, value.locationId) || BD_CENTER);
                            return <PinMap lat={at.lat} lng={at.lng} zoom={value.lat != null ? 17 : value.locationId ? 15 : 7} onMove={movePin} />;
                        })()}
                        <p className="mt-1 text-xs text-muted">{L('ম্যাপ সরিয়ে মাঝের পিনটা দরজার ওপর আনুন — এলাকা নিজে বসবে', 'Move the map so the middle pin sits on the door — the area fills itself')}</p>
                        {ask?.kind === 'pin' && <div className="mt-2">{askBox}</div>}
                    </Suspense>
                )}
            </div>
        </div>
    );
}
