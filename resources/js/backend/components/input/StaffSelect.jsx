import { memo, useCallback, useMemo } from "react";

import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";

function StaffSelect({
    value = "",
    initialStaff = null,
    status = "active",
    onChange,
    ...props
}) {
    const initialOptions = useMemo(() => {
        if (!initialStaff) return [];

        return [toStaffOption(initialStaff)];
    }, [initialStaff]);

    const params = useMemo(() => ({
        ...(status ? { status } : {}),
        per_page: 20,
    }), [status]);

    const handleChange = useCallback(
        (nextValue, option) => onChange?.(nextValue, option?.raw || null),
        [onChange],
    );

    return (
        <AsyncSearchableSelect
            endpoint="/staff"
            value={value}
            initialOptions={initialOptions}
            valueKey="id"
            labelKey="name"
            descriptionKey="email"
            selectedParam="selected_id"
            params={params}
            limit={20}
            placeholder="Search and select staff"
            searchPlaceholder="Search name, email, phone..."
            emptyText="No staff found"
            loadingText="Loading staff..."
            onChange={handleChange}
            {...props}
        />
    );
}

function toStaffOption(staff) {
    return {
        value: String(staff.id),
        label: staff.name || staff.email || `Staff #${staff.id}`,
        description: staff.email || staff.phone || "",
        raw: staff,
    };
}

export default memo(StaffSelect);
