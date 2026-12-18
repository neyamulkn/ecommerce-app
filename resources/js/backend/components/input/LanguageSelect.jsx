import { memo, useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import InputLabel from "@backend/components/input/InputLabel";
import SearchableSelect from "@backend/components/input/SearchableSelect";
import { getLanguageFlagUrl } from "@backend/utils/presetLangs";

let cachedLanguageOptions = null;
let languageRequest = null;

function LanguageSelect({
    label = "Language",
    placeholder = "Select language",
    value = "",
    onChange,
    isCloseable = true,
    name,
    required = false,
    error = false,
    tooltipText,
    options: providedOptions = null,
}) {
    const [serverOptions, setServerOptions] = useState(cachedLanguageOptions || []);

    useEffect(() => {
        if (providedOptions?.length || cachedLanguageOptions) return undefined;

        languageRequest ??= api
            .get("/languages")
            .then((response) => {
                const options = (Array.isArray(response.data) ? response.data : [])
                    .filter((language) => Number(language.status ?? 1) === 1)
                    .map((language) => ({
                        value: language.code,
                        label: language.label || String(language.code || "").toUpperCase(),
                        description: language.code,
                        image: getLanguageFlagUrl(language.code),
                    }))
                    .filter((option) => option.value);

                if (options.length > 0) cachedLanguageOptions = options;

                return cachedLanguageOptions || [];
            })
            .catch(() => []);

        let active = true;
        languageRequest.then((options) => {
            if (active) setServerOptions(options);
        });

        return () => {
            active = false;
        };
    }, [providedOptions]);

    const options = useMemo(() => {
        const availableOptions = providedOptions?.length ? providedOptions : serverOptions;

        if (!value || availableOptions.some((option) => String(option.value) === String(value))) {
            return availableOptions;
        }

        return [
            {
                value,
                label: String(value).toUpperCase(),
                description: value,
                image: getLanguageFlagUrl(value),
            },
            ...availableOptions,
        ];
    }, [providedOptions, serverOptions, value]);

    return (
        <div className="w-full">
            <InputLabel label={label} required={required} tooltipText={tooltipText} />
            <SearchableSelect
                name={name}
                required={required}
                validationLabel={label || "Language"}
                placeholder={placeholder}
                searchPlaceholder="Search language by name or code..."
                emptyText="No active languages found"
                value={value}
                options={options}
                clearable={isCloseable}
                className={error ? "border-red-500 bg-red-50" : ""}
                onChange={onChange}
            />
        </div>
    );
}

export default memo(LanguageSelect);
