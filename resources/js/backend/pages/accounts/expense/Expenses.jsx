import { Ban, CheckCircle2, Clock, Pencil, Plus, Tags, Trash2, TrendingDown, Wallet } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import BulkActions from "@backend/components/bulk-actions/BulkActions";
import CommonListDropdown from "@backend/components/dropdown/CommonListDropdown";
import RelatedRecord from "@backend/components/input/RelatedRecord";
import DataTable, { DataTableCell, DataTableRow } from "@backend/components/table/DataTable";
import DataTableFilters from "@backend/components/table/DataTableFilters";
import DataTablePagination from "@backend/components/table/DataTablePagination";
import { Button } from "@backend/components/ui/button";
import { TableMoreButton, TableViewButton } from "@backend/components/ui/buttons";
import { Checkbox } from "@backend/components/ui/checkbox";
import useBulkSelection from "@backend/hooks/useBulkSelection";
import useCan from "@backend/hooks/useCan";
import { ROUTES } from "@backend/lib/routes";
import { ConfirmAlertModal, useConfirmAlertModalHook } from "@backend/modal/ConfirmAlertModal";
import { expenseService } from "@backend/services/expenseService";
import { formatDate as adminFormatDate, formatTime } from "@backend/utils/adminDateTimeFormat";
import { formatCurrency as money } from "@backend/utils/currencyFormat";
import { toastNotify } from "@backend/utils/toast";

import { useExpenseSourceOptions } from "./expenseSourceOptions";

const INITIAL_FILTERS = {
    search: "",
    module_key: "",
    category_id: "",
    payment_status: "",
    status: "",
    date_from: "",
    date_to: "",
    created_by: "",
    per_page: 20,
};

const PAYMENT_OPTIONS = [
    { value: "unpaid", label: "Unpaid" },
    { value: "partially_paid", label: "Partially Paid" },
    { value: "paid", label: "Paid" },
    { value: "overdue", label: "Overdue" },
];

const STATUS_OPTIONS = [
    { value: "draft", label: "Draft" },
    { value: "approved", label: "Approved" },
    { value: "cancelled", label: "Cancelled" },
    { value: "void", label: "Void" },
];

const TABLE_COLUMNS = [
    { label: "Expense", width: "155px" },
    { label: "Expense Type", minWidth: "150px" },
    { label: "Supplier / Paid To", minWidth: "150px" },
    { label: "Total", minWidth: "80px" },
    { label: "Paid", minWidth: "80px" },
    { label: "Due", minWidth: "80px" },
    { label: "Payment", minWidth: "125px" },
    { label: "Status", width: "120px" },
    { label: "Created By", width: "130px" },
    { label: "Date", width: "140px" },
    { label: "Actions", width: "130px", className: "text-center" },
];

const BADGE_STYLES = {
    draft: "bg-slate-100 text-slate-700",
    approved: "bg-blue-50 text-blue-700",
    unpaid: "bg-rose-50 text-rose-700",
    partially_paid: "bg-amber-50 text-amber-700",
    paid: "bg-emerald-50 text-emerald-700",
    overdue: "bg-red-50 text-red-700",
    cancelled: "bg-red-100 text-red-700",
    void: "bg-zinc-100 text-zinc-600",
};

const STAT_TONES = {
    rose: "bg-rose-50 text-rose-600",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    slate: "bg-slate-100 text-slate-600",
};

function formatDate(value) {
    return value
        ? adminFormatDate(value)
        : "-";
}

