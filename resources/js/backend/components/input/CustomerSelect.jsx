import { memo, useCallback, useMemo } from "react";

import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";

function CustomerSelect({
    value = "",
    initialCustomer = null,
    status = "active",
    agentId = "",
    onChange,
    ...props
}) {
    const initialOptions = useMemo(() => {
        if (!initialCustomer) return [];

        return [toCustomerOption(initialCustomer)];
    }, [initialCustomer]);

    const params = useMemo(() => ({
        ...(status ? { status } : {}),
        ...(agentId ? { agent_id: agentId } : {}),
        per_page: 20,
    }), [status, agentId]);

    const handleChange = useCallback(
        (nextValue, option) => onChange?.(nextValue, option?.raw || null),
        [onChange],
    );

    return (
        <AsyncSearchableSelect
            endpoint="/customers"
            value={value}
            initialOptions={initialOptions}
            valueKey="id"
            labelKey="name"
            descriptionKey="phone"
            selectedParam="selected_id"
            params={params}
            limit={20}
            placeholder="Search and select customer"
            searchPlaceholder="Search name, phone, email, code..."
            emptyText={agentId ? "No clients yet for this agent. Use New Customer to add one." : "No customers found"}
            loadingText="Loading customers..."
            onChange={handleChange}
            {...props}
        />
    );
}

function toCustomerOption(customer) {
    return {
        value: String(customer.id),
        label: customer.name,
        description: customer.phone || customer.email || customer.customer_code || "",
        raw: customer,
    };
}

export default memo(CustomerSelect);
