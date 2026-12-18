import { Download, FileSpreadsheet, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import DataTableFilters from "@backend/components/table/DataTableFilters";
import { Button } from "@backend/components/ui/button";
import { Checkbox } from "@backend/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@backend/components/ui/dialog";
import { Spinner } from "@backend/components/ui/spinner";
import { toastNotify } from "@backend/utils/toast";

import { downloadFileResponse } from "./downloadResponse";
import { operationWindowGuidance } from "./operationGuidance";
import { waitForOperation } from "./waitForOperation";

export default function ResourceExportModal({
    open,
    onClose,
    adapter,
    meta,
    filters,
    filterFields,
    activeFilterCount,
    filteredCount,
    totalCount,
    selectedIds,
}) {
    const [scope, setScope] = useState("all");
    const [columnMode, setColumnMode] = useState("recommended");
    const [columns, setColumns] = useState([]);
    const [format, setFormat] = useState("xlsx");
    const [customFilters, setCustomFilters] = useState(filters);
    const [editingFilters, setEditingFilters] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [operationStatus, setOperationStatus] = useState("");
    const [processingDriver, setProcessingDriver] = useState("");
    const [customMatchCount, setCustomMatchCount] = useState(null);
    const [countingMatches, setCountingMatches] = useState(false);
    const [readyExport, setReadyExport] = useState(null);
    const [downloadingReadyExport, setDownloadingReadyExport] = useState(false);
    const pendingExportKey = `import-export:${adapter.key}:pending-export`;

    useEffect(() => {
        if (!open) return;
        setScope(selectedIds.length ? "selected" : activeFilterCount ? "filtered" : "all");
        setColumnMode("recommended");
        setColumns(meta?.recommended_export_columns || []);
        setFormat("xlsx");
        setCustomFilters({ ...filters });
        setEditingFilters(false);
        setOperationStatus("");
        setProcessingDriver("");
        setCustomMatchCount(null);
        setReadyExport(null);
    }, [activeFilterCount, filters, meta?.recommended_export_columns, open, selectedIds.length]);

    useEffect(() => {
        if (!open) return;

        const pendingExport = readPendingExport(pendingExportKey);
        if (!pendingExport?.id) return;

        let cancelled = false;
        setExporting(true);

        const resumeExport = async () => {
            try {
                let operation = await adapter.operationStatus(pendingExport.id);
                if (operation.type !== "export" || operation.status === "failed") {
                    forgetPendingExport(pendingExportKey);
                    return;
                }

                if (operation.status !== "completed") {
                    operation = await waitForOperation(adapter, operation, (current) => {
                        if (cancelled) return;
                        setOperationStatus(current.status);
                        setProcessingDriver(current.processing_driver || "");
                    });
                }

                if (!cancelled) setReadyExport(operation);
            } catch (error) {
                if (error.response?.status === 404) forgetPendingExport(pendingExportKey);
                if (!cancelled) {
                    toastNotify.error(
                        error.response?.data?.message ||
                            error.message ||
                            "Could not resume the previous export"
                    );
                }
            } finally {
                if (!cancelled) setExporting(false);
            }
        };

        resumeExport();

        return () => {
            cancelled = true;
        };
    }, [adapter, open, pendingExportKey]);

    useEffect(() => {
        if (!open || scope !== "custom" || !adapter.countExportRecords) return;

        const controller = new AbortController();
        setCountingMatches(true);
        const timeoutId = globalThis.setTimeout(() => {
            adapter
                .countExportRecords(customFilters, { signal: controller.signal })
                .then(setCustomMatchCount)
                .catch((error) => {
                    if (error.code !== "ERR_CANCELED") setCustomMatchCount(null);
                })
                .finally(() => {
                    if (!controller.signal.aborted) setCountingMatches(false);
                });
        }, 400);

        return () => {
            controller.abort();
            globalThis.clearTimeout(timeoutId);
        };
    }, [adapter, customFilters, open, scope]);

    const selectedColumns = useMemo(() => {
        if (columnMode === "all") return (meta?.export_fields || []).map((field) => field.key);
        if (columnMode === "recommended") return meta?.recommended_export_columns || [];
        return columns;
    }, [columnMode, columns, meta?.export_fields, meta?.recommended_export_columns]);

    const effectiveFilters = scope === "custom" ? customFilters : filters;
    const summaries = filterSummary(effectiveFilters, filterFields);
    const resourceLabel = adapter.pluralLabel.toLowerCase();
    const busy = exporting || downloadingReadyExport;

    const exportFile = async () => {
        if (!selectedColumns.length) {
            toastNotify.error("Choose at least one column to export.");
            return;
        }

        setExporting(true);
        setReadyExport(null);
        try {
            const queuedOperation = await adapter.exportFile({
                scope: scope === "custom" ? "filtered" : scope,
                format,
                columns: selectedColumns,
                ids: scope === "selected" ? selectedIds : undefined,
                ...(scope === "filtered" || scope === "custom" ? effectiveFilters : {}),
            });
            rememberPendingExport(pendingExportKey, queuedOperation);
            const operation = await waitForOperation(adapter, queuedOperation, (current) => {
                setOperationStatus(current.status);
                setProcessingDriver(current.processing_driver || "");
            });
            const response = await adapter.downloadOperation(operation.id);
            downloadFileResponse(response, `${adapter.key}.${format}`);
            forgetPendingExport(pendingExportKey);
            toastNotify.success(`${adapter.pluralLabel} export downloaded.`);
            onClose();
        } catch (error) {
            const message = Object.values(error.response?.data?.errors || {}).flat()?.[0];
            toastNotify.error(
                message || error.response?.data?.message || error.message || "Export failed"
            );
        } finally {
            setExporting(false);
        }
    };

    const downloadReadyExport = async () => {
        if (!readyExport) return;

        setDownloadingReadyExport(true);
        try {
            const response = await adapter.downloadOperation(readyExport.id);
            downloadFileResponse(response, `${adapter.key}.${readyExport.format || "xlsx"}`);
            forgetPendingExport(pendingExportKey);
            setReadyExport(null);
            toastNotify.success(`${adapter.pluralLabel} export downloaded.`);
        } catch (error) {
            toastNotify.error(
                error.response?.data?.message || error.message || "Could not download the export"
            );
        } finally {
            setDownloadingReadyExport(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
            <DialogContent className="max-h-[92vh] w-[min(820px,calc(100vw-2rem))] overflow-y-auto p-0">
                <DialogHeader className="border-b border-slate-100 bg-white px-6 py-5">
                    <DialogTitle className="flex items-center gap-2">
                        <FileSpreadsheet className="text-blue-600" size={20} /> Export{" "}
                        {adapter.pluralLabel}
                    </DialogTitle>
                    <DialogDescription>
                        Choose the {resourceLabel} and information you want to download.
                    </DialogDescription>
                </DialogHeader>

                <div className="bg-slate-50/60 px-6 py-5">
                    {readyExport ? (
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                            <div>
                                <p className="text-sm font-semibold text-emerald-900">
                                    Your previous export is ready
                                </p>
                                <p className="mt-0.5 text-xs text-emerald-700">
                                    Download it now, or dismiss this message to start a new export.
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={downloadingReadyExport}
                                    onClick={() => {
                                        forgetPendingExport(pendingExportKey);
                                        setReadyExport(null);
                                    }}
                                >
                                    Start New Export
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    disabled={downloadingReadyExport}
                                    onClick={downloadReadyExport}
                                >
                                    {downloadingReadyExport ? <Spinner /> : <Download size={15} />}
                                    {downloadingReadyExport ? "Downloading..." : "Download File"}
                                </Button>
                            </div>
                        </div>
                    ) : null}
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm shadow-slate-200/40">
                        <section className="p-4">
                            <h3 className="text-sm font-semibold text-slate-900">
                                Which {resourceLabel} do you want to export?
                            </h3>
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {selectedIds.length ? (
                                    <ScopeOption
                                        checked={scope === "selected"}
                                        onChange={() => setScope("selected")}
                                        title={`${selectedIds.length} selected ${resourceLabel}`}
                                        description="Only the records you checked"
                                    />
                                ) : null}
                                {activeFilterCount ? (
                                    <ScopeOption
                                        checked={scope === "filtered"}
                                        onChange={() => setScope("filtered")}
                                        title={`${filteredCount || 0} matching ${resourceLabel}`}
                                        description="Use the filters currently applied to this list"
                                    />
                                ) : null}
                                <ScopeOption
                                    checked={scope === "all"}
                                    onChange={() => setScope("all")}
                                    title={`All ${adapter.pluralLabel}`}
                                    description={`${totalCount || 0} available to export`}
                                />
                                <ScopeOption
                                    checked={scope === "custom"}
                                    onChange={() => {
                                        setScope("custom");
                                        setEditingFilters(true);
                                    }}
                                    title="Choose with filters"
                                    description="Set filters only for this download"
                                />
                            </div>

                            {scope === "filtered" || scope === "custom" ? (
                                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap gap-1.5">
                                            {summaries.length ? (
                                                summaries.map((summary) => (
                                                    <span
                                                        key={summary}
                                                        className="rounded-full bg-white px-2.5 py-1 text-xs text-slate-600 ring-1 ring-slate-200"
                                                    >
                                                        {summary}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="text-xs text-slate-500">
                                                    No filters applied
                                                </span>
                                            )}
                                        </div>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => {
                                                if (scope !== "custom") {
                                                    setScope("custom");
                                                    setCustomFilters({ ...filters });
                                                }
                                                setEditingFilters((value) => !value);
                                            }}
                                        >
                                            <SlidersHorizontal size={14} />{" "}
                                            {editingFilters ? "Hide filters" : "Change filters"}
                                        </Button>
                                    </div>
                                    {scope === "custom" && editingFilters ? (
                                        <>
                                            <DataTableFilters
                                                className="mt-3 border-slate-200 shadow-none"
                                                fields={filterFields}
                                                filters={customFilters}
                                                setFilters={setCustomFilters}
                                                manual={false}
                                                onReset={() =>
                                                    setCustomFilters(
                                                        clearFilters(filters, filterFields)
                                                    )
                                                }
                                            />
                                            <div
                                                className="mt-2 flex items-center gap-2 text-xs text-slate-600"
                                                role="status"
                                                aria-live="polite"
                                            >
                                                {countingMatches ? (
                                                    <Spinner className="size-3.5" />
                                                ) : null}
                                                <span>
                                                    {customMatchLabel(
                                                        countingMatches,
                                                        customMatchCount,
                                                        adapter.singularLabel.toLowerCase(),
                                                        resourceLabel
                                                    )}
                                                </span>
                                            </div>
                                        </>
                                    ) : null}
                                </div>
                            ) : null}
                        </section>

                        <section className="p-4">
                            <h3 className="text-sm font-semibold text-slate-900">
                                What information do you want to include?
                            </h3>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {[
                                    ["recommended", "Recommended information"],
                                    ["all", "All information"],
                                    ["custom", "Choose information"],
                                ].map(([value, label]) => (
                                    <Button
                                        key={value}
                                        type="button"
                                        size="sm"
                                        variant={columnMode === value ? "default" : "outline"}
                                        title={label}
                                        onClick={() => setColumnMode(value)}
                                    >
                                        {label}
                                    </Button>
                                ))}
                            </div>
                            <p className="mt-2 text-xs text-slate-500">
                                {columnModeDescription(columnMode, selectedColumns.length)}
                            </p>
                            {columnMode === "custom" ? (
                                <div className="mt-3 grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2 lg:grid-cols-3">
                                    {(meta?.export_fields || []).map((field) => (
                                        <label
                                            key={field.key}
                                            className="flex items-center gap-2 text-xs text-slate-700"
                                        >
                                            <Checkbox
                                                checked={columns.includes(field.key)}
                                                onCheckedChange={(checked) =>
                                                    setColumns((current) =>
                                                        checked
                                                            ? [...new Set([...current, field.key])]
                                                            : current.filter(
                                                                  (key) => key !== field.key
                                                              )
                                                    )
                                                }
                                            />
                                            {field.label}
                                        </label>
                                    ))}
                                </div>
                            ) : null}
                        </section>

                        <section className="p-4">
                            <h3 className="text-sm font-semibold text-slate-900">
                                Choose a file format
                            </h3>
                            <div className="mt-3 grid gap-2 sm:max-w-xl sm:grid-cols-2">
                                <FormatOption
                                    checked={format === "xlsx"}
                                    onChange={() => setFormat("xlsx")}
                                    title="Excel spreadsheet"
                                    description=".xlsx - Recommended"
                                />
                                <FormatOption
                                    checked={format === "csv"}
                                    onChange={() => setFormat("csv")}
                                    title="CSV file"
                                    description=".csv - For other systems"
                                />
                            </div>
                        </section>
                    </div>

                    {exporting ? (
                        <div
                            className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3"
                            role="status"
                            aria-live="polite"
                        >
                            <p className="text-sm font-medium text-blue-900">
                                {exportStatusLabel(operationStatus, processingDriver)}
                            </p>
                            <p className="mt-0.5 text-xs text-blue-700">
                                {operationWindowGuidance("export", processingDriver)}
                            </p>
                        </div>
                    ) : null}
                </div>

                <DialogFooter className="border-t border-slate-100 bg-white px-6 py-4">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        title="Close without exporting"
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={busy || !selectedColumns.length}
                        title={`Export ${adapter.pluralLabel}`}
                        onClick={exportFile}
                    >
                        {exporting ? <Spinner /> : <Download size={16} />}
                        {exporting ? "Preparing..." : `Export ${adapter.pluralLabel}`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function ScopeOption({ checked, onChange, title, description }) {
    return (
        <label
            className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition ${checked ? "border-cPrimary400 bg-cPrimary50/60 ring-1 ring-cPrimary100" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}
        >
            <input
                type="radio"
                name="export-scope"
                checked={checked}
                onChange={onChange}
                className="mt-1"
            />
            <span>
                <span className="block text-sm font-medium text-slate-800">{title}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
            </span>
        </label>
    );
}

function FormatOption({ checked, onChange, title, description }) {
    return (
        <label
            className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition ${checked ? "border-cPrimary400 bg-cPrimary50/60 ring-1 ring-cPrimary100" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}
        >
            <input
                type="radio"
                name="export-format"
                checked={checked}
                onChange={onChange}
                className="mt-1"
            />
            <span>
                <span className="block text-sm font-medium text-slate-800">{title}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
            </span>
        </label>
    );
}

function clearFilters(currentFilters, fields) {
    const next = { ...currentFilters };
    fields.forEach((field) => {
        if (field.type === "date-range") {
            next[field.startName || field.name] = "";
            next[field.endName || `${field.name}_end`] = "";
        } else {
            next[field.name] = "";
        }
    });
    next.quick_view = "";
    return next;
}

function filterSummary(filters, fields) {
    const labels = [];
    fields.forEach((field) => {
        if (field.type === "date-range") {
            const start = filters[field.startName || field.name];
            const end = filters[field.endName || `${field.name}_end`];
            if (start || end)
                labels.push(`${field.label || "Date"}: ${start || "Any"} – ${end || "Any"}`);
            return;
        }

        const value = filters[field.name];
        if (!value) return;
        const option = field.options?.find((item) => String(item.value) === String(value));
        labels.push(`${field.label || humanize(field.name)}: ${option?.label || value}`);
    });
    if (filters.quick_view) labels.push(`Quick view: ${humanize(filters.quick_view)}`);
    return labels;
}

function humanize(value) {
    return String(value)
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function exportStatusLabel(status, processingDriver) {
    if (status === "queued") return "Your export is waiting to start...";
    if (status === "processing" && processingDriver === "queue")
        return "Your export is being prepared in the background...";
    if (status === "processing") return "Preparing your download...";
    return "Starting your export...";
}

function columnModeDescription(mode, count) {
    if (mode === "recommended") return `${count} commonly used fields are included.`;
    if (mode === "all") return `All ${count} available fields are included.`;
    return `${count} selected ${count === 1 ? "field" : "fields"} will be included.`;
}

function customMatchLabel(counting, count, singularLabel, pluralLabel) {
    if (counting) return "Checking matching records...";
    if (count === null) return "Matching record count is unavailable.";
    return `${count} ${count === 1 ? singularLabel : pluralLabel} match these filters.`;
}

function rememberPendingExport(storageKey, operation) {
    try {
        globalThis.localStorage?.setItem(
            storageKey,
            JSON.stringify({ id: operation.id, format: operation.format || "xlsx" })
        );
    } catch {
        // Export still works when browser storage is unavailable.
    }
}

function readPendingExport(storageKey) {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(storageKey) || "null");
    } catch {
        forgetPendingExport(storageKey);
        return null;
    }
}

function forgetPendingExport(storageKey) {
    try {
        globalThis.localStorage?.removeItem(storageKey);
    } catch {
        // Nothing else is required when browser storage is unavailable.
    }
}
