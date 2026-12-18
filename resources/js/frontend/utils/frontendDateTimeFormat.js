import {
    createDateTimeFormatter,
    dateFormatOptions,
    getBrowserTimezone,
    resolveDisplayTimezone,
    timeFormatOptions,
    timezoneOptions,
} from "@/shared/utils/dateTimeFormat";

const USER_INFO_CACHE_KEY = "user";

const {
    formatDateTime,
    formatDate,
    formatTime,
    formatRelativeTime,
    getDateInputValue,
    getDateTimeInputValue,
    getDateTimeSettings,
} = createDateTimeFormatter(USER_INFO_CACHE_KEY, "siteSettings", {
    useBrowserTimezone: true,
});

export {
    dateFormatOptions,
    formatDate,
    formatDateTime,
    formatRelativeTime,
    formatTime,
    getBrowserTimezone,
    getDateInputValue,
    getDateTimeInputValue,
    getDateTimeSettings,
    resolveDisplayTimezone,
    timeFormatOptions,
    timezoneOptions,
};
