import { AlertTriangle, Building2, CheckCircle2, Clock, CreditCard, Wallet } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import RelatedRecord from "@backend/components/input/RelatedRecord";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableViewButton } from "@backend/components/ui/buttons";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import ExpensePaymentModal from "@backend/pages/accounts/expense/components/ExpensePaymentModal";
import { expenseService } from "@backend/services/expenseService";
import { supplierService } from "@backend/services/supplierService";
import { formatDate as adminFormatDate, getAdminDateInputValue } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money, getDefaultCurrencyCode } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

const INITIAL_FILTERS = {
    search: "",
    supplier_id: "",
    status: "",
    date_from: "",
    date_to: "",
    per_page: 20,
};

function formatDate(value) {
    return value
        ? adminFormatDate(value)
        : "-";
}

function payableStatus(expense) {
    if (expense.payment_status === "paid") return "paid";
    if (Number(expense.due_amount || 0) > 0 && expense.due_date && expense.due_date < getAdminDateInputValue()) return "overdue";
    return expense.payment_status || "unpaid";
}

function titleCase(value) {
    return String(value || "-").replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function StatusBadge({ value }) {
    const style = {
        paid: "bg-emerald-50 text-emerald-700",
        partially_paid: "bg-amber-50 text-amber-700",
        unpaid: "bg-rose-50 text-rose-700",
        overdue: "bg-red-100 text-red-700",
    }[value] || "bg-slate-100 text-slate-600";

    return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>{titleCase(value)}</span>;
}

function StatCard({ label, value, hint, icon: Icon, tone = "slate" }) {
    const toneClass = {
        rose: "bg-rose-50 text-rose-600",
        amber: "bg-amber-50 text-amber-600",
        emerald: "bg-emerald-50 text-emerald-600",
        slate: "bg-slate-100 text-slate-600",
    }[tone];

    return (
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex justify-between gap-3">
                <div>
                    <p className="text-sm text-slate-500">{label}</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
                    <p className="mt-1 text-xs text-slate-400">{hint}</p>
                </div>
                <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${toneClass}`}><Icon size={20} /></span>
            </div>
        </div>
    );
}

function SupplierCell({ expense }) {
    const supplierRecord = expense.supplier_id
        ? {
            value: String(expense.supplier_id),
            label: expense.supplier?.name || expense.supplier_name || `Supplier #${expense.supplier_id}`,
            description: expense.supplier?.supplier_no || "",
            url: ROUTES.supplier.details(expense.supplier_id),
        }
        : null;

    return (
        <RelatedRecord
            record={supplierRecord}
            emptyText={expense.supplier_name || expense.paid_to || "Supplier unavailable"}
        />
    );
}

export default function SupplierPayments() {
    const navigate = useNavigate();
    const can = useCan();
    const activeRequest = useRef(null);
    const optionsLoaded = useRef(false);
    const statsCurrency = useRef(null);
    const [currency] = useState(() => getDefaultCurrencyCode());
    const [filters, setFilters] = useState(INITIAL_FILTERS);
    const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState([]);
    const [stats, setStats] = useState({});
    const [suppliers, setSuppliers] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [payingExpense, setPayingExpense] = useState(null);
    const [saving, setSaving] = useState(false);
    const [payErrors, setPayErrors] = useState({});

    const load = useCallback(async (
        nextFilters = appliedFilters,
        nextPage = page,
        nextCurrency = currency,
        { refreshStats = false, refreshOptions = false } = {},
    ) => {
        activeRequest.current?.abort();
        const controller = new AbortController();
        activeRequest.current = controller;
        const includeStats = refreshStats || statsCurrency.current !== nextCurrency;
        const includeOptions = refreshOptions || !optionsLoaded.current;
        setLoading(true);
        try {
            const response = await supplierService.payables({
                ...nextFilters,
                search: nextFilters.search || undefined,
                supplier_id: nextFilters.supplier_id || undefined,
                status: nextFilters.status || undefined,
                date_from: nextFilters.date_from || undefined,
                date_to: nextFilters.date_to || undefined,
                currency: nextCurrency,
                page: nextPage,
                include_stats: includeStats ? 1 : 0,
                include_options: includeOptions ? 1 : 0,
            }, { signal: controller.signal });
            setRows(response.data || []);
            if (response.stats) {
                setStats(response.stats);
                statsCurrency.current = nextCurrency;
            }
            if (response.suppliers) {
                setSuppliers(response.suppliers);
                optionsLoaded.current = true;
            }
            setMeta(response.meta || {});
        } catch (error) {
            if (error.code === "ERR_CANCELED") return;
            toastNotify.error(error.response?.data?.message || "Unable to load supplier payables.");
        } finally {
            if (activeRequest.current === controller) setLoading(false);
        }
    }, [appliedFilters, currency, page]);

    useEffect(() => {
        load(appliedFilters, page, currency);
    }, [appliedFilters, currency, load, page]);

    useEffect(() => () => {
        activeRequest.current?.abort();
        activeRequest.current = null;
    }, []);

    const recordPayment = async (payload) => {
        setSaving(true);
        setPayErrors({});
        try {
            await expenseService.pay(payingExpense.id, payload);
            toastNotify.success("Supplier payment recorded successfully.");
            setPayingExpense(null);
            await load(appliedFilters, page, currency, { refreshStats: true });
        } catch (error) {
            setPayErrors(Object.fromEntries(Object.entries(error.response?.data?.errors || {}).map(([key, messages]) => [
                key,
                Array.isArray(messages) ? messages[0] : messages,
            ])));
            toastNotify.error(error.response?.data?.message || "Unable to record supplier payment.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="min-h-screen">
            <header className="mb-6 flex flex-col justify-between gap-4 lg:flex-row">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Building2 size={23} /> Supplier Payments</h1>
                    <p className="mt-1 text-sm text-slate-500">Approved supplier expenses, outstanding payables and payment history.</p>
                </div>
                <div className="flex flex-wrap items-start gap-2">
                    <Button type="button" title="Manage suppliers" onClick={() => navigate(ROUTES.supplier.list)} className="h-10 rounded-lg">
                        Manage Suppliers
                    </Button>
                </div>
            </header>

            <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Total Payable" value={money(stats.total_payable, currency)} hint="Approved outstanding expenses" icon={Wallet} tone="rose" />
                <StatCard label="Overdue" value={money(stats.overdue_payable, currency)} hint="Past supplier due date" icon={AlertTriangle} tone="amber" />
                <StatCard label="Paid This Month" value={money(stats.paid_this_month, currency)} hint="Completed outgoing payments" icon={CheckCircle2} tone="emerald" />
                <StatCard label="Open Payables" value={stats.open_count || 0} hint="Expenses with balance due" icon={Clock} />
            </section>

            <DataTableFilters
                variant="dropdown"
                title="Supplier Payment List"
                fields={[
                    { name: "search", type: "search", placeholder: "Search supplier, expense or reference", showInToolbar: true },
                    { name: "supplier_id", type: "select", label: "Supplier", placeholder: "All Suppliers", options: suppliers },
                    {
                        name: "status", type: "select", label: "Payment Status", placeholder: "All Statuses",
                        options: [
                            { value: "unpaid", label: "Unpaid" },
                            { value: "partially_paid", label: "Partially Paid" },
                            { value: "paid", label: "Paid" },
                            { value: "overdue", label: "Overdue" },
                        ],
                    },
                    { name: "date_from", type: "date", label: "Expense Date From" },
                    { name: "date_to", type: "date", label: "Expense Date To" },
                ]}
                filters={filters}
                setFilters={setFilters}
                onSearch={(next) => { setAppliedFilters({ ...next }); setPage(1); }}
                onReset={() => { setFilters(INITIAL_FILTERS); setAppliedFilters(INITIAL_FILTERS); setPage(1); }}
                debounceMs={400}
                manual={false}
            />

            <div className="data-table-shell overflow-hidden rounded-b-xl border common-border-color bg-white shadow-sales-report">
            <DataTable
                className="border-0 shadow-none"
                columns={[
                    { label: "Supplier", width: "220px" },
                    { label: "Expense", width: "155px" },
                    { label: "Expense Date", width: "120px" },
                    { label: "Due Date", width: "120px" },
                    { label: "Total", width: "130px" },
                    { label: "Paid", width: "130px" },
                    { label: "Due", width: "130px" },
                    { label: "Status", width: "125px" },
                    { label: "Actions", width: "150px", className: "text-center" },
                ]}
                data={rows}
                loading={loading}
                notFoundMessage="No supplier payables found for this currency."
                renderRow={(expense) => {
                    const status = payableStatus(expense);
                    return (
                        <DataTableRow key={expense.id}>
                            <DataTableCell>
                                <SupplierCell expense={expense} />
                            </DataTableCell>
                            <DataTableCell>
                                <p className="font-semibold">{expense.expense_no}</p>
                                <p className="text-xs text-slate-400">{expense.reference_no || "No reference"}</p>
                            </DataTableCell>
                            <DataTableCell>{formatDate(expense.expense_date)}</DataTableCell>
                            <DataTableCell className={status === "overdue" ? "font-semibold text-rose-600" : ""}>{formatDate(expense.due_date)}</DataTableCell>
                            <DataTableCell className="font-semibold">{money(expense.total_amount, expense.currency)}</DataTableCell>
                            <DataTableCell className="text-emerald-600">{money(expense.paid_amount, expense.currency)}</DataTableCell>
                            <DataTableCell className="font-semibold text-rose-600">{money(expense.due_amount, expense.currency)}</DataTableCell>
                            <DataTableCell><StatusBadge value={status} /></DataTableCell>
                            <DataTableCell className="text-center">
                                <div className="flex justify-center gap-2">
                                    {can("expenses") ? <TableViewButton title="View expense" onClick={() => navigate(ROUTES.expense.details(expense.id))} /> : null}
                                    {can("expenses") && Number(expense.due_amount || 0) > 0 ? (
                                        <Button type="button" size="sm" title="Pay supplier expense" onClick={() => setPayingExpense(expense)} className="h-8 rounded-lg">
                                            <CreditCard size={14} /> Pay
                                        </Button>
                                    ) : null}
                                </div>
                            </DataTableCell>
                        </DataTableRow>
                    );
                }}
            />
            <DataTablePagination
                meta={meta}
                page={page}
                setPage={setPage}
                loading={loading}
                perPage={filters.per_page}
                onPerPageChange={(value) => {
                    const next = { ...filters, per_page: Number(value) };
                    setFilters(next);
                    setAppliedFilters(next);
                    setPage(1);
                }}
            />
            </div>

            <ExpensePaymentModal
                open={Boolean(payingExpense)}
                expense={payingExpense}
                saving={saving}
                errors={payErrors}
                onClose={() => setPayingExpense(null)}
                onSubmit={recordPayment}
            />
        </div>
    );
}
