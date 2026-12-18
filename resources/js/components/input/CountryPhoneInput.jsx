import { Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

const MIN_INTERNATIONAL_PHONE_DIGITS = 8;
const MAX_INTERNATIONAL_PHONE_DIGITS = 15;

const normalizeCountryCode = (value) =>
    String(value || "")
        .trim()
        .toUpperCase();

const normalizePhoneCode = (value) => {
    const digits = String(value || "").replace(/\D/g, "");

    return digits ? `+${digits}` : "";
};

export default function CountryPhoneInput({
    value = "",
    onChange,
    countries = [],
    defaultCountry = "",
    required = false,
    disabled = false,
    autoComplete = "tel",
    placeholder = "Phone number",
    className = "",
    inputClassName = "",
}) {
    const wrapperRef = useRef(null);
    const searchRef = useRef(null);
    const selectedOptionRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState("");
    const options = useMemo(() => prepareCountries(countries), [countries]);
    const preferredCountryCode = normalizeCountryCode(defaultCountry);
    const [countryCode, setCountryCode] = useState(preferredCountryCode);
    const selectedCountry =
        options.find((country) => country.country_code === countryCode) ||
        options.find((country) => country.country_code === preferredCountryCode) ||
        options[0];
    const prefix = selectedCountry?.phone_code || "";
    const prefixDigitCount = prefix.replace(/\D/g, "").length;
    const minNationalDigits = Math.max(
        1,
        MIN_INTERNATIONAL_PHONE_DIGITS - prefixDigitCount
    );
    const maxNationalDigits = Math.max(
        1,
        MAX_INTERNATIONAL_PHONE_DIGITS - prefixDigitCount
    );
    const nationalNumber = getNationalNumber(value, prefix);
    const filteredCountries = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return options;

        return options.filter((country) =>
            [country.name, country.country_code, country.phone_code]
                .join(" ")
                .toLowerCase()
                .includes(query)
        );
    }, [options, search]);

    useEffect(() => {
        if (!options.length) return;

        const currentCountry = options.find((country) => country.country_code === countryCode);
        if (currentCountry && String(value).startsWith(currentCountry.phone_code)) {
            return;
        }

        const matchingCountry = [...options]
            .sort((left, right) => right.phone_code.length - left.phone_code.length)
            .find((country) => String(value).startsWith(country.phone_code));

        if (matchingCountry && matchingCountry.country_code !== countryCode) {
            setCountryCode(matchingCountry.country_code);
            return;
        }

        if (!options.some((country) => country.country_code === countryCode)) {
            setCountryCode(
                options.find((country) => country.country_code === preferredCountryCode)
                    ?.country_code || options[0].country_code
            );
        }
    }, [countryCode, options, preferredCountryCode, value]);

    useEffect(() => {
        if (!open) return undefined;

        const closeOnOutsideClick = (event) => {
            if (!wrapperRef.current?.contains(event.target)) setOpen(false);
        };
        const closeOnEscape = (event) => {
            if (event.key === "Escape") setOpen(false);
        };

        document.addEventListener("mousedown", closeOnOutsideClick);
        document.addEventListener("keydown", closeOnEscape);
        window.requestAnimationFrame(() => {
            searchRef.current?.focus();
            selectedOptionRef.current?.scrollIntoView({ block: "nearest" });
        });

        return () => {
            document.removeEventListener("mousedown", closeOnOutsideClick);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [open]);

    if (!options.length) {
        return (
            <input
                className={`h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 ${className} ${inputClassName}`}
                type="tel"
                inputMode="tel"
                autoComplete={autoComplete}
                value={value}
                onChange={(event) => onChange?.(event.target.value)}
                placeholder="+8801..."
                required={required}
                disabled={disabled}
            />
        );
    }

    const selectCountry = (country) => {
        const countryPrefixDigits = country.phone_code.replace(/\D/g, "").length;
        const countryMaxNationalDigits = Math.max(
            1,
            MAX_INTERNATIONAL_PHONE_DIGITS - countryPrefixDigits
        );
        const nextNationalNumber = nationalNumber.slice(0, countryMaxNationalDigits);

        setCountryCode(country.country_code);
        setSearch("");
        setOpen(false);
        onChange?.(nextNationalNumber ? `${country.phone_code}${nextNationalNumber}` : "");
    };
    const updateNumber = (nextValue) => {
        const digits = nextValue.replace(/\D/g, "").slice(0, maxNationalDigits);
        onChange?.(digits ? `${prefix}${digits}` : "");
    };
    const hasCountryDropdown = options.length > 1;

    return (
        <div
            ref={wrapperRef}
            className={`relative flex h-11 rounded-md border border-slate-200 bg-white transition focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-500/10 ${className}`}
        >
            {hasCountryDropdown ? (
                <button
                    type="button"
                    className="flex min-w-[104px] shrink-0 items-center justify-center gap-1.5 rounded-l-xl border-r border-slate-200 bg-slate-50 px-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => setOpen((current) => !current)}
                    disabled={disabled}
                    title={`${selectedCountry.name} (${selectedCountry.phone_code})`}
                    aria-label="Choose phone country"
                    aria-expanded={open}
                >
                    <CountryFlag countryCode={selectedCountry.country_code} />
                    <span>{selectedCountry.phone_code}</span>
                    <ChevronDown
                        size={14}
                        className={`text-slate-400 transition ${open ? "rotate-180" : ""}`}
                    />
                </button>
            ) : (
                <div
                    className="flex min-w-[88px] shrink-0 items-center justify-center gap-1.5 rounded-l-xl border-r border-slate-200 bg-slate-50 px-2 text-sm font-semibold text-slate-700"
                    title={`${selectedCountry.name} (${selectedCountry.phone_code})`}
                >
                    <CountryFlag countryCode={selectedCountry.country_code} />
                    <span>{selectedCountry.phone_code}</span>
                </div>
            )}

            <input
                className={`min-w-0 flex-1 rounded-r-xl border-0 bg-transparent px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-50 ${inputClassName}`}
                type="tel"
                inputMode="tel"
                autoComplete={autoComplete}
                value={nationalNumber}
                onChange={(event) => updateNumber(event.target.value)}
                minLength={minNationalDigits}
                maxLength={maxNationalDigits}
                placeholder={placeholder}
                required={required}
                disabled={disabled}
            />

            {hasCountryDropdown && open ? (
                <div className="absolute left-0 top-full z-50 mt-1 w-full min-w-[280px] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                    <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                        <Search size={16} className="shrink-0 text-slate-400" />
                        <input
                            ref={searchRef}
                            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search country or code..."
                        />
                    </div>
                    <div className="max-h-64 overflow-y-auto py-1">
                        {filteredCountries.length ? (
                            filteredCountries.map((country) => {
                                const selected =
                                    country.country_code === selectedCountry.country_code;

                                return (
                                    <button
                                        key={country.country_code}
                                        ref={selected ? selectedOptionRef : undefined}
                                        type="button"
                                        className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm transition hover:bg-blue-50 ${
                                            selected ? "bg-blue-50 text-blue-700" : "text-slate-700"
                                        }`}
                                        onClick={() => selectCountry(country)}
                                    >
                                        <CountryFlag countryCode={country.country_code} />
                                        <span className="min-w-0 flex-1 truncate">
                                            {country.name}
                                        </span>
                                        <span className="shrink-0 font-semibold text-slate-500">
                                            {country.phone_code}
                                        </span>
                                        {selected ? <Check size={15} className="shrink-0" /> : null}
                                    </button>
                                );
                            })
                        ) : (
                            <p className="px-3 py-5 text-center text-sm text-slate-400">
                                No countries found.
                            </p>
                        )}
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function prepareCountries(countries) {
    return countries
        .map((country) => ({
            ...country,
            name: String(country.name || country.country_code || "").trim(),
            country_code: normalizeCountryCode(country.country_code),
            phone_code: normalizePhoneCode(country.phone_code),
        }))
        .filter((country) => country.country_code && country.phone_code)
        .filter(
            (country, index, items) =>
                items.findIndex((item) => item.country_code === country.country_code) === index
        );
}

function getNationalNumber(value, prefix) {
    const normalizedValue = String(value || "");

    return prefix && normalizedValue.startsWith(prefix)
        ? normalizedValue.slice(prefix.length).replace(/\D/g, "")
        : normalizedValue.replace(/^\+/, "").replace(/\D/g, "");
}

function countryFlagUrl(code) {
    return `https://flagcdn.com/20x15/${code.toLowerCase()}.png`;
}

function CountryFlag({ countryCode }) {
    return (
        <span
            className="flex h-[15px] w-5 shrink-0 overflow-hidden rounded-[2px] bg-slate-100"
            aria-hidden="true"
        >
            <img
                src={countryFlagUrl(countryCode)}
                alt=""
                width="20"
                height="15"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
                onError={(event) => {
                    event.currentTarget.parentElement?.classList.add("hidden");
                }}
            />
        </span>
    );
}