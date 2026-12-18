// Small drawn scenes for the homepage service cards (our own SVG — light, sharp at any size, no stock photos).
// <CardArt k="doctor" /> shows a real photo when one is dropped at public/img/home/<k>.webp, else the drawing.
// Colours: fixed soft fills that read on light AND dark cards (no pure white panels), skin tones warm.

import { useState } from 'react';

const SKIN = '#e9b48a';
const SKIN2 = '#c98d63';
const INK = '#1f2937';

function Doctor() {
    return (
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="#d6efe6" />
            <path d="M28 118 C 30 88, 44 78, 60 78 C 76 78, 90 88, 92 118 Z" fill="#ffffff" stroke="#cbd5e1" />
            <path d="M52 78 L60 92 L68 78" fill="#0e644f" />
            <rect x="53" y="64" width="14" height="16" rx="5" fill={SKIN} />
            <circle cx="60" cy="50" r="17" fill={SKIN} />
            <path d="M43 48 C 43 32, 77 30, 77 48 C 72 40, 50 40, 43 48 Z" fill={INK} />
            <circle cx="54" cy="51" r="1.8" fill={INK} />
            <circle cx="66" cy="51" r="1.8" fill={INK} />
            <path d="M55 58 Q 60 62 65 58" fill="none" stroke="#9a3412" strokeWidth="1.8" strokeLinecap="round" />
            {/* stethoscope */}
            <path d="M48 80 C 44 92, 48 100, 56 102" fill="none" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M72 80 C 76 90, 74 98, 68 102" fill="none" stroke="#334155" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="62" cy="104" r="4.5" fill="#94a3b8" stroke="#334155" strokeWidth="2" />
            <rect x="74" y="94" width="10" height="4" rx="1" fill="#0e644f" />
        </svg>
    );
}

function Queue() {
    return (
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="#dbeafe" />
            {/* the serial board on the chamber wall */}
            <rect x="26" y="24" width="68" height="46" rx="8" fill="#0f3b33" />
            <text x="60" y="41" textAnchor="middle" fontSize="8" fill="#a7f3d0" fontFamily="sans-serif">এখন চলছে</text>
            <text x="60" y="62" textAnchor="middle" fontSize="20" fontWeight="700" fill="#ffffff" fontFamily="sans-serif">৭</text>
            {/* phone with the same number */}
            <rect x="66" y="58" width="30" height="50" rx="6" fill="#1e293b" />
            <rect x="69" y="63" width="24" height="40" rx="3" fill="#e0f2fe" />
            <text x="81" y="80" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0369a1" fontFamily="sans-serif">৭</text>
            <rect x="72" y="86" width="18" height="3" rx="1.5" fill="#7dd3fc" />
            <rect x="72" y="92" width="12" height="3" rx="1.5" fill="#bae6fd" />
            {/* clock */}
            <circle cx="40" cy="88" r="14" fill="#ffffff" stroke="#0369a1" strokeWidth="3" />
            <path d="M40 80 L40 88 L46 91" fill="none" stroke="#0369a1" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
    );
}

function Medicine() {
    return (
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="#dcfce7" />
            {/* bottle */}
            <rect x="30" y="40" width="30" height="52" rx="7" fill="#f59e0b" />
            <rect x="33" y="30" width="24" height="12" rx="3" fill="#ffffff" stroke="#e2e8f0" />
            <rect x="33" y="56" width="24" height="20" rx="2" fill="#fffbeb" />
            <path d="M41 66 h8 M45 62 v8" stroke="#16a34a" strokeWidth="2.6" strokeLinecap="round" />
            {/* blister strip */}
            <g transform="rotate(-14 82 70)">
                <rect x="62" y="52" width="38" height="44" rx="5" fill="#e2e8f0" stroke="#cbd5e1" />
                {[0, 1, 2].map((r) => [0, 1].map((c) => <ellipse key={`${r}${c}`} cx={73 + c * 16} cy={62 + r * 12} rx="5.5" ry="4" fill={r === 2 && c === 1 ? '#e2e8f0' : '#ffffff'} stroke="#94a3b8" />))}
            </g>
            {/* capsule */}
            <g transform="rotate(35 46 100)">
                <rect x="34" y="95" width="26" height="10" rx="5" fill="#ef4444" />
                <rect x="47" y="95" width="13" height="10" rx="5" fill="#ffffff" />
            </g>
        </svg>
    );
}

