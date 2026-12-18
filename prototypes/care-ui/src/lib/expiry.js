// "মেয়াদ কাছে" — ONE window for the whole pharmacy (owner 2026-11-19: one calculation per job).
// It comes from the one expiry setting: Settings → স্টক ও মেয়াদ → "মেয়াদ শেষের কত দিন আগে জানাবে" (default 60 / 30 / 7).
// The earliest reminder day is where "expiring soon" starts — the home card, Stock, Expiry Claims, alerts and the AI all use it.
// Real build: pharmacy_settings.inventory.expiry_stages; the same value server-side for alerts and reports.

export const DEFAULT_EXPIRY_STAGES = [60, 30, 7];

/** Days before expiry from which a batch counts as "মেয়াদ কাছে". */
export function expirySoonDays(st) {
    const stages = st?.stk_settings?.inventory?.expiryStages || DEFAULT_EXPIRY_STAGES;
    return stages.length ? Math.max(...stages) : DEFAULT_EXPIRY_STAGES[0];
}
