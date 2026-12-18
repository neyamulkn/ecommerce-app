import { createDateTimeFormatter, zonedDateTimeToDate } from './utils/dateTimeFormat.js';

export const BUSINESS_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
export const normalizeBusinessHours = (value = {}) => Object.fromEntries(BUSINESS_DAYS.map(day => [day, {
    closed: value?.[day]?.closed ?? ['friday', 'saturday'].includes(day),
    open: value?.[day]?.open || '',
    close: value?.[day]?.close || '',
}]));
const { getDateTimeInputValue } = createDateTimeFormatter(null, 'siteSettings', { useBrowserTimezone: false });
const shiftDate = (date, days) => {
    const value = new Date(`${date}T12:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
};
const weekday = (date) => BUSINESS_DAYS[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7];
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Weekly wall-clock schedule with date overrides; availability always uses business time. */
export function getBusinessAvailability(site = {}, now = new Date()) {
    if (!site.business_hours_enabled) return null;
    const zone = site.business_timezone || 'UTC';
    const today = getDateTimeInputValue(now, zone)?.slice(0, 10);
    if (!today) return null;
    const special = (date) => (site.business_hours_exceptions || []).find(row => row.date <= date && date <= (row.end_date || row.date));
    const rowFor = (date) => special(date) || site.business_hours?.[weekday(date)];
    const range = (date) => {
        const row = rowFor(date);
        if (!row || row.closed !== false || !timePattern.test(row.open) || !timePattern.test(row.close) || row.open === row.close) return null;
        const start = zonedDateTimeToDate(`${date}T${row.open}`, zone);
        const end = zonedDateTimeToDate(`${row.close < row.open ? shiftDate(date, 1) : date}T${row.close}`, zone, { later: true });
        return start && end && end > start ? { start, end } : null;
    };
    if (special(today)?.closed === true) return { open: false, label: 'Outside office hours' };
    const previous = range(shiftDate(today, -1));
    const current = range(today);
    const active = [previous, current].find(shift => shift && now >= shift.start && now < shift.end);
    const shift = active || current;
    if (!shift && rowFor(today)?.closed !== true) return null;
    return { open: Boolean(active), label: active ? 'Open now' : 'Outside office hours', ...shift };
}