function Family() {
    return (
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="#ffe4e6" />
            {/* grandmother */}
            <path d="M18 118 C 20 92, 30 84, 44 84 C 58 84, 66 92, 68 118 Z" fill="#7c3aed" opacity=".85" />
            <circle cx="43" cy="66" r="14" fill={SKIN2} />
            <path d="M28 66 C 26 46, 60 44, 58 64 C 54 54, 34 54, 28 66 Z" fill="#e5e7eb" />
            <path d="M27 66 C 26 80, 30 86, 34 88 M59 66 C 60 80, 56 86, 52 88" stroke="#e5e7eb" strokeWidth="5" fill="none" strokeLinecap="round" />
            <circle cx="38" cy="67" r="1.5" fill={INK} />
            <circle cx="48" cy="67" r="1.5" fill={INK} />
            <path d="M39 73 Q 43 76 47 73" fill="none" stroke="#7c2d12" strokeWidth="1.5" strokeLinecap="round" />
            {/* child */}
            <path d="M66 118 C 68 100, 74 94, 84 94 C 94 94, 100 100, 102 118 Z" fill="#0ea5e9" />
            <circle cx="84" cy="80" r="11" fill={SKIN} />
            <path d="M73 78 C 73 66, 95 66, 95 78 C 90 72, 78 72, 73 78 Z" fill={INK} />
            <circle cx="80" cy="81" r="1.4" fill={INK} />
            <circle cx="88" cy="81" r="1.4" fill={INK} />
            <path d="M81 86 Q 84 88 87 86" fill="none" stroke="#7c2d12" strokeWidth="1.4" strokeLinecap="round" />
            {/* heart + bell (reminder) */}
            <path d="M92 34 C 86 26, 76 32, 82 40 L 92 48 L 102 40 C 108 32, 98 26, 92 34 Z" fill="#f43f5e" />
        </svg>
    );
}

function Packet() {
    return (
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="#fef3c7" />
            {/* box */}
            <path d="M28 52 L60 38 L92 52 L60 66 Z" fill="#fcd34d" />
            <path d="M28 52 L28 88 L60 102 L60 66 Z" fill="#f59e0b" />
            <path d="M92 52 L92 88 L60 102 L60 66 Z" fill="#d97706" />
            <path d="M44 45 L76 59 L76 70" fill="none" stroke="#fff7ed" strokeWidth="4" />
            {/* label with + */}
            <rect x="36" y="72" width="16" height="12" rx="2" fill="#fff7ed" transform="skewY(24)" />
            {/* calendar tag: every month */}
            <rect x="74" y="20" width="28" height="26" rx="5" fill="#ffffff" stroke="#e2e8f0" />
            <rect x="74" y="20" width="28" height="8" rx="4" fill="#ef4444" />
            <text x="88" y="42" textAnchor="middle" fontSize="11" fontWeight="700" fill={INK} fontFamily="sans-serif">১</text>
        </svg>
    );
}

function Community() {
    return (
        <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden="true">
            <circle cx="60" cy="60" r="50" fill="#ede9fe" />
            {/* two speech bubbles */}
            <path d="M22 34 h50 a8 8 0 0 1 8 8 v22 a8 8 0 0 1 -8 8 h-30 l-12 10 v-10 h-8 a8 8 0 0 1 -8 -8 v-22 a8 8 0 0 1 8 -8 z" fill="#ffffff" stroke="#c4b5fd" strokeWidth="2" />
            <rect x="30" y="44" width="38" height="4" rx="2" fill="#a78bfa" />
            <rect x="30" y="54" width="26" height="4" rx="2" fill="#ddd6fe" />
            <path d="M98 58 h-38 a8 8 0 0 0 -8 8 v18 a8 8 0 0 0 8 8 h22 l10 9 v-9 h6 a8 8 0 0 0 8 -8 v-18 a8 8 0 0 0 -8 -8 z" fill="#7c3aed" />
            <path d="M70 72 l5 5 l10 -10" fill="none" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            {/* blood drop */}
            <path d="M30 88 C 30 88, 22 98, 22 103 a8 8 0 0 0 16 0 C 38 98, 30 88, 30 88 Z" fill="#ef4444" />
        </svg>
    );
}

