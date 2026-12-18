import { Download, FileBarChart2, FileDown, Printer, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { formatDateTime } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import AttendanceDetailsReport, { ATTENDANCE_COLUMNS, groupAttendanceDetailsRows } from "./components/AttendanceDetailsReport";
import AttendanceOverviewReport from "./components/AttendanceOverviewReport";
import ReportFilters from "./components/ReportFilters";
import { getDefaultReportFilters, getReportSettings, reportRequestParams } from "./settings";
import { Card, EmptyState, PageHeader } from "../../components/PageChrome";
import { hrmService } from "../../services/hrmService";
import { downloadCsvResponse } from "../employees/components/employeeCsvDownload";

export default function HRMReports() {
    const [searchParams] = useSearchParams();
    const [types, setTypes] = useState([]);
    const [type, setType] = useState("");
    const [lookups, setLookups] = useState({ employees: [], departments: [], designations: [], branches: [] });
    const [filters, setFilters] = useState(getDefaultReportFilters(""));
    const [report, setReport] = useState(null);
    const [appliedParams, setAppliedParams] = useState(null);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(25);
    const [loading, setLoading] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [exportingPdf, setExportingPdf] = useState(false);
    const [printing, setPrinting] = useState(false);
    const [pdfFormat, setPdfFormat] = useState("summary");
    const reportRequestId = useRef(0);

    useEffect(() => {
        hrmService.reports.types().then((r) => {
            const list = r.data?.data || [];
            const requestedType = searchParams.get("type") || "";
            const initialType = list.some((item) => item.value === requestedType) ? requestedType : (list[0]?.value || "");
            setTypes(list);
            setType(initialType);
            setFilters(filtersFromSearchParams(initialType, searchParams));
        }).catch((error) => toastNotify.error(error.response?.data?.message || "Unable to load report types."));

        Promise.allSettled([hrmService.departments.list(), hrmService.designations.list(), hrmService.branches.list()]).then((results) => {
            const [departments, designations, branches] = results.map((result) => result.status === "fulfilled" ? result.value.data?.data || [] : []);
            setLookups({ departments, designations, branches });
            if (results.some((result) => result.status === "rejected")) toastNotify.error("Some report filters could not be loaded. Refresh to try again.");
        });
    }, []);

    const runReport = (currentPage = 1, requestedParams = null, pageSize = perPage) => {
        if (!type) return;
        const params = requestedParams || { type, ...reportRequestParams(type, filters) };
        const requestId = ++reportRequestId.current;
        setLoading(true);
        setReport(null);
        hrmService.reports.run({ ...params, page: currentPage, per_page: pageSize })
            .then((response) => {
                if (requestId === reportRequestId.current) {
                    setReport(response.data?.data || { columns: [], rows: [] });
                    setAppliedParams(params);
                    setPage(currentPage);
                }
            })
            .catch((error) => {
                if (requestId === reportRequestId.current) {
                    toastNotify.error(error.response?.data?.message || "Failed to run report");
                    setAppliedParams(null);
                }
            })
            .finally(() => {
                if (requestId === reportRequestId.current) {
                    setLoading(false);
                }
            });
    };

    useEffect(() => {
        if (type && type !== "attendance_details") runReport();
    }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (type !== "attendance_details") return undefined;

        const timeoutId = window.setTimeout(runReport, 400);

        return () => window.clearTimeout(timeoutId);
    }, [type, filters]); // eslint-disable-line react-hooks/exhaustive-deps

    const selectedSettings = useMemo(() => getReportSettings(type), [type]);
    const exportParams = useMemo(() => ({ type, ...reportRequestParams(type, filters) }), [filters, type]);
    const hasPendingFilters = Boolean(appliedParams && JSON.stringify(appliedParams) !== JSON.stringify(exportParams));
    const canDownload = Boolean(appliedParams && !hasPendingFilters && !loading);
    const reportTitle = types.find((item) => item.value === type)?.label || "HRM Report";

    const changeReportType = (nextType) => {
        reportRequestId.current += 1;
        setType(nextType);
        setFilters(getDefaultReportFilters(nextType));
        setPdfFormat("summary");
        setReport(null);
        setAppliedParams(null);
        setPage(1);
        setLoading(false);
    };

    const changeFilter = (name, value) => {
        if (type === "attendance_details") {
            reportRequestId.current += 1;
            setLoading(true);
        }

        setFilters((current) => {
            const next = { ...current, [name]: value };

            if (type === "attendance_details" && name === "date_from" && current.date_to && value > current.date_to) {
                next.date_to = value;
            }

            return next;
        });
    };
    const resetFilters = () => {
        if (type === "attendance_details") {
            reportRequestId.current += 1;
            setLoading(true);
        }

        setFilters(getDefaultReportFilters(type));
    };

    const exportCsv = async () => {
        if (!canDownload) return;

        setExporting(true);
        try {
            const response = await hrmService.reports.exportCsv(appliedParams);
            downloadCsvResponse(response, `${type}-report.csv`);
            toastNotify.success("Report CSV downloaded.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to export report CSV");
        } finally {
            setExporting(false);
        }
    };

    const printReport = async () => {
        if (!canDownload) return;
        if (!report?.columns?.length || !report?.rows?.length) {
            toastNotify.error("Run a report with data before printing.");
            return;
        }

        const desiredLayout = pdfFormat === "details" ? "attendance_details" : "attendance_overview";

        setPrinting(true);
        try {
            const response = await hrmService.reports.printData({
                ...appliedParams,
                ...(type === "attendance_details" ? { view_mode: pdfFormat === "details" ? "details" : "summary" } : {}),
            });
            const printableReport = response.data?.data || { columns: [], rows: [] };

            if (!printableReport.rows?.length) {
                toastNotify.error("No data found for the selected print format.");
                return;
            }

            printReportTable(type === "attendance_details" ? (desiredLayout === "attendance_details" ? "Attendance Daily Summary" : "Attendance Full Summary") : reportTitle, printableReport, type);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to prepare report for printing");
        } finally {
            setPrinting(false);
        }
    };

    const exportPdf = async () => {
        if (type !== "attendance_details" || !canDownload) return;

        setExportingPdf(true);
        try {
            const response = await hrmService.reports.exportPdf({ ...appliedParams, pdf_format: pdfFormat });
            const fallbackFilename = pdfFormat === "details" ? "attendance-daily-details.pdf" : "attendance-summary.pdf";
            downloadCsvResponse(response, fallbackFilename);
            toastNotify.success("Attendance PDF downloaded.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to export attendance PDF");
        } finally {
            setExportingPdf(false);
        }
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Reports"
                description="Generate and export HR reports across employees, attendance, leave, payroll, and requests."
            />

            <Card className="p-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                        <label className="grid max-w-md gap-1.5 text-xs font-semibold text-slate-600">Report Type
                            <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm font-medium text-slate-800" value={type} onChange={(event) => changeReportType(event.target.value)}>
                                {types.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                            </select>
                        </label>
                        <p className="mt-2 max-w-2xl text-sm text-slate-500">{selectedSettings.description}</p>
                    </div>
                    {type === "attendance_details" ? (
                        <div className="flex flex-col gap-1.5 lg:items-end">
                            <span className="text-xs font-semibold text-slate-600">Download & Print</span>
                            <div className="flex flex-wrap gap-2">
                                <select
                                    title="Download and print format"
                                    aria-label="Download and print format"
                                    className="h-9 min-w-64 rounded-md border border-input bg-background px-3 text-xs font-medium text-slate-700"
                                    value={pdfFormat}
                                    onChange={(event) => setPdfFormat(event.target.value)}
                                >
                                    <option value="summary">Employee Summary</option>
                                    <option value="details">Employee Daily Details</option>
                                </select>
                                <Button type="button" className="gap-1" disabled={!canDownload || exportingPdf || !report?.rows?.length} onClick={exportPdf}><FileDown size={14} /> {exportingPdf ? "Preparing..." : "Download PDF"}</Button>
                                <Button type="button" variant="outline" className="gap-1" disabled={!canDownload || printing || exportingPdf || !report?.rows?.length} onClick={printReport}><Printer size={14} /> {printing ? "Preparing..." : "Print"}</Button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-wrap gap-2">
                            <>
                                <Button type="button" variant="outline" className="gap-1" disabled={!canDownload || exporting} onClick={exportCsv}><Download size={14} /> {exporting ? "Exporting..." : "CSV"}</Button>
                                <Button type="button" variant="outline" className="gap-1" disabled={!canDownload || printing || !report?.rows?.length} onClick={printReport}><Printer size={14} /> {printing ? "Preparing..." : "Print"}</Button>
                            </>
                        </div>
                    )}
                </div>
            </Card>

            <Card className="p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-600"><SlidersHorizontal size={16} /></span>
                        <div>
                            <h2 className="text-sm font-semibold text-slate-800">{type === "attendance_details" ? "Attendance Filters" : "Report Filters"}</h2>
                            {type === "attendance_details" ? <p className="text-xs text-slate-500">Choose a month or date range. Results update automatically.</p> : null}
                        </div>
                    </div>
                    {type === "attendance_details" ? (
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-400">{loading ? "Updating..." : "Auto apply"}</span>
                            <Button type="button" variant="ghost" size="sm" className="gap-1 text-slate-500" onClick={resetFilters}><RotateCcw size={13} /> Reset</Button>
                        </div>
                    ) : null}
                </div>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
                    <div className="min-w-0 flex-1">
                        <ReportFilters settings={selectedSettings} filters={filters} lookups={lookups} onChange={changeFilter} />
                    </div>
                    {type !== "attendance_details" ? (
                        <div className="flex shrink-0 items-center justify-end gap-2">
                            <Button type="button" variant="ghost" size="sm" className="gap-1 text-slate-500" onClick={resetFilters}><RotateCcw size={13} /> Reset</Button>
                            <Button type="button" onClick={() => runReport()} disabled={loading || !type}>{loading ? "Loading..." : "Run Report"}</Button>
                        </div>
                    ) : null}
                </div>
            </Card>

            {hasPendingFilters && type !== "attendance_details" ? <p className="text-sm text-amber-700">Filters changed. Run Report to update results and downloads.</p> : null}

            {type === "attendance_details" && report?.layout === "attendance_overview" ? (
                <AttendanceOverviewReport loading={loading} rows={report?.rows || []} />
            ) : type === "attendance_details" ? (
                <AttendanceDetailsReport loading={loading} rows={report?.rows || []} />
            ) : <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm" id="hrm-report-table">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
                        <tr>{report?.columns?.map((col) => <th key={col} className="px-4 py-3">{col}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {loading ? (
                            <tr><td colSpan={report?.columns?.length || 1} className="px-4 py-6 text-center text-slate-400">Loading...</td></tr>
                        ) : report?.rows?.length ? report.rows.map((row, index) => (
                            <tr key={index} className="transition hover:bg-slate-50">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-4 py-3 text-slate-600">{cell ?? "-"}</td>)}</tr>
                        )) : (
                            <tr><td colSpan={report?.columns?.length || 1} className="p-0"><EmptyState icon={FileBarChart2} title="No data for the selected filters" description="Try widening your date range or clearing a filter." /></td></tr>
                        )}
                    </tbody>
                </table>
            </div>}
            {report?.meta ? (
                <div className="space-y-2">
                    <DataTablePagination meta={report.meta} page={page} setPage={(nextPage) => runReport(nextPage, appliedParams)} loading={loading || hasPendingFilters} perPage={perPage} perPageOptions={[25, 50, 100]} onPerPageChange={(value) => { setPerPage(Number(value)); runReport(1, appliedParams, Number(value)); }} />
                    <p className="text-xs text-slate-500">Results are paginated by {report.meta.unit}. Downloads and print include all matching results.</p>
                </div>
            ) : null}
        </div>
    );
}

function filtersFromSearchParams(type, searchParams) {
    const filters = getDefaultReportFilters(type);
    const employeeId = searchParams.get("employee_id");
    const dateFrom = searchParams.get("date_from");
    const dateTo = searchParams.get("date_to");
    if (employeeId) filters.employee_id = employeeId;
    if (dateFrom) filters.date_from = dateFrom;
    if (dateTo) filters.date_to = dateTo;
    if ((dateFrom || dateTo) && Object.hasOwn(filters, "period_mode")) filters.period_mode = "custom";
    return filters;
}

function printReportTable(title, report, type) {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("title", "Printable HRM report");
    iframe.style.position = "fixed";
    iframe.style.width = "1px";
    iframe.style.height = "1px";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.opacity = "0";
    iframe.style.pointerEvents = "none";
    document.body.appendChild(iframe);

    const printWindow = iframe.contentWindow;
    const printDocument = printWindow?.document;

    if (!printWindow || !printDocument) {
        iframe.remove();
        toastNotify.error("Unable to prepare the report for printing.");
        return;
    }

    const reportContent = report.layout === "attendance_overview"
        ? attendanceOverviewPrintContent(report.rows)
        : (type === "attendance_details" ? attendanceDetailsPrintContent(report.rows) : standardReportPrintContent(report));

    printDocument.open();
    printDocument.write(`<!doctype html>
        <html>
            <head>
                <title>${escapeHtml(title)}</title>
                <style>
                    @page { size: landscape; margin: 12mm; }
                    * {
                        box-sizing: border-box;
                        -webkit-print-color-adjust: exact;
                        print-color-adjust: exact;
                    }
                    body { margin: 0; color: #0f172a; font-family: Arial, sans-serif; font-size: 11px; }
                    h1 { margin: 0 0 4px; font-size: 20px; }
                    .meta { margin-bottom: 16px; color: #64748b; }
                    table { width: 100%; border-collapse: collapse; }
                    th, td { border: 1px solid #cbd5e1; padding: 7px; text-align: left; vertical-align: top; }
                    th { background: #f1f5f9; font-weight: 700; }
                    tr { break-inside: avoid; }
                    .employee-section { break-after: page; }
                    .employee-section:last-child { break-after: auto; }
                    .employee-header { margin-bottom: 10px; }
                    .employee-header h2 { margin: 0 0 3px; font-size: 16px; }
                    .employee-meta { color: #64748b; }
                    .employee-counts { margin: 6px 0 10px; color: #475569; font-size: 10px; }
                    .print-summary-chip { display: inline-block; margin: 1px 3px 2px 0; border: 1px solid transparent; border-radius: 4px; padding: 3px 5px; white-space: nowrap; font-size: 9px; }
                    .print-summary-chip strong { margin-left: 2px; }
                    .print-summary-chip-present { border-color: #a7f3d0; background: #ecfdf5; color: #047857; }
                    .print-summary-chip-late { border-color: #fde68a; background: #fffbeb; color: #b45309; }
                    .print-summary-chip-absent { border-color: #fecdd3; background: #fff1f2; color: #be123c; }
                    .print-summary-chip-half-day,
                    .print-summary-chip-not-marked { border-color: #fed7aa; background: #fff7ed; color: #c2410c; }
                    .print-summary-chip-wfh { border-color: #ddd6fe; background: #f5f3ff; color: #6d28d9; }
                    .print-summary-chip-leave { border-color: #bae6fd; background: #f0f9ff; color: #0369a1; }
                    .print-summary-chip-holiday { border-color: #fef08a; background: #fefce8; color: #a16207; }
                    .print-summary-chip-week-off { border-color: #cbd5e1; background: #f1f5f9; color: #475569; }
                    .print-status-holiday td { background: #fffbeb; }
                    .print-status-week-off td { background: #f1f5f9; }
                    .print-status-leave td { background: #eff6ff; }
                    .print-status-absent td { background: #fff1f2; }
                    .print-status-not-marked td { background: #fff7ed; }
                    .overview-legend { margin: -8px 0 12px; color: #64748b; font-size: 9px; }
                    .overview-table { table-layout: fixed; font-size: 9px; }
                    .overview-table th, .overview-table td { padding: 5px; text-align: center; }
                    .overview-table .overview-employee, .overview-table .overview-organization { text-align: left; }
                    .overview-table .overview-employee { width: 15%; }
                    .overview-table .overview-organization { width: 13%; }
                </style>
            </head>
            <body>
                <h1>${escapeHtml(title)}</h1>
                <div class="meta">Generated ${escapeHtml(formatDateTime(new Date()))} · ${report.rows.length} row(s)</div>
                ${reportContent}
            </body>
        </html>`);
    printDocument.close();

    window.setTimeout(() => {
        printWindow.focus();
        printWindow.print();
        window.setTimeout(() => iframe.remove(), 500);
    }, 150);
}

function standardReportPrintContent(report) {
    const headerCells = report.columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("");
    const rows = report.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell ?? "-")}</td>`).join("")}</tr>`).join("");

    return `<table><thead><tr>${headerCells}</tr></thead><tbody>${rows}</tbody></table>`;
}

