import { ArrowLeft, LoaderCircle, Printer, ReceiptText } from "lucide-react";
import { useEffect, useState } from "react";

import Avatar from "@backend/components/common/Avatar";
import AsyncSearchableSelect from "@backend/components/input/AsyncSearchableSelect";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { useSiteSetting } from "@backend/helpers/SiteSettings";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { EmptyState } from "../../../components/PageChrome";
import { hrmService, payrollStatusStyle, PAYROLL_STATUSES } from "../../../services/hrmService";
import { runPeriodLabel } from "../payrollPeriod";
import { formatDate as adminFormatDate } from "@backend/utils/adminDateTimeFormat";

const FREQUENCY_FILTERS = [
    { value: "", label: "All Frequencies" },
    { value: "monthly", label: "Monthly" },
    { value: "weekly", label: "Weekly" },
    { value: "biweekly", label: "Biweekly" },
];

function formatDate(value) {
    if (!value) return null;

    return adminFormatDate(value);
}

function titleCase(value) {
    return String(value || "").replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function paymentMethodInfo(employee) {
    const method = employee?.salary_payment_method;
    if (!method) return { label: "Not configured", details: "" };

    const details = employee?.salary_payment_details || {};
    const lines = [details.primary_info, details.secondary_info].filter(Boolean);

    return { label: titleCase(method), details: lines.join(" · ") };
}

export default function PayslipsTab() {
    const currency = getDefaultCurrencyCode();
    const siteName = useSiteSetting("site_settings.site_name", "Company");
    const legalName = useSiteSetting("site_settings.company_legal_name", "");
    const officeAddress = useSiteSetting("site_settings.office_address", "");
    const contactEmail = useSiteSetting("site_settings.contact_email", "");
    const phone = useSiteSetting("site_settings.phone", "");
    const invoiceLogo = useSiteSetting("branding_settings.invoice_logo", "");
    const adminLogo = useSiteSetting("branding_settings.admin_logo", "");
    const companyName = legalName || siteName;
    const logo = invoiceLogo || adminLogo;

    const [frequency, setFrequency] = useState("");
    const [runs, setRuns] = useState([]);
    const [runId, setRunId] = useState("");
    const [run, setRun] = useState(null);
    const [items, setItems] = useState([]);
    const [itemsMeta, setItemsMeta] = useState({});
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(15);
    const [employeeId, setEmployeeId] = useState("");
    const [loadingRuns, setLoadingRuns] = useState(true);
    const [loadingRun, setLoadingRun] = useState(false);
    const [loadingItems, setLoadingItems] = useState(false);
    const [openingItemId, setOpeningItemId] = useState(null);
    const [viewing, setViewing] = useState(null);
    const [ytd, setYtd] = useState(null);

    useEffect(() => {
        setLoadingRuns(true);
        hrmService.payroll.list({ frequency: frequency || undefined, per_page: 24 })
            .then((response) => {
                const list = response.data?.data || [];
                setRuns(list);
                setRunId((current) => (list.some((item) => String(item.id) === String(current)) ? current : (list[0]?.id ? String(list[0].id) : "")));
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load payroll periods"))
            .finally(() => setLoadingRuns(false));
    }, [frequency]);

    useEffect(() => {
        setRun(null);
        setViewing(null);
        setPage(1);
        if (!runId) return;

        setLoadingRun(true);
        hrmService.payroll.show(runId, { include_items: 0 })
            .then((response) => setRun(response.data?.data || null))
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load this payroll period"))
            .finally(() => setLoadingRun(false));
    }, [runId]);

    useEffect(() => {
        if (!runId) { setItems([]); return; }

        setLoadingItems(true);
        hrmService.payroll.payslips(runId, { page, per_page: perPage, employee_id: employeeId || undefined })
            .then((response) => {
                setItems(response.data?.data || []);
                setItemsMeta(response.data || {});
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load payslips"))
            .finally(() => setLoadingItems(false));
    }, [runId, page, perPage, employeeId]);

    const openPayslip = (rowItem) => {
        if (!run) return;
        setOpeningItemId(rowItem.id);
        hrmService.payroll.show(runId, { employee_id: rowItem.employee_id })
            .then((response) => {
                const fullRun = response.data?.data;
                const item = (fullRun?.items || [])[0];
                if (!item) {
                    toastNotify.error("Could not load this employee's payslip.");
                    return;
                }
                setViewing({ run: fullRun, item });
                setYtd(null);
                if (["approved", "paid"].includes(fullRun.status)) {
                    hrmService.payroll.ytdSummary({ employee_id: rowItem.employee_id, through_run_id: fullRun.id })
                        .then((ytdResponse) => setYtd(ytdResponse.data?.data || null))
                        .catch(() => setYtd(null));
                }
            })
            .catch((error) => toastNotify.error(error.response?.data?.message || "Failed to load payslip"))
            .finally(() => setOpeningItemId(null));
    };

    const printPayslip = () => {
        const printArea = document.getElementById("payslip-print");
        if (!viewing || !printArea) {
            toastNotify.error("The payslip is not ready to print.");
            return;
        }

        const previousTitle = document.title;
        const printPortal = document.createElement("div");
        printPortal.id = "payslip-print-portal";
        printPortal.style.display = "none";
        printPortal.appendChild(printArea.cloneNode(true));
        document.body.appendChild(printPortal);
        document.title = `Payslip - ${viewing.item.employee?.name || ""} - ${runPeriodLabel(viewing.run)}`;
        document.body.classList.add("payslip-print-mode");

        let cleanupTimer;
        const cleanup = () => {
            window.clearTimeout(cleanupTimer);
            document.body.classList.remove("payslip-print-mode");
            document.title = previousTitle;
            printPortal.remove();
            window.removeEventListener("afterprint", cleanup);
        };

        window.addEventListener("afterprint", cleanup);
        try {
            window.print();
        } catch (error) {
            cleanup();
            throw error;
        }
        cleanupTimer = window.setTimeout(cleanup, 60000);
    };

    if (viewing) {
        return (
            <>
                <style>{PRINT_STYLES}</style>
                <div className="space-y-4">
                    <Button type="button" variant="ghost" size="sm" className="payslip-no-print gap-1" onClick={() => setViewing(null)}><ArrowLeft size={14} /> Back to Payslips</Button>
                    <PayslipDocument
                        payslip={viewing}
                        ytd={ytd}
                        currency={currency}
                        companyName={companyName}
                        logo={logo}
                        officeAddress={officeAddress}
                        contactEmail={contactEmail}
                        phone={phone}
                        onPrint={printPayslip}
                    />
                </div>
            </>
        );
    }

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <label className="grid gap-1 text-xs font-medium text-slate-600">Frequency
                    <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
                        {FREQUENCY_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                    </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-slate-600">Pay Period
                    <select className="h-9 min-w-48 rounded-md border border-input bg-background px-3 text-sm" value={runId} disabled={loadingRuns || !runs.length} onChange={(e) => setRunId(e.target.value)}>
                        {!runs.length ? <option value="">{loadingRuns ? "Loading..." : "No payroll history"}</option> : null}
                        {runs.map((r) => <option key={r.id} value={r.id}>{runPeriodLabel(r)} · {PAYROLL_STATUSES.find((s) => s.value === r.status)?.label || r.status}</option>)}
                    </select>
                </label>
                <label className="grid min-w-56 flex-1 gap-1 text-xs font-medium text-slate-600">Employee
                    <AsyncSearchableSelect
                        endpoint="/hrm/employees"
                        value={employeeId}
                        valueKey="id"
                        labelKey="name"
                        descriptionKey="employee_number"
                        params={{ per_page: 20 }}
                        placeholder="All employees"
                        searchPlaceholder="Search employee..."
                        emptyText="No employees found"
                        triggerClassName="h-9 rounded-md border border-input bg-background px-3 text-sm"
                        onChange={(value) => { setEmployeeId(value || ""); setPage(1); }}
                    />
                </label>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs font-medium text-slate-500">
                        <tr>
                            <th className="px-4 py-3">Employee</th>
                            <th className="px-4 py-3 text-right">Net Pay</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Payment Date</th>
                            <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {loadingRun || loadingItems ? (
                            <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Loading payslips...</td></tr>
                        ) : items.length ? items.map((item) => (
                            <tr key={item.id} className="transition hover:bg-slate-50">
                                <td className="px-4 py-3">
                                    <div className="flex items-center gap-3">
                                        <Avatar name={item.employee?.name} imageUrl={item.employee?.photo_url} size="sm" />
                                        <div className="min-w-0">
                                            <p className="truncate font-medium text-slate-800">{item.employee?.name || "-"}</p>
                                            <p className="text-xs text-slate-400">{item.employee?.employee_number || "-"}</p>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-4 py-3 text-right font-semibold text-slate-800">{money(item.net_salary, currency)}</td>
                                <td className="px-4 py-3">
                                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${payrollStatusStyle(run.status)}`}>{PAYROLL_STATUSES.find((s) => s.value === run.status)?.label || run.status}</span>
                                </td>
                                <td className="px-4 py-3 text-slate-500">{run.status === "paid" && run.paid_at ? adminFormatDate(run.paid_at) : "-"}</td>
                                <td className="px-4 py-3 text-right">
                                    <Button type="button" size="sm" variant="outline" disabled={openingItemId === item.id} className="gap-1.5" onClick={() => openPayslip(item)}>
                                        {openingItemId === item.id ? <LoaderCircle size={13} className="animate-spin" /> : null} View Payslip
                                    </Button>
                                </td>
                            </tr>
                        )) : (
                            <tr><td colSpan={5} className="p-0">
                                <EmptyState icon={ReceiptText} title="No payslips found" description={employeeId ? "This employee is not part of the selected pay period." : "No payroll runs exist yet for this frequency."} />
                            </td></tr>
                        )}
                    </tbody>
                </table>
                <DataTablePagination
                    type="paginate"
                    meta={itemsMeta}
                    page={page}
                    setPage={setPage}
                    loading={loadingItems}
                    perPage={perPage}
                    onPerPageChange={(value) => { setPerPage(value); setPage(1); }}
                    perPageOptions={[15, 25, 50, 100]}
                />
            </div>
        </div>
    );
}

function PayslipDocument({ payslip, ytd, currency, companyName, logo, officeAddress, contactEmail, phone, onPrint }) {
    const { run, item } = payslip;
    const employee = item.employee || {};
    const statusLabel = PAYROLL_STATUSES.find((status) => status.value === run.status)?.label || titleCase(run.status);
    const payment = paymentMethodInfo(employee);
    const totalEarnings = Number(item.basic_salary) + Number(item.allowances) + Number(item.overtime_pay) + Number(item.bonus);
    const totalDeductions = Number(item.attendance_deduction) + Number(item.unpaid_leave_deduction) + Number(item.late_deduction) + Number(item.advance_deduction) + Number(item.other_deduction);
    const referenceNo = `PS-${String(run.id).padStart(5, "0")}-${String(item.id).padStart(4, "0")}`;

    return (
        <article id="payslip-print" className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <header className="flex flex-col gap-4 border-b border-slate-200 p-6 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    {logo ? (
                        <img src={logo} alt={`${companyName} logo`} loading="eager" className="max-h-14 max-w-52 object-contain object-left" />
                    ) : (
                        <h2 className="text-xl font-black tracking-tight text-slate-950">{companyName}</h2>
                    )}
                    {officeAddress ? <p className="mt-2 max-w-xs whitespace-pre-line text-xs leading-5 text-slate-500">{officeAddress}</p> : null}
                    {(contactEmail || phone) ? (
                        <p className="mt-1 text-xs text-slate-500">{[contactEmail, phone].filter(Boolean).join(" · ")}</p>
                    ) : null}
                </div>
                <div className="flex shrink-0 items-start gap-3 sm:flex-col sm:items-end">
                    <div className="sm:text-right">
                        <p className="text-2xl font-black tracking-tight text-slate-950">PAYSLIP</p>
                        <p className="mt-1 text-sm font-semibold text-slate-700">{runPeriodLabel(run)}</p>
                        <p className="mt-0.5 text-xs text-slate-400">Ref: {referenceNo}</p>
                        <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-bold capitalize ${payrollStatusStyle(run.status)}`}>{statusLabel}</span>
                    </div>
                    <Button type="button" variant="outline" size="sm" className="payslip-no-print gap-1" onClick={onPrint}><Printer size={14} /> Print</Button>
                </div>
            </header>

            <section className="grid gap-6 border-b border-slate-200 bg-slate-50 p-6 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex items-center gap-3 lg:col-span-2">
                    <Avatar name={employee.name} imageUrl={employee.photo_url} size="md" />
                    <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{employee.name || "-"}</p>
                        <p className="text-xs text-slate-500">{employee.employee_number || "-"}{employee.designation?.name ? ` · ${employee.designation.name}` : ""}</p>
                    </div>
                </div>
                <PayslipInfo label="Department" value={employee.department?.name || "-"} />
                <PayslipInfo label="Joining Date" value={formatDate(employee.joining_date) || "-"} />
                <PayslipInfo label="Payment Method" value={payment.label} />
                <PayslipInfo label="Payment Details" value={payment.details || "-"} />
                {run.status === "paid" && run.paid_at ? <PayslipInfo label="Paid On" value={formatDate(run.paid_at)} /> : null}
            </section>

            <section className={`grid divide-y divide-slate-100 sm:divide-y-0 ${totalDeductions > 0 ? "sm:grid-cols-2 sm:divide-x" : ""}`}>
                <div className="p-6">
                    <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-emerald-700">Earnings</h3>
                    <PayslipRow label="Basic Salary" value={item.basic_salary} currency={currency} alwaysShow />
                    <PayslipRow label="Allowances" value={item.allowances} currency={currency} />
                    <PayslipRow label="Overtime Pay" value={item.overtime_pay} currency={currency} />
                    <PayslipRow label="Bonus" value={item.bonus} currency={currency} />
                    <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                        <span>Gross Earnings</span>
                        <span className="tabular-nums">{money(totalEarnings, currency)}</span>
                    </div>
                </div>
                {totalDeductions > 0 ? (
                    <div className="p-6">
                        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-red-700">Deductions</h3>
                        <PayslipRow label="Attendance" value={item.attendance_deduction} currency={currency} negative />
                        <PayslipRow label="Unpaid Leave" value={item.unpaid_leave_deduction} currency={currency} negative />
                        <PayslipRow label="Late Arrival" value={item.late_deduction} currency={currency} negative />
                        <PayslipRow label="Salary Advance" value={item.advance_deduction} currency={currency} negative />
                        <PayslipRow label="Other" value={item.other_deduction} currency={currency} negative />
                        <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                            <span>Total Deductions</span>
                            <span className="tabular-nums">{money(totalDeductions, currency)}</span>
                        </div>
                    </div>
                ) : null}
            </section>

            <section className="border-b border-slate-200 p-6">
                <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Payment Summary</h3>
                <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-sm">
                        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <tr>
                                <th className="px-4 py-2 text-left">&nbsp;</th>
                                <th className="px-4 py-2 text-right">This Period</th>
                                <th className="px-4 py-2 text-right">Year to Date{ytd ? ` (${ytd.year})` : ""}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            <tr>
                                <td className="px-4 py-2 text-slate-500">Gross Pay</td>
                                <td className="px-4 py-2 text-right tabular-nums text-slate-800">{money(totalEarnings, currency)}</td>
                                <td className="px-4 py-2 text-right tabular-nums text-slate-800">{ytd ? money(ytd.gross, currency) : "-"}</td>
                            </tr>
                            <tr>
                                <td className="px-4 py-2 text-slate-500">Deductions</td>
                                <td className="px-4 py-2 text-right tabular-nums text-red-600">{totalDeductions > 0 ? `- ${money(totalDeductions, currency)}` : money(0, currency)}</td>
                                <td className="px-4 py-2 text-right tabular-nums text-red-600">{ytd ? (ytd.deductions > 0 ? `- ${money(ytd.deductions, currency)}` : money(0, currency)) : "-"}</td>
                            </tr>
                            <tr className="bg-emerald-50">
                                <td className="px-4 py-2.5 font-bold text-emerald-800">Net Pay</td>
                                <td className="px-4 py-2.5 text-right text-base font-black tabular-nums text-emerald-700">{money(item.net_salary, currency)}</td>
                                <td className="px-4 py-2.5 text-right text-base font-black tabular-nums text-emerald-700">{ytd ? money(ytd.net, currency) : "-"}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                {ytd ? (
                    <p className="mt-2 text-[11px] text-slate-400">Year-to-date figures include {ytd.run_count} finalized payroll run{ytd.run_count === 1 ? "" : "s"} in {ytd.year}.</p>
                ) : run.status === "draft" || run.status === "review" ? (
                    <p className="mt-2 text-[11px] text-slate-400">Year-to-date figures will appear once this payroll is approved.</p>
                ) : null}
            </section>

            {item.notes ? (
                <div className="border-t border-slate-100 px-6 py-3 text-xs text-slate-500"><strong className="text-slate-600">Note:</strong> {item.notes}</div>
            ) : null}

            <footer className="border-t border-slate-100 px-6 py-3 text-center text-[11px] text-slate-400">
                This is a computer-generated payslip and does not require a signature. Generated on {formatDate(new Date())}.
            </footer>
        </article>
    );
}

function PayslipInfo({ label, value }) {
    return (
        <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className="mt-0.5 truncate text-sm text-slate-700" title={value}>{value}</p>
        </div>
    );
}

function PayslipRow({ label, value, negative, currency, alwaysShow = false }) {
    if (!alwaysShow && Number(value) === 0) return null;

    return (
        <div className="flex justify-between py-1.5 text-sm">
            <span className="text-slate-500">{label}</span>
            <span className={`tabular-nums ${negative ? "text-red-600" : "text-slate-800"}`}>{negative ? "- " : ""}{money(value, currency)}</span>
        </div>
    );
}

const PRINT_STYLES = `
@media print {
    @page {
        size: A4;
        margin: 12mm;
    }

    html,
    body {
        background: #ffffff !important;
    }

    body.payslip-print-mode > *:not(#payslip-print-portal) {
        display: none !important;
    }

    body.payslip-print-mode #payslip-print-portal {
        display: block !important;
        width: 100% !important;
    }

    body.payslip-print-mode #payslip-print-portal .payslip-no-print {
        display: none !important;
    }

    body.payslip-print-mode #payslip-print-portal * {
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
    }
}
`;