export const SCENES = { doctor: Doctor, queue: Queue, medicine: Medicine, family: Family, packet: Packet, community: Community };

/* ---------------------------------------------------------------- mini objects (service tiles, 64×64) */
// Real-shaped little things (a stethoscope, a capsule, a flask…) instead of line icons — read at a glance, warmer.

const M = ({ children, bg }) => (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill={bg} />
        {children}
    </svg>
);

export const MINI = {
    doctor: () => (
        <M bg="#d6efe6">
            <path d="M20 14 v12 a10 10 0 0 0 20 0 v-12" fill="none" stroke="#334155" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="20" cy="13" r="2.6" fill="#0e644f" />
            <circle cx="40" cy="13" r="2.6" fill="#0e644f" />
            <path d="M30 36 v6 a8 8 0 0 0 16 0 v-4" fill="none" stroke="#334155" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="46" cy="35" r="6" fill="#94a3b8" stroke="#334155" strokeWidth="2.6" />
            <circle cx="46" cy="35" r="2.2" fill="#e2e8f0" />
        </M>
    ),
    medicine: () => (
        <M bg="#dcfce7">
            <g transform="rotate(-35 26 30)">
                <rect x="12" y="24" width="30" height="13" rx="6.5" fill="#ef4444" />
                <rect x="27" y="24" width="15" height="13" rx="6.5" fill="#f8fafc" />
                <rect x="27" y="24" width="4" height="13" fill="#f8fafc" />
                <rect x="15" y="27" width="8" height="2.5" rx="1.2" fill="#fca5a5" />
            </g>
            <circle cx="43" cy="43" r="9" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
            <path d="M36 43 h14" stroke="#cbd5e1" strokeWidth="1.8" />
        </M>
    ),
    lab: () => (
        <M bg="#ede9fe">
            <path d="M26 12 h12 M28 12 v13 l-11 19 a4 4 0 0 0 3.5 6 h23 a4 4 0 0 0 3.5 -6 l-11 -19 v-13" fill="#f8fafc" stroke="#475569" strokeWidth="2.6" strokeLinejoin="round" />
            <path d="M21 38 h22 l4 7 a3 3 0 0 1 -2.6 4.5 h-24.8 a3 3 0 0 1 -2.6 -4.5 z" fill="#8b5cf6" />
            <circle cx="29" cy="43" r="1.8" fill="#ddd6fe" />
            <circle cx="36" cy="45" r="1.3" fill="#ddd6fe" />
            <circle cx="40" cy="30" r="2" fill="#c4b5fd" />
            <circle cx="44" cy="24" r="1.4" fill="#c4b5fd" />
        </M>
    ),
    hospital: () => (
        <M bg="#e0f2fe">
            <rect x="14" y="22" width="36" height="28" rx="2" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="22" y="12" width="20" height="14" rx="2" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
            <path d="M32 14.5 v9 M27.5 19 h9" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" />
            {[18, 26, 38, 46].map((x) => (
                <rect key={x} x={x - 2} y="29" width="5" height="5" rx="1" fill="#7dd3fc" />
            ))}
            {[18, 46].map((x) => (
                <rect key={`b${x}`} x={x - 2} y="38" width="5" height="5" rx="1" fill="#7dd3fc" />
            ))}
            <rect x="28" y="38" width="8" height="12" rx="1" fill="#0369a1" />
        </M>
    ),
    nursing: () => (
        <M bg="#ffe4e6">
            <path d="M14 30 c0 -8 8 -13 18 -13 s18 5 18 13 v4 h-36 z" fill="#f8fafc" stroke="#fda4af" strokeWidth="1.5" />
            <path d="M32 20 v9 M27.5 24.5 h9" stroke="#e11d48" strokeWidth="3" strokeLinecap="round" />
            <path d="M18 44 c0 -4 6 -6 9 -2 l5 5 l5 -5 c3 -4 9 -2 9 2 c0 5 -8 9 -14 13 c-6 -4 -14 -8 -14 -13 z" fill="#f43f5e" />
        </M>
    ),
    physio: () => (
        <M bg="#fef3c7">
            <circle cx="30" cy="14" r="5" fill={SKIN} />
            <path d="M30 20 l2 14 l10 8" fill="none" stroke="#d97706" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M31 25 l-12 -4 M31 25 l12 -8" fill="none" stroke="#d97706" strokeWidth="4" strokeLinecap="round" />
            <path d="M32 34 l-8 14" fill="none" stroke="#92400e" strokeWidth="5" strokeLinecap="round" />
            <path d="M42 42 l8 4" fill="none" stroke="#92400e" strokeWidth="5" strokeLinecap="round" />
            <rect x="10" y="52" width="44" height="3" rx="1.5" fill="#fbbf24" />
        </M>
    ),
};

