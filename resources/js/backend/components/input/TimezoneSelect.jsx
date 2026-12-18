import { memo, useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import InputLabel from "@backend/components/input/InputLabel";
import SearchableSelect from "@backend/components/input/SearchableSelect";
import { getBrowserTimezone, timezoneOptions } from "@backend/utils/adminDateTimeFormat";

let cachedTimezoneOptions = null;
let timezoneRequest = null;

function TimezoneSelect({
    label = "Timezone",
    placeholder = "Select timezone",
    value = "",
    onChange,
    isCloseable = true,
    name,
    required = false,
    error = false,
    tooltipText,
    options: providedOptions = null,
}) {
    const [serverOptions, setServerOptions] = useState(cachedTimezoneOptions || timezoneOptions);

    useEffect(() => {
        if (providedOptions?.length || cachedTimezoneOptions) {
            return undefined;
        }

        timezoneRequest ??= api
            .get("/settings/timezones")
            .then((response) => {
                const options = response.data?.data;

                if (Array.isArray(options) && options.length > 0) {
                    cachedTimezoneOptions = options;
                }

                return cachedTimezoneOptions || timezoneOptions;
            })
            .catch(() => timezoneOptions);

        let active = true;
        timezoneRequest.then((options) => {
            if (active) setServerOptions(options);
        });

        return () => {
            active = false;
        };
    }, [providedOptions]);

    const options = useMemo(() => {
        const availableOptions = providedOptions?.length ? providedOptions : serverOptions;
        const browserTimezone = getBrowserTimezone();

        if (
            !browserTimezone ||
            availableOptions.some((option) => option.value === browserTimezone)
        ) {
            return availableOptions;
        }

        return [
            {
                value: browserTimezone,
                label: browserTimezone.replaceAll("_", " ").replaceAll("/", " / "),
            },
            ...availableOptions,
        ];
    }, [providedOptions, serverOptions]);

    return (
        <div className="w-full">
            <InputLabel label={label} required={required} tooltipText={tooltipText} />
            <SearchableSelect
                name={name}
                required={required}
                validationLabel={label || "Timezone"}
                placeholder={placeholder}
                value={value}
                options={options}
                clearable={isCloseable}
                className={error ? "border-red-500 bg-red-50" : ""}
                onChange={onChange}
            />
        </div>
    );
}

export default memo(TimezoneSelect);
