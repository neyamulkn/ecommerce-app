import { memo, useCallback, useMemo } from "react";

import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";

const TYPE_LABELS = {
    country: {
        placeholder: "Select country",
        searchPlaceholder: "Search country name or code...",
        emptyText: "No countries found.",
        loadingText: "Loading countries...",
    },
    state: {
        placeholder: "Select state / province",
        searchPlaceholder: "Search state...",
        emptyText: "No states found.",
        loadingText: "Loading states...",
    },
    district: {
        placeholder: "Select district",
        searchPlaceholder: "Search district...",
        emptyText: "No districts found.",
        loadingText: "Loading districts...",
    },
    city: {
        placeholder: "Select city",
        searchPlaceholder: "Search city...",
        emptyText: "No cities found.",
        loadingText: "Loading cities...",
    },
    area: {
        placeholder: "Select area",
        searchPlaceholder: "Search area...",
        emptyText: "No areas found.",
        loadingText: "Loading areas...",
    },
};

function LocationSelect({
    type = "country",
    module = "all",
    parent_id = "",
    value = "",
    valueMode = "id",
    initialLocation = null,
    onChange,
    ...props
}) {
    const useNameValue = valueMode === "name";
    const useCodeValue = valueMode === "code";
    const valueKey = useNameValue ? "name" : useCodeValue ? "country_code" : "id";
    const selectedParam = useNameValue
        ? "selected_name"
        : useCodeValue
          ? "selected_country_code"
          : "selected_id";

    const initialOptions = useMemo(() => {
        if (!initialLocation) return [];

        return [
            {
                value: String(initialLocation[valueKey] ?? ""),
                label: initialLocation.name,
                description: initialLocation.country_code || "",
                image: initialLocation.image,
                raw: initialLocation,
            },
        ];
    }, [initialLocation, valueKey]);

    const params = useMemo(
        () => ({
            type,
            ...(module && module !== "all" ? { module } : {}),
            ...(parent_id ? { parent_id } : {}),
        }),
        [type, module, parent_id]
    );

    const handleChange = useCallback(
        (nextValue, option) => onChange?.(nextValue, option?.raw || null),
        [onChange]
    );

    const labels = TYPE_LABELS[type] ?? TYPE_LABELS.country;

    return (
        <AsyncSearchableSelect
            endpoint="/locations/select-options"
            value={value}
            initialOptions={initialOptions}
            valueKey={valueKey}
            labelKey="name"
            selectedParam={selectedParam}
            params={params}
            limit={25}
            onChange={handleChange}
            {...labels}
            {...props}
        />
    );
}

export default memo(LocationSelect);
