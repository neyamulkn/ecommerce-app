import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useEffect, useState } from "react";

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
import { toastNotify } from "@backend/utils/toast";

import { downloadCsvResponse } from "./employeeCsvDownload";
import { hrmService } from "../../../services/hrmService";

const inputClass = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-cPrimary400 focus:ring-2 focus:ring-cPrimary500/15";

export default function EmployeeImportModal({ open, onClose, onImported }) {
    const [file, setFile] = useState(null);
    const [strategy, setStrategy] = useState("skip");
    const [importing, setImporting] = useState(false);
    const [downloading, setDownloading] = useState(false);
    const [result, setResult] = useState(null);
    const [preview, setPreview] = useState(null);
    const [mapping, setMapping] = useState({});
    const [mappingDirty, setMappingDirty] = useState(false);
    const [meta, setMeta] = useState(null);
    const [templateColumns, setTemplateColumns] = useState([]);
    const [customizing, setCustomizing] = useState(false);

    useEffect(() => {
        if (!open) {
            setFile(null);
            setStrategy("skip");
            setResult(null);
            setPreview(null);
            setMapping({});
            setMappingDirty(false);
            setCustomizing(false);
        }
    }, [open]);

    useEffect(() => {
        if (!open) return;
        let active = true;
        hrmService.employees.importMeta().then((response) => {
            if (!active) return;
            setMeta(response.data.data);
            setTemplateColumns(response.data.data.recommended_import_columns);
        }).catch(() => toastNotify.error("Could not load template fields"));
        return () => { active = false; };
    }, [open]);

    const downloadTemplate = async () => {
        setDownloading(true);
        try {
            const response = await hrmService.employees.importTemplate(templateColumns);
            downloadCsvResponse(response, "employee-import-template.xlsx");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Could not download the CSV template");
        } finally {
            setDownloading(false);
        }
    };

    const submit = async (event, confirm = false) => {
        event.preventDefault();
        if (!file) return;

        setImporting(true);
        setResult(null);

        try {
            const formData = new FormData();
            formData.append("file", file);
            formData.append("duplicate_strategy", strategy);
            formData.append("preview", confirm ? "0" : "1");
            formData.append("mapping_json", JSON.stringify(mapping));

            const response = await hrmService.employees.importCsv(formData);
            const summary = response.data?.data;
            if (!confirm) {
                setPreview(summary);
                setMappingDirty(false);
                return;
            }
            setResult(summary);
            setPreview(null);
            await onImported?.();

            if (summary?.failed) {
                toastNotify.warning(`Import completed with ${summary.failed} failed row${summary.failed === 1 ? "" : "s"}`);
            } else {
                toastNotify.success("Employees imported successfully");
            }
        } catch (error) {
            const validationMessage = Object.values(error.response?.data?.errors || {}).flat()?.[0];
            toastNotify.error(validationMessage || error.response?.data?.message || "Employee import failed");
        } finally {
            setImporting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next && !importing) onClose(); }}>
            <DialogContent className="max-h-[90vh] w-[min(720px,calc(100vw-2rem))] overflow-y-auto p-0">
                <DialogHeader className="border-b border-slate-100 px-6 py-5">
                    <DialogTitle className="flex items-center gap-2">
                        <FileSpreadsheet className="text-emerald-600" size={20} /> Import Employees
                    </DialogTitle>
                    <DialogDescription>
                        Add existing employees in bulk. Import creates employee profiles only; staff login access can be linked later.
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit}>
                    <div className="space-y-5 px-6 py-5">
                        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <p className="font-medium text-slate-900">1. Start with the example template</p>
                                    <p className="mt-1 text-xs leading-5 text-slate-600">
                                        Replace the example row. Employee Name and Joining Date (YYYY-MM-DD) are required. Read Instructions and Reference Data before uploading.
                                    </p>
                                </div>
                                <Button type="button" variant="outline" disabled={downloading || importing} onClick={downloadTemplate}>
                                    <Download size={16} /> {downloading ? "Downloading..." : "Download Template"}
                                </Button>
                            </div>
                        </div>

                        <button type="button" className="text-xs font-medium text-blue-700 hover:underline" onClick={() => setCustomizing((value) => !value)}>
                            {customizing ? "Hide Template Information" : "Choose Template Information"}
                        </button>
                        {customizing ? <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">
                            {meta?.import_fields.map((field) => <label key={field.key} className="flex items-center gap-2 text-xs">
                                <Checkbox checked={field.required || templateColumns.includes(field.key)} disabled={field.required} onCheckedChange={(checked) => setTemplateColumns((current) => checked ? [...new Set([...current, field.key])] : current.filter((key) => key !== field.key))} />
                                {field.label}{field.required ? " (required)" : field.recommended ? " (recommended)" : ""}{field.key === "created_at" ? " (YYYY-MM-DD)" : ""}
                            </label>)}
                        </div> : null}

                        <div>
                            <p className="text-sm font-medium text-slate-800">2. Prepare your employee data</p>
                            <ul className="mt-2 grid gap-2 text-xs leading-5 text-slate-500 sm:grid-cols-2">
                                <li>• Use status: active, probation, on_notice, inactive, resigned, or terminated.</li>
                                <li>• Use work mode: on_site, remote, or hybrid.</li>
                                <li>• Branch, department, designation, type, and shift must already exist in HRM Settings.</li>
                                <li>• Employee number is optional; the system generates one when it is blank.</li>
                            </ul>
                        </div>

                        <div>
                            <p className="text-sm font-medium text-slate-800">3. Upload the completed file</p>
                            <label className="mt-2 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-5 py-7 text-center transition hover:border-cPrimary300 hover:bg-cPrimary50/30">
                                <Upload className="mb-2 text-slate-400" size={24} />
                                <span className="text-sm font-medium text-slate-700">{file?.name || "Choose an Excel or CSV file"}</span>
                                <span className="mt-1 text-xs text-slate-400">XLSX, XLS or CSV; maximum 5 MB and 5,000 employee rows</span>
                                <input
                                    type="file"
                                    disabled={importing}
                                    accept=".xlsx,.xls,.csv"
                                    className="sr-only"
                                    onChange={(event) => {
                                        setFile(event.target.files?.[0] || null);
                                        setResult(null);
                                        setPreview(null);
                                        setMapping({});
                                        setMappingDirty(false);
                                    }}
                                />
                            </label>
                        </div>

                        <label className="block text-sm font-medium text-slate-700">
                            If an employee number already exists
                            <select value={strategy} className={`mt-1 ${inputClass}`} disabled={importing} onChange={(event) => { setStrategy(event.target.value); setPreview(null); }}>
                                <option value="skip">Skip the existing employee (recommended)</option>
                                <option value="update">Update the existing employee from file data</option>
                            </select>
                            <span className="mt-1 block text-xs font-normal text-slate-400">
                                With Update, blank optional cells keep the employee&apos;s current values.
                            </span>
                        </label>

                        {preview ? <>
                            <ImportResult result={preview} preview />
                            {preview.missing_required?.length ? <p className="text-sm text-amber-800">Match required fields: {preview.missing_required.join(", ")}</p> : null}
                            {preview.unmapped_headers?.length ? <section className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
                                <p>These columns will be skipped unless you choose a matching field. Optional columns can stay skipped.</p>
                                {preview.unmapped_headers.map((header) => <label key={header} className="block">{header}
                                    <select className={`mt-1 ${inputClass}`} disabled={importing} value={mapping[header] || ""} onChange={(event) => { setMapping((current) => ({ ...current, [header]: event.target.value })); setMappingDirty(true); }}>
                                        <option value="">Skip this column</option>
                                        <option value="__ignore__">Ignore this column</option>
                                        {preview.field_options.map((field) => <option key={field.key} value={field.key}>{field.label}</option>)}
                                    </select>
                                </label>)}
                                {mappingDirty ? <p>Click Check File &amp; Continue to review the new mapping.</p> : null}
                            </section> : null}
                        </> : null}
                        {result ? <ImportResult result={result} /> : null}
                    </div>

                    <DialogFooter className="border-t border-slate-100 px-6 py-4">
                        <Button type="button" variant="outline" disabled={importing} onClick={onClose}>Close</Button>
                        <Button type="submit" disabled={!file || importing}>
                            <Upload size={16} /> {importing ? "Processing..." : "Check File & Continue"}
                        </Button>
                        {preview && !preview.mapping_required && !mappingDirty ? <Button type="button" disabled={importing || preview.created + preview.updated + preview.skipped === 0} onClick={(event) => submit(event, true)}>Confirm &amp; Import</Button> : null}
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function ImportResult({ result, preview = false }) {
    return (
        <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2">
                {result.failed ? <AlertCircle className="text-amber-500" size={18} /> : <CheckCircle2 className="text-emerald-600" size={18} />}
                <p className="font-medium text-slate-900">{preview ? "Review before importing - nothing saved yet" : "Import summary"}</p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Summary label={preview ? "New" : "Created"} value={result.created} tone="text-emerald-700" />
                <Summary label={preview ? "Will Update" : "Updated"} value={result.updated} tone="text-blue-700" />
                <Summary label={preview ? "Will Skip" : "Skipped"} value={result.skipped} tone="text-slate-600" />
                <Summary label="Failed" value={result.failed} tone="text-rose-700" />
            </div>
            {result.skipped_columns?.length ? <p className="mt-2 text-xs text-amber-800">Skipped columns: {result.skipped_columns.join(", ")}</p> : null}
            {result.errors?.length ? <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => downloadReport(result.errors, "problems")}>Download Problem Report</Button> : null}
            {result.skipped_rows?.length ? <Button type="button" variant="outline" size="sm" className="ml-2 mt-3" onClick={() => downloadReport(result.skipped_rows, "skipped")}>Download Skipped Report</Button> : null}
            {result.errors?.length ? (
                <div className="mt-3 max-h-40 overflow-y-auto rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
                    {result.errors.slice(0, 100).map((error) => <p key={`${error.row}-${error.message}`} className="py-0.5"><strong>Row {error.row}:</strong> {error.message}</p>)}
                    {result.errors.length > 100 ? <p>Download the report to see all problem rows.</p> : null}
                </div>
            ) : null}
        </div>
    );
}

function downloadReport(rows, type) {
    const cell = (value) => {
        let text = String(value ?? "").replace(/\0/g, "");
        if (/^[=+\-@]/.test(text.trimStart())) text = `'${text}`;
        return `"${text.replace(/"/g, '""')}"`;
    };
    const csv = "\uFEFF" + [["Row Number", "Reason"], ...rows.map((row) => [row.row, row.message])].map((row) => row.map(cell).join(",")).join("\r\n");
    downloadCsvResponse({ data: new globalThis.Blob([csv], { type: "text/csv;charset=utf-8" }) }, `employee-import-${type}.csv`);
}

function Summary({ label, value, tone }) {
    return (
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-center">
            <p className={`text-lg font-semibold ${tone}`}>{value || 0}</p>
            <p className="text-xs text-slate-400">{label}</p>
        </div>
    );
}
