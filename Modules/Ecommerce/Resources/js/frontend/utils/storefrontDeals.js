import { createDateTimeFormatter, zonedDateTimeToDate } from "@/shared/utils/dateTimeFormat";

// Store-wide deals end at the same moment for every visitor: use the business timezone from the site settings.
const { getDateTimeSettings, getDateInputValue } = createDateTimeFormatter("user", "siteSettings", { useBrowserTimezone: false });

const nextDay = (ymd) => {
    const [year, month, day] = ymd.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day + 1));

    return date.toISOString().slice(0, 10);
};

/**
 * When a deal ends: the editor's date and time (YYYY-MM-DDTHH:mm, in the business timezone) while it is still ahead,
 * otherwise the coming midnight, so a daily deal always shows a running countdown.
 */
export function dealEndsAt(endsAt = "") {
    const { timezone } = getDateTimeSettings();
    const configured = endsAt ? zonedDateTimeToDate(endsAt, timezone) : null;

    if (configured && configured.getTime() > Date.now()) return configured;

    return zonedDateTimeToDate(`${nextDay(getDateInputValue(new Date()))}T00:00`, timezone) || new Date(Date.now() + 86400000);
}

/** Discount of a storefront product, in whole percent (0 when it is not on sale). */
export function discountPercent(price, compareAt) {
    const current = Number(price || 0);
    const before = Number(compareAt || 0);

    return before > current && before > 0 ? Math.round(((before - current) / before) * 100) : 0;
}

/** A stable 35–95% "claimed" figure for a deal, derived from the product so it does not jump between visits. */
export function claimedPercent(product) {
    return 35 + ((Number(product?.id || 0) * 37) % 61);
}
