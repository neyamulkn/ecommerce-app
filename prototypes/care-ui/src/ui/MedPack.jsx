// Medicine picture, reusable on every screen (POS cards, catalog, labels …).
// Priority: the shop's own photo (`med.photo`, a small data URL) → master catalog `med.imageUrl` → a generated pack
// illustration drawn from the dosage form (box, strip, bottle, syrup, vial, sachet, tube, inhaler), tinted with a stable
// colour from the company name and labelled with brand + strength. Generic drawings only — never real packaging or logos.
// Inline SVG colours are not re-mapped by the dark theme, so a pack looks the same (like a real object) in both themes.

import { useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { lx } from '../lib/format';

const PALETTE = ['#0f766e', '#1d4ed8', '#7c3aed', '#be123c', '#b45309', '#047857', '#0369a1', '#4338ca', '#a21caf', '#c2410c', '#15803d', '#475569'];

/** Company name → stable brand colour (hex). */
export function brandHex(company = '') {
    let h = 0;
    for (const ch of String(company)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return PALETTE[h % PALETTE.length];
}

/** Dosage form (+ pack) → which drawing to use. */
export function packKind(med = {}) {
    const f = String(med.form || '').toLowerCase();
    const units = (med.pack || []).map((p) => p.unit);
    if (/inhal/.test(f)) return 'inhaler';
    if (/inject|vial|ampoule/.test(f) || units.includes('Vial') || units.includes('Ampoule')) return 'vial';
    if (/syrup|suspension|elixir/.test(f)) return 'syrup';
    if (/cream|ointment|gel|tube/.test(f) || units.includes('Tube')) return 'tube';
    if (/sachet|powder|ors/.test(f) || units.includes('Sachet')) return 'sachet';
    if (/liquid|drop|solution|lotion|bottle/.test(f)) return 'bottle';
    if (/tab|cap/.test(f)) return units.includes('Strip') ? (med.posUnit === 'Box' ? 'box' : 'strip') : units.includes('Bottle') ? 'bottle' : 'box';
    return 'box';
}

const short = (s, n) => {
    const t = String(s || '').trim();
    return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** Brand without the trailing strength ("Napa 500" → "Napa", "Seclo 20" → "Seclo"). */
const brandWord = (brand = '') => brand.replace(/\s+[\d.,/]+\s*(mg|ml|g|iu)?$/i, '').trim() || brand;

function Label({ x, y, w, brand, strength, dark = '#0f172a', size = 9 }) {
    const b = short(brandWord(brand), Math.max(5, Math.floor(w / (size * 0.62))));
    return (
        <g fontFamily="'Noto Sans Bengali', system-ui, sans-serif" textAnchor="middle">
            <text x={x} y={y} fontSize={size} fontWeight="700" fill={dark}>
                {b}
            </text>
            {strength && strength !== '—' && (
                <text x={x} y={y + size + 1} fontSize={size - 2.5} fontWeight="600" fill={dark} opacity="0.75">
                    {short(strength, 11)}
                </text>
            )}
        </g>
    );
}

/** Generated pack illustration. `kind` overrides the form-based choice. */
export function MedPack({ med, kind: kind0, className, title }) {
    const kind = kind0 || packKind(med);
    const c = brandHex(med?.company);
    const brand = med?.brand || '';
    const strength = med?.strength || '';
    const capsule = /cap/i.test(med?.form || '');
    let body;
    switch (kind) {
        case 'strip':
            body = (
                <>
                    <rect x="10" y="14" width="76" height="68" rx="7" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
                    <rect x="10" y="14" width="76" height="20" rx="7" fill={c} />
                    <rect x="10" y="27" width="76" height="7" fill={c} />
                    <Label x={48} y={25} w={70} brand={brand} strength="" dark="#fff" size={10} />
                    {[0, 1].map((r) =>
                        [0, 1, 2, 3, 4].map((i) =>
                            capsule ? (
                                <rect key={`${r}${i}`} x={16 + i * 14} y={41 + r * 19} width="9" height="15" rx="4.5" fill="#fff" stroke="#cbd5e1" />
                            ) : (
                                <circle key={`${r}${i}`} cx={20.5 + i * 14} cy={49 + r * 19} r="5.5" fill="#fff" stroke="#cbd5e1" />
                            ),
                        ),
                    )}
                    <text x="48" y="80" textAnchor="middle" fontSize="6.5" fontWeight="600" fill="#475569" fontFamily="system-ui, sans-serif">
                        {short(strength, 14)}
                    </text>
                </>
            );
            break;
        case 'bottle':
            body = (
                <>
                    <rect x="34" y="8" width="28" height="12" rx="3" fill={c} />
                    <rect x="37" y="19" width="22" height="6" fill="#cbd5e1" />
                    <path d="M28 30 Q28 25 34 25 H62 Q68 25 68 30 V84 Q68 88 64 88 H32 Q28 88 28 84 Z" fill="#f8fafc" stroke="#94a3b8" />
                    <rect x="28" y="42" width="40" height="30" fill={c} opacity="0.14" />
                    <rect x="31" y="44" width="34" height="26" rx="3" fill="#fff" stroke={c} strokeWidth="1.5" />
                    <Label x={48} y={56} w={32} brand={brand} strength={strength} size={8.5} />
                </>
            );
            break;
        case 'syrup':
            body = (
                <>
                    <rect x="36" y="6" width="24" height="12" rx="2" fill={c} />
                    <path d="M40 18 H56 V24 Q66 28 66 38 V84 Q66 89 61 89 H35 Q30 89 30 84 V38 Q30 28 40 24 Z" fill="#92400e" />
                    <path d="M33 40 Q33 32 41 29" stroke="#fde68a" strokeOpacity=".35" strokeWidth="2" fill="none" />
                    <rect x="32" y="44" width="32" height="30" rx="3" fill="#fff" />
                    <rect x="32" y="44" width="32" height="7" rx="3" fill={c} />
                    <Label x={48} y={60} w={30} brand={brand} strength={strength} size={8} />
                </>
            );
            break;
        case 'vial':
            body = (
                <>
                    <rect x="36" y="12" width="24" height="12" rx="2" fill={c} />
                    <rect x="39" y="24" width="18" height="6" fill="#94a3b8" />
                    <path d="M33 34 Q33 30 38 30 H58 Q63 30 63 34 V82 Q63 86 59 86 H37 Q33 86 33 82 Z" fill="#e0f2fe" stroke="#7dd3fc" />
                    <rect x="35" y="46" width="26" height="26" rx="2" fill="#fff" stroke={c} />
                    <Label x={48} y={57} w={24} brand={brand} strength={strength} size={7} />
                </>
            );
            break;
        case 'sachet':
            body = (
                <>
                    <path d="M14 18 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 l4 -4 l4 4 V78 l-4 4 l-4 -4 l-4 4 l-4 -4 l-4 4 l-4 -4 l-4 4 l-4 -4 l-4 4 l-4 -4 l-4 4 l-4 -4 l-4 4 l-4 -4 l-4 4 l-4 -4 Z" fill={c} />
                    <rect x="20" y="32" width="56" height="34" rx="4" fill="#fff" />
                    <Label x={48} y={47} w={52} brand={brand} strength={strength} size={10} />
                </>
            );
            break;
        case 'tube':
            body = (
                <>
                    <path d="M18 30 H78 L72 70 Q71 74 67 74 H29 Q25 74 24 70 Z" fill={c} transform="rotate(-8 48 52)" />
                    <rect x="74" y="42" width="12" height="14" rx="2" fill="#334155" transform="rotate(-8 48 52)" />
                    <rect x="10" y="34" width="6" height="34" rx="1" fill="#cbd5e1" transform="rotate(-8 48 52)" />
                    <g transform="rotate(-8 48 52)">
                        <rect x="26" y="40" width="42" height="24" rx="3" fill="#fff" />
                        <Label x={47} y={51} w={40} brand={brand} strength={strength} size={8.5} />
                    </g>
                </>
            );
            break;
        case 'inhaler':
            body = (
                <>
                    <rect x="30" y="10" width="26" height="56" rx="8" fill={c} />
                    <path d="M30 60 H66 Q72 60 72 66 V80 Q72 86 66 86 H38 Q30 86 30 78 Z" fill="#cbd5e1" stroke="#94a3b8" />
                    <rect x="62" y="66" width="10" height="14" rx="2" fill="#64748b" />
                    <rect x="32" y="22" width="22" height="30" rx="3" fill="#fff" />
                    <Label x={43} y={34} w={20} brand={brand} strength={strength} size={6.5} />
                </>
            );
            break;
        default: // box
            body = (
                <>
                    <path d="M14 30 L30 16 H84 L68 30 Z" fill={c} opacity="0.75" />
                    <path d="M68 30 L84 16 V72 L68 86 Z" fill={c} opacity="0.55" />
                    <rect x="14" y="30" width="54" height="56" fill={c} />
                    <rect x="17" y="44" width="48" height="28" rx="2" fill="#fff" />
                    <Label x={41} y={56} w={44} brand={brand} strength={strength} size={9} />
                    <rect x="14" y="78" width="54" height="3" fill="#fff" opacity="0.35" />
                </>
            );
    }
    return (
        <svg viewBox="0 0 96 96" className={className} role="img" aria-label={title || `${brand} ${strength}`.trim()} xmlns="http://www.w3.org/2000/svg">
            <rect width="96" height="96" rx="14" fill={c} opacity="0.1" />
            {body}
        </svg>
    );
}

/**
 * Picture of a medicine: shop photo → catalog image → generated pack. `size` in px (square). Lazy-loads real images and
 * falls back to the pack drawing when an image fails.
 */
export function MedImage({ med, size = 48, className = '', rounded = 'rounded-xl', placeholder }) {
    const [broken, setBroken] = useState(false);
    // placeholder = the category's picture (Admin → ক্যাটাগরি → ছবি) for a medicine with no picture of its own
    const src = med?.photo || (!broken && med?.imageUrl) || placeholder || null;
    const box = `${rounded} shrink-0 overflow-hidden ${className}`;
    if (src)
        return (
            <span className={box} style={{ width: size, height: size, background: '#fff' }}>
                <img src={src} alt={med.brand} loading="lazy" decoding="async" width={size} height={size} className="h-full w-full object-contain" onError={() => setBroken(true)} />
            </span>
        );
    return (
        <span className={box} style={{ width: size, height: size }} aria-hidden>
            <MedPack med={med} className="h-full w-full" />
        </span>
    );
}

/**
 * Medicine picture standard (owner 2026-11-22): SQUARE on a white background — the pack is fitted inside, never cut
 * (a tall syrup bottle and a wide box both fit), centred with a small margin. One size in the prototype: 300×300
 * (POS cards, online shop grid; lists show it smaller). Real build makes 600 / 300 / 96 on the server.
 * WebP when the browser can make it (≈15–25 KB), else JPEG.
 */
export function squareImage(file, size = 300, quality = 0.82, margin = 0.06) {
    return new Promise((resolve, reject) => {
        if (!file || !/^image\//.test(file.type)) return reject(new Error('not an image'));
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error);
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('bad image'));
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, size, size);
                const box = size * (1 - margin * 2);
                const k = Math.min(box / img.width, box / img.height);
                const w = Math.max(1, Math.round(img.width * k));
                const h = Math.max(1, Math.round(img.height * k));
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(img, Math.round((size - w) / 2), Math.round((size - h) / 2), w, h);
                const webp = canvas.toDataURL('image/webp', quality);
                resolve(webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}


/**
 * Picture field for a medicine form (Admin master, a shop's new medicine): camera on phones / file on PC → small JPEG.
 * value = data URL (or a catalog image URL) · med = what is typed so far (shows the drawn pack until a photo is added).
 * Real build: upload to storage, keep the URL (POST /media, then imageUrl on the medicine).
 */
export function PhotoField({ value, onChange, med, label = lx('ছবি (ঐচ্ছিক)', 'Photo (optional)'), hint = lx('বক্স বা পাতার সামনের দিক — নাম পড়া যায় এমন', 'Front of the box or strip — with the name readable'), doneText = lx('ছবি দেওয়া আছে', 'Photo added'), className = '' }) {
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const onFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        setErr('');
        try {
            onChange(await squareImage(file, 300)); // always 300×300, white background
        } catch {
            setErr(lx('ছবিটা পড়া গেল না — আরেকটা দিন', 'Could not read that photo — try another'));
        } finally {
            setBusy(false);
        }
    };
    return (
        <div className={className}>
            <div className="mb-1 text-[13px] font-medium text-slate-700">{label}</div>
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-2.5 ring-1 ring-line">
                <MedImage med={{ ...(med || {}), photo: value || undefined, imageUrl: undefined }} size={56} />
                <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="text-xs text-muted">{value ? doneText : hint}</p>
                    <div className="flex flex-wrap gap-2">
                        <label className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-medium text-brand-700 ring-1 ring-brand-200 focus-within:ring-2 focus-within:ring-brand-500 hover:bg-brand-50">
                            <Camera className="h-4 w-4" /> {busy ? lx('সেভ হচ্ছে…', 'Saving…') : value ? lx('বদলান', 'Change') : lx('ছবি তুলুন / আপলোড', 'Take / upload photo')}
                            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} disabled={busy} />
                        </label>
                        {value && (
                            <button type="button" onClick={() => onChange('')} className="inline-flex h-10 items-center gap-1 rounded-lg px-2.5 text-sm text-rose-600 hover:bg-rose-50">
                                <Trash2 className="h-4 w-4" /> {lx('মুছুন', 'Remove')}
                            </button>
                        )}
                    </div>
                    {err && <p className="text-xs text-rose-600">{err}</p>}
                </div>
            </div>
        </div>
    );
}

/**
 * A medicine picture you can change like a profile photo: tap the picture (or its camera badge) → camera / file.
 * med.photo = the person's own photo, if any. resetText shows only when an own photo is set (back to Admin's picture).
 */
export function MedPhotoEdit({ med, placeholder, size = 72, rounded = 'rounded-2xl', onChange, onReset, resetText = lx('আগের ছবি', 'Previous photo'), className = '' }) {
    const [busy, setBusy] = useState(false);
    const onFile = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        setBusy(true);
        const img = await squareImage(file, 300).catch(() => null);
        setBusy(false);
        if (img) onChange(img);
    };
    return (
        <div className={`inline-flex shrink-0 flex-col items-center gap-1 ${className}`}>
            <label className={`relative inline-flex cursor-pointer ${busy ? 'opacity-60' : ''}`} aria-label={med?.photo ? lx('ছবি বদলান', 'Change photo') : lx('প্যাকেটের ছবি তুলুন', 'Take a photo of the pack')}>
                <MedImage med={med} size={size} placeholder={placeholder} rounded={rounded} className="ring-1 ring-line" />
                <span className="absolute -bottom-1.5 -right-1.5 grid h-9 w-9 place-items-center rounded-full bg-brand-700 text-white shadow ring-2 ring-white" aria-hidden="true">
                    <Camera className="h-[18px] w-[18px]" />
                </span>
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} disabled={busy} />
            </label>
            {med?.photo && onReset && (
                <button type="button" onClick={onReset} className="min-h-9 px-1 text-xs font-medium text-slate-600 underline">
                    {resetText}
                </button>
            )}
        </div>
    );
}

/** Light tint of the category colour (placeholder background when the category has no picture either). */
export const catTint = (category = '') => `${brandHex(category || 'General')}1f`;

/**
 * Big picture on top of a POS card (setting "ছবি: ওপরে বড়"). Order: shop photo → master image → the category's
 * picture (Admin) → a panel in the category's colour with the drawn pack (never a big empty box).
 */
export function MedCover({ med, placeholder, className = '' }) {
    const [broken, setBroken] = useState(false);
    const own = med?.photo || (!broken && med?.imageUrl) || null;
    const src = own || placeholder || null;
    if (src)
        return (
            <span className={`block overflow-hidden bg-white ${className}`}>
                <img src={src} alt={med.brand} loading="lazy" decoding="async" className={`h-full w-full ${own ? 'object-contain' : 'object-cover'}`} onError={() => setBroken(true)} /> {/* own pictures are square 300×300 → shown whole */}
            </span>
        );
    return (
        <span className={`grid place-items-center ${className}`} style={{ background: catTint(med?.category) }} aria-hidden>
            <MedPack med={med} className="h-[70%] w-auto" />
        </span>
    );
}
