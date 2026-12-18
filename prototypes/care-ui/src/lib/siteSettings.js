// Prototype stand-in for the core project's SettingsContext: core writes the site settings it gets from the API into
// localStorage "siteSettings" as { data: { site_settings, default_currency, currencies } }, and every core helper
// (shared/utils/currencyFormat.js, dateTimeFormat.js …) reads them from there. Here we write NKPharmix's settings once.
// REAL BUILD: delete this file — core's SettingsContext fills the same key from Admin → Settings / Currencies.
// Rules: docs/cross/core-reuse.md.

const KEY = 'siteSettings';
const VERSION = 1; // bump when the demo settings below change

const BDT = { code: 'BDT', name: 'Bangladeshi Taka', symbol: '৳', symbol_position: 'before', decimal_places: 0, thousand_separator: ',', decimal_separator: '.' };

export const NKPHARMIX_SETTINGS = {
    site_settings: {
        site_name: 'NKPharmix',
        default_language: 'bn',
        currency: 'BDT',
        date_format: 'd/m/Y',
        time_format: 'h:i A',
        business_timezone: 'Asia/Dhaka',
    },
    default_currency: BDT,
    currencies: [BDT],
};

/** Write the settings the core helpers read (only if missing or older). Safe in private mode. */
export function seedSiteSettings() {
    try {
        const cur = JSON.parse(localStorage.getItem(KEY) || 'null');
        if (cur?.data && cur.nkVersion === VERSION) return;
        localStorage.setItem(KEY, JSON.stringify({ data: NKPHARMIX_SETTINGS, nkVersion: VERSION }));
    } catch {
        /* storage blocked — the helpers fall back to their defaults */
    }
}