function attendanceDetailsPrintContent(rows) {
    const groups = groupAttendanceDetailsRows(rows);
    const headerCells = ATTENDANCE_COLUMNS.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("");

    return groups.map((group) => {
        const employeeMeta = [
            group.employee.number ? `Employee ID: ${group.employee.number}` : null,
            group.employee.department ? `Department: ${group.employee.department}` : null,
            group.employee.location ? `Work Location: ${group.employee.location}` : null,
            group.employee.shift ? `Shift: ${group.employee.shift}` : null,
        ].filter(Boolean).map(escapeHtml).join(" &middot; ");
        const statusCounts = attendanceStatusCounts(group.records)
            .map((status) => {
                const statusClass = escapeHtml(status.key.replaceAll("_", "-"));

                return `<span class="print-summary-chip print-summary-chip-${statusClass}">${escapeHtml(status.label)} <strong>${status.count}</strong></span>`;
            })
            .join("");
        const attendanceRows = group.records.map((record) => {
            const statusClass = escapeHtml(record.statusCode.replaceAll("_", "-"));

            return `<tr class="print-status-${statusClass}">${ATTENDANCE_COLUMNS.map((column) => `<td>${escapeHtml(record[column.key] ?? "-")}</td>`).join("")}</tr>`;
        }).join("");

        return `<section class="employee-section">
            <div class="employee-header"><h2>${escapeHtml(group.employee.name)}</h2><div class="employee-meta">${employeeMeta}</div></div>
            <div class="employee-counts">${statusCounts}</div>
            <table><thead><tr>${headerCells}</tr></thead><tbody>${attendanceRows}</tbody></table>
        </section>`;
    }).join("");
}

