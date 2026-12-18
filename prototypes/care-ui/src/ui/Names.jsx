// Shared name display: medicines, generics, hospitals / clinics / areas.
// Use these instead of hand-rolled `{m.brand}` / `{h.name}` markup on patient-facing screens.
//
//   <MedName med={m} />                      English as on the box (staff portals)
//   <MedName med={m} bn />                   + small Bangla pronunciation line (patient, landing, community)
//   <MedName med={m} bn strength />          appends the strength when the brand does not already carry it
//   <GenericName med={m} bn />               "Paracetamol + Caffeine · প্যারাসিটামল + ক্যাফেইন"
//   <PlaceName place={h} />                  bn mode → Bangla big + English small; en mode → reverse
//   <AreaName area="Mirpur 10" />            "মিরপুর ১০" / "Mirpur 10"
//
// Text-only helpers live in src/lib/names.js (medEn, medBn, genericBn, placeLabel, areaText).

import { cx } from '../lib/format';
import { areaText, genericBn, genericEn, medBn, medEn, placeLabel } from '../lib/names';
import { useStore } from '../mock/store';

const withStrength = (m, on) => {
    const en = medEn(m);
    const s = on && m?.strength && m.strength !== '—' ? m.strength : '';
    if (!s) return en;
    const num = s.match(/[\d.]+/)?.[0];
    return num && en.includes(num) ? en : `${en} ${s}`;
};

/** Medicine name: English main line (+ Bangla small line when `bn`). `children` render after the English (badges). */
export function MedName({ med, bn = false, strength = false, className, mainClassName = 'font-semibold', bnClassName, truncate = true, children }) {
    const bnText = bn ? medBn(med) : '';
    return (
        <span className={cx('block min-w-0', className)}>
            <span className={cx('flex min-w-0 items-center gap-1.5', mainClassName)}>
                <span className={cx(truncate && 'truncate')} lang="en">
                    {withStrength(med, strength)}
                </span>
                {children}
            </span>
            {bnText && (
                <span lang="bn" className={cx('block text-xs font-normal leading-snug text-muted', truncate && 'truncate', bnClassName)}>
                    {bnText}
                </span>
            )}
        </span>
    );
}

/** Generic name: English, plus Bangla after a dot when `bn` (patient screens). */
export function GenericName({ med, bn = false, className }) {
    const en = genericEn(med);
    const b = bn ? genericBn(med) : '';
    if (!en) return null;
    return (
        <span className={className}>
            <span lang="en">{en}</span>
            {b && b !== en && (
                <>
                    {' · '}
                    <span lang="bn">{b}</span>
                </>
            )}
        </span>
    );
}

/** Text version for places where markup is not possible (option labels, toasts). */
export const genericText = (med, bn = false) => {
    const en = genericEn(med);
    const b = bn ? genericBn(med) : '';
    return b && b !== en ? `${en} · ${b}` : en;
};

/** Hospital / clinic / diagnostic / pharmacy name: app-language name big, the other language small. */
export function PlaceName({ place, className, mainClassName = 'font-semibold', subClassName, inline = false, children }) {
    const { lang } = useStore();
    const { main, sub } = placeLabel(place, lang);
    if (inline)
        return (
            <span className={className}>
                <span className={mainClassName}>{main}</span>
                {sub && <span className={cx('ml-1 text-xs font-normal text-muted', subClassName)}>{sub}</span>}
            </span>
        );
    return (
        <span className={cx('block min-w-0', className)}>
            <span className={cx('flex min-w-0 items-center gap-1.5', mainClassName)}>
                <span className="min-w-0">{main}</span>
                {children}
            </span>
            {sub && <span className={cx('block text-xs font-normal leading-snug text-muted', subClassName)}>{sub}</span>}
        </span>
    );
}

/** Area / place word in the app language ("মিরপুর ১০" / "Mirpur 10"). Pass a row with {area, areaBn} or a string. */
export function AreaName({ area, className }) {
    const { lang } = useStore();
    return <span className={className}>{areaText(area, lang)}</span>;
}
