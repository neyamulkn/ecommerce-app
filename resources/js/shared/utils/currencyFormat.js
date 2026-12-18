const DEFAULT_CURRENCY_CODE = "USD";
const SETTINGS_CACHE_KEY = "siteSettings";
const currencySymbolCache = new Map();
let settingsCacheRaw;
let settingsCacheValue = {};

export function formatCurrency(amount, currency = null, options = {}) {
    const numericAmount = toNumber(amount);

    if (numericAmount === null) {
        return options.fallback ?? "-";
    }

    const format = resolveCurrencyFormat(currency, options);
    if (!Object.prototype.hasOwnProperty.call(options, "decimal_places") && !Number.isInteger(numericAmount)) {
        format.decimal_places = Math.max(2, format.decimal_places);
    }
    const value = formatCurrencyNumber(numericAmount, format);

    if (options.symbol === false) {
        return value;
    }

    const symbol = options.symbol || format.symbol || format.code;
    const spacer = resolveSymbolSpacer(format.symbol_position, options.space, symbol, format.code);
    const formatted = format.symbol_position === "after"
        ? `${value}${spacer}${symbol}`
        : `${symbol}${spacer}${value}`;

    if (!options.showCode) {
        return formatted;
    }

    return options.codePosition === "before"
        ? `${format.code} ${formatted}`
        : `${formatted} ${format.code}`;
}

export function formatCompactCurrency(amount, currency = null, options = {}) {
    const numericAmount = toNumber(amount);

    if (numericAmount === null) {
        return options.fallback ?? "-";
    }

    const format = resolveCurrencyFormat(currency, options);
    let value;

    try {
        value = new Intl.NumberFormat(options.locale, {
            notation: "compact",
            minimumFractionDigits: clampInteger(options.minimumFractionDigits, 0, 8, 0),
            maximumFractionDigits: clampInteger(options.maximumFractionDigits, 0, 8, 1),
        }).format(numericAmount);
    } catch {
        value = formatCurrencyNumber(numericAmount, {
            ...format,
            decimal_places: clampInteger(options.maximumFractionDigits, 0, 8, 1),
        });
    }

    if (options.symbol === false) {
        return value;
    }

    const symbol = options.symbol || format.symbol || format.code;
    const spacer = resolveSymbolSpacer(format.symbol_position, options.space, symbol, format.code);

    return format.symbol_position === "after"
        ? `${value}${spacer}${symbol}`
        : `${symbol}${spacer}${value}`;
}

export function formatCurrencyNumber(amount, currencyOrOptions = {}) {
    const numericAmount = toNumber(amount);

    if (numericAmount === null) {
        return currencyOrOptions.fallback ?? "-";
    }

    const format = normalizeCurrencyFormat(currencyOrOptions);
    const fixed = numericAmount.toFixed(format.decimal_places);
    const [integerPart, decimalPart] = fixed.split(".");
    const grouped = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, format.thousand_separator);

    return decimalPart ? `${grouped}${format.decimal_separator}${decimalPart}` : grouped;
}

export function resolveCurrencyFormat(currency = null, overrides = {}) {
    const defaultCode = getDefaultCurrencyCode(overrides);

    return normalizeCurrencyFormat({
        ...fallbackCurrencyFormat(defaultCode),
        ...readDefaultCurrencySettings(),
        ...resolveCurrencySettings(currency, overrides),
        ...resolveCurrencySettings(overrides.currency, overrides, false),
        ...overrides,
    });
}

export function getDefaultCurrencyCode(settingsOverride = {}) {
    const settings = {
        ...readSiteSettings(),
        ...settingsOverride,
    };
    const defaultCurrency = readDefaultCurrencySettings();

    return String(
        settings.currency
            || settings.default_currency
            || defaultCurrency.code
            || DEFAULT_CURRENCY_CODE
    ).toUpperCase();
}

function normalizeCurrencyInput(currency) {
    if (!currency) {
        return {};
    }

    if (typeof currency === "string") {
        return fallbackCurrencyFormat(currency);
    }

    const code = String(currency.code || "").toUpperCase();

    return {
        ...currency,
        code: code || DEFAULT_CURRENCY_CODE,
    };
}

