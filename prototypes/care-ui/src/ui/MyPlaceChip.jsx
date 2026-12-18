// "আমার এলাকা" — where "কাছের দোকান / ল্যাব / ডাক্তার" and every distance are measured from (owner 2026-11-25).
// One line on the pages that list nearby places; tap → "এখন যেখানে আছি" (GPS, one tap — the area fills itself) or
// pick the area. Saved once (me_setPlace), every list follows. Nothing asked before people want it: until they set it,
// the demo point is used and the chip says so. Real build: the patient's saved address / the phone's location.

import { useState } from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { useStore } from '../mock/store';
import LocationPick from './LocationPick';
import { centerOf, findLocation, nearestLocation, pathText } from '../lib/locations';
import { cx } from '../lib/format';

export default function MyPlaceChip({ className }) {
    const st = useStore();
    const { L } = st;
    const tree = st.adm_locations || [];
    const place = st.my_place;
    const row = place?.locationId ? findLocation(tree, place.locationId) : null;
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);

    const gps = () => {
        if (!navigator.geolocation) return st.notify?.(L('এই ফোনে জায়গা বের করা যায় না — এলাকা খুঁজে বাছুন', 'This phone cannot find its location — search and pick your area'));
        setBusy(true);
        navigator.geolocation.getCurrentPosition(
            (p) => {
                setBusy(false);
                const at = { lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5) };
                const near = nearestLocation(tree, at);
                st.me_setPlace({ ...at, locationId: near && near.row.type !== 'district' ? near.row.id : null, pinFrom: 'gps' });
                setOpen(false);
            },
            () => (setBusy(false), st.notify?.(L('জায়গা পাওয়া গেল না — ফোনের Location চালু করুন, বা এলাকা খুঁজে বাছুন', 'Location not found — turn on phone Location, or search and pick your area'))),
            { enableHighAccuracy: true, timeout: 10000 },
        );
    };
    const pick = (id) => {
        const c = id && centerOf(tree, id);
        if (c) st.me_setPlace({ locationId: id, lat: c.lat, lng: c.lng, pinFrom: 'area' });
        setOpen(false);
    };

    return (
        <div className={cx('space-y-2', className)}>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full bg-white px-3.5 text-sm ring-1 ring-line hover:bg-slate-50">
                <MapPin className="h-4 w-4 shrink-0 text-brand-700" />
                <span className="truncate">
                    {row ? <>{L('আপনার এলাকা', 'Your area')}: <b className="font-semibold">{pathText(row)}</b></> : place ? <>{L('আপনার এলাকা', 'Your area')}: <b className="font-semibold">{L('এখনকার জায়গা', 'Current location')}</b></> : L(<>দূরত্ব দেখাচ্ছে <b className="font-semibold">মিরপুর ১০</b> (নমুনা) থেকে</>, <>Distance shown from <b className="font-semibold">Mirpur 10</b> (sample)</>)}
                </span>
                <span className="shrink-0 font-medium text-brand-700">· {place ? L('বদলান', 'Change') : L('আপনার এলাকা দিন', 'Set your area')}</span>
            </button>
            {open && (
                <div className="max-w-md space-y-2 rounded-2xl bg-white p-3 shadow-card ring-1 ring-line">
                    <button type="button" onClick={gps} disabled={busy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 text-[15px] font-semibold text-white disabled:opacity-60">
                        <LocateFixed className="h-4 w-4" /> {busy ? L('জায়গা খুঁজছি…', 'Finding location…') : L('এখন যেখানে আছি', 'Where I am now')}
                    </button>
                    <div className="text-center text-xs text-muted">{L('অথবা এলাকা খুঁজুন', 'Or search your area')}</div>
                    <LocationPick value={place?.locationId || null} onChange={pick} aria-label={L('আপনার এলাকা', 'Your area')} />
                </div>
            )}
        </div>
    );
}
