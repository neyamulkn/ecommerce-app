const DEFAULT_DATE_FORMAT = "M d, Y";
const DEFAULT_TIME_FORMAT = "h:i A";
const DEFAULT_TIMEZONE = "UTC";
const storageObjectCache = new Map();

const timezoneAliases = {
    utc: "UTC",
    est: "America/New_York",
    pst: "America/Los_Angeles",
    bdt: "Asia/Dhaka",
};

export const dateFormatOptions = [
    { value: "M d, Y", label: "May 22, 2026" },
    { value: "d M Y", label: "22 May 2026" },
    { value: "Y-m-d", label: "2026-05-22" },
    { value: "d/m/Y", label: "22/05/2026" },
    { value: "m/d/Y", label: "05/22/2026" },
];

export const timeFormatOptions = [
    { value: "h:i A", label: "10:30 AM" },
    { value: "H:i", label: "10:30" },
    { value: "h:i a", label: "10:30 am" },
];

const fallbackTimezoneOptions = [
    { value: "UTC", label: "UTC" },
    { value: "Asia/Dhaka", label: "Bangladesh Time" },
    { value: "America/New_York", label: "Eastern Time" },
    { value: "America/Los_Angeles", label: "Pacific Time" },
    { value: "Europe/London", label: "London Time" },
    { value: "Asia/Dubai", label: "Dubai Time" },
    { value: "Asia/Kolkata", label: "India Time" },
    { value: "Asia/Singapore", label: "Singapore Time" },
];

export const timezoneOptions = buildTimezoneOptions();

export function createDateTimeFormatter(
    profileCacheKey,
    settingsCacheKey = "siteSettings",
    { useBrowserTimezone = true } = {},
) {
    const readSettings = () => readSiteSettings(settingsCacheKey);
    const readProfile = () => readCachedObject(profileCacheKey);

    const resolveSettings = (overrides = {}) => {
        const cached = readSettings();

        return {
            ...cached,
            ...overrides,
            date_format: overrides.date_format || resolveDateFormat(cached),
            time_format: overrides.time_format || resolveTimeFormat(cached),
            business_timezone: overrides.business_timezone
                || cached.business_timezone
                || DEFAULT_TIMEZONE,
        };
    };

    const getDateTimeSettings = (settingsOverride = {}) => {
        const settings = resolveSettings(settingsOverride);

        return {
            dateFormat: resolveDateFormat(settings),
            timeFormat: resolveTimeFormat(settings),
            timezone: resolveDisplayTimezone(settings, readProfile(), { useBrowserTimezone }),
        };
    };

    const formatDateTime = (
        value,
        format = null,
        mode = "datetime",
        settingsOverride = {},
    ) => {
        const dateOnlyParts = mode === "date" ? parseDateOnlyParts(value) : null;
        const inputParts = mode !== "relative" ? parseDateTimeInputParts(value) : null;

        if (dateOnlyParts || inputParts) {
            return formatByMode(
                mode,
                dateOnlyParts || inputParts,
                resolveSettings(settingsOverride),
                format,
            );
        }

        const date = parseDate(value);

        if (!date) {
            return "-";
        }

        if (mode === "relative") {
            return formatRelativeDateTime(date);
        }

        const settings = resolveSettings(settingsOverride);
        const parts = dateParts(
            date,
            resolveDisplayTimezone(settings, readProfile(), { useBrowserTimezone }),
        );

        return parts ? formatByMode(mode, parts, settings, format) : "-";
    };

    const getDateInputValue = (value = new Date(), settingsOverride = {}) => {
        const dateOnlyParts = parseDateOnlyParts(value) || parseDateTimeInputParts(value);

        if (dateOnlyParts) {
            return `${dateOnlyParts.Y}-${dateOnlyParts.m}-${dateOnlyParts.d}`;
        }

        const date = parseDate(value);
        const parts = date
            ? dateParts(date, getDateTimeSettings(settingsOverride).timezone)
            : null;

        return parts ? `${parts.Y}-${parts.m}-${parts.d}` : "";
    };

    const getDateTimeInputValue = (
        value = new Date(),
        timezone = null,
        settingsOverride = {},
    ) => {
        // A datetime-local input already contains wall-clock time, without an offset.
        if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
            return value;
        }

        const date = parseDate(value);
        const parts = date
            ? dateParts(
                date,
                timezone || getDateTimeSettings(settingsOverride).timezone,
            )
            : null;

        return parts ? `${parts.Y}-${parts.m}-${parts.d}T${parts.H}:${parts.i}` : "";
    };

    return {
        formatDateTime,
        formatDate: (value) => formatDateTime(value, null, "date"),
        formatTime: (value) => formatDateTime(value, null, "time"),
        formatRelativeTime: (value) => formatDateTime(value, null, "relative"),
        getDateInputValue,
        getDateTimeInputValue,
        getDateTimeSettings,
    };
}

