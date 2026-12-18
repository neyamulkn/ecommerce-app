import { useCallback, useMemo } from "react";

import { useModuleRecordSources } from "@backend/components/input/RelatedRecordSelect";
import useCan from "@backend/hooks/useCan";

const GENERAL_SOURCE = { value: "general", label: "General / Business", module_key: "general" };

export function useExpenseSourceOptions() {
    const can = useCan();
    const { options: recordSources, loading } = useModuleRecordSources([]);

    const sourceOptions = useMemo(() => [
        GENERAL_SOURCE,
        ...recordSources.filter((option) => {
            if (option.value === "customer") return can("customers");
            if (option.value === "invoice") return can("invoices");
            return option.is_financial_source;
        }),
    ], [can, recordSources]);

    const moduleOptions = useMemo(() => {
        const seen = new Set();

        return sourceOptions
            .map((option) => ({ value: option.module_key || option.value, label: option.label }))
            .filter((option) => {
                if (!option.value || seen.has(option.value)) return false;
                seen.add(option.value);
                return true;
            });
    }, [sourceOptions]);

    const moduleForType = useCallback(
        (type) => sourceOptions.find((option) => option.value === type)?.module_key || type || "general",
        [sourceOptions],
    );
    const typeForModule = useCallback(
        (moduleKey) => sourceOptions.find((option) => option.module_key === moduleKey)?.value || moduleKey || "general",
        [sourceOptions],
    );

    return { loading, sourceOptions, moduleOptions, moduleForType, typeForModule };
}
