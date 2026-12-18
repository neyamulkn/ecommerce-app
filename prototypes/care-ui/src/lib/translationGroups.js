// Which translation group each part of the app loads — core's `group` (translations.group column).
// Every page loads `shared` (words 2+ portals use: Save, Search, বিক্রি …) + its own portal's group; when the same key
// is in both, the portal's value wins (core: TranslationController::getCachedTranslationMap orders shared first).
// Files: src/lang/<group>/<locale>.json — the same layout as core's Resources/lang/<group>/<locale>.json, so the real
// build copies src/lang/ into the module's Resources/lang/ and core's TranslationFileSeeder loads it.
// REAL BUILD: these names go into core's group list (one config, read by TranslationController + TranslationFileSeeder
// + the Admin → Languages group filter), and each portal layout passes its group to BackendTranslationProvider.
// Rules: docs/cross/core-reuse.md §৭.

export const SHARED_GROUP = 'shared';

/** URL start → group. Public pages (landing, login, links) use core's existing `frontend` group. */
export const PORTAL_GROUPS = {
    pharmacy: 'pharmacy',
    supplier: 'supplier',
    doctor: 'doctor',
    patient: 'patient',
    admin: 'admin',
    partner: 'partner',
    community: 'community',
    facility: 'facility',
    field: 'field',
};

export const PUBLIC_GROUP = 'frontend';

export const groupForPath = (pathname = '') => PORTAL_GROUPS[String(pathname).split('/')[1]] || PUBLIC_GROUP;