/** Convert a wall-clock input in an IANA timezone to an instant. DST gaps return null. */
export function zonedDateTimeToDate(value, timezone, { later = false } = {}) {
    const target = parseDateTimeInputParts(value);
    if (!target?.Y || Number(target.H) > 23 || Number(target.i) > 59) return null;
    const wall = Date.UTC(Number(target.Y), Number(target.m) - 1, Number(target.d), Number(target.H), Number(target.i));
    const candidates = [];
    for (const delta of [-36, 0, 36]) {
        const sample = new Date(wall + delta * 3600000);
        const parts = dateParts(sample, timezone);
        if (!parts) continue;
        const local = Date.UTC(Number(parts.Y), Number(parts.m) - 1, Number(parts.d), Number(parts.H), Number(parts.i));
        const candidate = new Date(wall - (local - sample.getTime()));
        const check = dateParts(candidate, timezone);
        if (check && ['Y', 'm', 'd', 'H', 'i'].every(key => check[key] === target[key])) candidates.push(candidate.getTime());
    }
    return candidates.length ? new Date((later ? Math.max : Math.min)(...candidates)) : null;
}

export function resolveDisplayTimezone(
    settings = {},
    profile = {},
    { useBrowserTimezone = true } = {},
) {
    return normalizeTimezone(
        profile?.timezone
            || (useBrowserTimezone ? getBrowserTimezone() : null)
            || settings.business_timezone
            || DEFAULT_TIMEZONE,
    );
}

export function getBrowserTimezone() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
        return null;
    }
}

function readSiteSettings(cacheKey) {
    const cached = readCachedObject(cacheKey);
    const bootstrapped = globalThis.__FRONTEND_SETTINGS__ || {};
    const cachedContainer = cached?.data || {};

    // The server's copy on this page wins over an older copy in storage.
    return {
        ...(cachedContainer?.site_settings || cachedContainer || {}),
        ...(bootstrapped?.site_settings || {}),
    };
}

function readCachedObject(key) {
    if (typeof window === "undefined" || !key) {
        return {};
    }

    try {
        const raw = window.sessionStorage.getItem(key)
            || window.localStorage.getItem(key)
            || "";
        const cached = storageObjectCache.get(key);

        if (cached?.raw === raw) {
            return cached.value;
        }

        const value = raw ? JSON.parse(raw) || {} : {};
        storageObjectCache.set(key, { raw, value });

        return value;
    } catch {
        return {};
    }
}

function parseDate(value) {
    if (!value) {
        return null;
    }

    const normalized = typeof value === "string"
        && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value)
        ? `${value.replace(" ", "T")}Z`
        : value;
    const date = normalized instanceof Date ? normalized : new Date(normalized);

    return Number.isNaN(date.getTime()) ? null : date;
}

function parseDateOnlyParts(value) {
    if (typeof value !== "string") {
        return null;
    }

    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());

    if (!match) {
        return null;
    }

    const [, year, month, day] = match;
    const weekday = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay();

    return {
        Y: year,
        y: year.slice(-2),
        m: month,
        d: day,
        M: monthShort(Number(month)),
        F: monthLong(Number(month)),
        D: weekdayShort(weekday),
        l: weekdayLong(weekday),
        H: "00",
        h: "12",
        i: "00",
        A: "AM",
        a: "am",
    };
}

