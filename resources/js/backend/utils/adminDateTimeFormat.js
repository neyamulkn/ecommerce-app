import {
    createDateTimeFormatter,
    dateFormatOptions,
    getBrowserTimezone,
    resolveDisplayTimezone,
    timeFormatOptions,
    timezoneOptions,
} from "@/shared/utils/dateTimeFormat";

const {
    formatDateTime,
    formatDate,
    formatTime,
    formatRelativeTime,
    getDateInputValue: getAdminDateInputValue,
    getDateTimeInputValue,
    getDateTimeSettings: getAdminDateTimeSettings,
} = createDateTimeFormatter(null, "siteSettings", {
    useBrowserTimezone: false,
});

// Calendar widgets use a local Date as a calendar day, never as a saved timestamp.
function getAdminCalendarDate(value = new Date()) {
    const date = getAdminDateInputValue(value);
    return date ? new Date(`${date}T00:00:00`) : null;
}

export {
    getAdminCalendarDate,
    dateFormatOptions,
    formatDate,
    formatDateTime,
    formatRelativeTime,
    formatTime,
    getAdminDateInputValue,
    getAdminDateTimeSettings,
    getBrowserTimezone,
    getDateTimeInputValue,
    resolveDisplayTimezone,
    timeFormatOptions,
    timezoneOptions,
};
