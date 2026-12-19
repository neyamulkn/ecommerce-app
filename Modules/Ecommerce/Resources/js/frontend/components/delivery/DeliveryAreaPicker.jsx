import { useEffect, useState } from "react";

import useStoreText from "@frontend/hooks/useStoreText";

const countryOf = (countries, id) =>
    countries.find((country) => country.id === id || country.areas.some((area) => area.id === id));

/** Country (only when there is a choice) and delivery area. Native selects open the phone's own picker. */
export default function DeliveryAreaPicker({ countries, defaultCountryId, value, onChange, required = false, disabled = false, compact = false }) {
    const t = useStoreText();
    const [countryId, setCountryId] = useState(null);

    useEffect(() => {
        const fallback = countries.find((country) => country.id === defaultCountryId) || countries[0];
        const next = countryOf(countries, value) || (countryId ? null : fallback);
        if (next && next.id !== countryId) setCountryId(next.id);
    }, [countries, countryId, defaultCountryId, value]);

    const country = countries.find((item) => item.id === countryId);
    const areas = country?.areas || [];
    const fieldClass = `w-full min-w-0 rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-60 ${compact ? "h-10 px-3 text-sm" : "mt-2 h-[50px] px-4"}`;
    const labelClass = compact ? "sr-only" : "text-sm font-bold";
    const star = required && !compact ? <span className="text-red-500"> *</span> : null;

    const chooseCountry = (id) => {
        const next = countries.find((item) => item.id === id);
        setCountryId(id);
        onChange(next && !next.areas.length ? next.id : null);
    };

    return (
        <div className={`grid gap-3 ${countries.length > 1 && areas.length ? (compact ? "grid-cols-2" : "sm:grid-cols-2") : ""} ${compact ? "" : "sm:gap-4"}`}>
            {countries.length > 1 ? (
                <label className="min-w-0">
                    <span className={labelClass}>{t("Country")}{star}</span>
                    <select className={fieldClass} value={countryId || ""} disabled={disabled} required={required} autoComplete="off"
                        onChange={(event) => chooseCountry(Number(event.target.value))}>
                        {countries.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                </label>
            ) : null}
            {areas.length ? (
                <label className="min-w-0">
                    <span className={labelClass}>{t("Delivery area")}{star}</span>
                    <select className={fieldClass} value={areas.some((area) => area.id === value) ? value : ""} disabled={disabled} required={required} autoComplete="off"
                        onChange={(event) => onChange(Number(event.target.value) || null)}>
                        <option value="">{t("Choose your area")}</option>
                        {areas.map((area) => (
                            <option key={area.id} value={area.id}>
                                {area.has_areas ? t("{area} (outside the city)", { area: area.name }) : area.name}
                            </option>
                        ))}
                    </select>
                </label>
            ) : null}
        </div>
    );
}