function parseDateTimeInputParts(value) {
    if (typeof value !== "string") return null;
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
    if (!match) return null;
    const hour = Number(match[2]);

    return {
        ...parseDateOnlyParts(match[1]),
        H: match[2],
        h: String(hour % 12 || 12).padStart(2, "0"),
        i: match[3],
        A: hour >= 12 ? "PM" : "AM",
        a: hour >= 12 ? "pm" : "am",
    };
}

function resolveDateFormat(settings = {}) {
    return settings.date_format || DEFAULT_DATE_FORMAT;
}

function resolveTimeFormat(settings = {}) {
    return settings.time_format || DEFAULT_TIME_FORMAT;
}

function normalizeTimezone(timezone) {
    return timezoneAliases[String(timezone || "").toLowerCase()] || timezone || DEFAULT_TIMEZONE;
}

function buildTimezoneOptions() {
    try {
        const supported = typeof Intl.supportedValuesOf === "function"
            ? Intl.supportedValuesOf("timeZone")
            : [];

        if (supported.length === 0) {
            return fallbackTimezoneOptions;
        }

        return ["UTC", ...supported.filter((timezone) => timezone !== "UTC")]
            .map((timezone) => ({
                value: timezone,
                label: timezone === "UTC"
                    ? "UTC"
                    : timezone.replaceAll("_", " ").replaceAll("/", " / "),
            }));
    } catch {
        return fallbackTimezoneOptions;
    }
}

function formatByMode(mode, parts, settings, format) {
    if (format) {
        return replaceTokens(format, parts);
    }

    if (mode === "date") {
        return replaceTokens(resolveDateFormat(settings), parts);
    }

    if (mode === "time") {
        return replaceTokens(resolveTimeFormat(settings), parts);
    }

    return `${replaceTokens(resolveDateFormat(settings), parts)} ${replaceTokens(resolveTimeFormat(settings), parts)}`;
}

function formatRelativeDateTime(date) {
    const divisions = [
        { amount: 60, unit: "second" },
        { amount: 60, unit: "minute" },
        { amount: 24, unit: "hour" },
        { amount: 30, unit: "day" },
        { amount: 12, unit: "month" },
        { amount: Number.POSITIVE_INFINITY, unit: "year" },
    ];
    const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
    let duration = Math.round((date.getTime() - Date.now()) / 1000);

    for (const division of divisions) {
        if (Math.abs(duration) < division.amount) {
            return formatter.format(Math.round(duration), division.unit);
        }

        duration /= division.amount;
    }

    return formatter.format(Math.round(duration), "year");
}

const datePartsFormatters = new Map();

function getDatePartsFormatter(timezone) {
    if (!datePartsFormatters.has(timezone)) {
        datePartsFormatters.set(timezone, new Intl.DateTimeFormat("en-US", {
            timeZone: timezone,
            weekday: "long",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }));
    }

    return datePartsFormatters.get(timezone);
}

function dateParts(date, timezone) {
    try {
        const formatter = getDatePartsFormatter(timezone);
        const mapped = Object.fromEntries(
            formatter.formatToParts(date).map((part) => [part.type, part.value]),
        );
        const hour24 = Number(mapped.hour === "24" ? "0" : mapped.hour);
        const hour12 = hour24 % 12 || 12;

        return {
            Y: mapped.year,
            y: mapped.year.slice(-2),
            m: mapped.month,
            d: mapped.day,
            M: monthShort(Number(mapped.month)),
            F: monthLong(Number(mapped.month)),
            D: String(mapped.weekday || "").slice(0, 3),
            l: mapped.weekday || "",
            H: String(hour24).padStart(2, "0"),
            h: String(hour12).padStart(2, "0"),
            i: mapped.minute,
            A: hour24 >= 12 ? "PM" : "AM",
            a: hour24 >= 12 ? "pm" : "am",
        };
    } catch {
        return timezone === DEFAULT_TIMEZONE ? null : dateParts(date, DEFAULT_TIMEZONE);
    }
}

function replaceTokens(format, parts) {
    return String(format).replace(/[YymdMFDlHhiaA]/g, (token) => parts[token] ?? token);
}

function monthShort(month) {
    return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][month - 1] || "";
}

function monthLong(month) {
    return ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][month - 1] || "";
}

function weekdayShort(day) {
    return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day] || "";
}

function weekdayLong(day) {
    return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day] || "";
}
