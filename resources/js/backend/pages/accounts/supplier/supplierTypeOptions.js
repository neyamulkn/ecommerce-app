import { useCallback, useEffect, useState } from "react";

import { supplierService } from "@backend/services/supplierService";

let cachedTypes = null;
let pendingRequest = null;

export function invalidateSupplierTypes() {
    cachedTypes = null;
    pendingRequest = null;
}

export async function loadSupplierTypes({ force = false } = {}) {
    if (!force && cachedTypes) return cachedTypes;
    if (!force && pendingRequest) return pendingRequest;

    pendingRequest = supplierService.types()
        .then((response) => {
            cachedTypes = response.data?.data?.items || [];
            return cachedTypes;
        })
        .finally(() => {
            pendingRequest = null;
        });

    return pendingRequest;
}

export function supplierTypeSelectOptions(types, { activeOnly = false } = {}) {
    return (types || [])
        .filter((type) => !activeOnly || type.is_active)
        .map((type) => ({
            value: type.key,
            label: type.name,
            is_active: Boolean(type.is_active),
        }));
}

export function useSupplierTypes() {
    const [types, setTypes] = useState(() => cachedTypes || []);
    const [loading, setLoading] = useState(!cachedTypes);

    const reload = useCallback(async () => {
        setLoading(true);
        try {
            const rows = await loadSupplierTypes({ force: true });
            setTypes(rows);
            return rows;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;

        loadSupplierTypes()
            .then((rows) => {
                if (active) setTypes(rows);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, []);

    return { types, loading, reload };
}