/* ---------------------------------------------------------------- people & places for the portal grid (64×64) */

const Face = ({ x = 32, y = 26, r = 9, skin = SKIN, hair = INK, cap, scarf }) => (
    <>
        {scarf && <path d={`M${x - r - 3} ${y + 2} c0 -${r + 6} ${2 * r + 6} -${r + 6} ${2 * r + 6} 0 v${r + 6} h-${2 * r + 6} z`} fill={scarf} />}
        <circle cx={x} cy={y} r={r} fill={skin} />
        {!scarf && !cap && <path d={`M${x - r} ${y - 1} c0 -${r} ${2 * r} -${r} ${2 * r} 0 c-3 -4 -${2 * r - 6} -4 -${2 * r} 0 z`} fill={hair} />}
        {cap && <path d={`M${x - r - 1} ${y - 3} c0 -${r - 1} ${2 * r + 2} -${r - 1} ${2 * r + 2} 0 z`} fill={cap} />}
        <circle cx={x - r / 3} cy={y + 1} r="1.1" fill={INK} />
        <circle cx={x + r / 3} cy={y + 1} r="1.1" fill={INK} />
        <path d={`M${x - 2.5} ${y + 4.5} q2.5 2 5 0`} fill="none" stroke="#7c2d12" strokeWidth="1.2" strokeLinecap="round" />
    </>
);
const Body = ({ x = 32, color, w = 24 }) => <path d={`M${x - w / 2} 62 c0 -14 6 -20 ${w / 2} -20 s${w / 2} 6 ${w / 2} 20 z`} fill={color} />;

