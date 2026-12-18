import { useEffect, useMemo, useState } from "react";

import api from "@backend/api/axios";
import RelatedRecordSummary from "@backend/components/finance/RelatedRecordSummary";
import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import ModuleSelect from "@backend/components/input/ModuleSelect";

let cachedRecordSources = null;
let recordSourcesRequest = null;

function loadRecordSources() {
    if (cachedRecordSources) return Promise.resolve(cachedRecordSources);

    if (!recordSourcesRequest) {
        recordSourcesRequest = api
            .get("/module-record-sources")
            .then((response) => {
                cachedRecordSources = response.data?.data || [];
                return cachedRecordSources;
            })
            .finally(() => {
                recordSourcesRequest = null;
            });
    }

    return recordSourcesRequest;
}

export function useModuleRecordSources(fallbackOptions = [], enabled = true) {
    const [options, setOptions] = useState(() => cachedRecordSources || fallbackOptions);
    const [loading, setLoading] = useState(enabled && !cachedRecordSources);

    useEffect(() => {
        let active = true;

        if (!enabled) {
            setLoading(false);
            return () => {
                active = false;
            };
        }

        loadRecordSources()
            .then((items) => {
                if (active) setOptions(items);
            })
            .catch(() => {
                if (active) setOptions((current) => (current.length ? current : fallbackOptions));
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps

    return { options, loading };
}

export default function RelatedRecordSelect({
    className = "grid-cols-2",
    disabled = false,
    endpoint,
    recordDisabled = false,
    hideRecord = false,
    autoOpenRecord = false,
    showFinancialSummary = false,
    emptyText,
    initialOptions = [],
    moduleKey,
    params,
    portal = false,
    recordPlaceholder,
    recordSearchPlaceholder,
    sourceKey,
    sourceOptions,
    resourceType,
    showSourceSelect = false,
    sourcePlaceholder = "Select record source",
    value,
    onChange,
    onSourceChange,
}) {
    const [autoOpenSource, setAutoOpenSource] = useState(null);
    const [selectedRecord, setSelectedRecord] = useState(null);
    const { options: loadedSourceOptions, loading } = useModuleRecordSources(
        sourceOptions || [],
        showSourceSelect && !sourceOptions
    );
    const options = sourceOptions || loadedSourceOptions;
    const selectedSource = useMemo(
        () => options.find((option) => String(option.value) === String(sourceKey)),
        [options, sourceKey]
    );
    const resolvedModuleKey = moduleKey || selectedSource?.module_key;
    const resolvedResourceType = resourceType || selectedSource?.resource_type;
    const selectedTypeLabel = useMemo(
        () => selectedSource?.label || resolvedResourceType || "record",
        [resolvedResourceType, selectedSource]
    );
    const recordEndpoint =
        endpoint ||
        (resolvedModuleKey && resolvedResourceType
            ? `/module-records/${resolvedModuleKey}/${resolvedResourceType}`
            : "");

    const changeSource = (nextSourceKey) => {
        if (String(nextSourceKey) === String(sourceKey)) return;
        setSelectedRecord(null);
        const source = options.find((option) => String(option.value) === String(nextSourceKey));
        if (autoOpenRecord) setAutoOpenSource(nextSourceKey);
        onSourceChange?.(nextSourceKey, source);
        onChange?.("", null);
    };

    return (
        <div className={`grid items-start gap-3 ${className}`}>
            {showSourceSelect ? (
                <ModuleSelect
                    disabled={disabled || loading}
                    options={options}
                    placeholder={loading ? "Loading record sources..." : sourcePlaceholder}
                    value={sourceKey}
                    onChange={changeSource}
                />
            ) : null}

            {!hideRecord ? <div className="min-w-0"><AsyncSearchableSelect
                key={`${recordEndpoint || "related-record"}:${JSON.stringify(params || {})}`}
                endpoint={recordEndpoint}
                params={params}
                initialOptions={initialOptions}
                value={value ?? ""}
                valueKey="value"
                labelKey="label"
                descriptionKey="description"
                selectedParam="selected_id"
                remoteSearch
                portal={portal}
                autoOpen={autoOpenRecord && autoOpenSource !== null && String(autoOpenSource) === String(sourceKey)}
                placeholder={recordPlaceholder || `Select ${selectedTypeLabel}`}
                searchPlaceholder={
                    recordSearchPlaceholder || `Search ${selectedTypeLabel.toLowerCase()}...`
                }
                emptyText={emptyText || `No ${selectedTypeLabel.toLowerCase()} records found.`}
                disabled={disabled || recordDisabled || !recordEndpoint}
                onChange={onChange}
                onSelectedOptionChange={showFinancialSummary ? setSelectedRecord : undefined}
            />
            {showFinancialSummary && String(selectedRecord?.value) === String(value) ? (
                <RelatedRecordSummary option={selectedRecord} totalLabel={sourceKey === "invoice" ? "Invoice Total" : "Total"} />
            ) : null}
            </div> : null}
        </div>
    );
}