function formatTitle(value) {
    return String(value || "-")
        .replaceAll("_", " ")
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function requestParams(filters, page) {
    return Object.fromEntries(
        Object.entries({ ...filters, page }).filter(([, value]) => value !== "" && value !== null),
    );
}

function StatusBadge({ value }) {
    const style = BADGE_STYLES[value] || BADGE_STYLES.draft;

    return (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>
            {formatTitle(value)}
        </span>
    );
}

function StatCard({ label, value, hint, icon: Icon, tone = "slate" }) {
    return (
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex justify-between">
                <div>
                    <p className="text-sm text-slate-500">{label}</p>
                    <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
                    <p className="mt-1 text-xs text-slate-400">{hint}</p>
                </div>
                <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${STAT_TONES[tone]}`}>
                    <Icon size={20} />
                </span>
            </div>
        </div>
    );
}

function ExpenseTypeCell({ expense }) {
    if (!expense.source_id) {
        const categories = [...new Set(
            (expense.items || [])
                .map((item) => item.category_name)
                .filter(Boolean),
        )];
        const primaryCategory = categories[0] || "-";
        const additionalCategories = Math.max(0, categories.length - 1);

        return (
            <div>
                <p className="font-medium text-slate-800">{primaryCategory}</p>
                <p className="text-xs text-slate-400">
                    {additionalCategories > 0
                        ? `+${additionalCategories} more categories`
                        : formatTitle(expense.module_key || "general")}
                </p>
            </div>
        );
    }

    const sourceRecord = expense.related_record
        ? {
            ...expense.related_record,
            label: expense.source_reference || expense.related_record.label,
        }
        : null;

    if (!sourceRecord && !expense.source_reference) return null;

    return (
        <div className="min-w-0">
            <p className="mb-1 text-xs text-slate-400">{formatTitle(expense.module_key)}</p>
            <RelatedRecord
                record={sourceRecord}
                emptyText={expense.source_reference || ""}
                showDescription={false}
            />
        </div>
    );
}

function SupplierCell({ expense }) {
    if (!expense.supplier_id && !expense.paid_to && !expense.supplier_name) return null;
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
            emptyText={expense.paid_to || expense.supplier_name || ""}
        />
    );
}

function ExpenseRow({ expense, onNavigate, onAction, selection, permissions }) {
    const hasPayments = Number(expense.payments_count || 0) > 0;
    const isClosed = ["cancelled", "void"].includes(expense.status);
    const isCancellable = !isClosed && hasPayments && !expense.billed_invoice;
    const isDeletable = (!hasPayments || isClosed) && !expense.billed_invoice;
    const actionItems = [
        permissions.edit && !isClosed && {
            iconComponent: <Pencil size={15} />,
            label: "Edit",
            onClick: () => onNavigate(ROUTES.expense.edit(expense.id)),
        },
        permissions.approve && expense.status === "draft" && !hasPayments && {
            label: "Approve",
            onClick: () => onAction(expense, "approve"),
        },
        permissions.cancel && isCancellable && {
            iconComponent: <Ban size={15} />,
            label: "Cancel Expense",
            onClick: () => onAction(expense, "cancel"),
            isRed: true,
        },
        permissions.delete && isDeletable && {
            iconComponent: <Trash2 size={15} />,
            label: "Delete",
            onClick: () => onAction(expense, "remove"),
            isRed: true,
        },
    ].filter(Boolean);

    return (
        <DataTableRow key={expense.id}>
            <DataTableCell>
                <Checkbox checked={selection.isSelected(expense.id)} onCheckedChange={(checked) => selection.toggleOne(expense.id, checked === true)} aria-label={`Select expense ${expense.expense_no}`} />
            </DataTableCell>
            <DataTableCell>
                <p className="font-semibold text-slate-900">{expense.expense_no}</p>
                {expense.is_billable && expense.billing_status ? <p className="mt-0.5 text-xs text-slate-500">{expense.billing_status}</p> : null}
                {expense.billed_invoice ? <Link to={ROUTES.invoice.details(expense.billed_invoice.id)} title="View customer charge invoice" className="text-xs text-primary hover:underline">{expense.billed_invoice.invoice_no}</Link> : null}
                {expense.reference_no ? <p className="text-xs text-slate-400">{expense.reference_no}</p> : null}
            </DataTableCell>
            <DataTableCell>
                <ExpenseTypeCell expense={expense} />
            </DataTableCell>
            <DataTableCell>
                <SupplierCell expense={expense} />
            </DataTableCell>
            <DataTableCell className="font-semibold">{money(expense.total_amount, expense.currency)}</DataTableCell>
            <DataTableCell className="font-medium text-emerald-600">{money(expense.paid_amount, expense.currency)}</DataTableCell>
            <DataTableCell className="font-medium text-rose-600">{money(expense.due_amount, expense.currency)}</DataTableCell>
            <DataTableCell><StatusBadge value={expense.is_overdue ? "overdue" : expense.payment_status} /></DataTableCell>
            <DataTableCell><StatusBadge value={expense.status} /></DataTableCell>
            <DataTableCell>{expense.creator || null}</DataTableCell>
            <DataTableCell className="whitespace-nowrap">
                <p>{formatDate(expense.expense_date)}</p>
                {expense.created_at ? <p className="mt-0.5 text-xs text-slate-400" title="Created time">{formatTime(expense.created_at)}</p> : null}
            </DataTableCell>
            <DataTableCell className="text-center">
                <div className="flex justify-center gap-1">
                    <TableViewButton title="View expense" onClick={() => onNavigate(ROUTES.expense.details(expense.id))}/>
                    {actionItems.length > 0 && (
                        <CommonListDropdown
                            button={<TableMoreButton title="More actions" />}
                            width="w-[180px]"
                            items={actionItems}
                        />
                    )}
                </div>
            </DataTableCell>
        </DataTableRow>
    );
}

export default function Expenses() {
    const navigate = useNavigate();
    const can = useCan();
    const expensePermissions = {
        create: can("expenses-create"),
        edit: can("expenses-edit"),
        delete: can("expenses-delete"),
        approve: can("expenses-approve"),
        cancel: can("expenses-cancel"),
    };
    const { moduleOptions } = useExpenseSourceOptions();
    const confirm = useConfirmAlertModalHook();
    const latestRequest = useRef(0);
    const summaryLoaded = useRef(false);
    const activeRequest = useRef(null);
    const [searchParams] = useSearchParams();
    // A link can open the list on one payment status, such as overdue from the dashboard.
    const [filters, setFilters] = useState(() => ({ ...INITIAL_FILTERS, payment_status: searchParams.get("payment_status") || "" }));
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState([]);
    const selection = useBulkSelection(rows);
    const selectedRows = useMemo(
        () => rows.filter((row) => selection.selectedIds.includes(row.id)),
        [rows, selection.selectedIds]
    );
    const [stats, setStats] = useState({});
    const [categories, setCategories] = useState([]);
    const [creators, setCreators] = useState([]);
    const [meta, setMeta] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const currentParams = useMemo(() => requestParams(filters, page), [filters, page]);
    const filterFields = useMemo(() => [
        {
            name: "search",
            type: "search",
            placeholder: "Search expense, supplier, order or reference",
            showInToolbar: true,
        },
        { name: "module_key", type: "select", label: "Expense Type", placeholder: "All Expense Types", options: moduleOptions },
        { name: "category_id", type: "select", label: "Category", placeholder: "All Categories", options: categories },
        { name: "payment_status", type: "select", label: "Payment Status", placeholder: "All Payment Statuses", options: PAYMENT_OPTIONS },
        { name: "status", type: "select", label: "Expense Status", placeholder: "All Statuses", options: STATUS_OPTIONS },
        { name: "date_from", type: "date", label: "Date From", placeholder: "From date", showInToolbar: true },
        { name: "date_to", type: "date", label: "Date To", placeholder: "To date", showInToolbar: true },
        { name: "created_by", type: "select", label: "Created By", placeholder: "All Staff", options: creators },
    ], [categories, creators, moduleOptions]);

    const loadExpenses = async (nextParams = currentParams, { refreshSummary = false } = {}) => {
        const requestId = ++latestRequest.current;
        activeRequest.current?.abort();
        const controller = new AbortController();
        activeRequest.current = controller;
        setLoading(true);
        setError("");

        try {
            const includeSummary = refreshSummary || !summaryLoaded.current;
            const response = await expenseService.list(
                { ...nextParams, include_summary: includeSummary ? 1 : 0 },
                { signal: controller.signal },
            );
            if (requestId !== latestRequest.current) return;

            setRows(response.data || []);
            if (response.stats) {
                setStats(response.stats);
                setCategories(response.categories || []);
                setCreators(response.creators || []);
                summaryLoaded.current = true;
            }
            setMeta(response.meta || {});
        } catch (requestError) {
            if (requestError.code === "ERR_CANCELED") return;
            if (requestId === latestRequest.current) {
                setError(requestError.response?.data?.message || "Unable to load expenses.");
            }
        } finally {
            if (requestId === latestRequest.current) setLoading(false);
        }
    };

    useEffect(() => {
        loadExpenses(currentParams);
    }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => () => activeRequest.current?.abort(), []);

    const search = (nextFilters = filters) => {
        selection.clearSelection();
        const nextParams = requestParams(nextFilters, 1);
        if (page === 1) loadExpenses(nextParams);
        else setPage(1);
    };

    const reset = () => {
        selection.clearSelection();
        setFilters(INITIAL_FILTERS);
        if (page === 1) loadExpenses(requestParams(INITIAL_FILTERS, 1));
        else setPage(1);
    };

    const runAction = async (expense, action) => {
        const labels = { approve: "Approve", cancel: "Cancel", remove: "Delete" };

        const confirmed = await confirm.configAlertModal({
            title: `Are You Sure You Want To ${labels[action]} This Expense?`,
            message: action === "cancel"
                ? `Cancel ${expense.expense_no}? All active payments on this expense will also be cancelled.`
                : `${labels[action]} ${expense.expense_no}?`,
            type: action === "approve" ? "warning" : "danger",
            confirmText: labels[action],
        });

        if (!confirmed) return;

        try {
            if (action === "approve") await expenseService.approve(expense.id);
            if (action === "cancel") await expenseService.cancel(expense.id);
            if (action === "remove") await expenseService.remove(expense.id);

            const completedAction = { approve: "approved", cancel: "cancelled", remove: "deleted" }[action];
            toastNotify.success(`Expense ${completedAction} successfully.`);
            await loadExpenses(currentParams, { refreshSummary: true });
        } catch (actionError) {
            toastNotify.error(actionError.response?.data?.message || "Unable to update expense.");
        } finally {
            confirm.handleAlertClose();
        }
    };

    const changePerPage = (value) => {
        selection.clearSelection();
        const nextFilters = { ...filters, per_page: Number(value) };
        setFilters(nextFilters);

        if (page === 1) loadExpenses(requestParams(nextFilters, 1));
        else setPage(1);
    };

    const runBulkAction = async ({ action, selectedIds, values }) => {
        try {
            const response = await expenseService.bulkAction(action.key, selectedIds, values);
            toastNotify.success(response.message);
            await loadExpenses(currentParams, { refreshSummary: true });
        } catch (actionError) {
            toastNotify.error(actionError.response?.data?.message || "Unable to update selected expenses.");
            throw actionError;
        }
    };

    const bulkActions = [
        {
            key: "delete", label: "Delete", icon: Trash2, variant: "danger",
            visible: ({ selectedRows: selected }) => expensePermissions.delete && selected.length > 0 && selected.some((expense) => (
                Number(expense.payments_count || 0) === 0
                || ["cancelled", "void"].includes(expense.status)
            )),
            disabled: ({ selectedRows: selected }) => !selected.length || !selected.some((expense) => (
                Number(expense.payments_count || 0) === 0
                || ["cancelled", "void"].includes(expense.status)
            )),
            confirm: (_, { selectedRows: selected }) => {
                const eligible = selected.filter((expense) => (
                    Number(expense.payments_count || 0) === 0
                    || ["cancelled", "void"].includes(expense.status)
                )).length;
                const skipped = selected.length - eligible;
                return `Delete ${eligible} expense${eligible === 1 ? "" : "s"}? This cannot be undone.${skipped ? ` ${skipped} must be cancelled before deletion.` : ""}`;
            },
            confirmLabel: "Delete expenses", handler: runBulkAction,
        },
    ];

    return (
        <div>
            <header className="mb-6 flex flex-col justify-between gap-4 lg:flex-row">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Expenses</h1>
                    <p className="mt-1 text-sm text-slate-500">Global supplier costs, operational liabilities and outgoing payments.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {can("expense-categories") ? (
                        <Button type="button" variant="outline" title="Manage expense categories" onClick={() => navigate(ROUTES.expense.categories)} className="h-10 rounded-lg px-4 font-semibold">
                            <Tags size={16} /> Expense Categories
                        </Button>
                    ) : null}
                    {expensePermissions.create && (
                        <Button type="button" size="lg" title="Add expense" onClick={() => navigate(ROUTES.expense.create)} className="h-10 rounded-lg px-4 font-semibold">
                            <Plus size={16} /> Add Expense
                        </Button>
                    )}
                </div>
            </header>

            <section className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Approved Expenses" value={money(stats.approved_total)} hint={`${stats.total_count || 0} total records`} icon={TrendingDown} tone="rose" />
                <StatCard label="Paid" value={money(stats.paid_total)} hint="Outgoing payments" icon={CheckCircle2} tone="emerald" />
                <StatCard label="Outstanding" value={money(stats.due_total)} hint="Accounts payable" icon={Wallet} tone="amber" />
                <StatCard label="Drafts" value={stats.draft_count || 0} hint="Awaiting approval" icon={Clock} />
            </section>

            <div className="relative z-20">
            <DataTableFilters
                title="Expense List"
                variant="dropdown"
                fields={filterFields}
                filters={filters}
                setFilters={setFilters}
                onSearch={search}
                onReset={reset}
                debounceMs={400}
                manual={false}
            />
            <BulkActions actions={bulkActions} selectedIds={selection.selectedIds} selectionContext={{ selectedRows }} onClear={selection.clearSelection} onCompleted={selection.clearSelection} entityName="expense" entityNamePlural="expenses" floating />
            </div>

            {error ? (
                <div className="my-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                    {error}
                </div>
            ) : null}

            <DataTable
                className=""
                columns={[
                    { key: "selection", label: <Checkbox checked={selection.isPageSelected ? true : selection.isPagePartiallySelected ? "indeterminate" : false} onCheckedChange={(checked) => selection.togglePage(checked === true)} aria-label="Select all expenses on this page" />, width: "48px" },
                    ...TABLE_COLUMNS,
                ]}
                data={rows}
                loading={loading}
                notFoundMessage="No expenses found."
                renderRow={(expense) => (
                    <ExpenseRow
                        key={expense.id}
                        expense={expense}
                        onNavigate={navigate}
                        onAction={runAction}
                        selection={selection}
                        permissions={expensePermissions}
                    />
                )}
            />
            <DataTablePagination
                meta={meta}
                page={page}
                setPage={(value) => { selection.clearSelection(); setPage(value); }}
                loading={loading}
                perPage={filters.per_page}
                onPerPageChange={changePerPage}
                className="rounded-b-lg border border-t-0 bg-white"
            />

            <ConfirmAlertModal
                alertModalContent={confirm.alertModalContent}
                handleAlertConfirm={confirm.handleAlertConfirm}
                handleAlertClose={confirm.handleAlertClose}
            />
        </div>
    );
}