export const PEOPLE = {
    patient: () => (
        <M bg="#ffe4e6">
            <Body x={24} color="#e11d48" w={22} />
            <Face x={24} y={30} r={8} scarf="#fda4af" />
            <Body x={44} color="#0ea5e9" w={16} />
            <Face x={44} y={36} r={6.5} />
        </M>
    ),
    doctor: () => (
        <M bg="#e0f2fe">
            <Body color="#f8fafc" />
            <path d="M28 42 l4 7 l4 -7" fill="#0e644f" />
            <Face />
            <path d="M24 44 c-2 7 0 11 6 12" fill="none" stroke="#334155" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="31" cy="56" r="2.4" fill="#94a3b8" />
        </M>
    ),
    pharmacy: () => (
        <M bg="#d6efe6">
            <rect x="14" y="26" width="36" height="24" rx="2" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.2" />
            <path d="M12 26 l4 -10 h32 l4 10 z" fill="#0e644f" />
            {[16, 24, 32, 40].map((x, i) => (
                <path key={x} d={`M${x} 26 l2 -10 h4 l-2 10 z`} fill={i % 2 ? '#0e644f' : '#f8fafc'} opacity=".9" />
            ))}
            <path d="M32 30 v8 M28 34 h8" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" />
            <rect x="18" y="41" width="10" height="9" rx="1" fill="#a7f3d0" />
            <rect x="36" y="41" width="10" height="9" rx="1" fill="#a7f3d0" />
        </M>
    ),
    rural: () => (
        <M bg="#dcfce7">
            <Body color="#65a30d" />
            <Face cap="#f8fafc" />
            <path d="M48 20 c-6 -2 -10 4 -8 10 c6 0 10 -4 8 -10 z" fill="#22c55e" />
            <path d="M40 30 l6 -7" stroke="#15803d" strokeWidth="1.5" />
        </M>
    ),
    supplier: () => (
        <M bg="#fef3c7">
            <rect x="8" y="24" width="30" height="20" rx="2" fill="#f59e0b" />
            <path d="M38 30 h10 l7 8 v6 h-17 z" fill="#d97706" />
            <rect x="41" y="32" width="7" height="5" rx="1" fill="#fde68a" />
            <circle cx="18" cy="46" r="5" fill="#334155" />
            <circle cx="46" cy="46" r="5" fill="#334155" />
            <circle cx="18" cy="46" r="2" fill="#cbd5e1" />
            <circle cx="46" cy="46" r="2" fill="#cbd5e1" />
            <rect x="13" y="28" width="9" height="8" fill="#fcd34d" />
            <rect x="24" y="28" width="9" height="8" fill="#fcd34d" />
        </M>
    ),
    lab: () => (
        <M bg="#ede9fe">
            <path d="M28 14 l8 -2 l6 22 l-8 2 z" fill="#475569" />
            <rect x="24" y="34" width="20" height="6" rx="2" fill="#64748b" />
            <path d="M20 50 h26 M30 40 v10" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
            <circle cx="42" cy="40" r="3" fill="#8b5cf6" />
            <rect x="12" y="44" width="10" height="6" rx="1" fill="#c4b5fd" />
        </M>
    ),
    nurse: () => (
        <M bg="#fce7f3">
            <Body color="#f472b6" />
            <Face />
            <path d="M22 20 c0 -5 20 -5 20 0 l-2 3 h-16 z" fill="#f8fafc" stroke="#f9a8d4" strokeWidth="1" />
            <path d="M32 16.5 v4 M30 18.5 h4" stroke="#e11d48" strokeWidth="1.6" strokeLinecap="round" />
        </M>
    ),
    partner: () => (
        <M bg="#f1f5f9">
            <path d="M32 12 c-8 0 -13 6 -13 13 c0 9 13 22 13 22 s13 -13 13 -22 c0 -7 -5 -13 -13 -13 z" fill="#0e644f" />
            <circle cx="32" cy="25" r="5" fill="#f8fafc" />
            <ellipse cx="32" cy="52" rx="14" ry="3.5" fill="#cbd5e1" />
        </M>
    ),
};

/* ---------------------------------------------------------------- sample avatars (drawings — never photos of "real" users) */

export const AVATARS = {
    family: () => (
        <M bg="#ffe4e6">
            <Body color="#be123c" w={30} />
            <Face y={28} r={10} scarf="#fb7185" />
        </M>
    ),
    shop: () => (
        <M bg="#d6efe6">
            <Body color="#0e644f" w={30} />
            <Face y={28} r={10} cap="#f8fafc" skin={SKIN2} />
            <path d="M25 33 q7 9 14 0 v4 q-7 6 -14 0 z" fill="#475569" />
        </M>
    ),
    doctor: () => (
        <M bg="#e0f2fe">
            <Body color="#f8fafc" w={30} />
            <path d="M28 44 l4 6 l4 -6" fill="#0369a1" />
            <Face y={28} r={10} />
            <circle cx="28.5" cy="29" r="3" fill="none" stroke="#334155" strokeWidth="1.2" />
            <circle cx="35.5" cy="29" r="3" fill="none" stroke="#334155" strokeWidth="1.2" />
            <path d="M31.5 29 h1" stroke="#334155" strokeWidth="1.2" />
        </M>
    ),
};

/** Real photo at /img/home/<k>.webp when present (owner drops it in), else our drawing. */
export function CardArt({ k, className }) {
    const [photo, setPhoto] = useState(true);
    const Scene = SCENES[k];
    return (
        <span className={className}>
            {photo && (
                <img src={`img/home/${k}.webp`} alt="" loading="lazy" onError={() => setPhoto(false)} className="absolute inset-0 h-full w-full object-cover" />
            )}
            {!photo && Scene && <Scene />}
        </span>
    );
}
