import { ChartColumn, Download, Printer, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import { ROUTES } from "@backend/lib/routes";
import { profitLossReportService } from "@backend/services/profitLossReportService";
import { getAdminCalendarDate } from "@backend/utils/adminDateTimeFormat";
import { toastNotify } from "@backend/utils/toast";

import ProfitLossExportModal from "./profit-loss/ProfitLossExportModal";
import ProfitLossPrint from "./profit-loss/ProfitLossPrint";
import {
    BreakdownList,
    IncomeStatement,
    InvoiceExpenseSummary,
    PaymentMethodSummary,
    ReportMetric,
    ReportRecords,
    ReportTrend,
} from "./profit-loss/ProfitLossReportSections";
import { PageHeader } from "./shared";

function isoDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function currentMonthDates() {
    const now = getAdminCalendarDate();
    return { date_from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), date_to: isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
}

const initialDates = currentMonthDates();

const initialFilters = {
    basis: "cash",
    ...initialDates,
};

export default function ProfitLossReport() {
    const navigate = useNavigate();
    const [filters, setFilters] = useState(initialFilters);
    const [applied, setApplied] = useState(initialFilters);
    const [report, setReport] = useState(null);
    const [loading, setLoading] = useState(true);
    const [exportOpen, setExportOpen] = useState(false);

    const load = useCallback(async ({ refresh = false } = {}) => {
        setLoading(true);
        try {
            const data = await profitLossReportService.show({
                basis: applied.basis,
                date_from: applied.date_from,
                date_to: applied.date_to,
                refresh: refresh ? 1 : undefined,
            });
            setReport(data);
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Unable to load Profit & Loss report.");
        } finally {
            setLoading(false);
        }
    }, [applied]);

    useEffect(() => {
        load();
    }, [load]);

    const summaryCards = useMemo(() => {
        if (!report) return [];
        const { summary, filters: activeFilters } = report;
        const profit = summary.profit.amount;
        return [
            { label: activeFilters.basis === "cash" ? "Income Received" : "Invoice Revenue", amount: summary.income.amount, change: summary.income.change, tone: "emerald" },
            { label: "Customer Refunds", amount: summary.refunds.amount, change: summary.refunds.change, tone: "amber" },
            { label: "Net Income", amount: summary.net_income, tone: "sky", note: "Income after refunds" },
            { label: activeFilters.basis === "cash" ? "Expenses Paid" : "Approved Expenses", amount: summary.expenses.amount, change: summary.expenses.change, tone: "rose" },
            { label: profit >= 0 ? "Net Profit" : "Net Loss", amount: profit, change: summary.profit.change, tone: profit >= 0 ? "emerald" : "rose" },
            { label: "Profit Margin", amount: profit, displayValue: `${summary.margin}%`, tone: "slate", note: "Net profit as a share of income" },
        ];
    }, [report]);

    const applyFilters = (event) => {
        event.preventDefault();
        if (filters.date_to < filters.date_from) {
            toastNotify.error("The end date must be on or after the start date.");
            return;
        }
        setApplied({ ...filters });
    };

    const printReport = () => {
        const printArea = document.getElementById("profit-loss-print-area");
        if (!report || !printArea) {
            toastNotify.error("The report is not ready to print.");
            return;
        }

        const previousTitle = document.title;
        const printPortal = document.createElement("div");
        printPortal.id = "profit-loss-print-portal";
        printPortal.style.display = "none";
        printPortal.appendChild(printArea.cloneNode(true));
        document.body.appendChild(printPortal);
        document.title = `Profit & Loss - ${report.filters.date_from} to ${report.filters.date_to}`;
        document.body.classList.add("profit-loss-print-mode");

        let cleanupTimer;
        const cleanup = () => {
            window.clearTimeout(cleanupTimer);
            document.body.classList.remove("profit-loss-print-mode");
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

    const openRecord = (row) => {
        if (row.invoice_id) navigate(ROUTES.invoice.details(row.invoice_id));
        else if (row.expense_id) navigate(ROUTES.expense.details(row.expense_id));
        else navigate(ROUTES.paymentTransactions);
    };

    return (
        <div className="profit-loss-report min-h-screen">
            <ProfitLossPrint report={report} />
            <PageHeader
                icon={ChartColumn}
                title="Profit & Loss Report"
                subtitle="Understand where the business earned money, where it spent money, and the final profit or loss."
                actions={(
                    <div className="report-no-print flex flex-wrap gap-2">
                        <Button type="button" variant="outline" disabled={loading} onClick={() => load({ refresh: true })}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</Button>
                        <Button type="button" variant="outline" disabled={!report} onClick={printReport}><Printer size={16} /> Print</Button>
                        <Button type="button" variant="outline" disabled={!report} onClick={() => setExportOpen(true)}><Download size={16} /> Export</Button>
                    </div>
                )}
            />

            <form onSubmit={applyFilters} className="report-no-print mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
                    <label className="text-sm font-medium text-slate-700">From
                        <input type="date" required value={filters.date_from} onChange={(event) => setFilters({ ...filters, date_from: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
                    </label>
                    <label className="text-sm font-medium text-slate-700">To
                        <input type="date" required value={filters.date_to} onChange={(event) => setFilters({ ...filters, date_to: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-3" />
                    </label>
                    <label className="text-sm font-medium text-slate-700">Calculation Basis
                        <select value={filters.basis} onChange={(event) => setFilters({ ...filters, basis: event.target.value })} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3">
                            <option value="cash">Cash (Paid Only)</option><option value="accrual">Accrual (Paid + Due)</option>
                        </select>
                    </label>
                    <Button className="mt-6 w-24" type="submit" disabled={loading}>{loading ? "Loading..." : "Apply"}</Button>
                </div>
                <p className="mt-3 text-sm text-slate-500">
                    {filters.basis === "cash"
                        ? "Cash Report shows actual customer payments, expense payments, and refunds."
                        : "Business Performance shows issued invoice income and approved expenses, including amounts not paid yet."}
                </p>
            </form>

            {report ? (
                <div className={loading ? "pointer-events-none opacity-60" : ""}>
                    <div className="mb-6 grid gap-4 grid-cols-2 md:grid-cols-6">
                        {summaryCards.map((card) => <ReportMetric key={card.label} {...card} currency={report.filters.currency} />)}
                    </div>
                    <div className="mb-6 grid gap-4 xl:grid-cols-3"><ReportTrend data={report.trend} currency={report.filters.currency} /><IncomeStatement summary={report.summary} currency={report.filters.currency} basis={report.filters.basis} /></div>
                    <div className="mb-6"><InvoiceExpenseSummary data={report.invoice_expense_summary} currency={report.filters.currency} /></div>
                    <div className="mb-6 grid gap-4 xl:grid-cols-3">
                        <BreakdownList title="Top Income Sources" subtitle="Services and invoice items that generated income" rows={report.income_sources} currency={report.filters.currency} />
                        <BreakdownList title="Top Expense Categories" subtitle="Approved recorded expense items" rows={report.expense_categories} currency={report.filters.currency} />
                        <PaymentMethodSummary rows={report.payment_methods} currency={report.filters.currency} basis={report.filters.basis} />
                    </div>
                    <ReportRecords rows={report.records} currency={report.filters.currency} basis={report.filters.basis} onOpen={openRecord} />
                </div>
            ) : loading ? <div className="h-80 animate-pulse rounded-xl bg-slate-200" /> : null}
            <ProfitLossExportModal open={exportOpen} onClose={() => setExportOpen(false)} filters={filters} />
        </div>
    );
}
