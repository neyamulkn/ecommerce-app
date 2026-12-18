import { ArrowLeft, CheckSquare2, ChevronDown, Columns3, Download, LoaderCircle, Printer, RotateCcw, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@backend/components/ui/button";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@backend/components/ui/dropdown-menu";
import { toastNotify } from "@backend/utils/toast";

import { downloadCsvResponse } from "../../employees/components/employeeCsvDownload";
import { hrmService, PAYROLL_STATUSES } from "../../../services/hrmService";
import { runPeriodLabel } from "../payrollPeriod";

const COLUMN_GROUPS = [
    {
        label: "Employee Information",
        columns: [
            ["serial", "SL"], ["employee_id", "Employee ID"], ["employee_name", "Employee Name"],
            ["department", "Department"],
        ],
    },
    {
        label: "Salary Payment",
        columns: [["payment_information", "Payment Information"]],
    },
    {
        label: "Earnings",
        columns: [
            ["basic_salary", "Basic Salary"], ["allowances", "Allowances"], ["overtime_pay", "Overtime"],
            ["gross_salary", "Gross Salary"],
        ],
    },
    { label: "Deductions", columns: [["total_deductions", "Total Deduction"]] },
    {
        label: "Final Information",
        columns: [["net_salary", "Net Salary"], ["signature", "Signature"]],
    },
];

const ALL_COLUMNS = COLUMN_GROUPS.flatMap((group) => group.columns.map(([key]) => key));
const DEFAULT_COLUMNS = [
    "serial", "employee_id", "employee_name", "department", "payment_information", "basic_salary",
    "gross_salary", "total_deductions", "net_salary", "signature",
];
const COMPOSITE_COLUMNS = { payment_information: ["payment_method", "payment_details"] };
const DEFAULT_PAGE_SIZE = 10;

export default function SalarySheetModal({ open, run, onClose, actions, hasWorkflowAction = false }) {
    const [selected, setSelected] = useState(DEFAULT_COLUMNS);
    const [preview, setPreview] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState("");
    const [action, setAction] = useState("");
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(DEFAULT_PAGE_SIZE);
    const previewRequestRef = useRef(0);
    const selectedSet = useMemo(() => new Set(selected), [selected]);
    const sheetColumns = useMemo(() => selected.flatMap((column) => COMPOSITE_COLUMNS[column] || [column]), [selected]);

    useEffect(() => {
        if (open) {
            setSelected(DEFAULT_COLUMNS);
            setPage(1);
            setPerPage(DEFAULT_PAGE_SIZE);
        }
    }, [open, run?.id]);

    useEffect(() => {
        if (!open || !run?.id || !selected.length) {
            previewRequestRef.current += 1;
            setPreview(null);
            setPreviewLoading(false);
            setPreviewError("");
            return undefined;
        }

        const requestId = ++previewRequestRef.current;
        const timeoutId = globalThis.setTimeout(() => {
            setPreviewLoading(true);
            setPreviewError("");
            hrmService.payroll.salarySheetPreview(run.id, {
                columns: sheetColumns,
                page,
                per_page: perPage,
            }).then((response) => {
                if (requestId === previewRequestRef.current) setPreview(response.data?.data || null);
            }).catch((error) => {
                if (requestId !== previewRequestRef.current) return;
                setPreview(null);
                setPreviewError(error.response?.data?.message || "Live preview could not be loaded.");
            }).finally(() => {
                if (requestId === previewRequestRef.current) setPreviewLoading(false);
            });
        }, 300);

        return () => globalThis.clearTimeout(timeoutId);
    }, [open, page, perPage, run?.id, selected.length, sheetColumns]);

    const selectColumns = (columns) => {
        setSelected(columns);
        setPage(1);
    };

    const setColumnChecked = (key, checked) => {
        setSelected((current) => checked
            ? (current.includes(key) ? current : [...current, key])
            : current.filter((column) => column !== key));
        setPage(1);
    };

    const createSheet = async (mode) => {
        if (!selected.length || !run?.id) return;

        setAction(mode);
        try {
            const response = await hrmService.payroll.salarySheet(run.id, sheetColumns);
            if (mode === "download") {
                downloadCsvResponse(response, `salary-sheet-${run.id}.pdf`);
                toastNotify.success("Salary sheet PDF downloaded.");
            } else {
                printPdfResponse(response);
            }
        } catch (error) {
            toastNotify.error(await responseErrorMessage(error, "Failed to prepare salary sheet"));
        } finally {
            setAction("");
        }
    };

    if (!open) return null;

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
                    <div className="flex items-start gap-2">
                        <Button type="button" size="icon" variant="ghost" className="-ml-2 mt-0.5 size-8 shrink-0" disabled={Boolean(action)} aria-label="Back to payroll list" title="Back to payroll list" onClick={onClose}>
                            <ArrowLeft size={17} />
                        </Button>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-lg font-semibold text-slate-900">Prepare Salary Sheet</h2>
                                {run?.status ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{PAYROLL_STATUSES.find((status) => status.value === run.status)?.label || run.status}</span> : null}
                            </div>
                            <p className="mt-0.5 text-sm text-slate-500">{run ? runPeriodLabel(run) : "Payroll run"} · Customize the print columns without changing payroll amounts.</p>
                        </div>
                    </div>
                    {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
                </header>

                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button type="button" variant="outline" className="gap-2 bg-white" disabled={Boolean(action)}>
                                <Columns3 size={15} /> Columns
                                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{selected.length}/{ALL_COLUMNS.length}</span>
                                <ChevronDown size={14} />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-80 overflow-hidden p-0">
                            <div className="flex gap-1.5 px-2 py-2">
                                <Button type="button" size="sm" variant="outline" className="h-8 flex-1 gap-1" onClick={() => selectColumns(ALL_COLUMNS)}><CheckSquare2 size={13} /> All</Button>
                                <Button type="button" size="sm" variant="outline" className="h-8 flex-1 gap-1" onClick={() => selectColumns([])}><Square size={13} /> Clear</Button>
                                <Button type="button" size="sm" variant="ghost" className="h-8 flex-1 gap-1" onClick={() => selectColumns(DEFAULT_COLUMNS)}><RotateCcw size={13} /> Default</Button>
                            </div>
                            <DropdownMenuSeparator />
                            <div className="max-h-80 overflow-y-auto overscroll-contain p-1">
                                {COLUMN_GROUPS.map((group, groupIndex) => (
                                    <div key={group.label}>
                                        {groupIndex ? <DropdownMenuSeparator /> : null}
                                        <DropdownMenuLabel className="text-xs uppercase tracking-wide text-slate-500">{group.label}</DropdownMenuLabel>
                                        {group.columns.map(([key, label]) => (
                                            <DropdownMenuCheckboxItem
                                                key={key}
                                                checked={selectedSet.has(key)}
                                                disabled={Boolean(action)}
                                                onCheckedChange={(checked) => setColumnChecked(key, checked)}
                                                onSelect={(event) => event.preventDefault()}
                                            >
                                                {label}
                                            </DropdownMenuCheckboxItem>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <div className="flex items-center gap-2">
                        {previewLoading ? <span className="inline-flex items-center gap-1 text-xs text-slate-500"><LoaderCircle size={12} className="animate-spin" /> Updating...</span> : null}
                        <Button type="button" variant="outline" className="gap-1 bg-white" disabled={!selected.length || Boolean(action)} onClick={() => createSheet("print")}><Printer size={14} /> {action === "print" ? "Preparing..." : "Print"}</Button>
                        <Button type="button" variant={hasWorkflowAction ? "outline" : "default"} className={`gap-1 ${hasWorkflowAction ? "bg-white" : ""}`} disabled={!selected.length || Boolean(action)} onClick={() => createSheet("download")}><Download size={14} /> {action === "download" ? "Preparing..." : "Download PDF"}</Button>
                    </div>
                </div>

                <main className="h-[calc(100vh-300px)] min-h-[560px] bg-slate-100 p-4">
                        <SalarySheetPreview
                            preview={preview}
                            loading={previewLoading}
                            error={previewError}
                            hasColumns={selected.length > 0}
                            page={page}
                            setPage={setPage}
                            perPage={perPage}
                            setPerPage={(value) => { setPerPage(value); setPage(1); }}
                        />
                </main>
        </section>
    );
}

function SalarySheetPreview({ preview, loading, error, hasColumns, page, setPage, perPage, setPerPage }) {
    return (
        <section className="flex h-full min-h-[380px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {!hasColumns ? (
                <p className="px-4 py-8 text-center text-sm text-slate-400">Select at least one column to see the preview.</p>
            ) : error ? (
                <p className="px-4 py-8 text-center text-sm text-rose-600">{error}</p>
            ) : preview ? (
                <>
                    <div className={`min-h-0 flex-1 overflow-auto transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
                        <table className="w-full min-w-max text-xs">
                            <thead className="bg-slate-100 text-left text-[11px] font-semibold uppercase text-slate-500">
                                <tr>{preview.columns.map((column) => <th key={column.key} className={`whitespace-nowrap px-3 py-2 ${column.type === "money" ? "text-right" : ""}`}>{column.label}</th>)}</tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {preview.rows.map((row, rowIndex) => (
                                    <tr key={rowIndex} className="even:bg-slate-50/70">
                                        {preview.columns.map((column) => (
                                            <td key={column.key} className={`max-w-48 px-3 py-2 text-slate-600 ${column.key === "payment_details" ? "whitespace-pre-line" : "whitespace-nowrap"} ${column.type === "money" ? "text-right tabular-nums" : ""}`}>
                                                {column.type === "signature" ? <span className="block w-20 border-b border-slate-300 pt-3" /> : (row[column.key] || "-")}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                                {!preview.rows.length ? <tr><td colSpan={preview.columns.length} className="px-4 py-8 text-center text-slate-400">No employees in this payroll run.</td></tr> : null}
                            </tbody>
                        </table>
                    </div>
                    <DataTablePagination
                        type="paginate"
                        meta={preview.meta}
                        page={page}
                        setPage={setPage}
                        loading={loading}
                        perPage={perPage}
                        onPerPageChange={setPerPage}
                        perPageOptions={[10, 25, 50]}
                    />
                </>
            ) : (
                <p className="px-4 py-8 text-center text-sm text-slate-400">Preparing live preview...</p>
            )}
        </section>
    );
}

function printPdfResponse(response) {
    const blob = response.data instanceof globalThis.Blob
        ? response.data
        : new globalThis.Blob([response.data], { type: "application/pdf" });
    const url = globalThis.URL.createObjectURL(blob);
    const iframe = globalThis.document.createElement("iframe");
    let cleaned = false;

    iframe.setAttribute("title", "Printable salary sheet");
    iframe.style.position = "fixed";
    iframe.style.width = "1px";
    iframe.style.height = "1px";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    iframe.src = url;

    const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        iframe.remove();
        globalThis.URL.revokeObjectURL(url);
    };

    iframe.onload = () => {
        globalThis.setTimeout(() => {
            try {
                iframe.contentWindow?.focus();
                iframe.contentWindow?.print();
            } catch {
                toastNotify.error("The browser could not open the print dialog. Please download the PDF instead.");
            }
        }, 300);
    };

    globalThis.document.body.appendChild(iframe);
    globalThis.setTimeout(cleanup, 60000);
}

async function responseErrorMessage(error, fallback) {
    const data = error.response?.data;
    if (!(data instanceof globalThis.Blob)) return data?.message || fallback;

    try {
        const parsed = JSON.parse(await data.text());
        return parsed.message || fallback;
    } catch {
        return fallback;
    }
}
