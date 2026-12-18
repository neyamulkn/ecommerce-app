import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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

const inputClass =
    "h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-cPrimary400 focus:ring-2 focus:ring-cPrimary500/15";

export default function ResourceImportModal({ open, onClose, onImported, adapter, meta }) {
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState(null);
    const [result, setResult] = useState(null);
    const [mapping, setMapping] = useState({});
    const [strategy, setStrategy] = useState("skip");
    const [checking, setChecking] = useState(false);
    const [importing, setImporting] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [customizing, setCustomizing] = useState(false);
    const [templateColumns, setTemplateColumns] = useState([]);
    const [operationStatus, setOperationStatus] = useState("");
    const [operationProgress, setOperationProgress] = useState(null);
    const [processingDriver, setProcessingDriver] = useState("");
    const onImportedRef = useRef(onImported);
    onImportedRef.current = onImported;

    useEffect(() => {
        if (!open) return;

        setFile(null);
        setPreview(null);
        setResult(null);
        setMapping({});
        setStrategy("skip");
        setCustomizing(false);
        setTemplateColumns(meta?.recommended_import_columns || []);
        setOperationStatus("");
        setOperationProgress(null);
        setProcessingDriver("");
    }, [meta?.recommended_import_columns, open]);

    const requiredColumns = useMemo(
        () => new Set(meta?.required_import_columns || []),
        [meta?.required_import_columns]
    );
    const busy = checking || importing || downloading;
    const supportedFormats = meta?.supported_import_formats || ["xlsx", "xls", "csv"];
    const acceptedExtensions = supportedFormats.map((format) => `.${format}`).join(",");
    const strategyHelp = {
        skip: `Existing ${adapter.pluralLabel.toLowerCase()} will stay unchanged. Only new records will be imported.`,
        update: `Existing ${adapter.pluralLabel.toLowerCase()} will be updated with non-empty file data. Empty cells will not remove saved information.`,
        fill_empty: `Only empty fields in existing ${adapter.pluralLabel.toLowerCase()} will be filled. Current information will stay unchanged.`,
    }[strategy];

    const formData = () => {
        const data = new FormData();
        data.append("file", file);
        data.append("mapping_json", JSON.stringify(mapping));
        data.append("duplicate_strategy", strategy);
        return data;
    };

    const downloadTemplate = async () => {
        setDownloading(true);
        try {
            const response = await adapter.downloadTemplate(templateColumns);
            downloadFileResponse(response, `${adapter.key}-import-template.xlsx`);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not download the import template");
        } finally {
            setDownloading(false);
        }
    };

    const startImport = async () => {
        if (!file) return;
        setChecking(true);
        setResult(null);
        try {
            const operation = await adapter.importFile(formData());
            if (operation.requires_mapping) {
                setPreview(operation);
                toastNotify.warning("Match or ignore the unrecognized columns to continue.");
                return;
            }
            if (operation.requires_confirmation) {
                setPreview({ ...operation, confirm_update: true });
                toastNotify.warning("Review the import summary before confirming.");
                return;
            }

            setPreview(null);
            setChecking(false);
            await monitorOperation(operation);
        } catch (error) {
            toastNotify.error(validationMessage(error) || "Could not start the import");
        } finally {
            setChecking(false);
        }
    };

    const monitorOperation = useCallback(async (initialOperation) => {
        setImporting(true);
        try {
            const operation = await waitForOperation(adapter, initialOperation, (current) => {
                setOperationStatus(current.status);
                setOperationProgress(current.progress || null);
                setProcessingDriver(current.processing_driver || "");
            });
            const data = operation.summary || {};
            setResult({ ...data, operationId: operation.id, reports: operation.reports || data.reports || [] });
            setPreview(null);
            await onImportedRef.current?.();
            if (data.failed) {
                toastNotify.warning(`Import completed with ${data.failed} problem row${data.failed === 1 ? "" : "s"}.`);
            } else {
                toastNotify.success(`${adapter.pluralLabel} imported successfully.`);
            }
        } catch (error) {
            toastNotify.error(validationMessage(error) || error.message || `${adapter.singularLabel} import failed`);
        } finally {
            setImporting(false);
        }
    }, [adapter]);

    const confirmImport = async () => {
        setImporting(true);
        try {
            const operation = await adapter.confirmImport(preview.id);
            await monitorOperation(operation);
        } catch (error) {
            toastNotify.error(validationMessage(error) || error.message || `${adapter.singularLabel} import failed`);
            setImporting(false);
        }
    };

    const downloadReport = async (report) => {
        setDownloading(true);
        try {
            const response = await adapter.downloadImportReport(result.operationId, report);
            downloadFileResponse(response, `${adapter.key}-import-${report}.csv`);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not download the import report");
        } finally {
            setDownloading(false);
        }
    };

    useEffect(() => {
        if (!open || !adapter.activeImportOperation) return;

        let cancelled = false;
        adapter.activeImportOperation()
            .then(async (operation) => {
                if (cancelled || !operation) return;

                if (operation.status === "awaiting_confirmation") {
                    setPreview({ ...operation, ...(operation.summary || {}), confirm_update: true });
                    return;
                }

                await monitorOperation(operation);
            })
            .catch(() => null);

        return () => {
            cancelled = true;
        };
    }, [adapter, monitorOperation, open]);

    return (
        <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
            <DialogContent className="max-h-[92vh] w-[min(820px,calc(100vw-2rem))] overflow-y-auto p-0">
                <DialogHeader className="border-b border-slate-100 px-6 py-5">
                    <DialogTitle className="flex items-center gap-2">
                        <FileSpreadsheet className="text-emerald-600" size={20} /> Import {adapter.pluralLabel}
                    </DialogTitle>
                    <DialogDescription>
                        Upload your existing data. The system checks columns, duplicates, and row errors before saving anything.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-5 px-6 py-5">
                    {!preview && !result ? (
                        <>
                            <section className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                                <div>
                                    <p className="font-medium text-slate-900">Download {adapter.singularLabel} Import Template</p>
                                    <p className="mt-1 text-xs leading-5 text-slate-600">
                                        1. Download the template. 2. Replace the example row with your data, one record per row.
                                        3. Upload the saved file and review it. Keep the first-row headings unchanged.
                                    </p>
                                </div>
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        className="text-xs font-medium text-blue-700 hover:underline"
                                        onClick={() => setCustomizing((value) => !value)}
                                    >
                                        {customizing ? "Hide Template Information" : "Choose Template Information"}
                                    </button>
                                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={downloadTemplate}>
                                        {downloading ? <Spinner /> : <Download size={15} />}
                                        {downloading ? "Downloading..." : "Download Template"}
                                    </Button>
                                </div>
                                {customizing ? (
                                    <div className="mt-3 grid gap-2 rounded-lg border border-blue-100 bg-white p-3 sm:grid-cols-2 lg:grid-cols-3">
                                        {(meta?.import_fields || []).map((field) => {
                                            const required = requiredColumns.has(field.key);
                                            const checked = required || templateColumns.includes(field.key);
                                            return (
                                                <label key={field.key} className="flex items-center gap-2 text-xs text-slate-700">
                                                    <Checkbox
                                                        checked={checked}
                                                        disabled={required}
                                                        onCheckedChange={(next) =>
                                                            setTemplateColumns((current) =>
                                                                next
                                                                    ? [...new Set([...current, field.key])]
                                                                    : current.filter((key) => key !== field.key)
                                                            )
                                                        }
                                                    />
                                                    {field.label}{required ? " (required)" : field.recommended ? " (recommended)" : ""}
                                                    {field.key === "created_at" ? " (YYYY-MM-DD)" : ""}
                                                </label>
                                            );
                                        })}
                                    </div>
                                ) : null}
                            </section>

                            <section>
                                <p className="text-sm font-medium text-slate-800">Upload Your {adapter.singularLabel} File</p>
                                <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center transition hover:border-cPrimary300 hover:bg-cPrimary50/30">
                                    <Upload className="mb-2 text-slate-400" size={26} />
                                    <span className="text-sm font-medium text-slate-700">{file?.name || "Choose an Excel or CSV file"}</span>
                                    <span className="mt-1 text-xs text-slate-400">
                                        {supportedFormats.map((format) => format.toUpperCase()).join(", ")}; maximum {meta?.max_upload_size_mb || 10} MB and {meta?.max_rows || 5000} rows
                                    </span>
                                    <input
                                        type="file"
                                        accept={acceptedExtensions}
                                        className="sr-only"
                                        onChange={(event) => {
                                            setFile(event.target.files?.[0] || null);
                                            setPreview(null);
                                            setMapping({});
                                        }}
                                    />
                                </label>
                            </section>

                            <section>
                                <label className="block text-sm font-medium text-slate-700">
                                    Choose How to Handle Existing {adapter.pluralLabel}
                                    <span className="mt-1 block text-xs font-normal text-slate-400">
                                        {adapter.existingRecordMatchHelp || "Records matching saved data are considered existing or duplicate."}
                                    </span>
                                    <select value={strategy} className={`mt-2 ${inputClass}`} onChange={(event) => setStrategy(event.target.value)}>
                                        <option value="skip">Skip existing — import new only (Recommended)</option>
                                        <option value="update">Update existing with file data</option>
                                        <option value="fill_empty">Update Empty Fields Only</option>
                                    </select>
                                    <span className="mt-1 block text-xs font-normal text-slate-400">
                                        {strategyHelp}
                                    </span>
                                </label>
                            </section>
                        </>
                    ) : null}

                    {preview && !result ? (
                        <>
                            {preview.mapping_required ? (
                                <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                                    <p className="text-sm font-semibold text-slate-900">A few columns need your attention</p>
                                    <p className="mt-1 text-xs text-slate-500">Choose a matching field for required information. Unmatched optional columns will be skipped. Nothing is saved yet.</p>
                                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                        {preview.unmapped_headers.map((header) => (
                                            <label key={header} className="text-xs font-medium text-slate-700">
                                                {header}
                                                <select
                                                    className={`mt-1 ${inputClass}`}
                                                    value={mapping[header] || ""}
                                                    onChange={(event) => setMapping((current) => ({ ...current, [header]: event.target.value }))}
                                                >
                                                    <option value="">Choose field</option>
                                                    <option value="__ignore__">Ignore this column</option>
                                                    {(preview.field_options || []).map((field) => (
                                                        <option key={field.key} value={field.key}>{field.label}</option>
                                                    ))}
                                                </select>
                                            </label>
                                        ))}
                                    </div>
                                    {preview.missing_required?.length ? (
                                        <p className="mt-3 text-xs font-medium text-amber-800">
                                            Still required: {preview.missing_required.join(", ")}
                                        </p>
                                    ) : null}
                                </section>
                            ) : null}

                            {preview.confirm_update ? (
                                <>
                                    <PreviewSummary preview={preview} />
                                    <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                                        <p className="text-sm font-semibold text-amber-900">Review before importing</p>
                                        <p className="mt-1 text-xs leading-5 text-amber-800">
                                            {preview.duplicate_strategy === "skip"
                                                ? `${preview.existing} existing records will be skipped.`
                                                : preview.duplicate_strategy === "fill_empty"
                                                    ? `Only empty fields in ${preview.existing} existing records will be filled.`
                                                    : `${preview.existing} existing records may be updated. Blank cells keep saved information.`}
                                            {" "}Problem rows will be left out; you can download their report after importing.
                                        </p>
                                    </section>
                                    {preview.unmapped_headers?.length ? (
                                        <section className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                                            <p className="font-medium">These columns will be skipped:</p>
                                            <p className="mt-1">{preview.unmapped_headers.join(", ")}</p>
                                            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setPreview((current) => ({ ...current, mapping_required: true, confirm_update: false }))}>
                                                Match Columns Instead
                                            </Button>
                                        </section>
                                    ) : null}
                                    {preview.errors?.length ? (
                                        <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-rose-100 bg-rose-50 p-3 text-xs text-rose-800">
                                            {preview.errors.slice(0, 10).map((error, index) => (
                                                <p key={`${error.row}-${index}`}>Row {error.row}: {error.message}</p>
                                            ))}
                                            {preview.errors.length > 10 ? <p>More problem rows are included in the downloadable report.</p> : null}
                                        </div>
                                    ) : null}
                                </>
                            ) : null}
                        </>
                    ) : null}

                    {importing && operationProgress ? (
                        <section className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium text-blue-900">Importing {adapter.pluralLabel.toLowerCase()}</span>
                                <span className="text-blue-700">{operationProgress.percentage || 0}%</span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-100">
                                <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${operationProgress.percentage || 0}%` }} />
                            </div>
                            <p className="mt-2 text-xs text-blue-700">
                                {operationProgress.processed || 0} of {operationProgress.total || 0} ready rows processed
                            </p>
                            <p className="mt-1 text-xs text-blue-700">
                                {operationWindowGuidance("import", processingDriver)}
                            </p>
                        </section>
                    ) : null}

                    {result ? <ImportResult adapter={adapter} result={result} onDownloadReport={downloadReport} /> : null}
                </div>

                <DialogFooter className="border-t border-slate-100 px-6 py-4">
                    <Button type="button" variant="outline" disabled={busy} onClick={result ? onClose : () => {
                        if (preview) setPreview(null);
                        else onClose();
                    }}>
                        {result ? "Done" : preview ? "Back" : "Cancel"}
                    </Button>
                    {!preview && !result ? (
                        <Button type="button" disabled={!file || busy} onClick={startImport}>
                            {checking || importing ? <Spinner /> : <Upload size={16} />}
                            {checking ? "Checking & Preparing..." : importing ? operationLabel(operationStatus, "Importing", operationProgress) : "Check File & Continue"}
                        </Button>
                    ) : null}
                    {preview?.mapping_required && !result ? (
                        <Button type="button" disabled={busy} onClick={startImport}>
                            {checking ? <Spinner /> : <Upload size={16} />}
                            {checking ? "Checking & Preparing..." : "Continue Import"}
                        </Button>
                    ) : null}
                    {preview?.confirm_update && !result ? (
                        <Button type="button" disabled={busy || preview.ready === 0} onClick={confirmImport}>
                            {importing ? <Spinner /> : <Upload size={16} />}
                            {importing ? operationLabel(operationStatus, "Importing", operationProgress) : "Confirm & Import"}
                        </Button>
                    ) : null}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function PreviewSummary({ preview }) {
    return (
        <section className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2">
                {preview.invalid ? <AlertCircle className="text-amber-500" size={18} /> : <CheckCircle2 className="text-emerald-600" size={18} />}
                <p className="font-medium text-slate-900">Your file has been checked</p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Summary label="Total rows" value={preview.processed} />
                <Summary label="New" value={preview.new} tone="text-emerald-700" />
                <Summary label="Existing" value={preview.existing} tone="text-blue-700" />
                <Summary label="Problems" value={preview.invalid} tone="text-rose-700" />
            </div>
        </section>
    );
}

function ImportResult({ result, onDownloadReport }) {
    return (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 text-center">
            <CheckCircle2 className="mx-auto text-emerald-600" size={34} />
            <h3 className="mt-2 font-semibold text-slate-900">Import completed</h3>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Summary label="New Added" value={result.created} tone="text-emerald-700" />
                <Summary label="Updated" value={result.updated} tone="text-blue-700" />
                <Summary label="Skipped Existing" value={result.skipped} />
                <Summary label="Problems" value={result.failed} tone="text-rose-700" />
            </div>
            {result.skipped_columns?.length ? (
                <p className="mt-3 text-xs text-amber-800">Skipped columns: {result.skipped_columns.join(", ")}</p>
            ) : null}
            <div className="mt-4 flex flex-wrap justify-center gap-2">
                {result.reports?.includes("skipped") ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => onDownloadReport("skipped")}>
                        <Download size={15} /> Download skipped records
                    </Button>
                ) : null}
                {result.reports?.includes("problems") ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => onDownloadReport("problems")}>
                        <Download size={15} /> Download problem records
                    </Button>
                ) : null}
            </div>
        </section>
    );
}

function Summary({ label, value, tone = "text-slate-700" }) {
    return (
        <div className="rounded-lg bg-white px-3 py-2 text-center shadow-sm">
            <p className={`text-lg font-semibold ${tone}`}>{value || 0}</p>
            <p className="text-xs text-slate-400">{label}</p>
        </div>
    );
}

function validationMessage(error) {
    return Object.values(error.response?.data?.errors || {}).flat()?.[0] || error.response?.data?.message;
}

function operationLabel(status, fallback, progress) {
    if (status === "queued") return "Waiting in queue...";
    if (status === "processing" && progress?.total) return `${fallback}... ${progress.percentage || 0}%`;
    return `${fallback}...`;
}
