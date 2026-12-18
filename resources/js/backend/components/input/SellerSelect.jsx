import { memo, useCallback } from "react";

import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";

function SellerSelect({ value = "", onChange, ...props }) {
    const handleChange = useCallback(
        (nextValue, option) => onChange?.(nextValue, option?.raw || null),
        [onChange]
    );

    return (
        <AsyncSearchableSelect
            endpoint="/multi-vendor/sellers/options"
            value={value}
            valueKey="id"
            labelKey="name"
            descriptionKey="description"
            selectedParam="selected_id"
            limit={20}
            placeholder="Admin / own product"
            searchPlaceholder="Search sellers..."
            emptyText="No sellers found"
            loadingText="Loading sellers..."
            onChange={handleChange}
            {...props}
        />
    );
}

export default memo(SellerSelect);