function attendanceOverviewPrintContent(rows) {
    const statusColumns = [
        { index: 4, short: "P", label: "Present" }, { index: 5, short: "L", label: "Late" },
        { index: 6, short: "A", label: "Absent" }, { index: 7, short: "HD", label: "Half Day" },
        { index: 8, short: "WFH", label: "Work From Home" }, { index: 9, short: "LV", label: "Leave" },
        { index: 10, short: "H", label: "Holiday" }, { index: 11, short: "WO", label: "Week Off" },
        { index: 12, short: "NM", label: "Not Marked" },
    ];
    const headers = statusColumns.map((column) => `<th title="${escapeHtml(column.label)}">${column.short}</th>`).join("");
    const body = rows.map((row) => `<tr>
        <td class="overview-employee"><strong>${escapeHtml(row[1] || "-")}</strong><br><small>${escapeHtml(row[0] || "-")}</small></td>
        <td class="overview-organization">${escapeHtml(row[2] || "Unassigned")}<br><small>${escapeHtml(row[3] || "No location")}</small></td>
        ${statusColumns.map((column) => `<td>${escapeHtml(row[column.index] ?? 0)}</td>`).join("")}
        <td>${escapeHtml(row[13] || "0h 00m")}</td><td>${escapeHtml(row[14] || "0h 00m")}</td>
    </tr>`).join("");
    const legend = statusColumns.map((column) => `${column.short} = ${escapeHtml(column.label)}`).join(" &middot; ");

    return `<div class="overview-legend">${legend}</div><table class="overview-table"><thead><tr><th class="overview-employee">Employee</th><th class="overview-organization">Department / Location</th>${headers}<th>Worked</th><th>OT</th></tr></thead><tbody>${body}</tbody></table>`;
}

function attendanceStatusCounts(records) {
    const statuses = [
        ["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["half_day", "Half Day"],
        ["wfh", "WFH"], ["leave", "Leave"], ["holiday", "Holiday"], ["week_off", "Week Off"], ["not_marked", "Not Marked"],
    ];

    return statuses.map(([key, label]) => ({
        key,
        label,
        count: records.filter((record) => record.statusCode === key).length,
    }));
}

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}
