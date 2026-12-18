import { memo, useEffect, useMemo, useState } from "react";

import InputLabel from "@backend/components/input/InputLabel";
import SearchableSelect from "@backend/components/input/SearchableSelect";
import { currencyService } from "@backend/services/currencyService";
import { formatDate, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { conversionRate } from "@backend/utils/documentCurrency";

function sourceRateDate(code, businessCurrency, options) {
    const dates = options.filter((option) => [code, businessCurrency].includes(option.value))
        .map((option) => option.rate_updated_at).filter(Boolean).sort();
    return dates.at(-1)?.slice(0, 10) || getAdminDateInputValue();
}

function CurrencySelect({
    label = "Currency",
    placeholder = "Select currency",
    value = "",
    onChange,
    isCloseable = true,
    name,
    required = false,
    error = false,
    disabled = false,
    tooltipText,
    options: providedOptions = null,
    showExchangeRate = false,
    exchangeRate = "",
    exchangeRateError,
    onExchangeRateChange,
    businessCurrency = getDefaultCurrencyCode(),
    rateDate,
}) {
    const [serverOptions, setServerOptions] = useState([]);
    const [editingRate, setEditingRate] = useState(false);
    const [draftRate, setDraftRate] = useState("");
    const [rateError, setRateError] = useState("");
    const differentCurrency = showExchangeRate && value && value !== businessCurrency;

    useEffect(() => {
        if (providedOptions?.length) return undefined;

        let active = true;
        currencyService
            .options()
            .then((response) => {
                const items = response.data?.data?.items;
                const options = (Array.isArray(items) ? items : [])
                    .map((currency) => ({
                        ...currency,
                        value: String(currency.value || currency.code || "").toUpperCase(),
                        label: currency.label || `${currency.code} - ${currency.name}`,
                    }))
                    .filter((option) => option.value);

                if (active) setServerOptions(options);
            })
            .catch(() => {
                if (active) setServerOptions([]);
            });

        return () => {
            active = false;
        };
    }, [providedOptions]);

    const options = useMemo(() => {
        const availableOptions = providedOptions?.length ? providedOptions : serverOptions;
        const selectedValue = String(value || "").toUpperCase();

        if (!selectedValue || availableOptions.some((option) => option.value === selectedValue)) {
            return availableOptions;
        }

        return [{ value: selectedValue, label: selectedValue }, ...availableOptions];
    }, [providedOptions, serverOptions, value]);

    useEffect(() => {
        if (!differentCurrency || Number(exchangeRate) > 0) return;
        const savedRate = conversionRate(value, businessCurrency, options);
        if (Number(savedRate) > 0) {
            onExchangeRateChange?.(savedRate, sourceRateDate(value, businessCurrency, options));
        } else if (providedOptions !== null || serverOptions.length) {
            setDraftRate("");
            setEditingRate(true);
        }
    }, [differentCurrency, exchangeRate, value, businessCurrency, options, onExchangeRateChange, providedOptions, serverOptions.length]);

    function selectCurrency(code, option) {
        onChange?.(code, option);
        if (!showExchangeRate) return;
        const rate = conversionRate(code, businessCurrency, options);
        onExchangeRateChange?.(rate, sourceRateDate(code, businessCurrency, options));
        setDraftRate(rate);
        setRateError("");
        setEditingRate(Boolean(code && code !== businessCurrency && !rate));
    }

    function saveRate() {
        const rate = Number(draftRate);
        if (!Number.isFinite(rate) || rate < 0.00000001 || rate > 999999999999 || !/^\d+(\.\d{1,8})?$/.test(String(draftRate))) {
            setRateError("Enter a positive rate with up to 8 decimal places.");
            return;
        }
        onExchangeRateChange?.(draftRate, getAdminDateInputValue());
        setEditingRate(false);
        setRateError("");
    }

    return (
        <div className="relative w-full">
            <InputLabel label={label} required={required} tooltipText={tooltipText} />
            <SearchableSelect
                name={name}
                required={required}
                validationLabel={label || "Currency"}
                placeholder={placeholder}
                searchPlaceholder="Search currency by name or code..."
                emptyText="No active currencies found"
                value={value}
                options={options}
                clearable={isCloseable}
                disabled={disabled}
                className={error ? "border-red-500 bg-red-50" : ""}
                onChange={selectCurrency}
            />
            {differentCurrency ? (
                <>
                    <p className="mt-1.5 text-[11px] text-slate-500">Exchange Rate{rateDate ? ` · ${formatDate(rateDate)}` : ""}</p>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span>1 {value} = {Number(exchangeRate) > 0 ? exchangeRate : "—"} {businessCurrency}</span>
                        <button type="button" disabled={disabled} title="Edit exchange rate" aria-label="Edit exchange rate" className="rounded p-1 text-blue-600 hover:bg-blue-50 disabled:opacity-40" onClick={() => { setDraftRate(exchangeRate); setRateError(""); setEditingRate(true); }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m16 3 5 5-12 12-6 1 1-6Z" /><path d="m14 5 5 5" /></svg>
                        </button>
                    </div>
                    {exchangeRateError ? <p className="mt-1 text-xs text-rose-600">{exchangeRateError}</p> : null}
                    <input type="hidden" name="exchange_rate" value={exchangeRate} readOnly />
                    {editingRate && !disabled ? (
                        <div role="dialog" aria-label="Edit exchange rate" className="absolute right-0 z-40 mt-1 w-72 rounded-xl border border-slate-200 bg-white p-4 shadow-lg">
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-slate-800">Edit Exchange Rate</h3>
                                <button type="button" title="Close rate editor" aria-label="Close rate editor" className="px-1 text-slate-400 hover:text-slate-700" onClick={() => setEditingRate(false)}>×</button>
                            </div>
                            <label className="block text-xs font-medium text-slate-600">1 {value} in {businessCurrency}
                                <input autoFocus type="number" min="0.00000001" max="999999999999" step="0.00000001" value={draftRate} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" onChange={(event) => setDraftRate(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); saveRate(); } if (event.key === "Escape") setEditingRate(false); }} />
                            </label>
                            <p className="mt-2 text-[11px] text-slate-400">This rate converts the total to {businessCurrency} for your records.</p>
                            {options.find((option) => option.value === value)?.reference_rate === null ? (
                                <p className="mt-1 text-[11px] text-slate-500">Saving this document also sets the default rate for this currency.</p>
                            ) : null}
                            {rateError ? <p className="mt-2 text-xs text-rose-600">{rateError}</p> : null}
                            <button type="button" className="mt-3 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700" onClick={saveRate}>Save Rate</button>
                        </div>
                    ) : null}
                </>
            ) : null}
        </div>
    );
}

export default memo(CurrencySelect);