function resolveCurrencySettings(currency = null, options = {}, fallbackToDefault = true) {
    const defaultCurrency = readDefaultCurrencySettings();

    if (!currency) {
        return fallbackToDefault ? defaultCurrency : {};
    }

    if (typeof currency === "string") {
        return findCurrencyByCode(currency, options)
            || (fallbackToDefault ? defaultCurrency : fallbackCurrencyFormat(currency));
    }

    const normalizedInput = normalizeCurrencyInput(currency);

    return {
        ...findCurrencyByCode(normalizedInput.code, options),
        ...normalizedInput,
    };
}

function findCurrencyByCode(code, options = {}) {
    if (!code) {
        return null;
    }

    const currencies = [
        ...(Array.isArray(options.currencies) ? options.currencies : []),
        ...readCachedCurrencies(),
    ];
    const normalizedCode = String(code).toUpperCase();

    return currencies.find((currency) => String(currency.code || "").toUpperCase() === normalizedCode)
        || null;
}

function normalizeCurrencyFormat(format = {}) {
    const code = String(format.code || DEFAULT_CURRENCY_CODE).toUpperCase();

    return {
        code,
        symbol: format.symbol || code,
        symbol_position: ["before", "after"].includes(format.symbol_position)
            ? format.symbol_position
            : "before",
        decimal_places: clampInteger(format.decimal_places, 0, 8, 2),
        decimal_separator: String(format.decimal_separator ?? "."),
        thousand_separator: String(format.thousand_separator ?? ","),
    };
}

function fallbackCurrencyFormat(code = DEFAULT_CURRENCY_CODE) {
    const normalizedCode = String(code || DEFAULT_CURRENCY_CODE).toUpperCase();

    return {
        code: normalizedCode,
        symbol: resolveIntlCurrencySymbol(normalizedCode),
        symbol_position: "before",
        decimal_places: 0,
        decimal_separator: ".",
        thousand_separator: ",",
    };
}

function resolveIntlCurrencySymbol(code) {
    if (currencySymbolCache.has(code)) {
        return currencySymbolCache.get(code);
    }

    try {
        const symbol = new Intl.NumberFormat("en", {
            style: "currency",
            currency: code,
            currencyDisplay: "narrowSymbol",
        }).formatToParts(0).find((part) => part.type === "currency")?.value || code;
        currencySymbolCache.set(code, symbol);

        return symbol;
    } catch {
        currencySymbolCache.set(code, code);

        return code;
    }
}

function resolveSymbolSpacer(symbolPosition, spaceOption, symbol, code) {
    if (typeof spaceOption === "string") {
        return spaceOption;
    }

    if (spaceOption === true) {
        return " ";
    }

    if (spaceOption === false) {
        return "";
    }

    if (symbol === code) {
        return " ";
    }

    return symbolPosition === "after" ? " " : "";
}

function toNumber(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

function clampInteger(value, min, max, fallback) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
        return fallback;
    }

    return Math.min(max, Math.max(min, Math.trunc(number)));
}

function readSiteSettings() {
    return readSettingsCache()?.site_settings || {};
}

function readDefaultCurrencySettings() {
    const cached = readSettingsCache();

    return cached?.default_currency || {};
}

function readCachedCurrencies() {
    const cached = readSettingsCache();

    return Array.isArray(cached?.currencies) ? cached.currencies : [];
}

function readSettingsCache() {
    const bootstrapped = globalThis.__FRONTEND_SETTINGS__ || {};

    if (typeof window === "undefined") return bootstrapped;

    try {
        const raw = window.localStorage.getItem(SETTINGS_CACHE_KEY) || "";

        if (raw !== settingsCacheRaw) {
            settingsCacheRaw = raw;
            settingsCacheValue = raw ? JSON.parse(raw)?.data || {} : {};
        }

        // Settings the server put on this page are the freshest copy: an older admin-panel copy in storage must not
        // override them (e.g. a currency's decimal places changed since that copy was saved).
        return {
            ...settingsCacheValue,
            ...bootstrapped,
        };
    } catch {
        return bootstrapped;
    }
}
